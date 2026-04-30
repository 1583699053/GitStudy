import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown } from 'lucide-react';
import GuideAvatar from './GuideAvatar';
import IntroBlock from './blocks/IntroBlock';
import TextBlock from './blocks/TextBlock';
import AnalogyBlock from './blocks/AnalogyBlock';
import CodeBlock from './blocks/CodeBlock';
import FormulaBlock from './blocks/FormulaBlock';
import MermaidBlock from './blocks/MermaidBlock';
import MiniChallengeBlock from './blocks/MiniChallengeBlock';
import FinalChallengeBlock from './blocks/FinalChallengeBlock';

export default function ArticleChapter({ article, guide, progress, filePath, fullFileContent, onMiniAnswer, onComplete, onBack, hasNext }) {
  const bodyRef = useRef(null);
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = el;
      const max = scrollHeight - clientHeight;
      const pct = max > 0 ? (scrollTop / max) * 100 : 0;
      setScrollPct(Math.min(100, Math.max(0, pct)));
    };
    el.addEventListener('scroll', onScroll);
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [article.chapterNo]);

  const scrollToFinal = () => {
    const finalEl = bodyRef.current?.querySelector('.am-final-challenge');
    if (finalEl) finalEl.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="am-chapter">
      <div className="am-chapter-progress">
        <div className="am-chapter-progress-fill" style={{ width: `${scrollPct}%` }} />
      </div>

      <div className="am-chapter-topbar">
        <button className="am-chapter-back" onClick={onBack}>
          <ArrowLeft size={16} />
          <span>章节地图</span>
        </button>
        <div className="am-chapter-topbar-title">
          第 {article.chapterNo} 章 · {article.hookTitle}
        </div>
        <button className="am-chapter-jump" onClick={scrollToFinal} title="跳到章末挑战">
          <span>通关挑战</span>
          <ChevronDown size={14} />
        </button>
      </div>

      <div className="am-chapter-body" ref={bodyRef}>
        <header className="am-chapter-hero">
          <div className="am-chapter-hero-no">CHAPTER {String(article.chapterNo).padStart(2, '0')}</div>
          <h1 className="am-chapter-hero-title">{article.hookTitle}</h1>
          <p className="am-chapter-hero-subtitle">{article.subtitle}</p>
          {article.mainAnalogy && (
            <p className="am-chapter-hero-analogy">
              <span>本章核心比喻</span>
              <em>{article.mainAnalogy}</em>
            </p>
          )}
          <div className="am-chapter-hero-guide">
            <GuideAvatar guide={guide} size={40} />
            <div>
              <div className="am-chapter-hero-guide-name">{guide.name} <span>· {guide.role}</span></div>
              <div className="am-chapter-hero-guide-persona">{guide.persona}</div>
            </div>
          </div>
        </header>

        <div className="am-chapter-blocks">
          {article.blocks.map((block, idx) => {
            switch (block.type) {
              case 'intro':
                return <IntroBlock key={idx} block={block} guide={guide} />;
              case 'text':
                return <TextBlock key={idx} block={block} />;
              case 'analogy':
                return <AnalogyBlock key={idx} block={block} guide={guide} />;
              case 'code':
                return (
                  <CodeBlock
                    key={idx}
                    block={block}
                    guide={guide}
                    filePath={filePath}
                    fullFileContent={fullFileContent}
                  />
                );
              case 'formula':
                return <FormulaBlock key={idx} block={block} />;
              case 'mermaid':
                return <MermaidBlock key={idx} block={block} />;
              case 'miniChallenge':
                return (
                  <MiniChallengeBlock
                    key={idx}
                    block={block}
                    guide={guide}
                    answered={progress.miniAnswers?.[idx]}
                    onAnswer={(correct) => onMiniAnswer(idx, correct)}
                  />
                );
              default:
                return null;
            }
          })}
        </div>

        {article.finalChallenge?.questions?.length > 0 && (
          <FinalChallengeBlock
            finalChallenge={article.finalChallenge}
            nextHook={article.nextHook}
            previousAnswers={progress.finalAnswers}
            alreadyPassed={progress.passed}
            guide={guide}
            onSubmit={onComplete}
            hasNext={hasNext}
          />
        )}

        <div className="am-chapter-bottom-space" />
      </div>
    </div>
  );
}
