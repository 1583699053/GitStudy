import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, RotateCcw, Zap, Info, Type, Code, SlidersHorizontal, AlertTriangle, Maximize2, Minimize2 } from 'lucide-react';
import * as tf from '@tensorflow/tfjs';
import LossChart from './LossChart';
import Editor from '@monaco-editor/react';

const PRESET_SENTENCES = [
  ['the', 'cat', 'sat', 'on', 'the', 'mat', 'quietly'],
  ['I', 'love', 'learning', 'how', 'transformer', 'really', 'works'],
  ['AI', 'reads', 'code', 'and', 'explains', 'it', 'clearly'],
  ['deep', 'models', 'pay', 'attention', 'to', 'key', 'words'],
];

const VOCAB = Array.from(new Set(PRESET_SENTENCES.flat())).sort();
const VOCAB_INDEX = new Map(VOCAB.map((w, i) => [w, i]));
const EMBED_DIM = 16;
const NUM_HEADS = 2;
const HEAD_DIM = EMBED_DIM / NUM_HEADS;

function heatColor(value) {
  const v = Math.max(0, Math.min(1, value));
  const r = Math.round(18 + v * 225);
  const g = Math.round(24 + v * 120);
  const b = Math.round(80 + v * 120);
  const a = 0.25 + v * 0.75;
  return `rgba(${r},${g},${b},${a})`;
}

function AttentionHeatmap({ tokens, matrix, title, headLabel }) {
  const canvasRef = useRef(null);
  const hasMatrix = !!(matrix && matrix.length > 0);
  const tokenCount = tokens?.length || 7;
  const rows = hasMatrix ? matrix.length : tokenCount;
  const cols = hasMatrix ? matrix[0].length : tokenCount;
  const cellSize = 34;
  const labelWidth = 53;
  const labelHeight = 38;
  const width = labelWidth + cols * cellSize + 10;
  const height = labelHeight + rows * cellSize + 14;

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

    if (!hasMatrix) {
      // 空状态：网格居中绘制
      const gridW = cols * cellSize;
      const gridH = rows * cellSize;
      const gx = (width - gridW) / 2;
      const gy = (height - gridH) / 2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = gx + c * cellSize;
          const y = gy + r * cellSize;
          ctx.fillStyle = 'rgba(124, 58, 237, 0.05)';
          ctx.fillRect(x, y, cellSize, cellSize);
          ctx.strokeStyle = 'rgba(255,255,255,0.04)';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(x, y, cellSize, cellSize);
        }
      }
      ctx.fillStyle = 'rgba(231,236,255,0.55)';
      ctx.font = '13px ui-sans-serif, system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('点"开始训练"之后，这里会出现注意力权重热力图', width / 2, height / 2);
      ctx.font = '11px ui-sans-serif, system-ui';
      ctx.fillStyle = 'rgba(231,236,255,0.38)';
      ctx.fillText('越亮 = 这一行的词越"看"这一列的词', width / 2, height / 2 + 20);
      return;
    }

    ctx.fillStyle = 'rgba(231,236,255,0.85)';
    ctx.font = '11px ui-sans-serif, system-ui';
    ctx.textAlign = 'center';
    ctx.save();
    for (let c = 0; c < cols; c++) {
      const x = labelWidth + c * cellSize + cellSize / 2;
      ctx.save();
      ctx.translate(x, labelHeight - 6);
      ctx.rotate(-Math.PI / 4);
      ctx.fillText(tokens[c] || '', 0, 0);
      ctx.restore();
    }
    ctx.restore();

    ctx.textAlign = 'right';
    for (let r = 0; r < rows; r++) {
      const y = labelHeight + r * cellSize + cellSize / 2 + 4;
      ctx.fillText(tokens[r] || '', labelWidth - 8, y);
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = matrix[r][c];
        const x = labelWidth + c * cellSize;
        const y = labelHeight + r * cellSize;
        ctx.fillStyle = heatColor(v);
        ctx.fillRect(x, y, cellSize, cellSize);
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 0.5;
        ctx.strokeRect(x, y, cellSize, cellSize);

        if (v > 0.15) {
          ctx.fillStyle = v > 0.45 ? '#fff' : 'rgba(231,236,255,0.85)';
          ctx.font = '9px ui-sans-serif, system-ui';
          ctx.textAlign = 'center';
          ctx.fillText(v.toFixed(2), x + cellSize / 2, y + cellSize / 2 + 3);
        }
      }
    }

    ctx.strokeStyle = 'rgba(124,58,237,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(labelWidth - 0.5, labelHeight - 0.5, cols * cellSize + 1, rows * cellSize + 1);
  }, [matrix, hasMatrix, rows, cols, tokens, width, height]);

  return (
    <div className="lab-canvas-wrap">
      <div className="lab-canvas-header">
        <div className="lab-canvas-title">{title}</div>
        {headLabel && <div className="lab-canvas-legend">{headLabel}</div>}
      </div>
      <canvas ref={canvasRef} className="lab-canvas" />
    </div>
  );
}

