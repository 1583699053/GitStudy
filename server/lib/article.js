// 代码杂志（Article）：AI 生成叙事化、游戏化的章节内容
// 两步生成：outline（目录+向导角色）→ chapter（按章生成完整 block 数组）
import { getCache, setCache } from './cache.js';
import {
  callDashScope, extractContent, extractJSON,
  JSON_OUTPUT_RULES, RETRY_NOTICE,
} from './dashscope.js';
import { requireCredits, deductAfterAI } from './credits.js';

// 8 种 block 类型定义
const BLOCK_TYPES = ['intro', 'text', 'analogy', 'code', 'formula', 'mermaid', 'miniChallenge'];

// 合法的向导"风格词"，让 AI 从里面挑，保证风格稳定
const GUIDE_STYLES = [
  '图书管理员', '眼科医生', '训犬师', '赝品鉴定师', '仓库管理员',
  '快递员', '考古学家', '建筑师', '交响乐指挥', '厨师',
  '侦探', '飞行员', '园丁', '邮差', '钢琴调音师',
];

const OUTLINE_SPEC = `# 任务
你要为一个 GitHub 开源项目设计一本"代码杂志"的目录，并指定一位贯穿全书的"主向导角色"。

# 目录设计原则（极其重要）
- 章节数必须等于"核心文件数量"，每章聚焦一个核心文件。
- 章节顺序要有叙事感：从"项目做什么、为什么需要它"开篇，按依赖关系推进，最后回到全貌。
- 每章标题必须是"悬念式 Hook"，像侦探小说章名，不能是枯燥的文件名。
  - ❌ "model.py 解析"
  - ✅ "谁让 GPT 记住了上下文？"
  - ✅ "一张图片是如何被拆成数字的"
- 每章要有 16-30 字的副标题，说明技术内容，避免标题过度文艺用户抓不住重点。

# 主向导角色设计原则
- 从提供的"角色风格列表"中挑一个最贴合项目主题的职业作为角色身份。
- 给 TA 起一个**英文名**（2-5 个字母，好记）。
- 一句话 persona：TA 是谁、为什么由 TA 来讲、讲课口吻是什么样的（如"温柔耐心"、"嘴碎但专业"、"爱打比方"）。
- 一句话 tagline：TA 挂在嘴边的话/slogan（15 字内）。

# 输出 JSON 结构（严格遵守，不要加别的字段）
{
  "guide": {
    "name": "Aria",
    "role": "图书管理员",
    "persona": "一句话人设",
    "tagline": "一句话口头禅"
  },
  "chapters": [
    {
      "no": 1,
      "hookTitle": "谁让 GPT 记住了上下文？",
      "subtitle": "从一个 Embedding 矩阵讲起",
      "filePath": "model/embedding.py",
      "estimatedMinutes": 6,
      "coreQuestion": "这一章要回答的核心问题"
    }
  ]
}
`;

