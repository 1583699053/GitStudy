import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, RotateCcw, Zap, Info, Image as ImageIcon, Code, SlidersHorizontal, AlertTriangle, Maximize2, Minimize2 } from 'lucide-react';
import * as tf from '@tensorflow/tfjs';
import LossChart from './LossChart';
import Editor from '@monaco-editor/react';

const IMG_SIZE = 12;

function drawCircle(grid) {
  const cx = IMG_SIZE / 2 + (Math.random() - 0.5) * 1.5;
  const cy = IMG_SIZE / 2 + (Math.random() - 0.5) * 1.5;
  const r = 3.6 + Math.random() * 0.6;
  for (let y = 0; y < IMG_SIZE; y++) {
    for (let x = 0; x < IMG_SIZE; x++) {
      const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
      if (Math.abs(d - r) < 0.9) grid[y * IMG_SIZE + x] = 1;
    }
  }
}

function drawSquare(grid) {
  const size = 5 + Math.random() * 1.5;
  const sx = (IMG_SIZE - size) / 2 + (Math.random() - 0.5) * 1.5;
  const sy = (IMG_SIZE - size) / 2 + (Math.random() - 0.5) * 1.5;
  for (let y = 0; y < IMG_SIZE; y++) {
    for (let x = 0; x < IMG_SIZE; x++) {
      const onBorderX = (Math.abs(x - sx) < 0.8 || Math.abs(x - (sx + size)) < 0.8) && x >= sx - 0.8 && x <= sx + size + 0.8;
      const onBorderY = (Math.abs(y - sy) < 0.8 || Math.abs(y - (sy + size)) < 0.8) && y >= sy - 0.8 && y <= sy + size + 0.8;
      const inX = x >= sx - 0.5 && x <= sx + size + 0.5;
      const inY = y >= sy - 0.5 && y <= sy + size + 0.5;
      if ((onBorderX && inY) || (onBorderY && inX)) grid[y * IMG_SIZE + x] = 1;
    }
  }
}

function drawTriangle(grid) {
  const cx = IMG_SIZE / 2 + (Math.random() - 0.5);
  const cy = IMG_SIZE / 2 + (Math.random() - 0.5);
  const size = 4 + Math.random();
  const pts = [
    [cx, cy - size],
    [cx - size * 0.9, cy + size * 0.7],
    [cx + size * 0.9, cy + size * 0.7],
  ];
  const drawLine = (x0, y0, x1, y1) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 3;
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(x0 + ((x1 - x0) * s) / steps);
      const y = Math.round(y0 + ((y1 - y0) * s) / steps);
      if (x >= 0 && x < IMG_SIZE && y >= 0 && y < IMG_SIZE) grid[y * IMG_SIZE + x] = 1;
    }
  };
  drawLine(pts[0][0], pts[0][1], pts[1][0], pts[1][1]);
  drawLine(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
  drawLine(pts[2][0], pts[2][1], pts[0][0], pts[0][1]);
}

const CLASSES = [
  { name: '圆', id: 0, draw: drawCircle, color: '#4dabf7' },
  { name: '方', id: 1, draw: drawSquare, color: '#69db7c' },
  { name: '三角', id: 2, draw: drawTriangle, color: '#ff6b9d' },
];

const DEFAULT_CODE = `// CNN 图像分类：认出圆/方/三角
// 可用变量：tf, dataset ({ xs, ys, labelNames }), IMG_SIZE, CLASSES
// 可用回调：onEpoch(epoch, loss, acc), onModel(model), onDone()
// stopped.current 为 true 时应停止训练

const model = tf.sequential();
model.add(tf.layers.conv2d({
  inputShape: [IMG_SIZE, IMG_SIZE, 1],
  filters: 6, kernelSize: 3, padding: 'same', activation: 'relu',
}));
model.add(tf.layers.maxPooling2d({ poolSize: 2 }));
model.add(tf.layers.conv2d({
  filters: 12, kernelSize: 3, padding: 'same', activation: 'relu',
}));
model.add(tf.layers.maxPooling2d({ poolSize: 2 }));
model.add(tf.layers.flatten());
model.add(tf.layers.dense({ units: 16, activation: 'relu' }));
model.add(tf.layers.dense({ units: 3, activation: 'softmax' }));

model.compile({
  optimizer: tf.train.adam(0.02),
  loss: 'categoricalCrossentropy',
  metrics: ['accuracy'],
});

const flatX = new Float32Array(dataset.xs.length * IMG_SIZE * IMG_SIZE);
for (let i = 0; i < dataset.xs.length; i++) {
  flatX.set(dataset.xs[i], i * IMG_SIZE * IMG_SIZE);
}
const xs = tf.tensor4d(flatX, [dataset.xs.length, IMG_SIZE, IMG_SIZE, 1]);
const ys = tf.tensor2d(dataset.ys);

await model.fit(xs, ys, {
  epochs: 20, batchSize: 16, shuffle: true, validationSplit: 0.2,
  callbacks: {
    onEpochEnd: async (ep, logs) => {
      if (stopped.current) { model.stopTraining = true; return; }
      onEpoch(ep + 1, logs.loss, logs.acc ?? logs.accuracy);
      // 每个 epoch 更新可视化
      await onModel(model);
      await tf.nextFrame();
    },
  },
});

xs.dispose(); ys.dispose();
await onModel(model);
onDone();
`;

