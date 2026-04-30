import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Play, Square, RotateCcw, Plus, Minus, Info, Zap, Code, SlidersHorizontal, AlertTriangle, Maximize2, Minimize2 } from 'lucide-react';
import * as tf from '@tensorflow/tfjs';
import { generateMoons, PLOT_BOUNDS } from './labData';
import DecisionCanvas from './DecisionCanvas';
import LossChart from './LossChart';
import Editor from '@monaco-editor/react';

const ACTIVATIONS = ['relu', 'tanh', 'sigmoid', 'elu'];

const DEFAULT_CODE = `// 你可以自由修改这段代码，然后点"运行代码"看效果
// 可用变量：tf（TensorFlow.js）、data（训练数据）
// 可用回调：onEpoch(epoch, loss, acc)  → 更新曲线
//          onGrid(model)              → 刷新决策边界
//          onDone()                   → 标记训练完成
// stopped.current 为 true 时应停止训练

// ---- 1) 搭建网络 ----
const model = tf.sequential();
model.add(tf.layers.dense({ inputShape: [2], units: 8, activation: 'relu' }));
model.add(tf.layers.dense({ units: 8, activation: 'relu' }));
model.add(tf.layers.dense({ units: 2, activation: 'softmax' }));

model.compile({
  optimizer: tf.train.adam(0.03),
  loss: 'categoricalCrossentropy',
  metrics: ['accuracy'],
});

// ---- 2) 准备数据 ----
const xs = tf.tensor2d(data.xs);
const ys = tf.tensor2d(data.ys);

// ---- 3) 训练 ----
await model.fit(xs, ys, {
  epochs: 80,
  batchSize: 32,
  shuffle: true,
  callbacks: {
    onEpochEnd: async (epoch, logs) => {
      if (stopped.current) { model.stopTraining = true; return; }
      onEpoch(epoch + 1, logs.loss, logs.acc ?? logs.accuracy);
      if (epoch === 0 || (epoch + 1) % 3 === 0) {
        await onGrid(model);
      }
    },
  },
});

// ---- 4) 最终决策边界 ----
await onGrid(model);
onDone();

// 清理
xs.dispose();
ys.dispose();
`;

