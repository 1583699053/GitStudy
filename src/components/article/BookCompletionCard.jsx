import { X, Award, Clock } from 'lucide-react';
import GuideAvatar from './GuideAvatar';

export default function BookCompletionCard({ repoName, guide, outline, totalXP, onClose }) {
  const badges = outline
    .map(c => c.finalChallenge?.badge)
    .filter(Boolean);

  const totalMinutes = outline.reduce((s, c) => s + (c.estimatedMinutes || 0), 0);
  const date = new Date().toLocaleDateString('zh-CN');

  return (
    <div className="am-bc-overlay" onClick={onClose}>
      <div className="am-bc-card" onClick={(e) => e.stopPropagation()}>
        <button className="am-bc-close" onClick={onClose} aria-label="关闭">
          <X size={18} />
        </button>

        <div className="am-bc-stamp">
          <span>完读证书</span>
          <span className="am-bc-stamp-sub">CERTIFICATE</span>
        </div>

        <div className="am-bc-header">
          <div className="am-bc-title">你读完了</div>
          <h2 className="am-bc-repo">{repoName}</h2>
          <p className="am-bc-sub">一本由 AI 改写成叙事的"代码杂志"</p>
        </div>

        <div className="am-bc-guide">
          <GuideAvatar guide={guide} size={72} />
          <div>
            <div className="am-bc-guide-lead">由 {guide?.name} 带领</div>
            <div className="am-bc-guide-tag">{guide?.role} · {guide?.tagline}</div>
          </div>
        </div>

        <div className="am-bc-stats">
          <div className="am-bc-stat">
            <Award size={16} />
            <span><strong>{badges.length}</strong> 枚徽章</span>
          </div>
          <div className="am-bc-stat">
            <Clock size={16} />
            <span>约 <strong>{totalMinutes}</strong> 分钟</span>
          </div>
          <div className="am-bc-stat">
            <strong>{totalXP}</strong>
            <span>累积 XP</span>
          </div>
        </div>

        <div className="am-bc-badges">
          <div className="am-bc-badges-title">你收集的徽章</div>
          <div className="am-bc-badges-grid">
            {badges.map((b, i) => (
              <div key={i} className="am-bc-badge" title={b.name}>
                <span className="am-bc-badge-icon">{b.icon}</span>
                <span className="am-bc-badge-name">{b.name}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="am-bc-footer">
          <div className="am-bc-watermark">GitStudy · 代码杂志</div>
          <div className="am-bc-date">{date}</div>
        </div>
      </div>
    </div>
  );
}
