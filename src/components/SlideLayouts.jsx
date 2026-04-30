// 幻灯片布局渲染（SlideCanvas, LayoutBody, getBackgroundStyle）
import { CodeBlock, SlideImage, MermaidBlock, QuizBlock, DiagramBlock, SvgBlock, TableBlock } from './SlideBlocks';

export function getBackgroundStyle(bg) {
  if (!bg) return { backgroundColor: '#ffffff' };
  if (bg.type === 'solid') return { backgroundColor: bg.color || '#ffffff' };
  if (bg.type === 'gradient' && bg.gradient) {
    const { colors, rotate } = bg.gradient;
    const stops = colors.map(c => `${c.color} ${c.pos}%`).join(', ');
    return { background: `linear-gradient(${rotate || 135}deg, ${stops})` };
  }
  return { backgroundColor: '#ffffff' };
}

function convertLegacySlide(slide) {
  const elements = slide.elements || [];
  const texts = elements.filter(e => e.type === 'text').map(e => e.content);
  const codes = elements.filter(e => e.type === 'code').map(e => e.content);
  const mermaids = elements.filter(e => e.type === 'mermaid').map(e => e.content);
  const tables = elements.filter(e => e.type === 'table').map(e => e.content);

  if (codes.length && texts.length) return { text: texts.join(''), code: codes[0] };
  if (mermaids.length && texts.length) return { text: texts.join(''), mermaid: mermaids[0] };
  if (tables.length) return { text: texts.join(''), table: tables[0] };
  if (codes.length) return { code: codes[0] };
  if (mermaids.length) return { mermaid: mermaids[0] };
  return { text: texts.join('<br/>') || '' };
}

export function SlideCanvas({ slide, canvasSize }) {
  if (!slide) return null;
  const bgStyle = getBackgroundStyle(slide.background);
  const layout = slide.layout || 'title-text';
  const sections = slide.sections || (slide.elements ? convertLegacySlide(slide) : {});
  const isQuiz = layout === 'quiz';
  const canvasStyle = isQuiz
    ? { ...bgStyle, width: canvasSize.width, height: '100%', maxHeight: '100%' }
    : { ...bgStyle, width: canvasSize.width, height: canvasSize.height };

  return (
    <div className={`slide-canvas ${isQuiz ? 'slide-canvas--scrollable' : ''}`} style={canvasStyle}>
      <div className={`slide-layout slide-layout--${layout}`}>
        {slide.title && (
          <div className="slide-layout__title">
            <h2 dangerouslySetInnerHTML={{ __html: slide.title }} />
            {slide.subtitle && <p className="slide-layout__subtitle" dangerouslySetInnerHTML={{ __html: slide.subtitle }} />}
          </div>
        )}
        <div className="slide-layout__body">
          <LayoutBody layout={layout} sections={sections} />
        </div>
      </div>
    </div>
  );
}

