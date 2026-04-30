// 幻灯片内容块组件
import { useState, useEffect, useRef } from 'react';
import mermaid from 'mermaid';
import hljs from 'highlight.js/lib/core';
import python from 'highlight.js/lib/languages/python';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import cpp from 'highlight.js/lib/languages/cpp';
import java from 'highlight.js/lib/languages/java';
import bash from 'highlight.js/lib/languages/bash';
import json from 'highlight.js/lib/languages/json';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import sql from 'highlight.js/lib/languages/sql';
import go from 'highlight.js/lib/languages/go';
import rust from 'highlight.js/lib/languages/rust';

// 注册语言
hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('c', cpp);
hljs.registerLanguage('java', java);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('shell', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('json', json);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('css', css);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('go', go);
hljs.registerLanguage('rust', rust);

// 初始化 mermaid
mermaid.initialize({
  startOnLoad: false,
  securityLevel: 'loose',
  theme: 'default',
  themeVariables: {
    primaryColor: '#ede9fe', primaryTextColor: '#1e293b', primaryBorderColor: '#7c3aed',
    lineColor: '#94a3b8', secondaryColor: '#f1f5f9', tertiaryColor: '#f8fafc',
    background: '#ffffff', mainBkg: '#ede9fe', nodeBorder: '#7c3aed',
    clusterBkg: 'rgba(79,70,229,0.05)', titleColor: '#1e293b', edgeLabelBackground: '#ffffff'
  },
  flowchart: { curve: 'basis', padding: 10 },
  sequence: { useMaxWidth: true },
  fontSize: 14,
  suppressErrorRendering: true
});

const API_BASE = import.meta.env.VITE_API_BASE || '';

// CodeBlock
export function CodeBlock({ code, language }) {
  const codeRef = useRef(null);
  useEffect(() => {
    if (!codeRef.current || !code) return;
    const raw = code.replace(/\\n/g, '\n');
    try {
      const lang = language?.toLowerCase() || '';
      const result = lang && hljs.getLanguage(lang)
        ? hljs.highlight(raw, { language: lang })
        : hljs.highlightAuto(raw);
      codeRef.current.innerHTML = result.value;
    } catch { codeRef.current.textContent = raw; }
  }, [code, language]);

  return (
    <div className="slide-code-block">
      {language && <div className="slide-code-lang">{language}</div>}
      <pre><code ref={codeRef} className="hljs" /></pre>
    </div>
  );
}


// SlideImage
const imageCache = {};

export function SlideImage({ prompt, cachedUrl }) {
  const [src, setSrc] = useState(cachedUrl || '');
  const [loading, setLoading] = useState(!cachedUrl);

  useEffect(() => {
    if (cachedUrl || !prompt) { setLoading(false); return; }
    const cacheKey = prompt.trim();
    if (imageCache[cacheKey]) { setSrc(imageCache[cacheKey]); setLoading(false); return; }

    let cancelled = false;
    const generate = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/file/explain`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'image', prompt: cacheKey })
        });
        const data = await res.json();
        const url = data?.url || '';
        if (url) imageCache[cacheKey] = url;
        if (!cancelled) { setSrc(url); setLoading(false); }
      } catch { if (!cancelled) setLoading(false); }
    };
    generate();
    return () => { cancelled = true; };
  }, [prompt, cachedUrl]);

  if (loading) return <div className="slide-image-placeholder"><div className="slide-image-spinner" /><span className="slide-image-hint">AI 生图中...</span></div>;
  if (!src) return <div className="slide-image-placeholder"><span>🖼</span></div>;
  return <div className="slide-image-wrapper"><img src={src} alt={prompt} loading="lazy" /></div>;
}

// 常规清洗：保留原有的一堆 heuristic（去标点、去中文 id、补 graph TD 等）
function sanitizeMermaidCode(raw) {
  let code = typeof raw === 'string' ? raw : String(raw);
  code = code.replace(/\\n/g, '\n').replace(/：/g, ':').replace(/（/g, '(').replace(/）/g, ')').replace(/【/g, '[').replace(/】/g, ']').trim();
  code = code.replace(/^```mermaid\s*/i, '').replace(/```\s*$/, '').trim();
  code = code.split('\n').filter(l => !/^\s*(style |classDef |%%|click |end$)/.test(l.trim())).join('\n');
  const zhMap = {};
  let zhIdx = 0;
  code = code.replace(/([\u4e00-\u9fff\u3400-\u4dbf]+[^\n\[\](){}|>-]*)/g, (match) => {
    if (!zhMap[match]) zhMap[match] = `Node${++zhIdx}`;
    return zhMap[match];
  });
  code = code.replace(/\[([^\]"]*[,;:()][^\]"]*)\]/g, '["$1"]');
  code = code.split('\n').filter(l => l.trim() !== '').join('\n');
  const firstLine = code.split('\n')[0]?.trim() || '';
  const validStarts = ['graph ', 'graph\n', 'flowchart ', 'sequenceDiagram', 'classDiagram', 'stateDiagram', 'erDiagram', 'gantt', 'pie', 'gitGraph', 'mindmap', 'timeline', 'journey', 'quadrantChart', 'xychart', 'block-beta', 'sankey-beta'];
  if (!validStarts.some(s => firstLine.startsWith(s))) code = 'graph TD\n' + code;
  code = code.replace(/\|([^|]*)\|/g, (match, label) => '|' + label.replace(/[<>{}]/g, ' ').trim() + '|');
  return code;
}

// 兜底方案：第一轮 render 挂了就用这个。
// 只抓 arrow 关系，节点 id 全部重命名为 N1/N2...，生成最小最稳的 graph TD
function rebuildMinimalMermaid(raw) {
  const text = String(raw).replace(/\\n/g, '\n');
  const nodes = {};
  const edges = [];
  const idMap = {};
  let nextId = 1;
  const makeId = (rawId) => {
    const k = (rawId || '').trim();
    if (!k) return null;
    if (idMap[k]) return idMap[k];
    const newId = `N${nextId++}`;
    idMap[k] = newId;
    return newId;
  };
  const cleanLabel = (s) => (s || '').replace(/["`]/g, '').replace(/[,;:()\[\]{}|<>]/g, ' ').replace(/\s+/g, ' ').trim();
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || /^(graph|flowchart|style|classDef|subgraph|end|click|%%)/i.test(trimmed)) continue;
    const m = trimmed.match(/^([^\s\[\]\-=>.]+)(?:\[([^\]]*)\])?\s*(?:-->|--\>|-\.->|==>|~~>)\s*(?:\|([^|]*)\|\s*)?([^\s\[\]\-=>.]+)(?:\[([^\]]*)\])?/);
    if (!m) continue;
    const [, fromRaw, fromLabel, edgeLabel, toRaw, toLabel] = m;
    const from = makeId(fromRaw);
    const to = makeId(toRaw);
    if (!from || !to) continue;
    if (fromLabel) nodes[from] = cleanLabel(fromLabel) || cleanLabel(fromRaw) || from;
    else if (!nodes[from]) nodes[from] = cleanLabel(fromRaw) || from;
    if (toLabel) nodes[to] = cleanLabel(toLabel) || cleanLabel(toRaw) || to;
    else if (!nodes[to]) nodes[to] = cleanLabel(toRaw) || to;
    edges.push([from, to, cleanLabel(edgeLabel)]);
  }
  if (edges.length === 0) return '';
  const lines = ['graph TD'];
  for (const [id, label] of Object.entries(nodes)) {
    lines.push(`  ${id}["${label || id}"]`);
  }
  for (const [from, to, edge] of edges) {
    if (edge) lines.push(`  ${from} -->|${edge}| ${to}`);
    else lines.push(`  ${from} --> ${to}`);
  }
  return lines.join('\n');
}

