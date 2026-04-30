// Quiz 结构生成 & 章节题目生成
import { callDashScope, extractContent, extractJSON, JSON_OUTPUT_RULES, STRICT_JSON_SYSTEM, RETRY_NOTICE } from './dashscope.js';
import { requireCredits, deductAfterAI } from './credits.js';

function buildStructurePrompt(repoName, codeFiles, strict = false) {
  const codeContext = codeFiles
    .map(f => `文件: ${f.path}\n\`\`\`python\n${f.content || ''}\n\`\`\``)
    .join('\n\n');
  const fileList = codeFiles.map(f => f.path).join('\n');
  const strictNote = strict ? RETRY_NOTICE : '';
  return `你是一位深度学习专家和教育者。请分析 GitHub 项目 "${repoName}" 的核心代码，设计一个系统的学习计划。
${strictNote}
## 代码文件列表
${fileList}

## 代码内容
${codeContext}

## 任务要求

1. **项目总结**：用 2-3 句话概括这个项目的核心算法思想、创新点和应用场景
2. **文件概览**：为每个代码文件写一句话描述，说明其在项目中的作用
3. **学习章节设计**：
   - 设计 3-5 个学习章节，由浅入深
   - 每个章节对应项目的一个核心技术点
   - 章节标题要具体，体现技术内容（如"注意力机制实现"而非"第一章"）
   - 标注每章相关的代码文件
   - 说明每章的学习重点

${JSON_OUTPUT_RULES}

## JSON 结构
{
  "summary": "项目核心算法总结，包括创新点和应用场景",
  "fileOverview": [
    { "path": "文件路径", "description": "该文件的功能描述" }
  ],
  "chapterTitles": [
    { "title": "章节标题（要具体）", "relatedFiles": ["相关文件路径"], "focus": "本章学习重点" }
  ]
}`;
}

async function callStructure(prompt, strictSystem = false) {
  const system = strictSystem
    ? STRICT_JSON_SYSTEM
    : '你是深度学习专家和教育者，擅长分析代码并设计学习计划。请返回严格有效的 JSON 格式，所有字符串内部必须转义换行与双引号。';
  return callDashScope(
    [
      { role: 'system', content: system },
      { role: 'user', content: prompt }
    ],
    { temperature: strictSystem ? 0.2 : 0.6, maxTokens: 8000 }
  );
}

export async function handleQuizStructure(req, res) {
  const { codeFiles, repoName } = req.body;
  if (!codeFiles || !repoName) {
    return res.status(400).json({ error: '缺少参数' });
  }

  const userId = await requireCredits(req, res);
  if (!userId) return;

  try {
    const prompt1 = buildStructurePrompt(repoName, codeFiles, false);
    const result1 = await callStructure(prompt1, false);
    await deductAfterAI(userId, result1, '生成学习结构');

    const content1 = extractContent(result1);
    let parsed = extractJSON(content1);

    if (!parsed || !Array.isArray(parsed.chapterTitles) || parsed.chapterTitles.length === 0) {
      console.warn('[quiz-structure] 首次解析失败，触发重试', {
        repoName,
        rawHead: (content1 || '').slice(0, 400),
      });
      const prompt2 = buildStructurePrompt(repoName, codeFiles, true);
      const result2 = await callStructure(prompt2, true);
      const content2 = extractContent(result2);
      parsed = extractJSON(content2);

      if (!parsed || !Array.isArray(parsed.chapterTitles) || parsed.chapterTitles.length === 0) {
        return res.status(500).json({
          error: '无法生成章节结构',
          raw: (content2 || content1 || '').slice(0, 600),
        });
      }
    }

    return res.json(parsed);
  } catch (error) {
    console.error('Quiz structure error:', error);
    return res.status(500).json({ error: error.message || '生成章节结构失败' });
  }
}