export async function handleArticleOutline(req, res) {
  const {
    repoName,
    repoFullName,
    coreFiles,
    coreContents,
    readme,
    summary,
  } = req.body || {};

  if (!repoName || !Array.isArray(coreFiles) || coreFiles.length === 0) {
    return res.status(400).json({ error: '缺少参数' });
  }

  const cached = getCache('article_outline', repoFullName || repoName, 'v2');
  if (cached) return res.json({ cached: true, result: cached });

  const userId = await requireCredits(req, res);
  if (!userId) return;

  const contentPreview = (coreContents || [])
    .slice(0, 6)
    .map(f => `## ${f.path}\n\`\`\`\n${(f.content || '').slice(0, 1200)}\n\`\`\``)
    .join('\n\n');

  const userPrompt = `# 项目信息
Repo: ${repoFullName || repoName}
${summary ? `简介: ${summary}` : ''}

${readme ? `## README 摘要\n${readme.slice(0, 1500)}\n` : ''}

## 核心文件列表（共 ${coreFiles.length} 个，每个文件对应一章）
${coreFiles.map((p, i) => `${i + 1}. ${p}`).join('\n')}

## 核心文件内容预览
${contentPreview}

## 角色风格列表（从中挑一个最贴合项目的）
${GUIDE_STYLES.join('、')}

请按照目录设计原则生成这本杂志的"目录 + 主向导角色"。`;

  const buildSystem = (strict) => `${strict ? RETRY_NOTICE : ''}
你是一位擅长用叙事讲解代码的技术编辑。用户会给你一个开源项目，你要为它设计一本"代码杂志"的目录。

${OUTLINE_SPEC}

${JSON_OUTPUT_RULES}`;

  try {
    const aiRes1 = await callDashScope([
      { role: 'system', content: buildSystem(false) },
      { role: 'user', content: userPrompt },
    ], { temperature: 0.7, maxTokens: 3500 });
    await deductAfterAI(userId, aiRes1, '代码杂志目录');

    let parsed = extractJSON(extractContent(aiRes1), 'object');

    if (!parsed || !parsed.guide || !Array.isArray(parsed.chapters)) {
      const aiRes2 = await callDashScope([
        { role: 'system', content: buildSystem(true) },
        { role: 'user', content: userPrompt },
      ], { temperature: 0.3, maxTokens: 3500 });
      parsed = extractJSON(extractContent(aiRes2), 'object');
      if (!parsed || !parsed.guide || !Array.isArray(parsed.chapters)) {
        return res.status(500).json({ error: '无法生成目录' });
      }
    }

    // 规范化
    const chapters = parsed.chapters.map((c, i) => ({
      no: c.no || i + 1,
      hookTitle: c.hookTitle || `第 ${i + 1} 章`,
      subtitle: c.subtitle || '',
      filePath: c.filePath || coreFiles[i] || coreFiles[0],
      estimatedMinutes: c.estimatedMinutes || 6,
      coreQuestion: c.coreQuestion || '',
    }));

    const result = {
      guide: {
        name: String(parsed.guide.name || 'Sage').slice(0, 20),
        role: String(parsed.guide.role || '向导').slice(0, 20),
        persona: String(parsed.guide.persona || '').slice(0, 200),
        tagline: String(parsed.guide.tagline || '').slice(0, 50),
      },
      chapters,
    };

    setCache('article_outline', repoFullName || repoName, 'v2', result);
    return res.json({ result });
  } catch (error) {
    console.error('[article-outline] error', error);
    return res.status(500).json({ error: error.message || '目录生成失败' });
  }
}

// ---------------- 单章生成 ----------------

const CHAPTER_SPEC = `# 任务
为这本代码杂志生成"单个章节"的完整内容。章节由一连串 **block** 组成，每个 block 是一段结构化内容，前端会渲染成不同的组件。

# 章节叙事节奏（强制）
一个章节依次按以下节奏展开（每种 block 按顺序出现，顺序不能乱）：
1) **intro**：主向导用 TA 的人设口吻开场，引出本章的核心问题（2-3 句话，口语化）。
2) **analogy**：用一个生活比喻把本章要讲的东西"翻译"成人人都懂的场景。
3) **text**：一段铺垫性的正文，讲清楚"为什么要这么做、它解决了什么问题"。
4) **code**：展示本章核心代码（从核心文件中选 20-60 行最关键的，不要全文贴）。为关键 3-8 行加上 lineComments。
5) **text**：讲解这段代码在做什么，和前面的比喻呼应。
6) **miniChallenge**：一道小题目（选择题，3 个选项），让读者停下来想想。
7) **formula**（可选）：如果本章真的涉及数学（如 softmax、梯度、损失函数），放一个公式卡 + 每个符号的解释。
8) **mermaid**：一张结构图或数据流图，帮助读者形成"大地图"。
9) **text**：回到代码某处说明如何把前面的理解落地。可能再加一段 code block。
10) **intro 风格的 outro text**：结尾 2-3 句话，点题 + 给下一章埋一个悬念。

注意：
- **formula block 只在确实涉及数学时出现**。纯 Web / 工具类项目可以完全跳过。
- 如果代码很长，可以在章节中出现 2 个 code block，各聚焦一段。
- miniChallenge 只出现 1 次，位置必须是章节的"中段"（不能放在开头或结尾）。
- 章节整体节奏是：好奇 → 懂了 → 怀疑 → 验证 → 全貌 → 意犹未尽。

# 文风要求（非常非常重要）
- 所有文字必须是**简体中文**。
- 用向导的第一人称口吻（"我会带你看…"、"这里其实是…"），而不是枯燥的"本段代码实现了…"。
- 文字必须像在和朋友聊天，适当用"你想想看"、"别急"、"有意思的是"这类口语词。
- **严禁出现**任何形如"本章我们将学习…"、"综上所述…"、"通过本章的学习…"的官话/教科书腔调。
- 比喻要具体、贴近生活，避免泛泛比喻（"像搭积木"这种不算）。比喻要能展开讲 2-3 句。
- 代码行注释用**一句极短的中文**（不超过 15 字），像老师随手在旁边写的眉批。

