import { X } from 'lucide-react';

// 操作类型对应的颜色
const typeColors = {
  reshape: '#4ec9b0',
  permute: '#c586c0',
  squeeze: '#9cdcfe',
  flatten: '#dcdcaa',
  linear: '#4fc1ff',
  conv: '#f44747',
  norm: '#b5cea8',
  matmul: '#ce9178',
  concat: '#d7ba7d',
  embedding: '#569cd6',
  attention: '#ff6b6b',
  dropout: '#808080',
  pool: '#6a9955',
  activation: '#ffd700',
  reduce: '#c586c0',
  expand: '#4ec9b0',
  split: '#d7ba7d',
};

export default function TensorVisualizer({ data, onClose }) {
  if (!data?.steps?.length) return null;

  return (
    <div className="viz-overlay" onClick={onClose}>
      <div className="viz-modal" onClick={e => e.stopPropagation()}>
        <div className="viz-header">
          <span>张量操作流程</span>
          <button onClick={onClose}><X size={16} /></button>
        </div>
        <div className="viz-pipeline">
          {data.steps.map((step, i) => (
            <div key={i} className="viz-step">
              {i > 0 && (
                <div className="viz-arrow">
                  <svg width="24" height="32" viewBox="0 0 24 32">
                    <path d="M12 0 L12 24 M6 18 L12 24 L18 18" stroke="#4ec9b0" strokeWidth="2" fill="none" />
                  </svg>
                </div>
              )}
              <div className="viz-node" style={{ borderColor: typeColors[step.type] || '#4ec9b0' }}>
                <div className="viz-node-type" style={{ background: typeColors[step.type] || '#4ec9b0' }}>
                  {step.type}
                </div>
                <div className="viz-node-label">{step.label}</div>
                <div className="viz-node-code" title={step.code}>
                  <code>L{step.line}: {step.code.length > 50 ? step.code.slice(0, 50) + '...' : step.code}</code>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
