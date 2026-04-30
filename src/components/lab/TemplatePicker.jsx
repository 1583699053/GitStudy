import { ArrowRight } from 'lucide-react';

const DIFFICULTY_LABELS = {
  easy: '入门',
  medium: '进阶',
  hard: '高阶',
};

export default function TemplatePicker({ templates, onPick }) {
  return (
    <div className="lab-body">
      <section className="lab-intro">
        <div className="lab-intro-badge">动手实验室</div>
        <h1 className="lab-intro-title">选一个想搞清楚的东西</h1>
        <p className="lab-intro-desc">
          每个实验都是把一类真实项目里的核心原理<strong>简化到能在浏览器里跑通</strong>，
          你改参数 / 看曲线 / 看结果，跑完再看"这件事在真实项目里长什么样"。
        </p>
      </section>

      <div className="lab-template-grid">
        {templates.map(t => (
          <button
            key={t.id}
            className="lab-template-card"
            onClick={() => onPick(t.id)}
          >
            <div className="lab-template-card-icon">{t.icon}</div>
            <div className="lab-template-card-header">
              <span className="lab-template-card-name">{t.name}</span>
              <span className={`lab-template-card-difficulty lab-template-card-difficulty-${t.difficulty}`}>
                {DIFFICULTY_LABELS[t.difficulty] || t.difficulty}
              </span>
            </div>
            <div className="lab-template-card-tagline">{t.tagline}</div>
            <div className="lab-template-card-desc">{t.heroDesc}</div>
            <div className="lab-template-card-action">
              <span>进入</span>
              <ArrowRight size={14} />
            </div>
          </button>
        ))}

        <div className="lab-template-card lab-template-card-coming">
          <div className="lab-template-card-icon">⌛</div>
          <div className="lab-template-card-header">
            <span className="lab-template-card-name">更多实验</span>
          </div>
          <div className="lab-template-card-tagline">
            Transformer Attention · Tiny CNN · 线性回归 · 自编码器 ……
          </div>
          <div className="lab-template-card-desc">
            马上就来。不想等？进来用上面两个实验把原理摸一遍，大模型和 CNN 里的核心直觉其实在这里都有了。
          </div>
        </div>
      </div>
    </div>
  );
}