function LayoutBody({ layout, sections }) {
  switch (layout) {
    case 'cover':
      return (
        <div className="layout-cover">
          {(sections.image_prompt || sections.image_url) && <div className="cover-bg-image"><SlideImage prompt={sections.image_prompt} cachedUrl={sections.image_url} /></div>}
          {sections.description && <p className="cover-desc" dangerouslySetInnerHTML={{ __html: sections.description }} />}
          {sections.tags && <div className="cover-tags">{sections.tags.map((t, i) => <span key={i} className="cover-tag">{t}</span>)}</div>}
        </div>
      );
    case 'title-bullets':
      return <ul className="layout-bullets">{(sections.bullets || []).map((b, i) => <li key={i} dangerouslySetInnerHTML={{ __html: b }} />)}</ul>;
    case 'title-text':
      return <div className="layout-text"><div dangerouslySetInnerHTML={{ __html: sections.text || '' }} /></div>;
    case 'title-code':
      return <div className="layout-code-full"><CodeBlock code={sections.code || ''} language={sections.language} /></div>;
    case 'title-mermaid':
      return <div className="layout-mermaid-full"><MermaidBlock content={sections.mermaid || ''} /></div>;
    case 'title-table':
      return <div className="layout-table-full"><TableBlock data={sections.table} /></div>;
    case 'title-svg':
      return <div className="layout-svg-full">{sections.diagram ? <DiagramBlock data={sections.diagram} /> : <SvgBlock content={sections.svg || ''} />}</div>;
    case 'two-col-text':
      return <div className="layout-two-col"><div className="layout-col"><div dangerouslySetInnerHTML={{ __html: sections.left || '' }} /></div><div className="layout-col"><div dangerouslySetInnerHTML={{ __html: sections.right || '' }} /></div></div>;
    case 'text-code':
      return <div className="layout-two-col"><div className="layout-col"><div dangerouslySetInnerHTML={{ __html: sections.text || '' }} /></div><div className="layout-col"><CodeBlock code={sections.code || ''} language={sections.language} /></div></div>;
    case 'text-mermaid':
      return <div className="layout-two-col"><div className="layout-col"><div dangerouslySetInnerHTML={{ __html: sections.text || '' }} /></div><div className="layout-col"><MermaidBlock content={sections.mermaid || ''} /></div></div>;
    case 'text-table':
      return <div className="layout-text-table"><div className="layout-text-section"><div dangerouslySetInnerHTML={{ __html: sections.text || '' }} /></div><div className="layout-table-section"><TableBlock data={sections.table} /></div></div>;
    case 'code-text':
      return <div className="layout-two-col"><div className="layout-col"><CodeBlock code={sections.code || ''} language={sections.language} /></div><div className="layout-col"><div dangerouslySetInnerHTML={{ __html: sections.text || '' }} /></div></div>;
    case 'bullets-code':
      return <div className="layout-two-col"><div className="layout-col"><ul className="layout-bullets">{(sections.bullets || []).map((b, i) => <li key={i} dangerouslySetInnerHTML={{ __html: b }} />)}</ul></div><div className="layout-col"><CodeBlock code={sections.code || ''} language={sections.language} /></div></div>;
    case 'bullets-mermaid':
      return <div className="layout-two-col"><div className="layout-col"><ul className="layout-bullets">{(sections.bullets || []).map((b, i) => <li key={i} dangerouslySetInnerHTML={{ __html: b }} />)}</ul></div><div className="layout-col"><MermaidBlock content={sections.mermaid || ''} /></div></div>;
    case 'image-text':
      return <div className="layout-two-col"><div className="layout-col layout-col--image"><SlideImage prompt={sections.image_prompt} cachedUrl={sections.image_url} /></div><div className="layout-col"><div dangerouslySetInnerHTML={{ __html: sections.text || '' }} /></div></div>;
    case 'text-image':
      return <div className="layout-two-col"><div className="layout-col"><div dangerouslySetInnerHTML={{ __html: sections.text || '' }} /></div><div className="layout-col layout-col--image"><SlideImage prompt={sections.image_prompt} cachedUrl={sections.image_url} /></div></div>;
    case 'highlight':
      return <div className="layout-highlight"><div className="highlight-card"><div className="highlight-icon">{sections.icon || '💡'}</div><div className="highlight-main" dangerouslySetInnerHTML={{ __html: sections.heading || '' }} />{sections.description && <div className="highlight-desc" dangerouslySetInnerHTML={{ __html: sections.description }} />}</div></div>;
    case 'ending':
      return (
        <div className="layout-ending">
          {sections.summary && <div className="ending-summary" dangerouslySetInnerHTML={{ __html: sections.summary }} />}
          {sections.steps && <div className="ending-steps">{sections.steps.map((s, i) => <div key={i} className="ending-step"><span className="ending-step-num">{i + 1}</span><span dangerouslySetInnerHTML={{ __html: s }} /></div>)}</div>}
        </div>
      );
    case 'quiz':
      return <div className="layout-quiz"><QuizBlock questions={sections.questions || []} /></div>;
    default:
      return <div className="layout-text">{Object.values(sections).map((v, i) => <div key={i} dangerouslySetInnerHTML={{ __html: typeof v === 'string' ? v : JSON.stringify(v) }} />)}</div>;
  }
}
