import { useEffect, useState } from 'react';
import { Map, ArrowRight, PartyPopper } from 'lucide-react';
import GuideAvatar from './GuideAvatar';

export default function ChapterUnlock({ info, guide, onContinue, onBack }) {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setStage(1), 300);
    const t2 = setTimeout(() => setStage(2), 900);
    const t3 = setTimeout(() => setStage(3), 1500);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);

  const badge = info.chapter.finalChallenge.badge;
  const isLast = info.isLastChapter || info.allBookComplete;

  return (
    <div className="am-unlock-overlay">
      <div className="am-unlock-card">
        <div className="am-unlock-confetti" aria-hidden>
          {Array.from({ length: 14 }).map((_, i) => (
            <span key={i} style={{ '--i': i }} />
          ))}
        </div>

        <div className={`am-unlock-icon ${stage >= 1 ? 'is-visible' : ''}`}>
          <PartyPopper size={48} />
        </div>

        <h2 className={`am-unlock-title ${stage >= 1 ? 'is-visible' : ''}`}>
          {isLast ? '全书通关！' : '章节已通关'}
        </h2>

        <p className={`am-unlock-sub ${stage >= 1 ? 'is-visible' : ''}`}>
          第 {info.chapterNo} 章 · {info.chapter.hookTitle}
        </p>

        <div className={`am-unlock-badge ${stage >= 2 ? 'is-visible' : ''}`}>
          <div className="am-unlock-badge-glow" />
          <div className="am-unlock-badge-ring">
            <div className="am-unlock-badge-inner">
              <span className="am-unlock-badge-icon">{badge.icon}</span>
            </div>
          </div>
          <div className="am-unlock-badge-name">「{badge.name}」</div>
          <div className="am-unlock-badge-caption">获得徽章</div>
        </div>

        <div className={`am-unlock-stats ${stage >= 3 ? 'is-visible' : ''}`}>
          <div className="am-unlock-stat">
            <div className="am-unlock-stat-value">{info.correctCount}/{info.total}</div>
            <div className="am-unlock-stat-label">挑战正确</div>
          </div>
          <div className="am-unlock-stat is-xp">
            <div className="am-unlock-stat-value">+{info.xpReward || 0}</div>
            <div className="am-unlock-stat-label">XP 奖励</div>
          </div>
        </div>

        <div className={`am-unlock-guide ${stage >= 3 ? 'is-visible' : ''}`}>
          <GuideAvatar guide={guide} size={40} />
          <p>
            {isLast
              ? `${guide?.name || '向导'}：谢谢你陪我走完这趟！你可以翻开分享卡回味这次旅程。`
              : `${guide?.name || '向导'}：${info.chapter.nextHook || '下一章我会带你去更深的地方。'}`}
          </p>
        </div>

        <div className={`am-unlock-actions ${stage >= 3 ? 'is-visible' : ''}`}>
          <button className="am-unlock-back" onClick={onBack}>
            <Map size={14} />
            <span>回章节地图</span>
          </button>
          <button className="am-unlock-continue" onClick={onContinue}>
            <span>{isLast ? '看完读证书' : '继续下一章'}</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
