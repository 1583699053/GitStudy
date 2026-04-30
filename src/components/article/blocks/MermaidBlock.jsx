import { useEffect, useMemo, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { GitBranch } from 'lucide-react';

const DIAGRAM_TYPE_RE = /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|journey|gantt|pie|gitGraph|mindmap|timeline|quadrantChart|C4Context|requirementDiagram|xychart|sankey-beta)\b/i;

function normalizeMermaidCode(raw) {
  if (!raw) return '';
  let code = String(raw).trim();
  code = code.replace(/^```(?:mermaid)?\s*/i, '').replace(/```\s*$/, '').trim();
  if (!DIAGRAM_TYPE_RE.test(code)) {
    code = `graph TD\n${code}`;
  }
  return code;
}

const MERMAID_FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

let mermaidInit = false;
function ensureMermaidInit() {
  if (mermaidInit) return;
  mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    securityLevel: 'loose',
    fontFamily: MERMAID_FONT,
    fontSize: 14,
    flowchart: {
      htmlLabels: false,
      nodeSpacing: 40,
      rankSpacing: 55,
      padding: 18,
      useMaxWidth: true,
      curve: 'basis',
    },
    themeVariables: {
      fontFamily: MERMAID_FONT,
      fontSize: '14px',
      primaryColor: '#ede9fe',
      primaryTextColor: '#1e293b',
      primaryBorderColor: '#7c3aed',
      lineColor: '#7c3aed',
      secondaryColor: '#dbeafe',
      tertiaryColor: '#fef3c7',
      background: '#fafafa',
      nodeBorder: '#7c3aed',
    },
  });
  mermaidInit = true;
}

let idCounter = 0;

export default function MermaidBlock({ block }) {
  const figureRef = useRef(null);
  const svgSlotRef = useRef(null);
  const [rendered, setRendered] = useState(false);
  const [error, setError] = useState(null);
  const [inView, setInView] = useState(false);

  const code = useMemo(() => normalizeMermaidCode(block.code), [block.code]);

  useEffect(() => {
    const el = figureRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          setInView(true);
          io.disconnect();
          break;
        }
      }
    }, { rootMargin: '80px', threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || rendered || error) return;
    if (!code) return;

    let canceled = false;

    (async () => {
      ensureMermaidInit();
      const id = `am-mermaid-${++idCounter}`;

      let finalCode = code;
      try {
        await mermaid.parse(finalCode);
      } catch {
        const stripped = finalCode
          .split('\n')
          .map(l => l.replace(/[（）]/g, ''))
          .map(l => l.replace(/[，,]$/g, ''))
          .filter(l => l.trim().length > 0)
          .join('\n');
        finalCode = DIAGRAM_TYPE_RE.test(stripped) ? stripped : `graph TD\n${stripped}`;
      }

      try {
        const { svg } = await mermaid.render(id, finalCode);
        if (canceled) return;
        const slot = svgSlotRef.current;
        if (slot) {
          slot.innerHTML = svg;
          setRendered(true);
        }
      } catch (err) {
        if (canceled) return;
        console.warn('[mermaid render]', err, 'code:', finalCode);
        setError(err?.message || '图渲染失败');
      }
    })();

    return () => {
      canceled = true;
    };
  }, [inView, rendered, error, code]);

  useEffect(() => {
    return () => {
      const slot = svgSlotRef.current;
      if (slot) {
        try { slot.innerHTML = ''; } catch { /* noop */ }
      }
    };
  }, []);

  return (
    <figure className="am-block am-mermaid-block" ref={figureRef}>
      <figcaption className="am-mermaid-caption">
        <GitBranch size={14} />
        <span>{block.caption || '示意图'}</span>
      </figcaption>
      <div className={`am-mermaid-container ${rendered ? 'is-rendered' : ''}`}>
        <div className="am-mermaid-svg-slot" ref={svgSlotRef} aria-hidden={!rendered} />
        {!rendered && !error && (
          <div className="am-mermaid-skeleton">
            <span>图即将绘制...</span>
          </div>
        )}
        {error && (
          <div className="am-mermaid-error">图渲染失败：{error}</div>
        )}
      </div>
    </figure>
  );
}