// MermaidBlock
export function MermaidBlock({ content }) {
  const [svgHtml, setSvgHtml] = useState('');

  useEffect(() => {
    let cancelled = false;
    const tryRender = async (code) => {
      const id = `mermaid-${Math.random().toString(36).slice(2, 8)}`;
      const { svg } = await mermaid.render(id, code);
      return svg;
    };
    const run = async () => {
      try {
        const svg = await tryRender(sanitizeMermaidCode(content));
        if (!cancelled) setSvgHtml(svg);
        return;
      } catch (e1) {
        console.warn('Mermaid render failed, retrying with minimal rebuild:', e1.message);
      }
      const minimal = rebuildMinimalMermaid(content);
      if (!minimal) {
        if (!cancelled) setSvgHtml('');
        return;
      }
      try {
        const svg = await tryRender(minimal);
        if (!cancelled) setSvgHtml(svg);
      } catch (e2) {
        console.warn('Mermaid minimal rebuild also failed:', e2.message);
        if (!cancelled) setSvgHtml('');
      }
    };
    run();
    return () => { cancelled = true; };
  }, [content]);

  if (!svgHtml) return <div className="slide-mermaid-fallback"><MermaidFallback content={content} /></div>;
  return <div className="slide-mermaid"><div dangerouslySetInnerHTML={{ __html: svgHtml }} className="slide-mermaid-inner" /></div>;
}

