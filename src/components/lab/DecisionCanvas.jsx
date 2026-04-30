import { useEffect, useRef } from 'react';
import { PLOT_BOUNDS } from './labData';

// decisionGrid: { probs: Float32Array, size: number }  probs[i*size+j] = P(class=1)
// data: { xs: [[x,y],...], labels: [0|1,...] }
export default function DecisionCanvas({ data, decisionGrid, width = 420, height = 320, highlightIdx = null }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#0b1020';
    ctx.fillRect(0, 0, width, height);

    const { xmin, xmax, ymin, ymax } = PLOT_BOUNDS;

    if (decisionGrid && decisionGrid.probs) {
      const { probs, size } = decisionGrid;
      const imgData = ctx.createImageData(size, size);
      for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
          const p = probs[py * size + px];
          const base = ((size - 1 - py) * size + px) * 4;

          // 红(class0) ↔ 蓝(class1) 渐变，中间地带更淡（反映不确定性）
          const conf = Math.abs(p - 0.5) * 2;
          const alpha = 0.35 + conf * 0.45;

          const r = Math.round(255 * (1 - p) * 0.9 + 20);
          const g = Math.round(35 + conf * 25);
          const b = Math.round(255 * p * 0.9 + 30);

          imgData.data[base] = r;
          imgData.data[base + 1] = g;
          imgData.data[base + 2] = b;
          imgData.data[base + 3] = Math.round(alpha * 255);
        }
      }

      const tmpCanvas = document.createElement('canvas');
      tmpCanvas.width = size;
      tmpCanvas.height = size;
      tmpCanvas.getContext('2d').putImageData(imgData, 0, 0);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(tmpCanvas, 0, 0, width, height);
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    const xStep = 0.5;
    for (let x = Math.ceil(xmin); x <= xmax; x += xStep) {
      const cx = ((x - xmin) / (xmax - xmin)) * width;
      ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, height); ctx.stroke();
    }
    for (let y = Math.ceil(ymin); y <= ymax; y += xStep) {
      const cy = (1 - (y - ymin) / (ymax - ymin)) * height;
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(width, cy); ctx.stroke();
    }

    if (data?.xs?.length) {
      const { xs, labels } = data;
      for (let i = 0; i < xs.length; i++) {
        const [x, y] = xs[i];
        const label = labels[i];
        const cx = ((x - xmin) / (xmax - xmin)) * width;
        const cy = (1 - (y - ymin) / (ymax - ymin)) * height;
        const isHi = highlightIdx === i;

        ctx.beginPath();
        ctx.arc(cx, cy, isHi ? 6 : 4, 0, Math.PI * 2);
        ctx.fillStyle = label === 0 ? '#ff6b6b' : '#4dabf7';
        ctx.fill();
        ctx.strokeStyle = isHi ? '#ffffff' : 'rgba(255,255,255,0.85)';
        ctx.lineWidth = isHi ? 2 : 1.2;
        ctx.stroke();
      }
    }

    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.textAlign = 'left';
    ctx.fillText(`x ∈ [${xmin}, ${xmax}]  y ∈ [${ymin}, ${ymax}]`, 10, height - 10);
  }, [data, decisionGrid, width, height, highlightIdx]);

  return (
    <div className="lab-canvas-wrap">
      <div className="lab-canvas-header">
        <div className="lab-canvas-title">决策边界</div>
        <div className="lab-canvas-legend">
          <span className="lab-canvas-dot" style={{ background: '#ff6b6b' }} /> 类 0
          <span className="lab-canvas-dot" style={{ background: '#4dabf7', marginLeft: 10 }} /> 类 1
        </div>
      </div>
      <canvas ref={canvasRef} className="lab-canvas" />
      <div className="lab-canvas-hint">
        背景颜色 = 模型在该位置的预测概率。训练过程中边界会从模糊慢慢变锐利。
      </div>
    </div>
  );
}