# 每种 block 的字段契约（严格遵守）
一个章节的完整 JSON 格式：
{
  "chapterNo": 3,
  "hookTitle": "谁让 GPT 记住了上下文？",
  "subtitle": "...",
  "estimatedMinutes": 6,
  "mainAnalogy": "一句话点出本章的核心比喻",
  "blocks": [
    { "type": "intro", "speaker": "Aria", "text": "口语化的开场白（60-120字）" },
    { "type": "analogy", "icon": "📚", "heading": "一句话比喻标题", "body": "2-3 句话展开比喻，必须具体可想象（100-180字）" },
    { "type": "text", "html": "<p>正文段落，可以有 <strong>加粗</strong>，1-2 个 <p>段落（120-200字）</p>" },
    { "type": "code", "language": "python", "startLine": 22, "code": "实际代码，保留缩进和必要的空行，这段连续代码从原文件第 22 行开始", "caption": "代码下方的小标题（10-20字）", "lineComments": [ { "line": 25, "comment": "不超过15字", "tag": "🔑" } ] },
    { "type": "miniChallenge", "prompt": "一道和本章代码/概念相关的选择题（问句，不超过50字）", "options": ["选项A，15字内", "选项B，15字内", "选项C，15字内"], "answer": 1, "feedbackCorrect": "答对后向导的点评（40-80字）", "feedbackWrong": "答错后向导的温柔提示（40-80字）" },
    { "type": "formula", "latex": "KaTeX 源码，不要包$符号", "caption": "公式标题（10-15字）", "symbols": [ { "sym": "Q", "meaning": "查询矩阵" } ] },
    { "type": "mermaid", "code": "合法的 Mermaid 源码", "caption": "图的标题（10-20字）" }
  ],
  "finalChallenge": {
    "questions": [
      { "prompt": "题目", "options": ["A","B","C"], "answer": 0, "explanation": "答案解析（30-60字）" },
      { "prompt": "题目", "options": ["A","B","C"], "answer": 2, "explanation": "..." },
      { "prompt": "题目", "options": ["A","B","C"], "answer": 1, "explanation": "..." }
    ],
    "passThreshold": 2,
    "badge": { "name": "8字以内的徽章名，和本章内容相关", "icon": "一个 emoji" }
  },
  "nextHook": "一句话勾引读者去看下一章（20-40字）"
}

# Mermaid 硬性规范
- **每段 Mermaid 代码第一行必须是图类型声明**，强制写 \`graph TD\`（自上而下）或 \`graph LR\`（从左到右）。少写这一行会直接渲染失败。
- 节点 ID 只能用大写字母（A, B, C...）或 N1, N2, N3...
- 节点 label 必须是英文，不要中文（node label 里不能有中文字符）
- label 里不要逗号/冒号/括号，用空格隔开 1-3 个英文词；下划线可以用
- 允许的箭头：\`-->\`、\`-.->\`、\`==>\`
- 边 label 语法：\`A -->|english label| B\`
- 不要 subgraph / style / classDef / click
- GOOD:
  \`\`\`
  graph TD
    A[Input] --> B[Embedding] --> C[Self Attention]
  \`\`\`
- BAD（缺类型声明 / 中文 ID）: \`A --> B\` 单独出现、\`输入 --> 输出\`

# KaTeX 硬性规范
- latex 字段里**不要**包 \`$...$\` 或 \`$$...$$\` 的定界符，直接写内容
- 用标准 LaTeX 数学语法

# 代码块（code block）行号契约（非常非常重要，错了用户会困惑）
- \`code.code\` 字段里的代码必须是从原文件中**连续截取**的一段（保留原始缩进和空行）。
- 每个 code block 必须额外给出 \`startLine\` 字段，表示该段代码在**原文件中的起始行号**（整数，从 1 起）。
- \`lineComments[].line\` 字段使用**原文件的绝对行号**（和 startLine 同一套编号系统），且必须落在本 code block 实际展示的范围内（即 line ∈ [startLine, startLine + 代码实际行数 - 1]）。
- 每个 code block **必须提供 3-5 条** lineComments，覆盖代码最精华的部分；超过 5 条就太啰嗦。
- miniChallenge 和 finalChallenge 的题目如果要引用行号，**必须引用本章 code block 中已经展示过的行号**，严禁引用原文件里未展示的行号；如果某个要讨论的点不在已展示的代码里，就不要放进题目。
- tag 字段三选一：🔑（算法核心）、⚠️（易踩坑）、💎（精妙设计），也可以不填。

# 其他限制
- 如果本章代码超过 80 行，可以拆成 2 个 code block，各自有独立的 startLine。
`;