function generateReversalDataset(nSentences = 64, maxLen = 7) {
  const xs = [];
  const ys = [];
  for (let i = 0; i < nSentences; i++) {
    const base = PRESET_SENTENCES[i % PRESET_SENTENCES.length];
    const len = Math.min(maxLen, base.length);
    const seq = base.slice(0, len);
    const rev = seq.slice().reverse();
    xs.push(seq.map(t => VOCAB_INDEX.get(t) ?? 0));
    ys.push(rev.map(t => VOCAB_INDEX.get(t) ?? 0));
  }
  return { xs, ys, maxLen };
}

function computeAttentionOnSentence(embedding, wqWeight, wkWeight, sentenceIds, headIdx) {
  return tf.tidy(() => {
    const ids = tf.tensor1d(sentenceIds, 'int32');
    const emb = embedding.apply(ids);
    const q = tf.matMul(emb, wqWeight);
    const k = tf.matMul(emb, wkWeight);
    const qHead = q.slice([0, headIdx * HEAD_DIM], [-1, HEAD_DIM]);
    const kHead = k.slice([0, headIdx * HEAD_DIM], [-1, HEAD_DIM]);
    const scores = tf.matMul(qHead, kHead, false, true).div(Math.sqrt(HEAD_DIM));
    return tf.softmax(scores, -1);
  });
}

