import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, RotateCcw, Zap, Info, Sparkles, Code, SlidersHorizontal, AlertTriangle, Maximize2, Minimize2 } from 'lucide-react';
import * as tf from '@tensorflow/tfjs';
import LossChart from './LossChart';
import Editor from '@monaco-editor/react';

const DIFFUSION_BOUNDS = { xmin: -2.2, xmax: 2.2, ymin: -2.2, ymax: 2.2 };

function sampleHeart(n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([x / 14, y / 14 + 0.35]);
  }
  return pts;
}

function sampleSpiral(n) {
  const pts = [];
  const perArm = Math.floor(n / 2);
  for (let i = 0; i < perArm; i++) {
    const t = (i / perArm) * 3 * Math.PI;
    const r = 0.15 + (t / (3 * Math.PI)) * 1.6;
    pts.push([r * Math.cos(t), r * Math.sin(t)]);
    pts.push([-r * Math.cos(t), -r * Math.sin(t)]);
  }
  while (pts.length < n) pts.push([0, 0]);
  return pts.slice(0, n);
}

function sampleStar(n) {
  const pts = [];
  const spikes = 5;
  const outer = 1.4;
  const inner = 0.55;
  for (let i = 0; i < n; i++) {
    const theta = (i / n) * Math.PI * 2;
    const k = Math.floor(theta / (Math.PI / spikes));
    const r = k % 2 === 0 ? outer : inner;
    pts.push([r * Math.cos(theta), r * Math.sin(theta)]);
  }
  return pts;
}

const SHAPES = {
  heart: { name: '心形', sampler: sampleHeart, icon: '♥' },
  spiral: { name: '双螺旋', sampler: sampleSpiral, icon: '@' },
  star: { name: '五角星', sampler: sampleStar, icon: '★' },
};

function addJitter(pts, std) {
  return pts.map(([x, y]) => [
    x + (Math.random() - 0.5) * 2 * std,
    y + (Math.random() - 0.5) * 2 * std,
  ]);
}

// ---- Noise schedule (linear, matching tiny-diffusion reference) ----
function buildSchedule(T) {
  const betaStart = 1e-4, betaEnd = 0.02;
  const betas = new Float32Array(T);
  const alphas = new Float32Array(T);
  const alphasCumprod = new Float32Array(T);
  const alphasCumprodPrev = new Float32Array(T);

  let cumprod = 1;
  for (let t = 0; t < T; t++) {
    betas[t] = betaStart + (betaEnd - betaStart) * (t / (T - 1));
    alphas[t] = 1 - betas[t];
    cumprod *= alphas[t];
    alphasCumprod[t] = cumprod;
    alphasCumprodPrev[t] = t === 0 ? 1 : alphasCumprod[t - 1];
  }

  // Precompute all coefficients as plain JS arrays
  const sqrtAlphasCumprod = alphasCumprod.map(a => Math.sqrt(a));
  const sqrtOneMinusAlphasCumprod = alphasCumprod.map(a => Math.sqrt(1 - a));
  const sqrtInvAlphasCumprod = alphasCumprod.map(a => Math.sqrt(1 / a));
  const sqrtInvAlphasCumprodMinusOne = alphasCumprod.map(a => Math.sqrt(1 / a - 1));
  const posteriorMeanCoef1 = alphasCumprod.map((ac, t) =>
    betas[t] * Math.sqrt(alphasCumprodPrev[t]) / (1 - ac));
  const posteriorMeanCoef2 = alphasCumprod.map((ac, t) =>
    (1 - alphasCumprodPrev[t]) * Math.sqrt(alphas[t]) / (1 - ac));
  const posteriorVariance = alphasCumprod.map((ac, t) =>
    t === 0 ? 0 : Math.max(1e-20, betas[t] * (1 - alphasCumprodPrev[t]) / (1 - ac)));

  return {
    betas, alphas, alphasCumprod, alphasCumprodPrev,
    sqrtAlphasCumprod, sqrtOneMinusAlphasCumprod,
    sqrtInvAlphasCumprod, sqrtInvAlphasCumprodMinusOne,
    posteriorMeanCoef1, posteriorMeanCoef2, posteriorVariance,
  };
}

