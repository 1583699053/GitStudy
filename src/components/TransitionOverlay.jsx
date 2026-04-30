// 页面转场动画遮罩 — 神经网络效果
import logoImg from '../assets/logo.png';

export default function TransitionOverlay({ transition }) {
  if (!transition) return null;
  return (
    <div className={`page-transition-overlay ${transition}`}>
      <div className="neural-network">
        <div className="neuron n1" style={{ left: '8%', top: '15%' }}><div className="neuron-core"></div><div className="neuron-pulse"></div></div>
        <div className="neuron n2" style={{ left: '92%', top: '15%' }}><div className="neuron-core"></div><div className="neuron-pulse"></div></div>
        <div className="neuron n3" style={{ left: '8%', top: '85%' }}><div className="neuron-core"></div><div className="neuron-pulse"></div></div>
        <div className="neuron n4" style={{ left: '92%', top: '85%' }}><div className="neuron-core"></div><div className="neuron-pulse"></div></div>
        <div className="neuron n5" style={{ left: '3%', top: '50%' }}><div className="neuron-core"></div><div className="neuron-pulse"></div></div>
        <div className="neuron n6" style={{ left: '97%', top: '50%' }}><div className="neuron-core"></div><div className="neuron-pulse"></div></div>
        <div className="neuron n7" style={{ left: '28%', top: '35%' }}><div className="neuron-core"></div><div className="neuron-pulse"></div></div>
        <div className="neuron n8" style={{ left: '72%', top: '35%' }}><div className="neuron-core"></div><div className="neuron-pulse"></div></div>
        <div className="neuron n9" style={{ left: '28%', top: '65%' }}><div className="neuron-core"></div><div className="neuron-pulse"></div></div>
        <div className="neuron n10" style={{ left: '72%', top: '65%' }}><div className="neuron-core"></div><div className="neuron-pulse"></div></div>
        <svg className="neural-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
          <line x1="8" y1="15" x2="28" y2="35" /><line x1="92" y1="15" x2="72" y2="35" />
          <line x1="8" y1="85" x2="28" y2="65" /><line x1="92" y1="85" x2="72" y2="65" />
          <line x1="3" y1="50" x2="28" y2="35" /><line x1="3" y1="50" x2="28" y2="65" />
          <line x1="97" y1="50" x2="72" y2="35" /><line x1="97" y1="50" x2="72" y2="65" />
          <line x1="28" y1="35" x2="50" y2="50" /><line x1="72" y1="35" x2="50" y2="50" />
          <line x1="28" y1="65" x2="50" y2="50" /><line x1="72" y1="65" x2="50" y2="50" />
        </svg>
        <div className="neural-center">
          <img src={logoImg} alt="GitStudy" style={{ width: 56, height: 56 }} />
        </div>
        <div className="code-symbols">
          <span className="symbol s1">{'{ }'}</span>
          <span className="symbol s2">{'< />'}</span>
          <span className="symbol s3">def</span>
          <span className="symbol s4">AI</span>
        </div>
      </div>
    </div>
  );
}