function buildChapterPrompt(chapterInfo, repoName, projectSummary, codeContext, strict = false) {
  const strictNote = strict ? RETRY_NOTICE : '';
  return `你是一位深度学习教育专家。请为章节"${chapterInfo.title}"生成 10 道高质量的学习题目。
${strictNote}
## 项目信息
- 项目：${repoName}
- 项目概述：${projectSummary || ''}
- 本章重点：${chapterInfo.focus}

## 相关代码
${codeContext}

## 题型要求（请随机混合使用）

1. **选择题(choice)**：考察概念理解和代码细节
   - options: 4个选项的数组
   - answer: 正确选项索引 (0-3)

2. **判断题(truefalse)**：考察对代码行为和概念的理解
   - answer: true 或 false

3. **代码补全题(code)**：从代码中挖空一个关键词让用户填写
   - code: 完整的原始代码行
   - blank: 要挖空的关键词
   - answer: 正确答案

4. **代码默写题(codewrite)**：让用户根据需求写出代码
   - answer: 参考答案代码
   - hint: 提示信息

## 出题要求
- 题目要紧扣代码内容
- 难度适中
- 解释要清晰
- 全部使用中文

${JSON_OUTPUT_RULES}

## 返回格式
返回一个 JSON 数组，正好 10 道题目：
[
  {"type":"choice","question":"问题","options":["A","B","C","D"],"answer":0,"explanation":"解释"},
  {"type":"truefalse","question":"判断题","answer":true,"explanation":"解释"},
  {"type":"code","question":"补全说明","code":"代码行","blank":"关键词","answer":"关键词","explanation":"解释"},
  {"type":"codewrite","question":"写出代码","answer":"参考代码","hint":"提示","explanation":"解释"}
]`;
}

async function callChapter(prompt, strict = false) {
  const system = strict
    ? STRICT_JSON_SYSTEM
    : '你是深度学习教育专家，擅长设计高质量的编程学习题目。严格按照要求的 JSON 数组格式返回。';
  return callDashScope(
    [
      { role: 'system', content: system },
      { role: 'user', content: prompt }
    ],
    { temperature: strict ? 0.2 : 0.7, maxTokens: 8000 }
  );
}

export async function handleQuizChapter(req, res) {
  const { codeFiles, repoName, chapterInfo, projectSummary } = req.body;
  if (!codeFiles || !repoName || !chapterInfo) {
    return res.status(400).json({ error: '缺少参数' });
  }

  const userId = await requireCredits(req, res);
  if (!userId) return;

  try {
    const relevantFiles = codeFiles.filter(f =>
      chapterInfo.relatedFiles?.some(rf => f.path.includes(rf) || rf.includes(f.path.split('/').pop()))
    );
    const codeContext = (relevantFiles.length > 0 ? relevantFiles : codeFiles).map(f =>
      `文件: ${f.path}\n\`\`\`python\n${f.content}\n\`\`\``
    ).join('\n\n');

    const prompt1 = buildChapterPrompt(chapterInfo, repoName, projectSummary, codeContext, false);
    const result1 = await callChapter(prompt1, false);
    await deductAfterAI(userId, result1, `生成题目 ${chapterInfo.title}`);

    if (!result1.choices || !result1.choices[0]) {
      console.error('DashScope API error:', result1);
      return res.status(500).json({
        error: result1.error?.message || 'AI 服务响应异常',
        code: result1.error?.code
      });
    }

    const content1 = extractContent(result1);
    let questions = extractJSON(content1, 'array');

    if (!Array.isArray(questions) || questions.length === 0) {
      console.warn('[quiz-chapter] 首次解析失败，触发重试', {
        chapter: chapterInfo.title,
        rawHead: (content1 || '').slice(0, 400),
      });
      const prompt2 = buildChapterPrompt(chapterInfo, repoName, projectSummary, codeContext, true);
      const result2 = await callChapter(prompt2, true);
      const content2 = extractContent(result2);
      questions = extractJSON(content2, 'array');

      if (!Array.isArray(questions) || questions.length === 0) {
        return res.status(500).json({
          error: '无法解析AI响应',
          raw: (content2 || content1 || '').slice(0, 600),
        });
      }
    }

    return res.json({ questions });
  } catch (error) {
    console.error('Quiz chapter error:', error);
    return res.status(500).json({ error: error.message || '生成题目失败' });
  }
}