function generateDataset(nPerClass, noiseLevel) {
  const xs = [];
  const ys = [];
  const labelNames = [];
  for (const cls of CLASSES) {
    for (let i = 0; i < nPerClass; i++) {
      const grid = new Float32Array(IMG_SIZE * IMG_SIZE);
      cls.draw(grid);
      for (let k = 0; k < grid.length; k++) {
        if (Math.random() < noiseLevel) grid[k] = Math.max(grid[k], Math.random());
      }
      xs.push(grid);
      const oneHot = [0, 0, 0];
      oneHot[cls.id] = 1;
      ys.push(oneHot);
      labelNames.push(cls.name);
    }
  }
  return { xs, ys, labelNames };
}

function SampleGrid({ samples, predictions, title }) {
  const canvasRef = useRef(null);
  const cols = 6;
  const rows = Math.ceil(samples.length / cols);
  const cell = 42;
  const gap = 6;
  const width = cols * cell + (cols - 1) * gap + 20;
  const height = rows * cell + (rows - 1) * gap + 20;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, width, height);

    const px = cell / IMG_SIZE;

    samples.forEach((sample, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ox = 10 + col * (cell + gap);
      const oy = 10 + row * (cell + gap);

      ctx.fillStyle = '#10162a';
      ctx.fillRect(ox, oy, cell, cell);

      for (let y = 0; y < IMG_SIZE; y++) {
        for (let x = 0; x < IMG_SIZE; x++) {
          const v = sample.grid[y * IMG_SIZE + x];
          if (v > 0.05) {
            ctx.fillStyle = `rgba(231,236,255,${Math.min(1, v)})`;
            ctx.fillRect(ox + x * px, oy + y * px, px + 0.5, px + 0.5);
          }
        }
      }

      const trueClass = CLASSES[sample.label];
      ctx.strokeStyle = trueClass.color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox + 0.5, oy + 0.5, cell - 1, cell - 1);

      if (predictions && predictions[idx] !== undefined) {
        const pred = predictions[idx];
        const correct = pred === sample.label;
        ctx.fillStyle = correct ? '#10b981' : '#ef4444';
        ctx.beginPath();
        ctx.arc(ox + cell - 5, oy + 5, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }, [samples, predictions, width, height, cell]);

  return (
    <div className="lab-canvas-wrap">
      <div className="lab-canvas-header">
        <div className="lab-canvas-title">{title}</div>
        <div className="lab-canvas-legend">
          {CLASSES.map(c => (
            <span key={c.id} className="lab-chart-legend-item" style={{ marginRight: 8 }}>
              <span className="lab-chart-dot" style={{ background: c.color }} />
              {c.name}
            </span>
          ))}
        </div>
      </div>
      <canvas ref={canvasRef} className="lab-canvas" />
    </div>
  );
}

