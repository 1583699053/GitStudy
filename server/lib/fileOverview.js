// 文件概览（AI 分析所有 Python 文件功能）
import { getCache, setCache } from './cache.js';
import { callDashScope, extractContent, extractJSON, JSON_OUTPUT_RULES, STRICT_JSON_SYSTEM, RETRY_NOTICE } from './dashscope.js';
import { requireCredits, deductAfterAI } from './credits.js';

export async function handleFileOverview(req, res) {
  const { files, repoName } = req.body || {};
  if (!files || !files.length) {
    return res.status(400).json({ error: '缺少参数' });
  }

  const cached = getCache('fileOverview', repoName, 'all');
  if (cached) {
    return res.json(cached);
  }

  // 积分检查
  const userId = await requireCredits(req, res);
  if (!userId) return;

  const filesSummary = files.map(f => {
    let info = `- ${f.path}`;
    if (f.imports && f.imports.length > 0) info += `\n  imports: ${f.imports.join(', ')}`;
    if (f.functions && f.functions.length > 0) info += `\n  functions: ${f.functions.join(', ')}`;
    if (f.classes && f.classes.length > 0) info += `\n  classes: ${f.classes.join(', ')}`;
    return info;
  }).join('\n\n');

  const buildPrompt = (strict) => `分析以下 Python 项目的所有文件，为每个文件写一句话描述其功能。
${strict ? RETRY_NOTICE : ''}
项目: ${repoName}

文件信息:
${filesSummary}

要求:
- 根据文件名、函数名、类名、import 语句推断文件功能
- 每个文件一句话描述，简洁准确，10-30字
- 如果是 __init__.py 就写"包初始化"
- 如果是 setup.py/setup.cfg 就写"项目安装配置"

${JSON_OUTPUT_RULES}

返回 JSON 数组:
[
  { "path": "文件路径", "desc": "功能描述" }
]`;

  const callOnce = (strict) => callDashScope(
    [
      { role: 'system', content: strict ? STRICT_JSON_SYSTEM : '你是代码分析专家。根据文件名和函数签名推断文件功能。返回严格 JSON 数组。' },
      { role: 'user', content: buildPrompt(strict) }
    ],
    { model: 'qwen-flash', temperature: strict ? 0.1 : 0.3, maxTokens: 6000 }
  );

  try {
    const result1 = await callOnce(false);
    await deductAfterAI(userId, result1, '文件概览分析');

    const content1 = extractContent(result1);
    let descriptions = extractJSON(content1, 'array');

    if (!Array.isArray(descriptions) || descriptions.length === 0) {
      console.warn('[fileOverview] 首次解析失败，触发重试', {
        repoName,
        rawHead: (content1 || '').slice(0, 400),
      });
      const result2 = await callOnce(true);
      const content2 = extractContent(result2);
      descriptions = extractJSON(content2, 'array');

      if (!Array.isArray(descriptions) || descriptions.length === 0) {
        return res.status(500).json({
          error: '无法解析响应',
          raw: (content2 || content1 || '').slice(0, 600),
        });
      }
    }

    setCache('fileOverview', repoName, 'all', descriptions);
    return res.json(descriptions);
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
