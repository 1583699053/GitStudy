// 代码实验室（Lab）：根据项目内容匹配最合适的交互实验模板
import { getCache, setCache } from './cache.js';
import { callDashScope, extractContent, extractJSON, JSON_OUTPUT_RULES } from './dashscope.js';
import { requireCredits, deductAfterAI } from './credits.js';

const CLASSIFY_SPEC = `# 任务
根据一个 GitHub 开源项目的基础信息和文件列表，从"可用实验模板"里挑一个最能复刻这个项目核心原理的模板。

# 规则
- 只能从"可用实验模板"的 id 列表里选。如果都不匹配，选最接近的那一个（通常是基础的 MLP 分类）。
- reason 是展示给普通用户看的，要用通俗易懂的中文，说明"这个项目在做什么"以及"为什么选这个实验"。不要提文件名、路径、关键词等技术细节。不超过 40 个中文字。
  - 好的例子："这个项目用扩散模型生成 3D 分子结构，和我们的 2D 扩散实验原理一致"
  - 坏的例子："文件models/maskfill.py暗示分子生成，属3D扩散建模"
- 同时从文件列表中挑 2-4 个"最能体现这个原理的核心文件"的路径。优先挑 .py / .ipynb / model / network / train / diffusion / attention 等相关文件，排除 README / LICENSE / .gitignore / tests / docs 这类。

# 输出（严格 JSON，只输出这个对象，不要别的）
{
  "templateId": "mlp-classification" | "diffusion-2d" | ...,
  "reason": "面向用户的通俗理由（≤40字）",
  "keyFiles": ["path/to/file1.py", "path/to/file2.py"]
}
`;

function buildClassifyPrompt({ repoFullName, description, readme, language, files, availableTemplates }) {
  const templateLines = availableTemplates
    .map(t => `- id: ${t.id}\n  名字: ${t.name}\n  适用: ${t.tagline}\n  关键词: ${(t.matchKeywords || []).join(', ')}`)
    .join('\n');

  const fileList = (files || [])
    .slice(0, 80)
    .map(f => (typeof f === 'string' ? f : f.path))
    .filter(Boolean)
    .join('\n');

  return `# 项目信息
Repo: ${repoFullName || ''}
${language ? `语言: ${language}` : ''}
${description ? `简介: ${description}` : ''}

${readme ? `## README 开头\n${String(readme).slice(0, 1200)}\n` : ''}

## 文件列表（部分）
${fileList || '(无)'}

## 可用实验模板
${templateLines}

${JSON_OUTPUT_RULES}

${CLASSIFY_SPEC}`;
}

export async function handleLabClassify(req, res) {
  const {
    repoName,
    repoFullName,
    description = '',
    readme = '',
    language = '',
    files = [],
    availableTemplates = [],
  } = req.body || {};

  if (!repoName && !repoFullName) {
    return res.status(400).json({ error: '缺少 repoName' });
  }
  if (!Array.isArray(availableTemplates) || availableTemplates.length === 0) {
    return res.status(400).json({ error: '缺少 availableTemplates' });
  }

  const cacheKey = `${repoFullName || repoName}__${availableTemplates.map(t => t.id).sort().join(',')}`;
  const cached = getCache('lab_classify', cacheKey, 'v1');
  if (cached) return res.json({ cached: true, ...cached });

  const userId = await requireCredits(req, res);
  if (!userId) return;

  const prompt = buildClassifyPrompt({
    repoFullName: repoFullName || repoName,
    description,
    readme,
    language,
    files,
    availableTemplates,
  });

  try {
    const result = await callDashScope(
      [
        { role: 'system', content: '你是一位深度学习教师，擅长把一个陌生的开源项目迅速归类到它对应的经典模型家族。只输出合法 JSON。' },
        { role: 'user', content: prompt },
      ],
      { model: 'qwen-plus', temperature: 0.2, maxTokens: 600 }
    );

    const content = extractContent(result);
    const parsed = extractJSON(content);

    if (!parsed || !parsed.templateId) {
      return res.status(502).json({ error: 'AI 返回格式异常', raw: content });
    }

    const validIds = new Set(availableTemplates.map(t => t.id));
    if (!validIds.has(parsed.templateId)) {
      parsed.templateId = availableTemplates[0].id;
    }
    if (!Array.isArray(parsed.keyFiles)) parsed.keyFiles = [];
    parsed.keyFiles = parsed.keyFiles.slice(0, 6);

    setCache('lab_classify', cacheKey, 'v1', parsed);
    deductAfterAI(userId, result, '实验匹配').catch(() => {});

    return res.json({ cached: false, ...parsed });
  } catch (err) {
    console.error('[labClassify] error:', err);
    return res.status(500).json({ error: err?.message || '分类失败' });
  }
}