function FeatureMaps({ maps, numFilters = 6 }) {
  const canvasRef = useRef(null);
  const hasMaps = !!(maps && maps.length > 0);
  const mapCount = hasMaps ? maps.length : Math.max(1, numFilters);
  const cols = Math.min(4, Math.max(1, mapCount));
  const rows = Math.max(1, Math.ceil(mapCount / cols));
  const mapSize = maps?.[0]?.size || IMG_SIZE;
  const cell = Math.min(72, Math.floor(220 / cols));
  const gap = 8;
  const width = Math.max(240, cols * cell + (cols - 1) * gap + 20);
  const height = rows * cell + (rows - 1) * gap + 20;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, width, height);

    if (!hasMaps) {
      for (let idx = 0; idx < mapCount; idx++) {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const ox = 10 + col * (cell + gap);
        const oy = 10 + row * (cell + gap);
        ctx.fillStyle = 'rgba(124,58,237,0.06)';
        ctx.fillRect(ox, oy, cell, cell);
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(ox + 0.5, oy + 0.5, cell - 1, cell - 1);
        ctx.fillStyle = 'rgba(231,236,255,0.35)';
        ctx.font = '10px ui-sans-serif, system-ui';
        ctx.textAlign = 'left';
        ctx.fillText(`#${idx + 1}`, ox + 4, oy + 12);
      }
      ctx.fillStyle = 'rgba(231,236,255,0.6)';
      ctx.font = '12px ui-sans-serif, system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('训练后这里会显示每个卷积核学到的特征', width / 2, height - 6);
      return;
    }

    const px = cell / mapSize;

    maps.forEach((m, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ox = 10 + col * (cell + gap);
      const oy = 10 + row * (cell + gap);

      ctx.fillStyle = '#10162a';
      ctx.fillRect(ox, oy, cell, cell);

      let mn = Infinity;
      let mx = -Infinity;
      for (const v of m.data) {
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
      const range = Math.max(1e-6, mx - mn);

      for (let y = 0; y < mapSize; y++) {
        for (let x = 0; x < mapSize; x++) {
          const v = (m.data[y * mapSize + x] - mn) / range;
          const r = Math.round(16 + v * 125);
          const g = Math.round(24 + v * 200);
          const b = Math.round(60 + v * 190);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(ox + x * px, oy + y * px, px + 0.5, px + 0.5);
        }
      }

      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.strokeRect(ox + 0.5, oy + 0.5, cell - 1, cell - 1);

      ctx.fillStyle = 'rgba(231,236,255,0.8)';
      ctx.font = '10px ui-sans-serif, system-ui';
      ctx.textAlign = 'left';
      ctx.fillText(`#${idx + 1}`, ox + 2, oy + 11);
    });
  }, [maps, hasMaps, mapCount, width, height, cell, mapSize, cols]);

  return (
    <div className="lab-canvas-wrap">
      <div className="lab-canvas-header">
        <div className="lab-canvas-title">第 1 层卷积的感受野</div>
        <div className="lab-canvas-legend">
          {hasMaps ? '每格一个卷积核在"关注什么"' : '训练后生效'}
        </div>
      </div>
      <canvas ref={canvasRef} className="lab-canvas" />
    </div>
  );
}