// ---- Sinusoidal time embedding ----
function sinusoidalEmbedding(values, dim) {
  // values: [batch] float or int tensor, dim: embedding dimension
  // returns: [batch, dim]
  const halfDim = dim / 2;
  const logFactor = -Math.log(10000) / (halfDim - 1);
  const freqs = [];
  for (let i = 0; i < halfDim; i++) freqs.push(Math.exp(i * logFactor));
  const freqsTensor = tf.tensor1d(freqs);
  const vFloat = values.cast('float32').reshape([-1, 1]); // [batch, 1]
  const angles = vFloat.matMul(freqsTensor.reshape([1, -1])); // [batch, halfDim]
  freqsTensor.dispose();
  return tf.concat([tf.sin(angles), tf.cos(angles)], -1); // [batch, dim]
}

const EMB_DIM = 128;
// input: [x, y] (2) + time_emb (EMB_DIM) + input_emb_x (EMB_DIM) + input_emb_y (EMB_DIM)
const MODEL_INPUT_DIM = EMB_DIM * 3;

const DEFAULT_CODE = `// 扩散模型：让纯噪声"想起"一个形状
// 可用变量：tf, SHAPES, buildSchedule, sinusoidalEmbedding, EMB_DIM, addJitter
// 可用回调：onStep(step, loss), onSample(points), onDone()
// stopped.current 为 true 时应停止训练

const T = 50;
const schedule = buildSchedule(T);
const sampler = SHAPES['heart'].sampler;

// 1) 搭建噪声预测网络
const input = tf.input({ shape: [EMB_DIM * 3] });
let h = tf.layers.dense({ units: 128, activation: 'gelu' }).apply(input);
for (let i = 0; i < 3; i++) {
  const residual = h;
  h = tf.layers.dense({ units: 128, activation: 'gelu' }).apply(h);
  h = tf.layers.add().apply([h, residual]);
}
const output = tf.layers.dense({ units: 2 }).apply(h);
const model = tf.model({ inputs: input, outputs: output });
model.compile({ optimizer: tf.train.adam(1e-3), loss: 'meanSquaredError' });

// 辅助：快速采样（用于训练中预览）
function quickSample(n) {
  let x = tf.randomNormal([n, 2]);
  for (let t = T - 1; t >= 0; t--) {
    const next = tf.tidy(() => {
      const tsTensor = tf.fill([n], t, 'int32');
      const tEmb = sinusoidalEmbedding(tsTensor, EMB_DIM);
      const x1 = x.slice([0, 0], [-1, 1]).reshape([-1]).mul(25);
      const x2 = x.slice([0, 1], [-1, 1]).reshape([-1]).mul(25);
      const feat = tf.concat([tEmb, sinusoidalEmbedding(x1, EMB_DIM), sinusoidalEmbedding(x2, EMB_DIM)], 1);
      const pred = model.predict(feat);
      const s1 = schedule.sqrtInvAlphasCumprod[t];
      const s2 = schedule.sqrtInvAlphasCumprodMinusOne[t];
      const x0 = x.mul(s1).sub(pred.mul(s2));
      const mu = x0.mul(schedule.posteriorMeanCoef1[t]).add(x.mul(schedule.posteriorMeanCoef2[t]));
      if (t > 0) return mu.add(tf.randomNormal([n, 2]).mul(Math.sqrt(schedule.posteriorVariance[t])));
      return mu.clone();
    });
    x.dispose();
    x = next;
  }
  return x;
}

// 2) 训练
const totalSteps = 1500;
for (let step = 0; step < totalSteps; step++) {
  if (stopped.current) break;
  const pts = addJitter(sampler(128), 0.04);
  const { features, noise } = tf.tidy(() => {
    const x0 = tf.tensor2d(pts);
    const eps = tf.randomNormal([128, 2]);
    const ts = Array.from({ length: 128 }, () => Math.floor(Math.random() * T));
    const tsTensor = tf.tensor1d(ts, 'int32');
    const sqrtAB = tf.tensor2d(ts.map(t => [schedule.sqrtAlphasCumprod[t], schedule.sqrtAlphasCumprod[t]]));
    const sqrtOMab = tf.tensor2d(ts.map(t => [schedule.sqrtOneMinusAlphasCumprod[t], schedule.sqrtOneMinusAlphasCumprod[t]]));
    const xt = x0.mul(sqrtAB).add(eps.mul(sqrtOMab));
    const tEmb = sinusoidalEmbedding(tsTensor, EMB_DIM);
    const x1 = xt.slice([0, 0], [-1, 1]).reshape([-1]).mul(25);
    const x2 = xt.slice([0, 1], [-1, 1]).reshape([-1]).mul(25);
    return { features: tf.concat([tEmb, sinusoidalEmbedding(x1, EMB_DIM), sinusoidalEmbedding(x2, EMB_DIM)], 1), noise: eps };
  });
  const loss = await model.trainOnBatch(features, noise);
  features.dispose(); noise.dispose();
  if (step % 20 === 0 || step === totalSteps - 1) { onStep(step, loss); await tf.nextFrame(); }
  // 每 20% 采样预览
  const previewEvery = Math.floor(totalSteps / 5);
  if ((step > 0 && step % previewEvery === 0) || step === totalSteps - 1) {
    const pts = quickSample(160);
    await onSample(await pts.array());
    pts.dispose();
  }
}
// 最终采样
const finalPts = quickSample(200);
await onSample(await finalPts.array());
finalPts.dispose();
onDone();
`;