function MermaidFallback({ content }) {
  const raw = typeof content === 'string' ? content : String(content);
  const text = raw.replace(/\\n/g, '\n');
  const nodes = [];
  const nodeLabels = {};

  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    const arrowMatch = trimmed.match(/^(\w+)(?:\[([^\]]*)\])?\s*(?:-->|--\>|-.->|==>)\s*(?:\|([^|]*)\|\s*)?(\w+)(?:\[([^\]]*)\])?/);
    if (arrowMatch) {
      const [, fromId, fromLabel, , toId, toLabel] = arrowMatch;
      if (fromLabel) nodeLabels[fromId] = fromLabel;
      if (toLabel) nodeLabels[toId] = toLabel;
      if (!nodes.includes(fromId)) nodes.push(fromId);
      if (!nodes.includes(toId)) nodes.push(toId);
      continue;
    }
    const nodeMatch = trimmed.match(/^(\w+)\[([^\]]*)\]/);
    if (nodeMatch) {
      const [, id, label] = nodeMatch;
      nodeLabels[id] = label;
      if (!nodes.includes(id)) nodes.push(id);
    }
  }

  if (nodes.length === 0) return <span style={{ color: '#64748b', fontSize: 13 }}>📊 Diagram</span>;
  const colors = ['#6366f1', '#34d399', '#f472b6', '#fbbf24', '#38bdf8', '#a78bfa', '#fb923c'];

  return (
    <div className="mermaid-fallback-flow">
      {nodes.map((id, i) => (
        <div key={id} className="mermaid-fallback-item">
          {i > 0 && <div className="mermaid-fallback-arrow">→</div>}
          <div className="mermaid-fallback-node" style={{ borderColor: colors[i % colors.length], color: colors[i % colors.length] }}>
            {nodeLabels[id] || id}
          </div>
        </div>
      ))}
    </div>
  );
}

