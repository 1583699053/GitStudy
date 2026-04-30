import { useMemo } from 'react';

export default function LossChart({ history, width = 420, height = 220 }) {
  const padL = 50;
  const padR = 42;
  const padT = 14;
  const padB = 32;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const { lossPath, accPath, hasAcc, maxLoss, xTicks, yTicks, lastLoss, lastAcc } = useMemo(() => {
    if (!history || history.length === 0) {
      return { lossPath: '', accPath: '', hasAcc: false, maxLoss: 1, xTicks: [], yTicks: [], lastLoss: null, lastAcc: null };
    }
    const _hasAcc = history.some(h => typeof h.acc === 'number' && !Number.isNaN(h.acc));
    const losses = history.map(h => h.loss);
    const rawMax = Math.max(...losses);
    const mLoss = Math.max(0.01, Math.ceil(rawMax * 10) / 10);
    const n = history.length;

    const toX = (i) => padL + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
    const toYLoss = (v) => padT + innerH - (v / mLoss) * innerH;
    const toYAcc = (v) => padT + innerH - v * innerH;

    const lPath = history.map((h, i) => `${i === 0 ? 'M' : 'L'} ${toX(i)} ${toYLoss(h.loss)}`).join(' ');
    const aPath = history
      .filter(h => typeof h.acc === 'number' && !Number.isNaN(h.acc))
      .map((h, i, arr) => `${i === 0 ? 'M' : 'L'} ${toX(history.indexOf(h))} ${toYAcc(h.acc)}`)
      .join(' ');

    const xCount = Math.min(5, n);
    const xTick = [];
    for (let k = 0; k < xCount; k++) {
      const idx = Math.round((k / Math.max(1, xCount - 1)) * (n - 1));
      xTick.push({ x: toX(idx), label: history[idx].epoch });
    }

    const yTick = [0, 0.25, 0.5, 0.75, 1].map(p => ({
      y: padT + innerH - p * innerH,
      loss: (p * mLoss).toFixed(2),
      acc: p.toFixed(2),
    }));

    const last = history[history.length - 1];

    return {
      lossPath: lPath,
      accPath: aPath,
      hasAcc: _hasAcc,
      maxLoss: mLoss,
      xTicks: xTick,
      yTicks: yTick,
      lastLoss: last.loss,
      lastAcc: last.acc,
    };
  }, [history, innerW, innerH, padL, padT]);

  return (
    <div className="lab-chart-wrap">
      <div className="lab-chart-header">
        <div className="lab-chart-title">训练曲线</div>
        <div className="lab-chart-legend">
          <span className="lab-chart-legend-item">
            <span className="lab-chart-dot" style={{ background: '#00d4ff' }} />
            Loss {lastLoss !== null ? `· ${lastLoss.toFixed(4)}` : ''}
          </span>
          {hasAcc && (
            <span className="lab-chart-legend-item">
              <span className="lab-chart-dot" style={{ background: '#10b981' }} />
              Accuracy {lastAcc !== null && lastAcc !== undefined ? `· ${(lastAcc * 100).toFixed(1)}%` : ''}
            </span>
          )}
        </div>
      </div>

      <svg width={width} height={height} className="lab-chart-svg">
        <defs>
          <linearGradient id="lossGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(0,212,255,0.35)" />
            <stop offset="100%" stopColor="rgba(0,212,255,0)" />
          </linearGradient>
        </defs>

        {yTicks.map((t, i) => (
          <g key={i}>
            <line x1={padL} y1={t.y} x2={width - padR} y2={t.y} stroke="rgba(255,255,255,0.06)" />
            <text x={padL - 8} y={t.y + 3} fontSize="10" fill="rgba(0,212,255,0.75)" textAnchor="end">{t.loss}</text>
            {hasAcc && <text x={width - padR + 6} y={t.y + 3} fontSize="10" fill="rgba(16,185,129,0.75)" textAnchor="start">{t.acc}</text>}
          </g>
        ))}

        {xTicks.map((t, i) => (
          <text key={i} x={t.x} y={height - padB + 16} fontSize="10" fill="rgba(255,255,255,0.5)" textAnchor="middle">
            {t.label}
          </text>
        ))}

        {history && history.length > 1 && (
          <path
            d={`${lossPath} L ${padL + innerW} ${padT + innerH} L ${padL} ${padT + innerH} Z`}
            fill="url(#lossGrad)"
          />
        )}

        {lossPath && <path d={lossPath} stroke="#00d4ff" strokeWidth={2} fill="none" strokeLinejoin="round" />}
        {accPath && <path d={accPath} stroke="#10b981" strokeWidth={2} fill="none" strokeLinejoin="round" strokeDasharray="4 4" />}

        <text x={(padL + width - padR) / 2} y={height - 6} fontSize="10" fill="rgba(255,255,255,0.4)" textAnchor="middle">epoch</text>
      </svg>

      {(!history || history.length === 0) && (
        <div className="lab-chart-empty">点击“开始训练”后曲线会实时更新</div>
      )}
    </div>
  );
}
