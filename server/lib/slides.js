// 幻灯片生成（分步：大纲 + 分批内容）
import { getCache, setCache } from './cache.js';
import { extractJSON as sharedExtractJSON, JSON_OUTPUT_RULES, RETRY_NOTICE } from './dashscope.js';
import { requireCredits, deductAfterAI } from './credits.js';
import { getAIConfig } from './config.js';

const VALID_LAYOUTS = [
  'cover', 'title-bullets', 'title-text', 'title-code', 'title-mermaid',
  'title-table', 'title-svg', 'two-col-text', 'text-code', 'text-mermaid',
  'text-table', 'code-text', 'bullets-code', 'bullets-mermaid',
  'highlight', 'ending', 'quiz'
];

// 布局规范（outline 和 batch 共用）
const LAYOUT_SPEC = `## Available Layouts (17 types)

### 1. cover — 封面页
sections: { "description": "2-3句话的项目详细介绍", "tags": ["标签1", "标签2", "标签3", "标签4", "标签5"] }

### 2. title-bullets — 标题 + 要点列表
sections: { "bullets": ["<strong>关键词</strong>：详细解释这个要点的含义和作用", ...] }
给 5-7 条要点，每条 30-50 字。

### 3. title-text — 标题 + 正文段落
sections: { "text": "<p>第一段内容...</p><p>第二段内容...</p>" }
写 2-4 段，每段 2-3 句话。用 <strong> 标注关键术语。

### 4. title-code — 标题 + 代码块
sections: { "code": "带注释的代码 8-15 行", "language": "python" }

### 5. title-mermaid — 标题 + Mermaid 图
sections: { "mermaid": "graph LR\\n  A[Input] --> B[Process]\\n  B --> C[Output]" }

### 6. title-table — 标题 + 表格
sections: { "table": { "headers": ["列1", "列2", "列3"], "rows": [["值", "值", "值"], ...] } }
至少 3 列 4 行。

### 7. title-svg — 标题 + 结构化图表（前端自动渲染为 SVG）
DO NOT write raw SVG. Provide structured JSON:
(a) Flow: { "diagram": { "type": "flow", "direction": "horizontal", "nodes": [{"label":"Input","desc":"描述"}, ...] } } (3-6 nodes)
(b) Layers: { "diagram": { "type": "layers", "nodes": [{"label":"Layer","desc":"描述"}, ...] } } (2-5 layers)
(c) Compare: { "diagram": { "type": "compare", "nodes": [{"label":"A","items":["项1","项2"]}, ...] } } (2-4 columns)

### 8. two-col-text — 左右两栏文字
sections: { "left": "<p>左栏内容...</p>", "right": "<p>右栏内容...</p>" }

### 9. text-code — 左文字右代码
sections: { "text": "<p>解释...</p>", "code": "代码", "language": "python" }

### 10. text-mermaid — 左文字右图
sections: { "text": "<p>解释...</p>", "mermaid": "graph TD\\n  A --> B" }

### 11. text-table — 上文字下表格
sections: { "text": "<p>说明...</p>", "table": { "headers": [...], "rows": [...] } }

### 12. code-text — 左代码右文字
sections: { "code": "代码", "language": "python", "text": "<p>解释...</p>" }

### 13. bullets-code — 左要点右代码
sections: { "bullets": ["要点1", ...], "code": "代码", "language": "python" }

### 14. bullets-mermaid — 左要点右图
sections: { "bullets": ["要点1", ...], "mermaid": "graph LR\\n  A --> B" }

### 15. highlight — 高亮卡片（居中大字）
sections: { "icon": "💡", "heading": "核心概念（15-25字）", "description": "2-3句话展开" }
title 字段留空。

### 16. ending — 结尾页
sections: { "summary": "3-4句话总结", "steps": ["第一步：...", "第二步：...", ...] }

### 17. quiz — 课堂检测
sections: { "questions": [
  { "type": "choice", "question": "问题", "options": ["A","B","C","D"], "answer": 0, "explanation": "解释" },
  { "type": "truefalse", "question": "问题", "answer": true, "explanation": "解释" },
  { "type": "choice", "question": "问题", "options": ["A","B","C","D"], "answer": 2, "explanation": "解释" }
] }
每页 quiz 恰好 3 道题。title 设为 "📝 课堂检测"。speech 留空。

## Mermaid Rules (CRITICAL)
- Node IDs MUST be single uppercase letters (A, B, C, ...) or N1, N2, N3, ... — ONLY [A-Z0-9_], NO hyphens, NO spaces, NO Chinese in IDs
- Node labels MUST be English only, NO Chinese
- NO special chars in labels (no commas/colons/parentheses)
- 1-3 words per node, use \\n for newlines
- NO subgraph, NO style/classDef, NO click
- Valid arrows: -->, -.->  , ==>
- Edge labels: A -->|label| B (English only)
- GOOD: A[Input Tensor] --> B[Linear Layer] --> C[Output]
- BAD:  Input-Tensor --> Linear-Layer (hyphens in ID)
- BAD:  输入[Input] --> 输出[Output] (Chinese ID)

## Background Options
- Solid: { "type": "solid", "color": "#ffffff" }
- Gradient: { "type": "gradient", "gradient": { "type": "linear", "colors": [{"pos":0,"color":"#ffffff"},{"pos":100,"color":"#f8fafc"}], "rotate": 135 } }
- MUST be light colors: #ffffff, #f8fafc, #f1f5f9. NEVER dark.`;