function PointCloudCanvas({ title, points, subtitle, width = 300, height = 300, color = '#4dabf7', glow = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let k = -2; k <= 2; k++) {
      const x = ((k - DIFFUSION_BOUNDS.xmin) / (DIFFUSION_BOUNDS.xmax - DIFFUSION_BOUNDS.xmin)) * width;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      const y = (1 - (k - DIFFUSION_BOUNDS.ymin) / (DIFFUSION_BOUNDS.ymax - DIFFUSION_BOUNDS.ymin)) * height;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }

    if (!points || points.length === 0) return;

    ctx.fillStyle = color;
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 6;
    }
    for (const [x, y] of points) {
      const cx = ((x - DIFFUSION_BOUNDS.xmin) / (DIFFUSION_BOUNDS.xmax - DIFFUSION_BOUNDS.xmin)) * width;
      const cy = (1 - (y - DIFFUSION_BOUNDS.ymin) / (DIFFUSION_BOUNDS.ymax - DIFFUSION_BOUNDS.ymin)) * height;
      if (cx < -5 || cx > width + 5 || cy < -5 || cy > height + 5) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }, [points, width, height, color, glow]);

  return (
    <div className="lab-canvas-wrap">
      <div className="lab-canvas-header">
        <div className="lab-canvas-title">{title}</div>
        {subtitle && <div className="lab-canvas-legend">{subtitle}</div>}
      </div>
      <canvas ref={canvasRef} className="lab-canvas" />
    </div>
  );
}

