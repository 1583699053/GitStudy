import { Compass, Code, MessageCircle, Target, Sparkles, FlaskConical, Zap, Eye, GitBranch } from 'lucide-react';

export default function LearningModeModal({ repoName, onSelect, onClose }) {
  return (
    <div className="lm-modal-overlay" onClick={onClose}>
      <div className="lm-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="lm-modal-header">
          <div className="lm-modal-badge">
            <Sparkles size={14} />
            <span>选择学习方式</span>
          </div>
          <h2 className="lm-modal-title">
            你想怎么学 <span className="lm-modal-repo">{repoName}</span>？
          </h2>
          <p className="lm-modal-subtitle">两种方式都能学懂这个项目。你可以随时切换。</p>
        </div>

        <div className="lm-modal-cards">
          <button
            className="lm-mode-card lm-mode-explore"
            onClick={() => onSelect('explore')}
          >
            <div className="lm-card-icon">
              <Compass size={32} />
            </div>
            <h3 className="lm-card-title">自主探索</h3>
            <p className="lm-card-desc">
              自由浏览文件，AI 解读代码，与 AI 对话提问，生成题目检验学习效果。
            </p>
            <ul className="lm-card-features">
              <li><Code size={12} /> 随意切换文件阅读源码</li>
              <li><MessageCircle size={12} /> AI 对话解答任何疑问</li>
              <li><Target size={12} /> 生成题目自测掌握度</li>
            </ul>
            <div className="lm-card-action">
              <span>开始探索</span>
              <span className="lm-card-arrow">→</span>
            </div>
            <div className="lm-card-meta">适合有编程基础、想自己探索节奏的用户</div>
          </button>

          <button
            className="lm-mode-card lm-mode-lab"
            onClick={() => onSelect('lab')}
          >
            <div className="lm-card-icon lm-card-icon-accent">
              <FlaskConical size={32} />
            </div>
            <div className="lm-card-badge-new">新 · Beta</div>
            <h3 className="lm-card-title">代码实验室</h3>
            <p className="lm-card-desc">
              AI 识别这个项目属于哪类模型，把它的核心原理做成一个在浏览器里就能跑的简化实验。你改参数 → 看曲线 → 跑完对照原项目的真实代码。
            </p>
            <ul className="lm-card-features">
              <li><Zap size={12} /> 改模型结构 / 学习率 / 噪声，即时看到变化</li>
              <li><Eye size={12} /> 实时看损失曲线、决策边界、采样过程</li>
              <li><GitBranch size={12} /> 实验跑完对照<strong>这个项目</strong>的源码</li>
            </ul>
            <div className="lm-card-action lm-card-action-accent">
              <FlaskConical size={16} />
              <span>进入实验室</span>
            </div>
            <div className="lm-card-meta">适合想"看得到"模型在做什么的学习者</div>
          </button>
        </div>

        <div className="lm-modal-footer">
          <button className="lm-modal-skip" onClick={() => onSelect('explore')}>
            跳过，直接进入项目
          </button>
        </div>
      </div>
    </div>
  );
}
