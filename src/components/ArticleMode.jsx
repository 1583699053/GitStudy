import { useEffect, useState, useCallback, useRef } from 'react';
import { BookOpen, X, Loader, AlertTriangle } from 'lucide-react';
import { generateArticleOutline, generateArticleChapter } from '../api';
import ArticleOutline from './article/ArticleOutline';
import ArticleChapter from './article/ArticleChapter';
import ChapterUnlock from './article/ChapterUnlock';
import BookCompletionCard from './article/BookCompletionCard';

const STORAGE_KEY = (repoFullName) => `article_progress_v1_${repoFullName}`;

function loadProgress(repoFullName) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY(repoFullName));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveProgress(repoFullName, data) {
  try {
    localStorage.setItem(STORAGE_KEY(repoFullName), JSON.stringify(data));
  } catch (e) {
    console.warn('save article progress failed', e);
  }
}

export default function ArticleMode({ codeFiles, repoData, repoName, onExit, onSwitchToExplore }) {
  const [phase, setPhase] = useState('loading-outline');
  const [error, setError] = useState(null);
  const [outline, setOutline] = useState(null);
  const [guide, setGuide] = useState(null);
  const [chapters, setChapters] = useState({});
  const [progress, setProgress] = useState({});
  const [totalXP, setTotalXP] = useState(0);
  const [currentChapterNo, setCurrentChapterNo] = useState(null);
  const [unlockInfo, setUnlockInfo] = useState(null);
  const [showBookComplete, setShowBookComplete] = useState(false);

  const outlineRequestRef = useRef(false);

  useEffect(() => {
    const saved = loadProgress(repoName);
    if (saved) {
      setOutline(saved.outline || null);
      setGuide(saved.guide || null);
      setChapters(saved.chapters || {});
      setProgress(saved.progress || {});
      setTotalXP(saved.totalXP || 0);
      if (saved.outline && saved.guide) setPhase('outline');
    }
  }, [repoName]);

  useEffect(() => {
    document.body.classList.add('article-mode-locked');
    document.documentElement.classList.add('article-mode-locked');
    return () => {
      document.body.classList.remove('article-mode-locked');
      document.documentElement.classList.remove('article-mode-locked');
    };
  }, []);

  useEffect(() => {
    if (phase !== 'loading-outline') return;
    if (outlineRequestRef.current) return;
    if (!codeFiles || codeFiles.length === 0) return;

    outlineRequestRef.current = true;

    const corePaths = (repoData?.coreFiles && repoData.coreFiles.length > 0)
      ? repoData.coreFiles
      : codeFiles.slice(0, 6).map(f => f.path);

    const coreContents = corePaths
      .map(p => {
        const f = codeFiles.find(cf => cf.path === p);
        return f ? { path: p, content: f.content } : null;
      })
      .filter(Boolean);

    if (coreContents.length === 0) {
      setError('未能找到可讲解的核心文件');
      setPhase('error');
      return;
    }

    generateArticleOutline({
      repoName,
      repoFullName: repoName,
      coreFiles: corePaths,
      coreContents,
      readme: repoData?.readme || '',
      summary: repoData?.summary || '',
    })
      .then(result => {
        setOutline(result.chapters);
        setGuide(result.guide);

        const initProgress = {};
        result.chapters.forEach((c, i) => {
          initProgress[c.no] = {
            unlocked: i === 0,
            passed: false,
            xpEarned: 0,
            miniAnswers: {},
            finalAnswers: [],
          };
        });
        setProgress(prev => {
          const merged = { ...initProgress };
          Object.keys(prev).forEach(k => {
            if (merged[k]) merged[k] = { ...merged[k], ...prev[k] };
          });
          return merged;
        });

        setPhase('outline');
      })
      .catch(err => {
        setError(err.message || '目录生成失败');
        setPhase('error');
      })
      .finally(() => {
        outlineRequestRef.current = false;
      });
  }, [phase, codeFiles, repoData, repoName]);

  useEffect(() => {
    if (!outline || !guide) return;
    saveProgress(repoName, { outline, guide, chapters, progress, totalXP });
  }, [outline, guide, chapters, progress, totalXP, repoName]);

  const handleOpenChapter = useCallback(async (chapterNo) => {
    if (chapters[chapterNo]) {
      setCurrentChapterNo(chapterNo);
      setPhase('chapter');
      return;
    }

    setCurrentChapterNo(chapterNo);
    setPhase('loading-chapter');

    const chap = outline.find(c => c.no === chapterNo);
    if (!chap) return;
    const file = codeFiles.find(f => f.path === chap.filePath);
    if (!file) {
      setError(`找不到章节对应的文件：${chap.filePath}`);
      setPhase('error');
      return;
    }

    let previousSummary = '';
    if (chapterNo > 1) {
      const prev = chapters[chapterNo - 1];
      if (prev && prev.mainAnalogy) {
        previousSummary = `上一章《${prev.hookTitle}》的主比喻：${prev.mainAnalogy}`;
      }
    }

    try {
      const result = await generateArticleChapter({
        repoName,
        repoFullName: repoName,
        chapterNo,
        outline,
        guide,
        fileContent: file.content,
        filePath: file.path,
        previousSummary,
      });
      setChapters(prev => ({ ...prev, [chapterNo]: result }));
      setPhase('chapter');
    } catch (err) {
      setError(err.message || '章节生成失败');
      setPhase('error');
    }
  }, [chapters, outline, guide, codeFiles, repoName]);

  const handleMiniAnswer = useCallback((chapterNo, blockIdx, correct) => {
    setProgress(prev => {
      const p = { ...(prev[chapterNo] || {}) };
      p.miniAnswers = { ...(p.miniAnswers || {}), [blockIdx]: correct };
      if (correct && !(prev[chapterNo]?.miniAnswers?.[blockIdx])) {
        p.xpEarned = (p.xpEarned || 0) + 10;
        setTotalXP(xp => xp + 10);
      }
      return { ...prev, [chapterNo]: p };
    });
  }, []);

  const handleChapterComplete = useCallback((chapterNo, answers, correctCount) => {
    const chap = chapters[chapterNo];
    if (!chap) return;

    const passed = correctCount >= chap.finalChallenge.passThreshold;
    const alreadyPassed = progress[chapterNo]?.passed;
    const xpReward = passed && !alreadyPassed ? 50 : 0;

    setProgress(prev => {
      const p = { ...(prev[chapterNo] || {}) };
      p.finalAnswers = answers;
      p.passed = passed || alreadyPassed;
      p.xpEarned = (p.xpEarned || 0) + xpReward;

      const next = { ...prev, [chapterNo]: p };
      if (passed) {
        const nextCh = outline.find(c => c.no === chapterNo + 1);
        if (nextCh) {
          next[nextCh.no] = { ...(next[nextCh.no] || {}), unlocked: true };
        }
      }
      return next;
    });

    if (xpReward > 0) setTotalXP(xp => xp + xpReward);

    if (passed) {
      const allPassed = outline.every(c => {
        if (c.no === chapterNo) return true;
        return progress[c.no]?.passed;
      });

      setUnlockInfo({
        chapterNo,
        chapter: chap,
        correctCount,
        total: chap.finalChallenge.questions.length,
        xpReward,
        isLastChapter: chapterNo === outline.length,
        allBookComplete: allPassed,
      });
      setPhase('unlock');
    }
  }, [chapters, progress, outline]);

  const handleContinueFromUnlock = useCallback(() => {
    const info = unlockInfo;
    setUnlockInfo(null);

    if (info?.allBookComplete) {
      setShowBookComplete(true);
      setPhase('outline');
      return;
    }

    const nextNo = (info?.chapterNo || 0) + 1;
    const nextCh = outline.find(c => c.no === nextNo);
    if (nextCh) {
      handleOpenChapter(nextNo);
    } else {
      setPhase('outline');
    }
  }, [unlockInfo, outline, handleOpenChapter]);

  const handleBackToOutline = useCallback(() => {
    setCurrentChapterNo(null);
    setPhase('outline');
  }, []);

  const completedCount = Object.values(progress).filter(p => p?.passed).length;
  const totalCount = outline?.length || 0;

  return (
    <div className="am-root">
      <div className="am-topbar">
        <button className="am-topbar-btn" onClick={onSwitchToExplore} title="切换到自主探索">
          <X size={18} />
          <span>关闭</span>
        </button>
        <div className="am-topbar-title">
          <BookOpen size={16} />
          <span>代码杂志</span>
          <span className="am-topbar-repo">· {repoName}</span>
        </div>
        <div className="am-topbar-stats">
          {outline && (
            <>
              <span className="am-stat">
                <span className="am-stat-value">{completedCount}/{totalCount}</span>
                <span className="am-stat-label">章</span>
              </span>
              <span className="am-stat am-stat-xp">
                <span className="am-stat-value">{totalXP}</span>
                <span className="am-stat-label">XP</span>
              </span>
            </>
          )}
        </div>
      </div>

      <div className="am-body">
        {phase === 'loading-outline' && (
          <LoadingState label="向导正在为你准备这本书的目录..." />
        )}

        {phase === 'error' && (
          <ErrorState
            message={error}
            onRetry={() => { setError(null); setPhase('loading-outline'); }}
            onExit={onSwitchToExplore}
          />
        )}

        {(phase === 'outline' || phase === 'loading-chapter') && outline && guide && (
          <>
            <ArticleOutline
              outline={outline}
              guide={guide}
              progress={progress}
              totalXP={totalXP}
              onOpen={handleOpenChapter}
              loadingChapterNo={phase === 'loading-chapter' ? currentChapterNo : null}
            />
            {showBookComplete && (
              <BookCompletionCard
                repoName={repoName}
                guide={guide}
                outline={outline}
                totalXP={totalXP}
                onClose={() => setShowBookComplete(false)}
              />
            )}
          </>
        )}

        {phase === 'chapter' && currentChapterNo && chapters[currentChapterNo] && guide && (() => {
          const currentOutlineItem = outline.find(c => c.no === currentChapterNo);
          const currentFilePath = currentOutlineItem?.filePath || '';
          const currentFullFile = codeFiles.find(f => f.path === currentFilePath)?.content || '';
          return (
            <ArticleChapter
              article={chapters[currentChapterNo]}
              guide={guide}
              progress={progress[currentChapterNo] || {}}
              filePath={currentFilePath}
              fullFileContent={currentFullFile}
              onMiniAnswer={(blockIdx, correct) => handleMiniAnswer(currentChapterNo, blockIdx, correct)}
              onComplete={(answers, correctCount) => handleChapterComplete(currentChapterNo, answers, correctCount)}
              onBack={handleBackToOutline}
              hasNext={!!outline.find(c => c.no === currentChapterNo + 1)}
            />
          );
        })()}

        {phase === 'unlock' && unlockInfo && (
          <ChapterUnlock
            info={unlockInfo}
            guide={guide}
            onContinue={handleContinueFromUnlock}
            onBack={handleBackToOutline}
          />
        )}
      </div>
    </div>
  );
}

function LoadingState({ label }) {
  return (
    <div className="am-loading">
      <div className="am-loading-orb">
        <Loader className="am-spin" size={40} />
      </div>
      <div className="am-loading-label">{label}</div>
      <div className="am-loading-sub">AI 正在思考，这可能需要 10-30 秒</div>
    </div>
  );
}

function ErrorState({ message, onRetry, onExit }) {
  return (
    <div className="am-error">
      <div className="am-error-icon">
        <AlertTriangle size={48} />
      </div>
      <div className="am-error-title">出了点问题</div>
      <div className="am-error-msg">{message}</div>
      <div className="am-error-actions">
        <button className="am-error-retry" onClick={onRetry}>重试</button>
        <button className="am-error-exit" onClick={onExit}>回到自主探索</button>
      </div>
    </div>
  );
}