// 调用 AI（非流式）
async function callAI(messages, { model, temperature = 0.7, maxTokens = 8000 } = {}) {
  const { baseURL, apiKey, model: defaultModel } = getAIConfig();
  const response = await fetch(`${baseURL.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: model || defaultModel,
      messages,
      temperature,
      max_tokens: maxTokens
    })
  });

  if (!response.ok) {
    throw new Error('AI 服务请求失败');
  }

  const result = await response.json();
  // 保存最后一次调用的 result 供扣费用
  callAI._lastResult = result;
  return result.choices?.[0]?.message?.content || '';
}

const extractJSON = sharedExtractJSON;

// 标准化单个 slide
function normalizeSlide(slide, index) {
  return {
    id: `slide_${index}`,
    title: slide.title || `第 ${index + 1} 页`,
    subtitle: slide.subtitle || '',
    layout: VALID_LAYOUTS.includes(slide.layout) ? slide.layout : 'title-text',
    sections: slide.sections || {},
    background: slide.background || { type: 'solid', color: '#ffffff' },
    speech: slide.speech || ''
  };
}

export async function handleSlidesOutline(req, res) {
  const { codeFiles, repoName, summary, fileOverview, prereqSummary } = req.body;
  if (!codeFiles || !repoName) {
    return res.status(400).json({ error: '缺少参数' });
  }

  // 查缓存（完整幻灯片）
  const cached = getCache('slides', repoName, 'all');
  if (cached) {
    return res.json({ cached: true, result: cached });
  }

  // 积分检查
  const userId = await requireCredits(req, res);
  if (!userId) return;

  const codeContext = codeFiles
    .slice(0, 5)
    .map(f => `### ${f.path}\n\`\`\`\n${f.content}\n\`\`\``)
    .join('\n\n');

  const buildSystem = (strict) => `You are a course designer. Given a GitHub project, design a slide outline (10-15 slides).
${strict ? RETRY_NOTICE : ''}
${LAYOUT_SPEC}

## Output Format
Return a JSON array where each item is:
{
  "title": "幻灯片标题",
  "layout": "layout-name",
  "keyPoints": "这页要讲什么的 2-3 句话描述，用于后续生成完整内容"
}

Rules:
- Start with cover, end with ending
- Include exactly 2 quiz pages (after ~1/3 and ~2/3 of teaching slides)
- Use at least 5 different layout types
- Include at least 2 mermaid layouts, 2 title-svg layouts, 1 table layout
- Do NOT use image-text or text-image layouts
- Quiz title should be "📝 课堂检测"

${JSON_OUTPUT_RULES}`;

  const userPrompt = `Design a course outline for this project.

Project: ${repoName}
${summary ? `Description: ${summary}` : ''}
${fileOverview ? `File overview: ${fileOverview}` : ''}
${prereqSummary ? `\nPrerequisite knowledge:\n${prereqSummary}` : ''}

Core code:
${codeContext}

Return JSON array of slide outlines.`;

  try {
    const content1 = await callAI([
      { role: 'system', content: buildSystem(false) },
      { role: 'user', content: userPrompt }
    ], { maxTokens: 6000 });
    await deductAfterAI(userId, callAI._lastResult, 'AI课堂大纲');

    let outline = extractJSON(content1, 'array');

    if (!Array.isArray(outline) || outline.length === 0) {
      console.warn('[slides-outline] 首次解析失败，触发重试', {
        repoName,
        rawHead: (content1 || '').slice(0, 400),
      });
      const content2 = await callAI([
        { role: 'system', content: buildSystem(true) },
        { role: 'user', content: userPrompt }
      ], { maxTokens: 6000, temperature: 0.3 });
      outline = extractJSON(content2, 'array');

      if (!Array.isArray(outline) || outline.length === 0) {
        return res.status(500).json({
          error: '无法生成课程大纲',
          raw: (content2 || content1 || '').slice(0, 600),
        });
      }
    }

    const validated = outline.map(item => ({
      title: item.title || '',
      layout: VALID_LAYOUTS.includes(item.layout) ? item.layout : 'title-text',
      keyPoints: item.keyPoints || ''
    }));

    return res.json({ outline: validated });
  } catch (error) {
    return res.status(500).json({ error: error.message || '大纲生成失败' });
  }
}

// 第二步：分批生成内容
export async function handleSlidesBatch(req, res) {
  const { outline, batchIndex, batchSize = 4, repoName, codeContext, previousTitles } = req.body;
  if (!outline || batchIndex == null || !repoName) {
    return res.status(400).json({ error: '缺少参数' });
  }

  // 积分检查
  const userId = await requireCredits(req, res);
  if (!userId) return;

  const start = batchIndex * batchSize;
  const batch = outline.slice(start, start + batchSize);
  if (batch.length === 0) {
    return res.json({ slides: [], done: true });
  }

  const buildSystem = (strict) => `# Slide Content Generator
${strict ? RETRY_NOTICE : ''}
You generate COMPLETE slide content based on an outline. Fill in rich content for each slide.

## Slide Structure
{
  "title": "幻灯片标题",
  "subtitle": "可选副标题",
  "layout": "layout-name",
  "sections": { ... },
  "background": { "type": "solid", "color": "#ffffff" },
  "speech": "教师旁白，100-200字中文"
}

${LAYOUT_SPEC}

## CONTENT DENSITY RULES (CRITICAL!)
- Bullets: 5-7 items, each 30-50 chars with <strong>keyword</strong> + explanation
- Text: 2-4 <p> blocks, each 2-3 sentences
- Code: 8-15 lines with comments
- Tables: at least 3 columns × 4 rows
- Mermaid: 4-8 nodes, English labels only

## SPEECH LANGUAGE RULES (绝对强制，违反必须重写)
- speech 字段必须是完整的 **简体中文**，长度 100-200 个中文字符。
- 允许在 speech 中穿插英文的**技术术语/模型名/库名/人名**，例如：Transformer、Attention、PyTorch、ReLU 等。这些术语使用原英文即可，但周围的句子必须是中文。
- 严禁出现整段英文、整句英文、以及使用英文连接词或语气词（如 "Let's"、"Now"、"Next"、"So"、"In this slide"、"we will" 等开头或作为主干的句子）。
- 严禁直接把英文 keyPoints 原样搬进 speech。应该用中文重新讲解英文 keyPoints 的含义。
- speech 必须使用口语化教学语气，像一位老师在连续讲课：非首页开头要自然衔接上一页内容（例如"接下来我们看…"、"了解了…之后…"）。避免每页都用"好的"、"那么"等口头禅开头。
- 如果 layout 是 quiz，speech 直接留空字符串 ""。
- **speech 必须是纯文本口播旁白，严禁出现任何 HTML 标签**（例如 <code>、<strong>、<em>、<br/>、<p>）或 HTML 实体（例如 &nbsp;、&amp;、&lt;、&gt;）。speech 会被直接送入 TTS 合成语音，任何标签都会被念出字面音。需要强调的术语请用自然语言表达，例如把 "<code>get_pbc_distances</code>" 写成 "函数 get_pbc_distances"。

## OTHER RULES
- sections 内的文字内容（bullets / text / description / heading 等）也必须使用 **中文**；只有代码注释、mermaid 节点标签、table 列表头可按需使用英文。

${JSON_OUTPUT_RULES}`;

  const prevContext = previousTitles?.length > 0
    ? `\n\nPrevious slides already generated:\n${previousTitles.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\nMake sure your content follows naturally from the above.`
    : '';

  const userPrompt = `Generate COMPLETE content for these ${batch.length} slides.

Project: ${repoName}
${codeContext ? `\nCode context:\n${codeContext}` : ''}

Full course outline (${outline.length} slides total):
${outline.map((s, i) => `${i + 1}. [${s.layout}] ${s.title} — ${s.keyPoints}`).join('\n')}
${prevContext}

Now generate slides ${start + 1} to ${start + batch.length}:
${batch.map((s, i) => `${start + i + 1}. [${s.layout}] ${s.title} — ${s.keyPoints}`).join('\n')}

Return a JSON array with exactly ${batch.length} slides. Each must use the specified layout and title.`;

  try {
    const content1 = await callAI([
      { role: 'system', content: buildSystem(false) },
      { role: 'user', content: userPrompt }
    ], { maxTokens: 12000, temperature: 0.7 });
    await deductAfterAI(userId, callAI._lastResult, `AI课堂第${start + 1}-${start + batch.length}页`);

    let slides = extractJSON(content1, 'array');
    // AI 在 batch 只有 1 页时经常直接返回对象而非数组，兼容一下
    if (slides && !Array.isArray(slides) && typeof slides === 'object') {
      slides = [slides];
    }

    if (!Array.isArray(slides) || slides.length === 0) {
      console.warn('[slides-batch] 首次解析失败，触发重试', {
        batch: `${start + 1}-${start + batch.length}`,
        rawHead: (content1 || '').slice(0, 400),
      });
      const content2 = await callAI([
        { role: 'system', content: buildSystem(true) },
        { role: 'user', content: userPrompt }
      ], { maxTokens: 12000, temperature: 0.3 });
      slides = extractJSON(content2, 'array');
      if (slides && !Array.isArray(slides) && typeof slides === 'object') {
        slides = [slides];
      }

      if (!Array.isArray(slides) || slides.length === 0) {
        // 两次都生成失败：不 return 500 整体挂掉，给这批返回占位页
        // 让前面已经成功的页能正常进入课堂
        console.warn('[slides-batch] 重试仍失败，使用占位页兜底', {
          batch: `${start + 1}-${start + batch.length}`,
        });
        const placeholder = batch.map((item, i) => normalizeSlide({
          title: item.title || `第 ${start + i + 1} 页`,
          layout: item.layout || 'title-text',
          sections: { text: '<p>这一页内容生成失败，已跳过。你可以继续听后面的内容，或稍后重新生成课件。</p>' },
          background: { type: 'solid', color: '#ffffff' },
          speech: '',
        }, start + i));
        const isLast = start + batch.length >= outline.length;
        return res.json({ slides: placeholder, done: isLast, fallback: true });
      }
    }

    const normalized = slides.map((slide, i) => {
      const outlineItem = batch[i] || {};
      const merged = {
        ...slide,
        title: slide.title || outlineItem.title || `第 ${start + i + 1} 页`,
        layout: VALID_LAYOUTS.includes(slide.layout) ? slide.layout : outlineItem.layout || 'title-text'
      };
      return normalizeSlide(merged, start + i);
    });

    const isLast = start + batch.length >= outline.length;

    return res.json({ slides: normalized, done: isLast });
  } catch (error) {
    return res.status(500).json({ error: error.message || '幻灯片批次生成失败' });
  }
}

// 缓存完整结果（前端拼接完后调用）
// 永久缓存的项目列表
const PERMANENT_REPOS = ['demo/SimpleNet'];

export async function handleSlidesCache(req, res) {
  const { slides, repoName } = req.body;
  if (!slides || !repoName) {
    return res.status(400).json({ error: '缺少参数' });
  }
  const ttl = PERMANENT_REPOS.includes(repoName) ? 0 : undefined;
  setCache('slides', repoName, 'all', { slides, repoName }, ttl);
  return res.json({ success: true });
}