const DEFAULT_CODE = `// Self-Attention：让模型学会把句子倒过来
// 可用变量：tf, VOCAB, VOCAB_INDEX, EMBED_DIM, NUM_HEADS, HEAD_DIM, dataset
// 可用回调：onEpoch(epoch, loss, acc), onAttention(matrix), onPredict(tokens), onDone()
// stopped.current 为 true 时应停止训练

// 初始化参数
const embedding = tf.layers.embedding({
  inputDim: VOCAB.length, outputDim: EMBED_DIM,
  embeddingsInitializer: 'glorotUniform',
});
embedding.build([null]);
const wq = tf.variable(tf.randomNormal([EMBED_DIM, EMBED_DIM], 0, 0.1));
const wk = tf.variable(tf.randomNormal([EMBED_DIM, EMBED_DIM], 0, 0.1));
const wv = tf.variable(tf.randomNormal([EMBED_DIM, EMBED_DIM], 0, 0.1));
const outProj = tf.variable(tf.randomNormal([EMBED_DIM, VOCAB.length], 0, 0.1));

const optimizer = tf.train.adam(0.03);
const maxLen = 7;

// 准备数据
const padded = dataset.xs.map(seq => {
  const row = seq.slice(0, maxLen);
  while (row.length < maxLen) row.push(0);
  return row;
});
const paddedY = dataset.ys.map(seq => {
  const row = seq.slice(0, maxLen);
  while (row.length < maxLen) row.push(0);
  return row;
});
const xTensor = tf.tensor2d(padded, [padded.length, maxLen], 'int32');
const yTensor = tf.tensor2d(paddedY, [paddedY.length, maxLen], 'int32');

for (let ep = 0; ep < 120; ep++) {
  if (stopped.current) break;
  const lossVal = tf.tidy(() => {
    const varList = [wq, wk, wv, outProj, ...embedding.weights.map(w => w.val)];
    return optimizer.minimize(() => {
      const emb = embedding.apply(xTensor);
      const [B, S] = [emb.shape[0], emb.shape[1]];
      const q = tf.matMul(emb.reshape([-1, EMBED_DIM]), wq).reshape([B, S, EMBED_DIM]);
      const k = tf.matMul(emb.reshape([-1, EMBED_DIM]), wk).reshape([B, S, EMBED_DIM]);
      const v = tf.matMul(emb.reshape([-1, EMBED_DIM]), wv).reshape([B, S, EMBED_DIM]);
      const qh = q.reshape([B, S, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
      const kh = k.reshape([B, S, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
      const vh = v.reshape([B, S, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
      const scores = tf.matMul(qh, kh, false, true).div(Math.sqrt(HEAD_DIM));
      const attn = tf.softmax(scores, -1);
      const ctx = tf.matMul(attn, vh);
      const merged = ctx.transpose([0, 2, 1, 3]).reshape([B, S, EMBED_DIM]);
      const logits = tf.matMul(merged.reshape([-1, EMBED_DIM]), outProj).reshape([B, S, VOCAB.length]);
      const oneHot = tf.oneHot(yTensor, VOCAB.length);
      return tf.logSoftmax(logits, -1).mul(oneHot).sum(-1).mean().mul(-1);
    }, true, varList);
  });
  const loss = (await lossVal.data())[0];
  lossVal.dispose();
  if (ep % 2 === 0 || ep === 119) {
    const logits2 = tf.tidy(() => {
      const emb = embedding.apply(xTensor);
      const [B, S] = [emb.shape[0], emb.shape[1]];
      const q = tf.matMul(emb.reshape([-1, EMBED_DIM]), wq).reshape([B, S, EMBED_DIM]);
      const k = tf.matMul(emb.reshape([-1, EMBED_DIM]), wk).reshape([B, S, EMBED_DIM]);
      const v = tf.matMul(emb.reshape([-1, EMBED_DIM]), wv).reshape([B, S, EMBED_DIM]);
      const qh = q.reshape([B, S, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
      const kh = k.reshape([B, S, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
      const vh = v.reshape([B, S, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
      const scores = tf.matMul(qh, kh, false, true).div(Math.sqrt(HEAD_DIM));
      const attn = tf.softmax(scores, -1);
      const ctx = tf.matMul(attn, vh);
      const merged = ctx.transpose([0, 2, 1, 3]).reshape([B, S, EMBED_DIM]);
      return tf.matMul(merged.reshape([-1, EMBED_DIM]), outProj).reshape([B, S, VOCAB.length]);
    });
    const acc = (await logits2.argMax(-1).equal(yTensor).mean().data())[0];
    logits2.dispose();
    onEpoch(ep + 1, loss, acc);
    await tf.nextFrame();
  }
  // 每 10 轮更新注意力矩阵
  if (ep % 10 === 0 || ep === 119) {
    const testIds = [0, 1, 2, 3, 4, 5, 6].map(i => dataset.xs[0]?.[i] ?? 0);
    const attnMat = tf.tidy(() => {
      const ids = tf.tensor1d(testIds, 'int32');
      const emb = embedding.apply(ids);
      const q = tf.matMul(emb, wq);
      const k = tf.matMul(emb, wk);
      const qHead = q.slice([0, 0], [-1, HEAD_DIM]);
      const kHead = k.slice([0, 0], [-1, HEAD_DIM]);
      const scores = tf.matMul(qHead, kHead, false, true).div(Math.sqrt(HEAD_DIM));
      return tf.softmax(scores, -1);
    });
    onAttention(await attnMat.array());
    attnMat.dispose();
  }
}
xTensor.dispose(); yTensor.dispose();

// 输出预测结果
const testSentence = ['the', 'cat', 'sat', 'on', 'the', 'mat', 'quietly'];
const testIds = testSentence.map(t => VOCAB_INDEX.get(t) ?? 0);
while (testIds.length < maxLen) testIds.push(0);
const predLogits = tf.tidy(() => {
  const emb = embedding.apply(tf.tensor2d([testIds], [1, maxLen], 'int32'));
  const [B, S] = [emb.shape[0], emb.shape[1]];
  const q = tf.matMul(emb.reshape([-1, EMBED_DIM]), wq).reshape([B, S, EMBED_DIM]);
  const k = tf.matMul(emb.reshape([-1, EMBED_DIM]), wk).reshape([B, S, EMBED_DIM]);
  const v = tf.matMul(emb.reshape([-1, EMBED_DIM]), wv).reshape([B, S, EMBED_DIM]);
  const qh = q.reshape([B, S, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
  const kh = k.reshape([B, S, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
  const vh = v.reshape([B, S, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
  const scores = tf.matMul(qh, kh, false, true).div(Math.sqrt(HEAD_DIM));
  const attn = tf.softmax(scores, -1);
  const ctx = tf.matMul(attn, vh);
  const merged = ctx.transpose([0, 2, 1, 3]).reshape([B, S, EMBED_DIM]);
  return tf.matMul(merged.reshape([-1, EMBED_DIM]), outProj).reshape([B, S, VOCAB.length]);
});
const predIds = await predLogits.argMax(-1).array();
predLogits.dispose();
onPredict(predIds[0].slice(0, testSentence.length).map(i => VOCAB[i] || '?'));
onDone();
`;

