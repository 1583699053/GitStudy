import { useEffect, useRef, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { Sigma, ChevronDown } from 'lucide-react';

export default function FormulaBlock({ block }) {
  const mathRef = useRef(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const el = mathRef.current;
    if (!el || !block.latex) return;
    try {
      katex.render(block.latex, el, {
        throwOnError: false,
        displayMode: true,
      });
    } catch {
      el.textContent = block.latex;
    }
    return () => {
      try { el.innerHTML = ''; } catch { /* noop */ }
    };
  }, [block.latex]);

  const hasSymbols = Array.isArray(block.symbols) && block.symbols.length > 0;

  return (
    <div className="am-block am-formula-block">
      <div className="am-formula-header">
        <Sigma size={14} />
        <span>{block.caption || '数学表达式'}</span>
      </div>
      <div className="am-formula-math" ref={mathRef} />
      {hasSymbols && (
        <>
          <button
            className={`am-formula-toggle ${expanded ? 'is-expanded' : ''}`}
            onClick={() => setExpanded(v => !v)}
          >
            <ChevronDown size={14} />
            <span>{expanded ? '收起符号解释' : '每个符号是什么意思？'}</span>
          </button>
          {expanded && (
            <ul className="am-formula-symbols">
              {block.symbols.map((s, i) => (
                <li key={i} className="am-formula-symbol-item">
                  <span className="am-formula-symbol-sym">{s.sym}</span>
                  <span className="am-formula-symbol-meaning">{s.meaning}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
