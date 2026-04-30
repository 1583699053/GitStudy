import { Lock, CheckCircle2, Play, Loader, Clock } from 'lucide-react';
import GuideAvatar from './GuideAvatar';

export default function ArticleOutline({ outline, guide, progress, totalXP, onOpen, loadingChapterNo }) {
  const completedCount = outline.filter(c => progress[c.no]?.passed).length;
  const totalCount = outline.length;
  const pctCompleted = Math.round((completedCount / totalCount) * 100);

  return (
    <div className="am-outline">
      <section className="am-guide-intro">
        <div className="am-guide-avatar-wrap">
          <GuideAvatar guide={guide} size={96} />
        </div>
        <div className="am-guide-meta">
          <div className="am-guide-badge">
            <span>本书向导</span>
          </div>
          <h1 className="am-guide-name">
            {guide.name}
            <span className="am-guide-role">· {guide.role}</span>
          </h1>
          <p className="am-guide-persona">{guide.persona}</p>
          {guide.tagline && (
            <p className="am-guide-tagline">"{guide.tagline}"</p>
          )}
        </div>
      </section>

      <section className="am-book-status">
        <div className="am-book-status-row">
          <div className="am-book-status-item">
            <div className="am-book-status-value">{completedCount}/{totalCount}</div>
            <div className="am-book-status-label">章节已通关</div>
          </div>
          <div className="am-book-status-item">
            <div className="am-book-status-value">{totalXP}</div>
            <div className="am-book-status-label">累积 XP</div>
          </div>
          <div className="am-book-status-item">
            <div className="am-book-status-value">{pctCompleted}%</div>
            <div className="am-book-status-label">全书进度</div>
          </div>
        </div>
        <div className="am-book-progress">
          <div className="am-book-progress-fill" style={{ width: `${pctCompleted}%` }} />
        </div>
      </section>

      <section className="am-chapter-map">
        <h2 className="am-section-title">
          <span className="am-section-title-no">01</span>
          <span>章节地图</span>
        </h2>
        <div className="am-chapter-list">
          {outline.map((chapter, idx) => {
            const p = progress[chapter.no] || {};
            const isLocked = !p.unlocked;
            const isPassed = !!p.passed;
            const isLoading = loadingChapterNo === chapter.no;
            const isCurrent = !isLocked && !isPassed;

            return (
              <button
                key={chapter.no}
                className={`am-chapter-card ${isLocked ? 'is-locked' : ''} ${isPassed ? 'is-passed' : ''} ${isCurrent ? 'is-current' : ''}`}
                disabled={isLocked || isLoading}
                onClick={() => onOpen(chapter.no)}
              >
                <div className="am-chapter-card-index">
                  <span className="am-chapter-card-no">第 {chapter.no} 章</span>
                  {isPassed && <CheckCircle2 size={16} className="am-chapter-status-icon" />}
                  {isLocked && <Lock size={14} className="am-chapter-status-icon" />}
                </div>

                <h3 className="am-chapter-card-title">
                  {chapter.hookTitle}
                </h3>
                <p className="am-chapter-card-subtitle">{chapter.subtitle}</p>

                {chapter.coreQuestion && !isLocked && (
                  <p className="am-chapter-card-question">
                    <span className="am-chapter-card-q-mark">Q</span>
                    {chapter.coreQuestion}
                  </p>
                )}

                <div className="am-chapter-card-footer">
                  <div className="am-chapter-card-meta">
                    <Clock size={12} />
                    <span>约 {chapter.estimatedMinutes} 分钟</span>
                  </div>

                  {isLoading ? (
                    <div className="am-chapter-card-action is-loading">
                      <Loader size={14} className="am-spin" />
                      <span>生成中</span>
                    </div>
                  ) : isLocked ? (
                    <div className="am-chapter-card-action is-locked">
                      <Lock size={12} />
                      <span>通关前一章解锁</span>
                    </div>
                  ) : isPassed ? (
                    <div className="am-chapter-card-action is-passed">
                      <span>重读</span>
                      <span className="am-chapter-card-arrow">→</span>
                    </div>
                  ) : (
                    <div className="am-chapter-card-action">
                      <Play size={12} />
                      <span>开始阅读</span>
                    </div>
                  )}
                </div>

                <div className="am-chapter-card-line" aria-hidden>
                  {idx < outline.length - 1 && <div className="am-chapter-card-line-inner" />}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