// QuizBlock
export function QuizBlock({ questions }) {
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState({});

  if (!questions || questions.length === 0) return <div style={{ color: '#94a3b8' }}>暂无题目</div>;

  const handleSelect = (qi, value) => { if (!submitted[qi]) setAnswers(prev => ({ ...prev, [qi]: value })); };
  const handleSubmit = (qi) => { if (answers[qi] !== undefined) setSubmitted(prev => ({ ...prev, [qi]: true })); };

  return (
    <div className="quiz-block">
      {questions.map((q, qi) => {
        const userAnswer = answers[qi];
        const isSubmitted = submitted[qi];
        const isCorrect = isSubmitted && (q.type === 'choice' ? userAnswer === q.answer : userAnswer === q.answer);

        return (
          <div key={qi} className={`quiz-item ${isSubmitted ? (isCorrect ? 'quiz-correct' : 'quiz-wrong') : ''}`}>
            <div className="quiz-question-header">
              <span className="quiz-num">{qi + 1}</span>
              <span className="quiz-type-tag">{q.type === 'choice' ? '选择题' : '判断题'}</span>
            </div>
            <div className="quiz-question-text">{q.question}</div>

            {q.type === 'choice' && (
              <div className="quiz-options">
                {(q.options || []).map((opt, oi) => (
                  <div key={oi} className={`quiz-option ${userAnswer === oi ? 'selected' : ''} ${isSubmitted && oi === q.answer ? 'correct-answer' : ''} ${isSubmitted && userAnswer === oi && oi !== q.answer ? 'wrong-answer' : ''}`} onClick={() => handleSelect(qi, oi)}>
                    <span className="quiz-option-letter">{'ABCD'[oi]}</span><span>{opt}</span>
                  </div>
                ))}
              </div>
            )}

            {q.type === 'truefalse' && (
              <div className="quiz-options quiz-tf">
                <div className={`quiz-option ${userAnswer === true ? 'selected' : ''} ${isSubmitted && q.answer === true ? 'correct-answer' : ''} ${isSubmitted && userAnswer === true && q.answer !== true ? 'wrong-answer' : ''}`} onClick={() => handleSelect(qi, true)}>
                  <span className="quiz-option-letter">✓</span><span>正确</span>
                </div>
                <div className={`quiz-option ${userAnswer === false ? 'selected' : ''} ${isSubmitted && q.answer === false ? 'correct-answer' : ''} ${isSubmitted && userAnswer === false && q.answer !== false ? 'wrong-answer' : ''}`} onClick={() => handleSelect(qi, false)}>
                  <span className="quiz-option-letter">✗</span><span>错误</span>
                </div>
              </div>
            )}

            {!isSubmitted && <button className="quiz-submit-btn" onClick={() => handleSubmit(qi)} disabled={userAnswer === undefined}>提交答案</button>}
            {isSubmitted && (
              <div className={`quiz-explanation ${isCorrect ? 'correct' : 'wrong'}`}>
                <span className="quiz-result-icon">{isCorrect ? '✅' : '❌'}</span>
                <span>{q.explanation || (isCorrect ? '回答正确！' : '回答错误')}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// DiagramBlock
const DIAGRAM_COLORS = ['#4f46e5', '#059669', '#db2777', '#d97706', '#0284c7', '#7c3aed', '#ea580c'];

export function DiagramBlock({ data }) {
  if (!data || !data.type) return <div style={{ color: '#64748b', fontSize: 14 }}>📊 Diagram</div>;
  switch (data.type) {
    case 'flow': return <FlowDiagram nodes={data.nodes || []} direction={data.direction || 'horizontal'} />;
    case 'layers': return <LayerDiagram nodes={data.nodes || []} />;
    case 'compare': return <CompareDiagram nodes={data.nodes || []} />;
    default: return <div style={{ color: '#64748b', fontSize: 14 }}>📊 Unknown diagram type</div>;
  }
}

function FlowDiagram({ nodes, direction }) {
  if (nodes.length === 0) return null;
  const isH = direction === 'horizontal';
  const n = nodes.length;
  const truncate = (str, max) => str && str.length > max ? str.slice(0, max) + '…' : str;

  if (isH) {
    const arrowW = 36, gap = 8;
    const nodeW = Math.min(170, Math.floor((800 - (n - 1) * arrowW - gap * 2) / n));
    const nodeH = 70, totalW = n * nodeW + (n - 1) * arrowW;
    const startX = (800 - totalW) / 2, y = 140;
    const maxLabelChars = Math.floor(nodeW / 10), maxDescChars = Math.floor(nodeW / 11);

    return (
      <svg viewBox="0 0 800 350" xmlns="http://www.w3.org/2000/svg" className="diagram-svg">
        <defs><marker id="d-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="#94a3b8" /></marker></defs>
        {nodes.map((node, i) => {
          const x = startX + i * (nodeW + arrowW), cx = x + nodeW / 2;
          return (
            <g key={i}>
              <rect x={x} y={y} width={nodeW} height={nodeH} rx={8} fill={DIAGRAM_COLORS[i % DIAGRAM_COLORS.length]} />
              <text x={cx} y={y + 28} textAnchor="middle" fill="#fff" fontSize={Math.min(14, nodeW / 10)} fontFamily="sans-serif" fontWeight="bold">{truncate(node.label, maxLabelChars)}</text>
              {node.desc && <text x={cx} y={y + 48} textAnchor="middle" fill="rgba(255,255,255,0.7)" fontSize={10} fontFamily="sans-serif">{truncate(node.desc, maxDescChars)}</text>}
              {i < n - 1 && <line x1={x + nodeW + 2} y1={y + nodeH / 2} x2={x + nodeW + arrowW - 2} y2={y + nodeH / 2} stroke="#94a3b8" strokeWidth={2} markerEnd="url(#d-arrow)" />}
            </g>
          );
        })}
      </svg>
    );
  }

  const nodeW = 360, nodeH = 52, gap = 20;
  const startX = (800 - nodeW) / 2, totalH = n * nodeH + (n - 1) * gap, startY = (350 - totalH) / 2;

  return (
    <svg viewBox="0 0 800 350" xmlns="http://www.w3.org/2000/svg" className="diagram-svg">
      <defs><marker id="d-arrow-v" viewBox="0 0 10 10" refX="5" refY="9" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 0 L 5 10 L 10 0 z" fill="#94a3b8" /></marker></defs>
      {nodes.map((node, i) => {
        const y = startY + i * (nodeH + gap);
        return (
          <g key={i}>
            <rect x={startX} y={y} width={nodeW} height={nodeH} rx={8} fill={DIAGRAM_COLORS[i % DIAGRAM_COLORS.length]} />
            <text x={400} y={y + 22} textAnchor="middle" fill="#fff" fontSize={14} fontFamily="sans-serif" fontWeight="bold">{node.label}</text>
            {node.desc && <text x={400} y={y + 40} textAnchor="middle" fill="rgba(255,255,255,0.7)" fontSize={11} fontFamily="sans-serif">{node.desc}</text>}
            {i < n - 1 && <line x1={400} y1={y + nodeH} x2={400} y2={y + nodeH + gap} stroke="#94a3b8" strokeWidth={2} markerEnd="url(#d-arrow-v)" />}
          </g>
        );
      })}
    </svg>
  );
}

function LayerDiagram({ nodes }) {
  if (nodes.length === 0) return null;
  const n = nodes.length, layerW = 500;
  const layerH = Math.min(60, (320 - (n - 1) * 8) / n), gap = 8;
  const startX = (800 - layerW) / 2, totalH = n * layerH + (n - 1) * gap, startY = (350 - totalH) / 2;

  return (
    <svg viewBox="0 0 800 350" xmlns="http://www.w3.org/2000/svg" className="diagram-svg">
      {nodes.map((node, i) => {
        const y = startY + i * (layerH + gap);
        return (
          <g key={i}>
            <rect x={startX} y={y} width={layerW} height={layerH} rx={8} fill={DIAGRAM_COLORS[i % DIAGRAM_COLORS.length]} />
            <text x={400} y={y + layerH / 2 - 6} textAnchor="middle" fill="#fff" fontSize={15} fontFamily="sans-serif" fontWeight="bold">{node.label}</text>
            {node.desc && <text x={400} y={y + layerH / 2 + 12} textAnchor="middle" fill="rgba(255,255,255,0.7)" fontSize={11} fontFamily="sans-serif">{node.desc}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function CompareDiagram({ nodes }) {
  if (nodes.length === 0) return null;
  const n = nodes.length, gap = 16;
  const colW = (800 - gap * (n + 1)) / n, colH = 300, startY = 25;

  return (
    <svg viewBox="0 0 800 350" xmlns="http://www.w3.org/2000/svg" className="diagram-svg">
      {nodes.map((node, i) => {
        const x = gap + i * (colW + gap), color = DIAGRAM_COLORS[i % DIAGRAM_COLORS.length];
        return (
          <g key={i}>
            <rect x={x} y={startY} width={colW} height={colH} rx={8} fill="#f8fafc" stroke={color} strokeWidth={2} />
            <rect x={x} y={startY} width={colW} height={40} rx={8} fill={color} />
            <rect x={x} y={startY + 32} width={colW} height={8} fill={color} />
            <text x={x + colW / 2} y={startY + 26} textAnchor="middle" fill="#fff" fontSize={15} fontFamily="sans-serif" fontWeight="bold">{node.label}</text>
            {(node.items || []).map((item, j) => (
              <g key={j}>
                <circle cx={x + 20} cy={startY + 62 + j * 32} r={3} fill={color} />
                <text x={x + 32} y={startY + 66 + j * 32} fill="#334155" fontSize={12} fontFamily="sans-serif">{item}</text>
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

// SvgBlock
export function SvgBlock({ content }) {
  const svgHtml = useSvgClean(content);
  if (!svgHtml) return <div style={{ color: '#64748b', fontSize: 14, padding: 12 }}>📊 SVG diagram unavailable</div>;
  return <div dangerouslySetInnerHTML={{ __html: svgHtml }} className="slide-svg-inner" />;
}

function useSvgClean(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let svg = raw.trim();
  svg = svg.replace(/^```(?:svg|xml|html)?\s*/i, '').replace(/```\s*$/, '').trim();
  svg = svg.replace(/\\"/g, '"');
  const svgStart = svg.indexOf('<svg');
  if (svgStart === -1) return '';
  const svgEnd = svg.lastIndexOf('</svg>');
  if (svgEnd === -1) return '';
  svg = svg.slice(svgStart, svgEnd + 6);
  if (!svg.includes('xmlns=')) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!svg.includes('width=') && !svg.includes('style=')) svg = svg.replace('<svg', '<svg width="100%" height="100%"');
  return svg;
}

// TableBlock
export function TableBlock({ data }) {
  let tableData = null;
  if (typeof data === 'object' && data !== null && data.headers) {
    tableData = data;
  } else if (typeof data === 'string') {
    try { tableData = JSON.parse(data); } catch (e) {}
    if (!tableData) { try { tableData = JSON.parse(data.replace(/\\"/g, '"')); } catch (e) {} }
  }

  if (tableData?.headers && Array.isArray(tableData.headers)) {
    return (
      <table className="slide-table-inner">
        <thead><tr>{tableData.headers.map((h, i) => <th key={i} dangerouslySetInnerHTML={{ __html: String(h) }} />)}</tr></thead>
        <tbody>
          {(tableData.rows || []).map((row, ri) => (
            <tr key={ri}>{(Array.isArray(row) ? row : []).map((c, ci) => <td key={ci} dangerouslySetInnerHTML={{ __html: String(c) }} />)}</tr>
          ))}
        </tbody>
      </table>
    );
  }
  return <div style={{ color: '#94a3b8', fontSize: 14, padding: 12 }}>📋 Table data unavailable</div>;
}
