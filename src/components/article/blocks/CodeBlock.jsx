import { Fragment, useEffect, useMemo, useState, useRef } from 'react';
import hljs from 'highlight.js/lib/core';
import python from 'highlight.js/lib/languages/python';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import bash from 'highlight.js/lib/languages/bash';
import json from 'highlight.js/lib/languages/json';
import xml from 'highlight.js/lib/languages/xml';
import cpp from 'highlight.js/lib/languages/cpp';
import java from 'highlight.js/lib/languages/java';
import go from 'highlight.js/lib/languages/go';
import rust from 'highlight.js/lib/languages/rust';
import { FileCode2, X } from 'lucide-react';
import 'highlight.js/styles/atom-one-dark.css';

hljs.registerLanguage('python', python);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('tsx', typescript);
hljs.registerLanguage('jsx', javascript);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('shell', bash);
hljs.registerLanguage('json', json);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('c', cpp);
hljs.registerLanguage('java', java);
hljs.registerLanguage('go', go);
hljs.registerLanguage('rust', rust);

export default function CodeBlock({ block, guide, fullFileContent, filePath }) {
  const lang = block.language || 'plaintext';
  const code = block.code || '';
  const startLine = Math.max(1, Number(block.startLine) || 1);
  const lines = useMemo(() => code.split('\n'), [code]);
  const [selectedLine, setSelectedLine] = useState(null);
  const [showFullFile, setShowFullFile] = useState(false);
  const bubbleRef = useRef(null);

  const commentMap = useMemo(() => {
    const map = {};
    (block.lineComments || []).forEach(lc => {
      map[Number(lc.line)] = lc;
    });
    return map;
  }, [block.lineComments]);

  const hasAnyComment = Object.keys(commentMap).length > 0;

  const highlightedLines = useMemo(() => {
    return lines.map(line => {
      try {
        const { value } = hljs.highlight(line || ' ', { language: lang, ignoreIllegals: true });
        return value || '&nbsp;';
      } catch {
        return line
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;') || '&nbsp;';
      }
    });
  }, [lines, lang]);

  useEffect(() => {
    if (!selectedLine) return;
    if (bubbleRef.current) {
      bubbleRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    const onClick = (e) => {
      if (e.target.closest?.('.am-code-line')) return;
      if (bubbleRef.current && bubbleRef.current.contains(e.target)) return;
      setSelectedLine(null);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [selectedLine]);

  useEffect(() => {
    if (!showFullFile) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setShowFullFile(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [showFullFile]);

  return (
    <div className="am-block am-code-block">
      {block.caption && (
        <div className="am-code-caption">
          <span className="am-code-caption-lang">{lang}</span>
          <span>{block.caption}</span>
          {fullFileContent && (
            <button
              type="button"
              className="am-code-view-full"
              onClick={() => setShowFullFile(true)}
              title={`查看完整文件 ${filePath || ''}`}
            >
              <FileCode2 size={13} />
              <span>看完整文件</span>
            </button>
          )}
        </div>
      )}
      {hasAnyComment ? (
        <div className="am-code-hint">
          <span className="am-code-hint-dot" />
          <span>点击有标记的代码行看 {guide?.name || '向导'} 的讲解</span>
        </div>
      ) : null}
      <pre className="am-code-pre hljs">
        <code>
          {lines.map((_, i) => {
            const lineNo = startLine + i;
            const comment = commentMap[lineNo];
            const isSelected = selectedLine === lineNo;
            const hasComment = !!comment;

            return (
              <Fragment key={i}>
                <div
                  className={`am-code-line ${hasComment ? 'has-comment' : ''} ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => hasComment && setSelectedLine(isSelected ? null : lineNo)}
                >
                  <span className="am-code-line-no">{lineNo}</span>
                  <span
                    className="am-code-line-content"
                    dangerouslySetInnerHTML={{ __html: highlightedLines[i] }}
                  />
                  {hasComment && (
                    <span className="am-code-line-tag" aria-hidden>
                      {comment.tag || '💬'}
                    </span>
                  )}
                </div>
                {isSelected && comment && (
                  <div ref={bubbleRef} className="am-code-bubble am-code-bubble-inline">
                    <div className="am-code-bubble-head">
                      <span className="am-code-bubble-tag">{comment.tag || '💬'}</span>
                      <span>{guide?.name || '向导'} 讲第 {lineNo} 行</span>
                      <button
                        className="am-code-bubble-close"
                        onClick={(e) => { e.stopPropagation(); setSelectedLine(null); }}
                        aria-label="关闭"
                      >
                        ×
                      </button>
                    </div>
                    <div className="am-code-bubble-body">{comment.comment}</div>
                  </div>
                )}
              </Fragment>
            );
          })}
        </code>
      </pre>

      {showFullFile && fullFileContent && (
        <FullFileOverlay
          content={fullFileContent}
          filePath={filePath}
          language={lang}
          highlightLines={Object.keys(commentMap).map(Number)}
          commentMap={commentMap}
          onClose={() => setShowFullFile(false)}
        />
      )}
    </div>
  );
}

function FullFileOverlay({ content, filePath, language, highlightLines, commentMap, onClose }) {
  const overlayRef = useRef(null);
  const lines = useMemo(() => String(content || '').split('\n'), [content]);
  const highlightedLines = useMemo(() => {
    return lines.map(line => {
      try {
        const { value } = hljs.highlight(line || ' ', { language, ignoreIllegals: true });
        return value || '&nbsp;';
      } catch {
        return (line || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;') || '&nbsp;';
      }
    });
  }, [lines, language]);

  useEffect(() => {
    if (!highlightLines || highlightLines.length === 0) return;
    const first = Math.min(...highlightLines);
    const target = document.getElementById(`am-full-line-${first}`);
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'auto' });
    }
  }, [highlightLines]);

  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;
    const onWheel = (e) => {
      if (!e.target.closest('.am-fullfile-pre')) {
        e.preventDefault();
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <div className="am-fullfile-overlay" ref={overlayRef} onClick={onClose}>
      <div className="am-fullfile-panel" onClick={(e) => e.stopPropagation()}>
        <header className="am-fullfile-head">
          <div className="am-fullfile-title">
            <FileCode2 size={16} />
            <span>{filePath || '完整文件'}</span>
            <span className="am-fullfile-meta">{lines.length} 行</span>
          </div>
          <button className="am-fullfile-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </header>
        <pre className="am-fullfile-pre hljs">
          <code>
            {lines.map((_, i) => {
              const lineNo = i + 1;
              const comment = commentMap[lineNo];
              const hasComment = !!comment;
              return (
                <div
                  key={i}
                  id={`am-full-line-${lineNo}`}
                  className={`am-code-line ${hasComment ? 'has-comment is-selected' : ''}`}
                >
                  <span className="am-code-line-no">{lineNo}</span>
                  <span
                    className="am-code-line-content"
                    dangerouslySetInnerHTML={{ __html: highlightedLines[i] }}
                  />
                  {hasComment && (
                    <span className="am-code-line-tag">{comment.tag || '💬'}</span>
                  )}
                </div>
              );
            })}
          </code>
        </pre>
      </div>
    </div>
  );
}