export async function handleArticleChapter(req, res) {
  const {
    repoName,
    repoFullName,
    chapterNo,
    outline,
    guide,
    fileContent,
    filePath,
    previousSummary,
  } = req.body || {};

  if (!repoName || !chapterNo || !outline || !guide || !fileContent) {
    return res.status(400).json({ error: '缺少参数' });
  }

  const cacheKey = `ch_${chapterNo}_v2`;
  const cached = getCache('article_chapter', repoFullName || repoName, cacheKey);
  if (cached) return res.json({ cached: true, result: cached });

  const userId = await requireCredits(req, res);
  if (!userId) return;

  const thisChapter = outline.find(c => c.no === chapterNo) || outline[chapterNo - 1];
  if (!thisChapter) {
    return res.status(400).json({ error: '章节号越界' });
  }

  const lines = String(fileContent).split('\n');
  const numberedCode = lines
    .map((l, i) => `${String(i + 1).padStart(4, ' ')} | ${l}`)
    .join('\n');

  const userPrompt = `# 整书目录
${outline.map(c => `${c.no}. ${c.hookTitle} — ${c.subtitle}（文件: ${c.filePath}）`).join('\n')}

# 本章
第 ${chapterNo} 章：《${thisChapter.hookTitle}》
副标题：${thisChapter.subtitle}
核心问题：${thisChapter.coreQuestion || ''}
对应文件：${thisChapter.filePath}

# 主向导
名字：${guide.name}
身份：${guide.role}
人设：${guide.persona}
口头禅：${guide.tagline}
→ 在本章所有口吻、分析、反馈里，都要用 TA 的身份说话。

${previousSummary ? `# 上一章小结（衔接用）\n${previousSummary}\n` : ''}

# 本章对应文件的完整代码（左侧为真实行号，生成 lineComments 时必须引用真实行号）
\`\`\`
${numberedCode}
\`\`\`

请按"章节叙事节奏"生成本章的完整 JSON。`;

  const buildSystem = (strict) => `${strict ? RETRY_NOTICE : ''}
你是一位叙事化技术写作高手。你要为一本"代码杂志"写一个章节，章节由多种结构化 block 组成。

${CHAPTER_SPEC}

${JSON_OUTPUT_RULES}`;

  try {
    const aiRes1 = await callDashScope([
      { role: 'system', content: buildSystem(false) },
      { role: 'user', content: userPrompt },
    ], { temperature: 0.75, maxTokens: 8000 });
    await deductAfterAI(userId, aiRes1, `代码杂志第${chapterNo}章`);

    let parsed = extractJSON(extractContent(aiRes1), 'object');

    if (!parsed || !Array.isArray(parsed.blocks)) {
      const aiRes2 = await callDashScope([
        { role: 'system', content: buildSystem(true) },
        { role: 'user', content: userPrompt },
      ], { temperature: 0.4, maxTokens: 8000 });
      parsed = extractJSON(extractContent(aiRes2), 'object');
      if (!parsed || !Array.isArray(parsed.blocks)) {
        return res.status(500).json({ error: '章节生成失败' });
      }
    }

    const normalized = normalizeChapter(parsed, thisChapter);
    setCache('article_chapter', repoFullName || repoName, cacheKey, normalized);
    return res.json({ result: normalized });
  } catch (error) {
    console.error('[article-chapter] error', error);
    return res.status(500).json({ error: error.message || '章节生成失败' });
  }
}