export default function AttentionLab() {
  const [mode, setMode] = useState('sliders');
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const [learningRate, setLearningRate] = useState(0.03);
  const [epochs, setEpochs] = useState(120);
  const [showHead, setShowHead] = useState(0);

  const [isTraining, setIsTraining] = useState(false);
  const [history, setHistory] = useState([]);
  const [attentionMatrix, setAttentionMatrix] = useState(null);
  const [currentEpoch, setCurrentEpoch] = useState(0);
  const [prediction, setPrediction] = useState(null);

  const [code, setCode] = useState(DEFAULT_CODE);
  const [codeError, setCodeError] = useState(null);
  const [codeFullscreen, setCodeFullscreen] = useState(false);

  const embeddingRef = useRef(null);
  const wqRef = useRef(null);
  const wkRef = useRef(null);
  const wvRef = useRef(null);
  const outProjRef = useRef(null);
  const cancelRef = useRef(false);

  const dataset = useMemo(() => generateReversalDataset(64, 7), []);
  const currentSentence = PRESET_SENTENCES[sentenceIdx];

  useEffect(() => {
    tf.ready();
  }, []);

  useEffect(() => () => {
    cancelRef.current = true;
    const disposeAll = [embeddingRef, wqRef, wkRef, wvRef, outProjRef];
    for (const ref of disposeAll) {
      if (ref.current) {
        try {
          if (ref.current.dispose) ref.current.dispose();
        } catch {}
      }
    }
  }, []);

  const updateAttentionVis = async (sentenceTokens, head) => {
    if (!embeddingRef.current || !wqRef.current || !wkRef.current) return;
    const ids = sentenceTokens.map(t => VOCAB_INDEX.get(t) ?? 0);
    const attnTensor = computeAttentionOnSentence(
      embeddingRef.current,
      wqRef.current,
      wkRef.current,
      ids,
      head,
    );
    const arr = await attnTensor.array();
    attnTensor.dispose();
    setAttentionMatrix(arr);
  };

  const buildParams = () => {
    const embedding = tf.layers.embedding({
      inputDim: VOCAB.length,
      outputDim: EMBED_DIM,
      embeddingsInitializer: 'glorotUniform',
    });
    embedding.build([null]);
    const wq = tf.variable(tf.randomNormal([EMBED_DIM, EMBED_DIM], 0, 0.1));
    const wk = tf.variable(tf.randomNormal([EMBED_DIM, EMBED_DIM], 0, 0.1));
    const wv = tf.variable(tf.randomNormal([EMBED_DIM, EMBED_DIM], 0, 0.1));
    const outProj = tf.variable(tf.randomNormal([EMBED_DIM, VOCAB.length], 0, 0.1));
    embeddingRef.current = embedding;
    wqRef.current = wq;
    wkRef.current = wk;
    wvRef.current = wv;
    outProjRef.current = outProj;
  };

  const forward = (idsTensor) => {
    return tf.tidy(() => {
      const emb = embeddingRef.current.apply(idsTensor);
      const seqLen = emb.shape[1];
      const batchSize = emb.shape[0];
      const q = tf.matMul(emb.reshape([-1, EMBED_DIM]), wqRef.current).reshape([batchSize, seqLen, EMBED_DIM]);
      const k = tf.matMul(emb.reshape([-1, EMBED_DIM]), wkRef.current).reshape([batchSize, seqLen, EMBED_DIM]);
      const v = tf.matMul(emb.reshape([-1, EMBED_DIM]), wvRef.current).reshape([batchSize, seqLen, EMBED_DIM]);

      const qh = q.reshape([batchSize, seqLen, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
      const kh = k.reshape([batchSize, seqLen, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);
      const vh = v.reshape([batchSize, seqLen, NUM_HEADS, HEAD_DIM]).transpose([0, 2, 1, 3]);

      const scores = tf.matMul(qh, kh, false, true).div(Math.sqrt(HEAD_DIM));
      const attn = tf.softmax(scores, -1);
      const ctx = tf.matMul(attn, vh);
      const merged = ctx.transpose([0, 2, 1, 3]).reshape([batchSize, seqLen, EMBED_DIM]);
      const logits = tf.matMul(merged.reshape([-1, EMBED_DIM]), outProjRef.current).reshape([batchSize, seqLen, VOCAB.length]);
      return logits;
    });
  };

  const lossFn = (logits, labels) => {
    return tf.tidy(() => {
      const oneHot = tf.oneHot(labels, VOCAB.length);
      const logP = tf.logSoftmax(logits, -1);
      const nll = logP.mul(oneHot).sum(-1).mean().mul(-1);
      return nll;
    });
  };

  const train = async () => {
    if (isTraining) return;
    cancelRef.current = false;

    buildParams();
    setIsTraining(true);
    setHistory([]);
    setCurrentEpoch(0);

    const optimizer = tf.train.adam(learningRate);

    const maxLen = 7;
    const padded = dataset.xs.map(seq => {
      const row = seq.slice(0, maxLen);
      while (row.length < maxLen) row.push(0);
      return row;
    });
    const paddedY = dataset.ys.map(seq => {
      const row = seq.slice(0, maxLen);
      while (row.length < maxLen) row.push(0);
      return row;
    });

    const xTensor = tf.tensor2d(padded, [padded.length, maxLen], 'int32');
    const yTensor = tf.tensor2d(paddedY, [paddedY.length, maxLen], 'int32');

    try {
      for (let ep = 0; ep < epochs; ep++) {
        if (cancelRef.current) break;

        const lossVal = await tf.tidy(() => {
          const varList = [
            wqRef.current, wkRef.current, wvRef.current, outProjRef.current,
            ...embeddingRef.current.weights.map(w => w.val),
          ];
          return optimizer.minimize(() => {
            const logits = forward(xTensor);
            return lossFn(logits, yTensor);
          }, true, varList);
        });

        const lossNum = (await lossVal.data())[0];
        lossVal.dispose();

        let accNum = null;
        if (ep % 2 === 0 || ep === epochs - 1) {
          const logits = forward(xTensor);
          const preds = logits.argMax(-1);
          const acc = preds.equal(yTensor).mean();
          accNum = (await acc.data())[0];
          logits.dispose();
          preds.dispose();
          acc.dispose();

          setHistory(prev => [...prev, { epoch: ep + 1, loss: lossNum, acc: accNum }]);
        }

        setCurrentEpoch(ep + 1);

        if (ep % 5 === 0 || ep === epochs - 1) {
          await updateAttentionVis(currentSentence, showHead);
          await tf.nextFrame();
        }
      }

      const sentenceIds = currentSentence.map(t => VOCAB_INDEX.get(t) ?? 0);
      while (sentenceIds.length < 7) sentenceIds.push(0);
      const logits = forward(tf.tensor2d([sentenceIds], [1, 7], 'int32'));
      const preds = await logits.argMax(-1).array();
      logits.dispose();
      setPrediction(preds[0].slice(0, currentSentence.length).map(i => VOCAB[i] || '?'));

      await updateAttentionVis(currentSentence, showHead);
    } catch (err) {
      console.error('[AttentionLab] train error:', err);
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

    setIsTraining(true);
    setHistory([]);
    setCurrentEpoch(0);
    setAttentionMatrix(null);
    setPrediction(null);

    const onEpoch = (epoch, loss, acc) => {
      setCurrentEpoch(epoch);
      setHistory(prev => [...prev, { epoch, loss, acc }]);
    };
    const onAttention = (matrix) => {
      setAttentionMatrix(matrix);
    };
    const onPredict = (tokens) => {
      setPrediction(tokens);
    };
    const onDone = () => {};
    const isStopped = () => cancelRef.current;

    try {
      const asyncFn = new Function(
        'tf', 'VOCAB', 'VOCAB_INDEX', 'EMBED_DIM', 'NUM_HEADS', 'HEAD_DIM', 'dataset',
        'onEpoch', 'onAttention', 'onPredict', 'onDone', 'isStopped',
        `return (async () => {\nconst stopped = { get current() { return isStopped(); } };\n${code}\n})();`
      );
      await asyncFn(tf, VOCAB, VOCAB_INDEX, EMBED_DIM, NUM_HEADS, HEAD_DIM, dataset,
        onEpoch, onAttention, onPredict, onDone, isStopped);
    } catch (err) {
      console.error('[AttentionLab] code error:', err);
      setCodeError(err.message || '代码执行出错');
    } finally {
      setIsTraining(false);
    }
  };

  const reset = () => {
    cancelRef.current = true;
    setHistory([]);
    setAttentionMatrix(null);
    setCurrentEpoch(0);
    setPrediction(null);
    setCodeError(null);
    if (mode === 'code') setCode(DEFAULT_CODE);
    const disposeAll = [wqRef, wkRef, wvRef, outProjRef];
    for (const ref of disposeAll) {
      if (ref.current) {
        try { ref.current.dispose(); } catch {}
        ref.current = null;
      }
    }
    embeddingRef.current = null;
  };

  useEffect(() => {
    if (embeddingRef.current && wqRef.current) {
      updateAttentionVis(currentSentence, showHead).catch(() => {});
      // Also update prediction for the new sentence
      try {
        const sentenceIds = currentSentence.map(t => VOCAB_INDEX.get(t) ?? 0);
        while (sentenceIds.length < 7) sentenceIds.push(0);
        const logits = forward(tf.tensor2d([sentenceIds], [1, 7], 'int32'));
        logits.argMax(-1).array().then(preds => {
          setPrediction(preds[0].slice(0, currentSentence.length).map(i => VOCAB[i] || '?'));
          logits.dispose();
        });
      } catch {}
    }
  }, [sentenceIdx, showHead]);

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
                <label>要看的句子</label>
                <div className="lab-tabs lab-tabs-vertical">
                  {PRESET_SENTENCES.map((s, i) => (
                    <button
                      key={i}
                      className={`lab-tab lab-tab-full ${sentenceIdx === i ? 'active' : ''}`}
                      onClick={() => !isTraining && setSentenceIdx(i)}
                      disabled={isTraining}
                    >
                      {s.join(' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lab-field">
                <label>注意力头</label>
                <div className="lab-tabs">
                  {Array.from({ length: NUM_HEADS }, (_, i) => (
                    <button
                      key={i}
                      className={`lab-tab ${showHead === i ? 'active' : ''}`}
                      onClick={() => setShowHead(i)}
                    >
                      Head {i + 1}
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
                  min={0.005}
                  max={0.1}
                  step={0.005}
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
                  min={30}
                  max={300}
                  step={10}
                  value={epochs}
                  onChange={(e) => setEpochs(Number(e.target.value))}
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
                <span className="lab-status-value">{finalLoss.toFixed(3)}</span>
              </div>
            )}
            {finalAcc !== null && finalAcc !== undefined && (
              <div className="lab-status-pill">
                <span className="lab-status-label">还原准确率</span>
                <span className="lab-status-value">{(finalAcc * 100).toFixed(1)}%</span>
              </div>
            )}
          </div>

          {prediction && (
            <div className="lab-attn-pred">
              <div className="lab-attn-pred-label">模型对这句话的输出（任务：把它倒过来）</div>
              <div className="lab-attn-pred-original">
                <Type size={11} /> 输入：{currentSentence.join(' ')}
              </div>
              <div className="lab-attn-pred-out">
                输出：{prediction.join(' ')}
              </div>
              <div className="lab-attn-pred-target">
                期望：{currentSentence.slice().reverse().join(' ')}
              </div>
            </div>
          )}
        </div>

        <div className="lab-panel lab-panel-viz">
          <AttentionHeatmap
            tokens={currentSentence}
            matrix={attentionMatrix}
            title="注意力矩阵"
            headLabel={`Head ${showHead + 1} · 行=Query（从谁出发看），列=Key（看向谁）`}
          />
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
              <strong>训练完看热力图</strong>：对角线如果亮，说明每个词主要关注自己；
              但任务是把句子<em>倒过来</em>，所以对角线应该是从左下到右上——这就是模型"学会了指向对面位置"。
            </li>
            <li>
              <strong>切换 Head 1 / Head 2</strong>：两个头会学到不同的关注模式。
              真实 Transformer 有 8~96 个头，每个头看一个不同的"视角"（句法、指代、主谓搭配……）。
            </li>
            <li>
              <strong>把训练轮数降到 30</strong>：注意力矩阵花里胡哨没规律，准确率也上不去——
              Attention 要"学会"关注什么，比它自己的网络结构更吃训练步数。
            </li>
            <li>
              <strong>换一句话</strong>：注意力模式跟着变。网络学到的是"位置 i 应该看位置 N-1-i"这种<em>位置关系</em>，
              所以即使没见过这句话，照样反转得对。
            </li>
          </ol>
        ) : (
          <ol>
            <li>
              <strong>增加注意力头数</strong>：把 NUM_HEADS 改成 4（需要同时调 EMBED_DIM 为 NUM_HEADS 的倍数）。
            </li>
            <li>
              <strong>加位置编码</strong>：在 embedding 后加一个 sinusoidal position encoding。
            </li>
            <li>
              <strong>试试更长的句子</strong>：修改 dataset 生成逻辑。
            </li>
          </ol>
        )}
      </div>
    </div>
  );
}
