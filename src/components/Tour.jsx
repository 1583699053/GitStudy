import React from 'react';

export default function Tour({
  showTour,
  tourStep,
  setTourStep,
  setShowTour,
  tourSteps,
  spotlightStyle,
  tooltipStyle
}) {
  if (!showTour) return null;

  return (
    <div className="tour-overlay">
      <div className="tour-spotlight" style={spotlightStyle}></div>
      
      <div className={`tour-tooltip position-${tourSteps[tourStep]?.position}`} style={tooltipStyle}>
        <div className="tour-content">
          <h3>{tourSteps[tourStep]?.title}</h3>
          <p>{tourSteps[tourStep]?.desc}</p>
        </div>
        <div className="tour-actions">
          <span className="tour-progress">{tourStep + 1} / {tourSteps.length}</span>
          <div className="tour-buttons">
            <button className="tour-skip" onClick={() => {
              setShowTour(false);
              localStorage.setItem('tourCompleted', 'true');
            }}>
              跳过
            </button>
            {tourStep < tourSteps.length - 1 ? (
              <button className="tour-next" onClick={() => setTourStep(tourStep + 1)}>
                下一步
              </button>
            ) : (
              <button className="tour-next" onClick={() => {
                setShowTour(false);
                localStorage.setItem('tourCompleted', 'true');
              }}>
                开始使用
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