export default function DiffusionLab() {
  const [mode, setMode] = useState('sliders');
  const [shapeKey, setShapeKey] = useState('heart');
  const [hiddenUnits, setHiddenUnits] = useState(128);
  const [learningRate, setLearningRate] = useState(1e-3);
  const [timeSteps, setTimeSteps] = useState(50);
  const [trainingSteps, setTrainingSteps] = useState(1500);

  const [isTraining, setIsTraining] = useState(false);
  const [isSampling, setIsSampling] = useState(false);
  const [history, setHistory] = useState([]);
  const [samplePoints, setSamplePoints] = useState(null);
  const [sampleT, setSampleT] = useState(null);

  const [code, setCode] = useState(DEFAULT_CODE);
  const [codeError, setCodeError] = useState(null);
  const [codeFullscreen, setCodeFullscreen] = useState(false);

  const modelRef = useRef(null);
  const cancelRef = useRef(false);
  const scheduleRef = useRef(null);

  const targetPoints = useMemo(() => SHAPES[shapeKey].sampler(240), [shapeKey]);

  // Build model: matching tiny-diffusion architecture
  // Input: concat of [time_emb(128), input_emb_x(128), input_emb_y(128)] = 384
  // Hidden: residual blocks with GELU
  // Output: [2] predicted noise
  const buildModel = () => {
    // Using functional API for residual connections
    const input = tf.input({ shape: [MODEL_INPUT_DIM] });
    let h = tf.layers.dense({ units: hiddenUnits, activation: 'gelu' }).apply(input);
    // Residual blocks (like tiny-diffusion's Block: x + GELU(Linear(x)))
    for (let i = 0; i < 3; i++) {
      const residual = h;
      h = tf.layers.dense({ units: hiddenUnits, activation: 'gelu' }).apply(h);
      h = tf.layers.add().apply([h, residual]);
    }
    const output = tf.layers.dense({ units: 2 }).apply(h);
    const model = tf.model({ inputs: input, outputs: output });
    model.compile({ optimizer: tf.train.adam(learningRate), loss: 'meanSquaredError' });
    return model;
  };

  // Build input features: sinusoidal embeddings for t, x, y then concat
  // This runs inside tf.tidy or manually disposed
  const buildFeatures = (xt, tsTensor) => {
    // xt: [batch, 2], tsTensor: [batch] int32
    const tEmb = sinusoidalEmbedding(tsTensor, EMB_DIM);       // [batch, 128]
    const x1 = xt.slice([0, 0], [-1, 1]).reshape([-1]);         // [batch]
    const x2 = xt.slice([0, 1], [-1, 1]).reshape([-1]);         // [batch]
    // Scale inputs before embedding (scale=25 like tiny-diffusion)
    const x1Scaled = x1.mul(25);
    const x2Scaled = x2.mul(25);
    const x1Emb = sinusoidalEmbedding(x1Scaled, EMB_DIM);
    const x2Emb = sinusoidalEmbedding(x2Scaled, EMB_DIM);
    return tf.concat([tEmb, x1Emb, x2Emb], 1); // [batch, 384]
  };

  // Quick sample without animation (for mid-training preview)
  const quickSample = (model, schedule, nSample = 160) => {
    let x = tf.randomNormal([nSample, 2]);
    for (let t = timeSteps - 1; t >= 0; t--) {
      const next = tf.tidy(() => {
        const tsTensor = tf.fill([nSample], t, 'int32');
        const features = buildFeatures(x, tsTensor);
        const predNoise = model.predict(features);
        const s1 = schedule.sqrtInvAlphasCumprod[t];
        const s2 = schedule.sqrtInvAlphasCumprodMinusOne[t];
        const x0 = x.mul(s1).sub(predNoise.mul(s2));
        const c1 = schedule.posteriorMeanCoef1[t];
        const c2 = schedule.posteriorMeanCoef2[t];
        const mu = x0.mul(c1).add(x.mul(c2));
        if (t > 0) {
          const noise = tf.randomNormal([nSample, 2]);
          const sigma = Math.sqrt(schedule.posteriorVariance[t]);
          return mu.add(noise.mul(sigma));
        }
        return mu.clone();
      });
      x.dispose();
      x = next;
    }
    return x;
  };

  // ---- Sampling (reverse process with animation) ----
  const doSampling = async (model, schedule) => {
    if (!model) return;
    setIsSampling(true);
    const nSample = 220;

    let x = tf.randomNormal([nSample, 2]);

    const visualize = async (xTensor, t) => {
      const arr = await xTensor.array();
      setSamplePoints(arr);
      setSampleT(t);
      await tf.nextFrame();
    };

    await visualize(x, timeSteps - 1);

    for (let t = timeSteps - 1; t >= 0; t--) {
      if (cancelRef.current) break;

      const next = tf.tidy(() => {
        const tsTensor = tf.fill([nSample], t, 'int32');
        const features = buildFeatures(x, tsTensor);
        const predNoise = model.predict(features);

        // reconstruct_x0 = sqrt_inv_alphas_cumprod[t] * x_t - sqrt_inv_alphas_cumprod_minus_one[t] * noise
        const s1 = schedule.sqrtInvAlphasCumprod[t];
        const s2 = schedule.sqrtInvAlphasCumprodMinusOne[t];
        const x0 = x.mul(s1).sub(predNoise.mul(s2));

        // q_posterior: mu = coef1[t] * x0 + coef2[t] * x_t
        const c1 = schedule.posteriorMeanCoef1[t];
        const c2 = schedule.posteriorMeanCoef2[t];
        const mu = x0.mul(c1).add(x.mul(c2));

        if (t > 0) {
          const noise = tf.randomNormal([nSample, 2]);
          const sigma = Math.sqrt(schedule.posteriorVariance[t]);
          return mu.add(noise.mul(sigma));
        }
        return mu.clone();
      });
      x.dispose();
      x = next;

      if (t % 2 === 0 || t === 0) {
        await visualize(x, t);
      }
    }

    x.dispose();
    setIsSampling(false);
  };

  // ---- Training loop ----
  const train = async () => {
    if (isTraining) return;
    cancelRef.current = false;

    if (modelRef.current) {
      try { modelRef.current.dispose(); } catch {}
    }
    const model = buildModel();
    modelRef.current = model;
    const schedule = buildSchedule(timeSteps);
    scheduleRef.current = schedule;

    setIsTraining(true);
    setHistory([]);
    setSamplePoints(null);
    setSampleT(null);

    const sampler = SHAPES[shapeKey].sampler;

    try {
      const batchSize = 128;
      let emaLoss = null;
      const emaAlpha = 0.95;

      for (let step = 0; step < trainingSteps; step++) {
        if (cancelRef.current) break;

        // Fresh data each step
        const freshPts = addJitter(sampler(batchSize), 0.04);

        // Build noisy input + target noise using tf.tidy for intermediate tensors
        const { inputFeatures, noiseTarget } = tf.tidy(() => {
          const x0 = tf.tensor2d(freshPts);
          const noise = tf.randomNormal([batchSize, 2]);

          // Random timesteps
          const tsArr = Array.from({ length: batchSize }, () => Math.floor(Math.random() * timeSteps));
          const tsTensor = tf.tensor1d(tsArr, 'int32');

          // Forward diffusion: x_t = sqrt_alpha_bar[t] * x0 + sqrt(1-alpha_bar[t]) * noise
          const sqrtAB = tf.tensor2d(tsArr.map(t => [schedule.sqrtAlphasCumprod[t], schedule.sqrtAlphasCumprod[t]]));
          const sqrtOMab = tf.tensor2d(tsArr.map(t => [schedule.sqrtOneMinusAlphasCumprod[t], schedule.sqrtOneMinusAlphasCumprod[t]]));
          const xt = x0.mul(sqrtAB).add(noise.mul(sqrtOMab));

          // Build features
          const features = buildFeatures(xt, tsTensor);

          return { inputFeatures: features, noiseTarget: noise };
        });

        // Train one step using model.trainOnBatch
        const lossVal = await model.trainOnBatch(inputFeatures, noiseTarget);
        inputFeatures.dispose();
        noiseTarget.dispose();

        emaLoss = emaLoss === null ? lossVal : emaAlpha * emaLoss + (1 - emaAlpha) * lossVal;

        const logEvery = Math.max(1, Math.floor(trainingSteps / 80));
        if (step % logEvery === 0 || step === trainingSteps - 1) {
          setHistory(prev => [...prev, { epoch: step + 1, loss: emaLoss }]);
          await tf.nextFrame();
        }

        // Mid-training preview: quick sample every ~20% of training
        const previewEvery = Math.max(1, Math.floor(trainingSteps / 5));
        if ((step > 0 && step % previewEvery === 0) || step === trainingSteps - 1) {
          const previewPts = quickSample(model, schedule, 160);
          const arr = await previewPts.array();
          previewPts.dispose();
          setSamplePoints(arr);
          setSampleT(0);
          await tf.nextFrame();
        }
      }

      if (!cancelRef.current) {
        await doSampling(model, schedule);
      }
    } catch (err) {
      console.error('[DiffusionLab] train error:', err);
    } finally {
      setIsTraining(false);
    }
  };

  // ---- 代码模式：运行用户代码 ----
  const runCode = async () => {
    if (isTraining) return;
    cancelRef.current = false;
    setCodeError(null);
    if (modelRef.current) { try { modelRef.current.dispose(); } catch {} modelRef.current = null; }

    setIsTraining(true);
    setHistory([]);
    setSamplePoints(null);
    setSampleT(null);

    const onStep = (step, loss) => {
      setHistory(prev => [...prev, { epoch: step + 1, loss }]);
    };
    const onSample = async (points) => {
      setSamplePoints(points);
      setSampleT(0);
      await tf.nextFrame();
    };
    const onDone = () => {};
    const isStopped = () => cancelRef.current;

    try {
      const asyncFn = new Function(
        'tf', 'SHAPES', 'buildSchedule', 'sinusoidalEmbedding', 'EMB_DIM', 'addJitter',
        'onStep', 'onSample', 'onDone', 'isStopped',
        `return (async () => {\nconst stopped = { get current() { return isStopped(); } };\n${code}\n})();`
      );
      await asyncFn(tf, SHAPES, buildSchedule, sinusoidalEmbedding, EMB_DIM, addJitter,
        onStep, onSample, onDone, isStopped);
    } catch (err) {
      console.error('[DiffusionLab] code error:', err);
      setCodeError(err.message || '代码执行出错');
    } finally {
      setIsTraining(false);
    }
  };

  const resample = async () => {
    if (!modelRef.current || !scheduleRef.current || isTraining || isSampling) return;
    cancelRef.current = false;
    await doSampling(modelRef.current, scheduleRef.current);
  };

  const stop = () => { cancelRef.current = true; };

  const reset = () => {
    cancelRef.current = true;
    if (modelRef.current) {
      try { modelRef.current.dispose(); } catch {}
      modelRef.current = null;
    }
    scheduleRef.current = null;
    setHistory([]);
    setSamplePoints(null);
    setSampleT(null);
    setCodeError(null);
    if (mode === 'code') setCode(DEFAULT_CODE);
  };

  useEffect(() => () => {
    cancelRef.current = true;
    if (modelRef.current) {
      try { modelRef.current.dispose(); } catch {}
    }
  }, []);

  const finalLoss = history.length > 0 ? history[history.length - 1].loss : null;
  const progress = isTraining
    ? Math.min(100, Math.round((history.length / Math.max(1, Math.floor(trainingSteps / Math.max(1, Math.floor(trainingSteps / 80))))) * 100))
    : 0;

  const sampleSubtitle = sampleT !== null
    ? (sampleT === 0 ? '完成：已经从纯噪声"想"出了形状' : `反向去噪中 · t=${sampleT}`)
    : '点"开始训练"后这里会出现反向去噪动画';

  return (
    <div className="moons-lab">
      <div className="moons-lab-grid">
        <div className="lab-panel lab-panel-controls">
          {/* 模式切换 */}
          <div className="lab-mode-toggle">
            <button
              className={`lab-mode-btn ${mode === 'sliders' ? 'active' : ''}`}
              onClick={() => !isTraining && !isSampling && setMode('sliders')}
              disabled={isTraining || isSampling}
            >
              <SlidersHorizontal size={13} /> 超参数
            </button>
            <button
              className={`lab-mode-btn ${mode === 'code' ? 'active' : ''}`}
              onClick={() => !isTraining && !isSampling && setMode('code')}
              disabled={isTraining || isSampling}
            >
              <Code size={13} /> 代码
            </button>
          </div>

          {mode === 'sliders' ? (
            /* ---- 滑块模式 ---- */
            <>
              <div className="lab-field">
                <label>目标形状</label>
                <div className="lab-tabs">
                  {Object.entries(SHAPES).map(([key, shape]) => (
                    <button
                      key={key}
                      className={`lab-tab ${shapeKey === key ? 'active' : ''}`}
                      onClick={() => !isTraining && setShapeKey(key)}
                      disabled={isTraining}
                    >
                      {shape.icon} {shape.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lab-field">
                <label>
                  隐藏层宽度 <span className="lab-field-value">{hiddenUnits}</span>
                </label>
                <input
                  type="range"
                  min={16}
                  max={256}
                  step={16}
                  value={hiddenUnits}
                  onChange={(e) => setHiddenUnits(Number(e.target.value))}
                  disabled={isTraining}
                />
              </div>

              <div className="lab-field">
                <label>
                  学习率 <span className="lab-field-value">{learningRate.toFixed(4)}</span>
                </label>
                <input
                  type="range"
                  min={0.0002}
                  max={0.005}
                  step={0.0002}
                  value={learningRate}
                  onChange={(e) => setLearningRate(Number(e.target.value))}
                  disabled={isTraining}
                />
              </div>

              <div className="lab-field">
                <label>
                  扩散步数 T <span className="lab-field-value">{timeSteps}</span>
                </label>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={10}
                  value={timeSteps}
                  onChange={(e) => setTimeSteps(Number(e.target.value))}
                  disabled={isTraining}
                />
              </div>

              <div className="lab-field">
                <label>
                  训练步数 <span className="lab-field-value">{trainingSteps}</span>
                </label>
                <input
                  type="range"
                  min={200}
                  max={5000}
                  step={100}
                  value={trainingSteps}
                  onChange={(e) => setTrainingSteps(Number(e.target.value))}
                  disabled={isTraining}
                />
              </div>

              <div className="lab-action-row">
                {!isTraining && !isSampling ? (
                  <button className="lab-btn lab-btn-primary" onClick={train}>
                    <Play size={14} /> 开始训练
                  </button>
                ) : (
                  <button className="lab-btn lab-btn-danger" onClick={stop}>
                    <Square size={14} /> 停止
                  </button>
                )}
                <button
                  className="lab-btn lab-btn-ghost"
                  onClick={resample}
                  disabled={isTraining || isSampling || !modelRef.current}
                >
                  <Sparkles size={14} /> 再采一次
                </button>
                <button className="lab-btn lab-btn-ghost" onClick={reset} disabled={isTraining || isSampling}>
                  <RotateCcw size={14} /> 重置
                </button>
              </div>
            </>
          ) : (
            /* ---- 代码模式 ---- */
            <>
              <div className={`lab-code-editor-wrap ${codeFullscreen ? 'lab-code-fullscreen' : ''}`}>
                <div className="lab-code-editor-toolbar">
                  <button
                    className="lab-icon-btn"
                    onClick={() => setCodeFullscreen(f => !f)}
                    title={codeFullscreen ? '退出全屏' : '全屏编辑'}
                  >
                    {codeFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  </button>
                </div>
                <Editor
                  height={codeFullscreen ? "100%" : "calc(100vh - 420px)"}
                  language="javascript"
                  theme="vs-dark"
                  value={code}
                  onChange={(v) => setCode(v || '')}
                  options={{
                    minimap: { enabled: codeFullscreen },
                    fontSize: codeFullscreen ? 14 : 13,
                    lineNumbers: 'on',
                    scrollBeyondLastLine: false,
                    wordWrap: 'on',
                    tabSize: 2,
                    automaticLayout: true,
                    padding: { top: 10 },
                    readOnly: isTraining,
                  }}
                />
                {codeFullscreen && (
                  <div className="lab-code-fullscreen-actions">
                    {!isTraining ? (
                      <button className="lab-btn lab-btn-primary" onClick={runCode}>
                        <Play size={14} /> 运行代码
                      </button>
                    ) : (
                      <button className="lab-btn lab-btn-danger" onClick={stop}>
                        <Square size={14} /> 停止
                      </button>
                    )}
                    <button className="lab-btn lab-btn-ghost" onClick={reset} disabled={isTraining || isSampling}>
                      <RotateCcw size={14} /> 重置
                    </button>
                    <button className="lab-btn lab-btn-ghost" onClick={() => setCodeFullscreen(false)}>
                      <Minimize2 size={14} /> 退出全屏
                    </button>
                  </div>
                )}
              </div>

              {codeError && (
                <div className="lab-code-error">
                  <AlertTriangle size={13} />
                  <span>{codeError}</span>
                </div>
              )}

              {!codeFullscreen && (
                <div className="lab-action-row">
                  {!isTraining ? (
                    <button className="lab-btn lab-btn-primary" onClick={runCode}>
                      <Play size={14} /> 运行代码
                    </button>
                  ) : (
                    <button className="lab-btn lab-btn-danger" onClick={stop}>
                      <Square size={14} /> 停止
                    </button>
                  )}
                  <button className="lab-btn lab-btn-ghost" onClick={reset} disabled={isTraining}>
                    <RotateCcw size={14} /> 重置
                  </button>
                </div>
              )}
            </>
          )}

          <div className="lab-status-row">
            <div className="lab-status-pill">
              <span className="lab-status-label">状态</span>
              <span className="lab-status-value">
                {isTraining ? '训练中' : isSampling ? '采样中' : (modelRef.current || history.length > 0) ? '已训练' : '待训练'}
              </span>
            </div>
            {isTraining && (
              <div className="lab-status-pill">
                <span className="lab-status-label">进度</span>
                <span className="lab-status-value">{progress}%</span>
              </div>
            )}
            {finalLoss !== null && (
              <div className="lab-status-pill">
                <span className="lab-status-label">损失</span>
                <span className="lab-status-value">{finalLoss.toFixed(4)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="lab-panel lab-panel-viz">
          <div className="lab-diffusion-row">
            <PointCloudCanvas
              title="目标形状"
              subtitle="模型要学会把纯噪声还原成这个"
              points={targetPoints}
              width={240}
              height={240}
              color="#ff6b9d"
              glow
            />
            <PointCloudCanvas
              title="反向去噪"
              subtitle={sampleSubtitle}
              points={samplePoints}
              width={240}
              height={240}
              color="#4dabf7"
              glow
            />
          </div>
          <LossChart history={history} width={500} height={200} />
        </div>
      </div>

      <div className="lab-explain">
        <div className="lab-explain-header">
          <Info size={14} /> {mode === 'sliders' ? '你可以试试看' : '代码模式提示'}
        </div>
        {mode === 'sliders' ? (
          <ol>
            <li>
              <strong>盯着右下角看</strong>：开始训练后，前期右侧是一团乱噪声，训练曲线降下来之后，采样出来的点会一点点"聚"成你选的形状——这就是 Stable Diffusion 那一套的原理，只是它生成的是图像。
            </li>
            <li>
              <strong>点"再采一次"</strong>：模型不动，重新采一次。每次都是从不同的纯噪声出发，最后都能还原成同一个形状——说明网络学到的是"这个形状的分布"，不是死记硬背某一组点。
            </li>
            <li>
              <strong>把扩散步数 T 拉到 20</strong>：步数太少的话，每一步要去掉的噪声太大，网络学不好，最终采样会失败——这就是为什么大模型要几十到几百步。
            </li>
            <li>
              <strong>把隐藏层宽度降到 16</strong>：网络"看不懂"加进去的噪声，学半天 loss 降不下去，采样永远是一坨乱点——这就是"模型容量不够"的直观感受。
            </li>
          </ol>
        ) : (
          <ol>
            <li>
              <strong>试试改网络结构</strong>：把残差块从 3 个改成 1 个，看采样质量怎么变。
            </li>
            <li>
              <strong>换一个目标形状</strong>：把 <code>SHAPES['heart']</code> 改成 <code>SHAPES['spiral']</code> 或 <code>SHAPES['star']</code>。
            </li>
            <li>
              <strong>调 noise schedule</strong>：修改 <code>buildSchedule</code> 的 betaStart/betaEnd 参数。
            </li>
          </ol>
        )}
      </div>
    </div>
  );
}