export default function TinyCnnLab() {
  const [mode, setMode] = useState('sliders');
  const [numFilters, setNumFilters] = useState(6);
  const [kernelSize, setKernelSize] = useState(3);
  const [learningRate, setLearningRate] = useState(0.02);
  const [epochs, setEpochs] = useState(20);
  const [dataNoise, setDataNoise] = useState(0.04);
  const [samplesPerClass, setSamplesPerClass] = useState(30);

  const [isTraining, setIsTraining] = useState(false);
  const [history, setHistory] = useState([]);
  const [predictions, setPredictions] = useState(null);
  const [featureMaps, setFeatureMaps] = useState(null);
  const [currentEpoch, setCurrentEpoch] = useState(0);

  const [code, setCode] = useState(DEFAULT_CODE);
  const [codeError, setCodeError] = useState(null);
  const [codeFullscreen, setCodeFullscreen] = useState(false);

  const modelRef = useRef(null);
  const cancelRef = useRef(false);

  const dataset = useMemo(
    () => generateDataset(samplesPerClass, dataNoise),
    [samplesPerClass, dataNoise]
  );

  const displaySamples = useMemo(() => {
    const picks = [];
    const seenPerClass = [0, 0, 0];
    for (let i = 0; i < dataset.xs.length && picks.length < 12; i++) {
      const labelIdx = dataset.ys[i].indexOf(1);
      if (seenPerClass[labelIdx] < 4) {
        picks.push({ grid: dataset.xs[i], label: labelIdx, originalIdx: i });
        seenPerClass[labelIdx]++;
      }
    }
    return picks;
  }, [dataset]);

  useEffect(() => {
    tf.ready();
  }, []);

  useEffect(() => () => {
    cancelRef.current = true;
    if (modelRef.current) {
      try { modelRef.current.dispose(); } catch {}
      modelRef.current = null;
    }
  }, []);

  const buildModel = () => {
    const model = tf.sequential();
    model.add(tf.layers.conv2d({
      inputShape: [IMG_SIZE, IMG_SIZE, 1],
      filters: numFilters,
      kernelSize,
      activation: 'relu',
      kernelInitializer: 'heNormal',
      padding: 'same',
    }));
    model.add(tf.layers.maxPooling2d({ poolSize: 2 }));
    model.add(tf.layers.conv2d({
      filters: numFilters * 2,
      kernelSize,
      activation: 'relu',
      padding: 'same',
    }));
    model.add(tf.layers.maxPooling2d({ poolSize: 2 }));
    model.add(tf.layers.flatten());
    model.add(tf.layers.dense({ units: 16, activation: 'relu' }));
    model.add(tf.layers.dense({ units: CLASSES.length, activation: 'softmax' }));
    model.compile({
      optimizer: tf.train.adam(learningRate),
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy'],
    });
    return model;
  };

  const extractFeatureMaps = async (model, sampleGrid) => {
    const firstConv = model.layers[0];
    const arr = tf.tidy(() => {
      const input = tf.tensor4d(sampleGrid, [1, IMG_SIZE, IMG_SIZE, 1]);
      const feat = firstConv.apply(input);
      return feat;
    });
    const data = await arr.array();
    arr.dispose();
    const size = data[0].length;
    const fmCount = data[0][0][0].length;
    const maps = [];
    for (let f = 0; f < Math.min(fmCount, 8); f++) {
      const flat = new Float32Array(size * size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          flat[y * size + x] = data[0][y][x][f];
        }
      }
      maps.push({ size, data: flat });
    }
    return maps;
  };

  const predictAll = async (model) => {
    const pxPerSample = IMG_SIZE * IMG_SIZE;
    const flat = new Float32Array(displaySamples.length * pxPerSample);
    for (let i = 0; i < displaySamples.length; i++) {
      flat.set(displaySamples[i].grid, i * pxPerSample);
    }
    const pred = tf.tidy(() => {
      const input = tf.tensor4d(flat, [displaySamples.length, IMG_SIZE, IMG_SIZE, 1]);
      return model.predict(input).argMax(1);
    });
    const labels = await pred.array();
    pred.dispose();
    return labels;
  };

  const train = async () => {
    if (isTraining) return;
    cancelRef.current = false;

    if (modelRef.current) {
      try { modelRef.current.dispose(); } catch {}
    }
    const model = buildModel();
    modelRef.current = model;

    setIsTraining(true);
    setHistory([]);
    setCurrentEpoch(0);
    setPredictions(null);

    const flatX = new Float32Array(dataset.xs.length * IMG_SIZE * IMG_SIZE);
    for (let i = 0; i < dataset.xs.length; i++) {
      flatX.set(dataset.xs[i], i * IMG_SIZE * IMG_SIZE);
    }
    const xTensor = tf.tensor4d(flatX, [dataset.xs.length, IMG_SIZE, IMG_SIZE, 1]);
    const yTensor = tf.tensor2d(dataset.ys);

    try {
      await model.fit(xTensor, yTensor, {
        epochs,
        batchSize: 16,
        shuffle: true,
        validationSplit: 0.2,
        callbacks: {
          onEpochEnd: async (ep, logs) => {
            if (cancelRef.current) {
              model.stopTraining = true;
              return;
            }
            const epNum = ep + 1;
            setCurrentEpoch(epNum);
            setHistory(prev => [...prev, {
              epoch: epNum,
              loss: logs.loss,
              acc: typeof logs.acc === 'number' ? logs.acc : logs.accuracy,
            }]);

            if (epNum <= 4 || epNum % 2 === 0 || epNum === epochs) {
              const preds = await predictAll(model);
              if (!cancelRef.current) setPredictions(preds);
              if (displaySamples[0]) {
                const maps = await extractFeatureMaps(model, displaySamples[0].grid);
                if (!cancelRef.current) setFeatureMaps(maps);
              }
            }
            await tf.nextFrame();
          },
        },
      });
      if (!cancelRef.current) {
        const preds = await predictAll(model);
        setPredictions(preds);
      }
    } catch (err) {
      console.error('[TinyCnnLab] train error:', err);
    } finally {
      xTensor.dispose();
      yTensor.dispose();
      setIsTraining(false);
    }
  };

  const stopTraining = () => { cancelRef.current = true; };

  // ---- 代码模式：运行用户代码 ----
  const runCode = async () => {
    if (isTraining) return;
    cancelRef.current = false;
    setCodeError(null);
    if (modelRef.current) { try { modelRef.current.dispose(); } catch {} modelRef.current = null; }

    setIsTraining(true);
    setHistory([]);
    setCurrentEpoch(0);
    setPredictions(null);

    const onEpoch = (epoch, loss, acc) => {
      setCurrentEpoch(epoch);
      setHistory(prev => [...prev, { epoch, loss, acc }]);
    };
    const onModel = async (model) => {
      // 用户代码训练完后调用，传入训练好的模型
      modelRef.current = model;
      try {
        const preds = await predictAll(model);
        setPredictions(preds);
        if (displaySamples[0]) {
          const maps = await extractFeatureMaps(model, displaySamples[0].grid);
          setFeatureMaps(maps);
        }
      } catch {}
    };
    const onDone = () => {};
    const isStopped = () => cancelRef.current;

    try {
      const asyncFn = new Function(
        'tf', 'dataset', 'IMG_SIZE', 'CLASSES', 'onEpoch', 'onModel', 'onDone', 'isStopped',
        `return (async () => {\nconst stopped = { get current() { return isStopped(); } };\n${code}\n})();`
      );
      await asyncFn(tf, dataset, IMG_SIZE, CLASSES, onEpoch, onModel, onDone, isStopped);
    } catch (err) {
      console.error('[TinyCnnLab] code error:', err);
      setCodeError(err.message || '代码执行出错');
    } finally {
      setIsTraining(false);
    }
  };

  const reset = () => {
    cancelRef.current = true;
    if (modelRef.current) {
      try { modelRef.current.dispose(); } catch {}
      modelRef.current = null;
    }
    setHistory([]);
    setPredictions(null);
    setFeatureMaps(null);
    setCurrentEpoch(0);
    setCodeError(null);
    if (mode === 'code') setCode(DEFAULT_CODE);
  };

  const finalAcc = history.length > 0 ? history[history.length - 1].acc : null;
  const finalLoss = history.length > 0 ? history[history.length - 1].loss : null;

  return (
    <div className="moons-lab">
      <div className="moons-lab-grid">
        <div className="lab-panel lab-panel-controls">
          {/* 模式切换 */}
          <div className="lab-mode-toggle">
            <button
              className={`lab-mode-btn ${mode === 'sliders' ? 'active' : ''}`}
              onClick={() => !isTraining && setMode('sliders')}
              disabled={isTraining}
            >
              <SlidersHorizontal size={13} /> 超参数
            </button>
            <button
              className={`lab-mode-btn ${mode === 'code' ? 'active' : ''}`}
              onClick={() => !isTraining && setMode('code')}
              disabled={isTraining}
            >
              <Code size={13} /> 代码
            </button>
          </div>

          {mode === 'sliders' ? (
            /* ---- 滑块模式 ---- */
            <>
              <div className="lab-field">
                <label>
                  第一层卷积核数量 <span className="lab-field-value">{numFilters}</span>
                </label>
                <input
                  type="range"
                  min={2}
                  max={16}
                  step={1}
                  value={numFilters}
                  onChange={(e) => setNumFilters(Number(e.target.value))}
                  disabled={isTraining}
                />
              </div>

              <div className="lab-field">
                <label>
                  卷积核大小 <span className="lab-field-value">{kernelSize}×{kernelSize}</span>
                </label>
                <div className="lab-tabs">
                  {[3, 5, 7].map(k => (
                    <button
                      key={k}
                      className={`lab-tab ${kernelSize === k ? 'active' : ''}`}
                      onClick={() => !isTraining && setKernelSize(k)}
                      disabled={isTraining}
                    >
                      {k}×{k}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lab-field">
                <label>
                  学习率 <span className="lab-field-value">{learningRate.toFixed(3)}</span>
                </label>
                <input
                  type="range"
                  min={0.001}
                  max={0.1}
                  step={0.001}
                  value={learningRate}
                  onChange={(e) => setLearningRate(Number(e.target.value))}
                  disabled={isTraining}
                />
              </div>

              <div className="lab-field">
                <label>
                  训练轮数 <span className="lab-field-value">{epochs}</span>
                </label>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={1}
                  value={epochs}
                  onChange={(e) => setEpochs(Number(e.target.value))}
                  disabled={isTraining}
                />
              </div>

              <div className="lab-field">
                <label>
                  每类训练样本 <span className="lab-field-value">{samplesPerClass}</span>
                </label>
                <input
                  type="range"
                  min={10}
                  max={80}
                  step={5}
                  value={samplesPerClass}
                  onChange={(e) => setSamplesPerClass(Number(e.target.value))}
                  disabled={isTraining}
                />
              </div>

              <div className="lab-field">
                <label>
                  图像噪声 <span className="lab-field-value">{dataNoise.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={0.2}
                  step={0.01}
                  value={dataNoise}
                  onChange={(e) => setDataNoise(Number(e.target.value))}
                  disabled={isTraining}
                />
              </div>

              <div className="lab-action-row">
                {!isTraining ? (
                  <button className="lab-btn lab-btn-primary" onClick={train}>
                    <Play size={14} /> 开始训练
                  </button>
                ) : (
                  <button className="lab-btn lab-btn-danger" onClick={stopTraining}>
                    <Square size={14} /> 停止
                  </button>
                )}
                <button className="lab-btn lab-btn-ghost" onClick={reset} disabled={isTraining}>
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
                      <button className="lab-btn lab-btn-danger" onClick={stopTraining}>
                        <Square size={14} /> 停止
                      </button>
                    )}
                    <button className="lab-btn lab-btn-ghost" onClick={reset} disabled={isTraining}>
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
                    <button className="lab-btn lab-btn-danger" onClick={stopTraining}>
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
              <span className="lab-status-label">训练进度</span>
              <span className="lab-status-value">{currentEpoch}{mode === 'sliders' ? `/${epochs}` : ''}</span>
            </div>
            {finalLoss !== null && (
              <div className="lab-status-pill">
                <span className="lab-status-label">损失</span>
                <span className="lab-status-value">{finalLoss.toFixed(4)}</span>
              </div>
            )}
            {finalAcc !== null && finalAcc !== undefined && (
              <div className="lab-status-pill">
                <span className="lab-status-label">准确率</span>
                <span className="lab-status-value">{(finalAcc * 100).toFixed(1)}%</span>
              </div>
            )}
          </div>
        </div>

        <div className="lab-panel lab-panel-viz">
          <div className="lab-cnn-row">
            <SampleGrid
              samples={displaySamples}
              predictions={predictions}
              title={predictions ? '测试预测（绿点=对 / 红点=错）' : '训练样本'}
            />
            <FeatureMaps maps={featureMaps} numFilters={numFilters} />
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
              <strong>训练完盯着"感受野"看</strong>：每一格是一个卷积核"被谁激活"。
              你会看到有的核对圆形亮、有的对直角亮、有的对斜边亮——这就是 CNN 学到的"特征检测器"。
            </li>
            <li>
              <strong>把卷积核数量降到 2</strong>：模型能学到的特征种类太少，准确率直接掉下来——
              这就是"通道数 / filters"决定的容量。
            </li>
            <li>
              <strong>把卷积核大小调到 7×7</strong>：每个核"看得更广"，但参数量变大，
              小数据集很容易过拟合——真实项目里 3×3 配深层网络才是主流。
            </li>
            <li>
              <strong>把噪声拉到 0.2</strong>：模型被迫"忽略无意义的点"，有时反而学得更鲁棒，
              这就是数据增强里加噪的直觉来源。
            </li>
          </ol>
        ) : (
          <ol>
            <li>
              <strong>加 Dropout</strong>：在全连接层前加 <code>model.add(tf.layers.dropout({'{'} rate: 0.3 {'}'}))</code>。
            </li>
            <li>
              <strong>试试去掉 MaxPooling</strong>：直接用 stride=2 的卷积代替池化。
            </li>
            <li>
              <strong>改成更深的网络</strong>：加第三层卷积，看准确率有没有提升。
            </li>
          </ol>
        )}
      </div>
    </div>
  );
}