function normalizeChapter(raw, outlineItem) {
  const blocks = (raw.blocks || [])
    .filter(b => b && typeof b === 'object' && BLOCK_TYPES.includes(b.type))
    .map(b => {
      if (b.type === 'intro' || b.type === 'text') {
        return {
          type: b.type,
          speaker: b.speaker || '',
          text: String(b.text || '').slice(0, 800),
          html: String(b.html || b.text || '').slice(0, 1500),
        };
      }
      if (b.type === 'analogy') {
        return {
          type: 'analogy',
          icon: String(b.icon || '💡').slice(0, 6),
          heading: String(b.heading || '').slice(0, 80),
          body: String(b.body || '').slice(0, 600),
        };
      }
      if (b.type === 'code') {
        const code = String(b.code || '');
        const codeLineCount = code.split('\n').length;
        const startLine = Math.max(1, Number(b.startLine) || 1);
        const endLine = startLine + codeLineCount - 1;
        const rawComments = Array.isArray(b.lineComments) ? b.lineComments : [];
        const lineComments = rawComments
          .map(lc => ({
            line: Number(lc.line) || 0,
            comment: String(lc.comment || '').slice(0, 60),
            tag: lc.tag && ['🔑', '⚠️', '💎'].includes(lc.tag) ? lc.tag : null,
          }))
          .filter(lc => lc.line >= startLine && lc.line <= endLine && lc.comment)
          .slice(0, 8);
        return {
          type: 'code',
          language: String(b.language || 'python').slice(0, 20),
          code,
          startLine,
          caption: String(b.caption || '').slice(0, 80),
          lineComments,
        };
      }
      if (b.type === 'miniChallenge') {
        const options = Array.isArray(b.options) ? b.options.slice(0, 4).map(o => String(o).slice(0, 80)) : [];
        return {
          type: 'miniChallenge',
          prompt: String(b.prompt || '').slice(0, 200),
          options,
          answer: Math.min(Math.max(0, Number(b.answer) || 0), options.length - 1),
          feedbackCorrect: String(b.feedbackCorrect || '答对了！').slice(0, 300),
          feedbackWrong: String(b.feedbackWrong || '再想想？').slice(0, 300),
        };
      }
      if (b.type === 'formula') {
        return {
          type: 'formula',
          latex: String(b.latex || '').slice(0, 500),
          caption: String(b.caption || '').slice(0, 80),
          symbols: Array.isArray(b.symbols) ? b.symbols.slice(0, 10).map(s => ({
            sym: String(s.sym || '').slice(0, 20),
            meaning: String(s.meaning || '').slice(0, 100),
          })) : [],
        };
      }
      if (b.type === 'mermaid') {
        let code = String(b.code || '').trim();
        const diagramTypeRegex = /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|journey|gantt|pie|gitGraph|mindmap|timeline|quadrantChart|C4Context|requirementDiagram|xychart|sankey-beta)\b/i;
        if (code && !diagramTypeRegex.test(code)) {
          code = `graph TD\n${code}`;
        }
        return {
          type: 'mermaid',
          code: code.slice(0, 2000),
          caption: String(b.caption || '').slice(0, 80),
        };
      }
      return null;
    })
    .filter(Boolean);

  const finalChallenge = raw.finalChallenge && Array.isArray(raw.finalChallenge.questions) ? {
    questions: raw.finalChallenge.questions.slice(0, 5).map(q => {
      const opts = Array.isArray(q.options) ? q.options.slice(0, 4).map(o => String(o).slice(0, 100)) : [];
      return {
        prompt: String(q.prompt || '').slice(0, 200),
        options: opts,
        answer: Math.min(Math.max(0, Number(q.answer) || 0), Math.max(opts.length - 1, 0)),
        explanation: String(q.explanation || '').slice(0, 200),
      };
    }),
    passThreshold: Number(raw.finalChallenge.passThreshold) || Math.ceil((raw.finalChallenge.questions?.length || 3) * 2 / 3),
    badge: {
      name: String(raw.finalChallenge.badge?.name || '').slice(0, 20) || '章节徽章',
      icon: String(raw.finalChallenge.badge?.icon || '🏅').slice(0, 6),
    },
  } : {
    questions: [],
    passThreshold: 0,
    badge: { name: '章节徽章', icon: '🏅' },
  };

  return {
    chapterNo: outlineItem.no,
    hookTitle: outlineItem.hookTitle,
    subtitle: outlineItem.subtitle,
    estimatedMinutes: outlineItem.estimatedMinutes,
    mainAnalogy: String(raw.mainAnalogy || '').slice(0, 200),
    blocks,
    finalChallenge,
    nextHook: String(raw.nextHook || '').slice(0, 100),
  };
}