export default function MoonsLab() {
  // ---- 共享状态 ----
  const [mode, setMode] = useState('sliders'); // 'sliders' | 'code'
  const [isTraining, setIsTraining] = useState(false);
  const [currentEpoch, setCurrentEpoch] = useState(0);
  const [history, setHistory] = useState([]);
  const [decisionGrid, setDecisionGrid] = useState(null);
  const [status, setStatus] = useState('ready');
  const [noise, setNoise] = useState(0.18);

  // ---- 滑块模式状态 ----
  const [hiddenLayers, setHiddenLayers] = useState([8, 8]);
  const [activation, setActivation] = useState('relu');
  const [learningRate, setLearningRate] = useState(0.03);
  const [epochs, setEpochs] = useState(80);

  // ---- 代码模式状态 ----
  const [code, setCode] = useState(DEFAULT_CODE);
  const [codeError, setCodeError] = useState(null);
  const [codeFullscreen, setCodeFullscreen] = useState(false);

  const modelRef = useRef(null);
  const cancelRef = useRef(false);

  const data = useMemo(() => generateMoons({ nPerClass: 120, noise, seed: 42 }), [noise]);

  useEffect(() => { tf.ready(); }, []);

  useEffect(() => () => {
    cancelRef.current = true;
    if (modelRef.current) {
      try { modelRef.current.dispose(); } catch {}
      modelRef.current = null;
    }
  }, []);

  const paramCount = useMemo(() => {
    const dims = [2, ...hiddenLayers, 2];
    let total = 0;
    for (let i = 0; i < dims.length - 1; i++) {
      total += dims[i] * dims[i + 1] + dims[i + 1];
    }
    return total;
  }, [hiddenLayers]);

  // ---- 共享：计算决策网格 ----
  const computeGrid = useCallback(async (model, size = 60) => {
    const { xmin, xmax, ymin, ymax } = PLOT_BOUNDS;
    const coords = new Float32Array(size * size * 2);
    for (let py = 0; py < size; py++) {
      const y = ymin + ((ymax - ymin) * py) / (size - 1);
      for (let px = 0; px < size; px++) {
        const x = xmin + ((xmax - xmin) * px) / (size - 1);
        const idx = (py * size + px) * 2;
        coords[idx] = x;
        coords[idx + 1] = y;
      }
    }
    const probs = tf.tidy(() => {
      const input = tf.tensor2d(coords, [size * size, 2]);
      const out = model.predict(input);
      return out.slice([0, 1], [size * size, 1]).reshape([size * size]);
    });
    const arr = await probs.data();
    probs.dispose();
    return { probs: arr, size };
  }, []);

  // ---- 滑块模式：构建模型 ----
  const buildModel = () => {
    const model = tf.sequential();
    hiddenLayers.forEach((units, i) => {
      model.add(tf.layers.dense({
        inputShape: i === 0 ? [2] : undefined,
        units, activation,
        kernelInitializer: 'heNormal',
      }));
    });
    model.add(tf.layers.dense({ units: 2, activation: 'softmax' }));
    model.compile({
      optimizer: tf.train.adam(learningRate),
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy'],
    });
    return model;
  };

  // ---- 滑块模式：训练 ----
  const trainSliders = async () => {
    if (isTraining) return;
    cancelRef.current = false;
    if (modelRef.current) { try { modelRef.current.dispose(); } catch {} }
    const model = buildModel();
    modelRef.current = model;

    setIsTraining(true);
    setCurrentEpoch(0);
    setHistory([]);
    setStatus('training');

    const xTensor = tf.tensor2d(data.xs);
    const yTensor = tf.tensor2d(data.ys);

    try {
      await model.fit(xTensor, yTensor, {
        epochs, batchSize: 32, shuffle: true,
        callbacks: {
          onEpochEnd: async (ep, logs) => {
            if (cancelRef.current) { model.stopTraining = true; return; }
            const epNum = ep + 1;
            setCurrentEpoch(epNum);
            setHistory(prev => [...prev, {
              epoch: epNum, loss: logs.loss,
              acc: typeof logs.acc === 'number' ? logs.acc : logs.accuracy,
            }]);
            if (epNum === 1 || epNum <= 10 || epNum % 3 === 0 || epNum === epochs) {
              const grid = await computeGrid(model);
              if (!cancelRef.current) setDecisionGrid(grid);
            }
            await tf.nextFrame();
          },
        },
      });
      if (!cancelRef.current) {
        const finalGrid = await computeGrid(model, 80);
        setDecisionGrid(finalGrid);
        setStatus('done');
      } else {
        setStatus('stopped');
      }
    } catch (err) {
      console.error('[MoonsLab] train error:', err);
      setStatus('error');
    } finally {
      xTensor.dispose();
      yTensor.dispose();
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
    setCurrentEpoch(0);
    setHistory([]);
    setDecisionGrid(null);
    setStatus('training');

    // 沙箱回调
    const onEpoch = (epoch, loss, acc) => {
      setCurrentEpoch(epoch);
      setHistory(prev => [...prev, { epoch, loss, acc }]);
    };
    const onGrid = async (model) => {
      const grid = await computeGrid(model);
      if (!cancelRef.current) setDecisionGrid(grid);
      await tf.nextFrame();
    };
    const onDone = () => { setStatus('done'); };
    const isStopped = () => cancelRef.current;

    try {
      const asyncFn = new Function(
        'tf', 'data', 'onEpoch', 'onGrid', 'onDone', 'isStopped',
        `return (async () => {\nconst stopped = { get current() { return isStopped(); } };\n${code}\n})();`
      );
      await asyncFn(tf, data, onEpoch, onGrid, onDone, isStopped);
    } catch (err) {
      console.error('[MoonsLab] code error:', err);
      setCodeError(err.message || '代码执行出错');
      setStatus('error');
    } finally {
      setIsTraining(false);
    }
  };

  // ---- 通用操作 ----
  const stopTraining = () => { cancelRef.current = true; };

  const reset = () => {
    cancelRef.current = true;
    if (modelRef.current) { try { modelRef.current.dispose(); } catch {} modelRef.current = null; }
    setHistory([]);
    setDecisionGrid(null);
    setCurrentEpoch(0);
    setStatus('ready');
    setCodeError(null);
    if (mode === 'code') setCode(DEFAULT_CODE);
  };

  const addLayer = () => {
    if (hiddenLayers.length >= 5 || isTraining) return;
    setHiddenLayers(prev => [...prev, 8]);
  };
  const removeLayer = () => {
    if (hiddenLayers.length <= 1 || isTraining) return;
    setHiddenLayers(prev => prev.slice(0, -1));
  };
  const updateLayer = (i, units) => {
    if (isTraining) return;
    const u = Math.max(1, Math.min(32, Number(units) || 1));
    setHiddenLayers(prev => prev.map((v, j) => (j === i ? u : v)));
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
                <label>隐藏层结构</label>
                <div className="lab-layers">
                  <div className="lab-layer-box lab-layer-fixed">
                    <span className="lab-layer-tag">输入</span>
                    <span className="lab-layer-value">2</span>
                  </div>
                  {hiddenLayers.map((units, i) => (
                    <div key={i} className="lab-layer-box">
                      <span className="lab-layer-tag">第 {i + 1} 层</span>
                      <input type="number" min={1} max={32} value={units}
                        onChange={(e) => updateLayer(i, e.target.value)} disabled={isTraining} />
                    </div>
                  ))}
                  <div className="lab-layer-box lab-layer-fixed">
                    <span className="lab-layer-tag">输出</span>
                    <span className="lab-layer-value">2</span>
                  </div>
                </div>
                <div className="lab-layer-actions">
                  <button onClick={removeLayer} disabled={isTraining || hiddenLayers.length <= 1} className="lab-icon-btn">
                    <Minus size={13} /> 减一层
                  </button>
                  <button onClick={addLayer} disabled={isTraining || hiddenLayers.length >= 5} className="lab-icon-btn">
                    <Plus size={13} /> 加一层
                  </button>
                  <span className="lab-param-count">参数量：{paramCount}</span>
                </div>
              </div>

              <div className="lab-field">
                <label>激活函数</label>
                <div className="lab-tabs">
                  {ACTIVATIONS.map(a => (
                    <button key={a} className={`lab-tab ${activation === a ? 'active' : ''}`}
                      onClick={() => !isTraining && setActivation(a)} disabled={isTraining}>{a}</button>
                  ))}
                </div>
              </div>

              <div className="lab-field">
                <label>学习率 <span className="lab-field-value">{learningRate.toFixed(3)}</span></label>
                <input type="range" min={0.001} max={0.2} step={0.001} value={learningRate}
                  onChange={(e) => setLearningRate(Number(e.target.value))} disabled={isTraining} />
              </div>

              <div className="lab-field">
                <label>训练轮数 <span className="lab-field-value">{epochs}</span></label>
                <input type="range" min={10} max={300} step={10} value={epochs}
                  onChange={(e) => setEpochs(Number(e.target.value))} disabled={isTraining} />
              </div>

              <div className="lab-field">
                <label>数据噪声 <span className="lab-field-value">{noise.toFixed(2)}</span></label>
                <input type="range" min={0.05} max={0.4} step={0.01} value={noise}
                  onChange={(e) => setNoise(Number(e.target.value))} disabled={isTraining} />
              </div>

              <div className="lab-action-row">
                {!isTraining ? (
                  <button className="lab-btn lab-btn-primary" onClick={trainSliders}>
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

          {/* 状态栏（两种模式共享） */}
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
          <DecisionCanvas data={data} decisionGrid={decisionGrid} width={460} height={340} />
          <LossChart history={history} width={460} height={220} />
        </div>
      </div>

      <div className="lab-explain">
        <div className="lab-explain-header">
          <Info size={14} /> {mode === 'sliders' ? '你可以试试看' : '代码模式提示'}
        </div>
        {mode === 'sliders' ? (
          <ol>
            <li>
              <strong>把层拉到 1 层、每层 2 个神经元</strong>：你会发现画面怎么训练都画不出月亮形边界——
              <em>"表达能力不够"</em>就是这个意思，再怎么学也学不会。
            </li>
            <li>
              <strong>把激活函数切成 sigmoid</strong>：收敛变慢，最后边界也没有 relu 那么锐利——
              这就是为什么现代网络几乎都用 relu 及其变种。
            </li>
            <li>
              <strong>学习率拉到 0.2</strong>：损失曲线会剧烈抖动甚至跳起来——
              学习率太大模型会<em>跨过最优点</em>，这是调参第一课。
            </li>
            <li>
              <strong>噪声拉到 0.4</strong>：两个半月重叠严重，训练再久准确率也卡在 85% 左右——
              数据本身就限制了模型能学到什么。
            </li>
          </ol>
        ) : (
          <ol>
            <li>
              <strong>试试加 Dropout</strong>：在隐藏层之间加 <code>model.add(tf.layers.dropout({'{'} rate: 0.3 {'}'}))</code>，
              看看对决策边界的平滑度有什么影响。
            </li>
            <li>
              <strong>换一个优化器</strong>：把 <code>tf.train.adam</code> 换成 <code>tf.train.sgd(0.1)</code>，
              观察收敛速度的差异。
            </li>
            <li>
              <strong>改网络结构</strong>：试试一个很宽的单层（比如 64 个神经元）vs 多个窄层（4 层 × 4 个神经元），
              看哪种更容易学会这个边界。
            </li>
            <li>
              <strong>改损失函数</strong>：把输出层改成 1 个神经元 + sigmoid，损失改成 <code>binaryCrossentropy</code>，
              这是二分类的另一种经典写法。
            </li>
          </ol>
        )}
      </div>
    </div>
  );
}
