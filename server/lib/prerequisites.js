// 前置知识生成 & 代码模拟执行
import { getCache, setCache } from './cache.js';
import { callDashScope, extractContent, extractJSON, JSON_OUTPUT_RULES, STRICT_JSON_SYSTEM, RETRY_NOTICE } from './dashscope.js';
import { requireCredits, deductAfterAI } from './credits.js';

export async function handleSimulate(req, res) {
  const { code } = req.body;
  if (!code) {
    return res.status(400).json({ error: '缺少代码' });
  }

  // 积分检查
  const userId = await requireCredits(req, res);
  if (!userId) return;

  try {
    const result = await callDashScope([
      {
        role: 'system',
        content: `你是一个 Python 代码执行模拟器。模拟执行用户提供的代码并返回输出。

规则：
1. 只关注代码的实际执行结果，忽略代码中的注释内容
2. 如果有 print 语句，返回 print 的输出
3. 如果代码会报错，设置 success 为 false
4. 对于随机数，给出合理的示例值
5. 准确计算张量操作结果，检查维度匹配

${JSON_OUTPUT_RULES}

返回 JSON：
{
  "success": true 或 false,
  "output": "输出结果（success 为 true 时）",
  "error": "错误信息（success 为 false 时）",
  "explanation": "一句话解释输出结果"
}

注意：不要评价代码注释是否正确，只模拟执行代码本身。`
      },
      { role: 'user', content: `请模拟执行以下代码并返回结果：\n\n\`\`\`python\n${code}\n\`\`\`` }
    ], { model: 'qwen-flash', temperature: 0.1, maxTokens: 1500 });

    await deductAfterAI(userId, result, '代码模拟执行');

    const content = extractContent(result);
    if (!content) {
      return res.status(500).json({ error: 'AI 返回为空' });
    }

    const parsed = extractJSON(content);
    if (parsed) {
      res.json(parsed);
    } else {
      res.json({ success: true, output: content });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

export async function handlePrerequisites(req, res) {
  const { filePath, content, repoName } = req.body;
  if (!filePath || !content) {
    return res.status(400).json({ error: '缺少参数' });
  }

  const cachedPrereq = getCache('prerequisites', repoName || '', filePath);
  if (cachedPrereq) {
    return res.json(cachedPrereq);
  }

  // 积分检查
  const userId = await requireCredits(req, res);
  if (!userId) return;

  const buildPrompt = (strict) => `你是一位深度学习教育专家。请分析以下代码文件，列出**阅读和理解这段代码之前**需要掌握的前置知识。
${strict ? RETRY_NOTICE : ''}
文件：${filePath}
\`\`\`python
${content}
\`\`\`

注意：前置知识是指"学习这段代码之前需要先掌握的基础知识"，而不是解释这段代码本身。

请分析代码中涉及的：
1. **深度学习基础概念**：如 Attention 机制原理、残差连接的作用、Batch Normalization 的原理等
2. **数学基础**：如 softmax 函数公式、矩阵乘法、概率分布、梯度下降等
3. **PyTorch/Python 基础**：如 nn.Module 的使用方法、torch.einsum 的语法、Python 装饰器等
4. **领域背景知识**：如图神经网络基础、蛋白质结构表示、分子生成任务等

每个知识点应该：
- 解释这个概念/技术本身是什么（独立于当前代码）
- 提供一个最简单的示例代码帮助理解（不是从当前文件摘抄）

${JSON_OUTPUT_RULES}

JSON 结构：
{
  "prerequisites": [
    {
      "category": "concept|math|api|domain",
      "title": "知识点名称（中文）",
      "description": "这个知识点是什么？为什么重要？用通俗的语言解释（中文，2-4句话）",
      "code": "帮助理解的最小示例代码（可选）",
      "codeLanguage": "python",
      "runnable": true或false（这段代码是否完整可独立运行，不需要额外数据或依赖）
    }
  ]
}

要求：
- 所有内容必须使用中文
- 这是"前置知识"，不是"代码解读"，不要解释当前代码在做什么
- 示例代码应该是独立的、最简化的教学示例，不要从当前文件复制
- 尽量让示例代码完整可运行（只需 import torch 等常见库），设置 runnable: true
- 按学习顺序排列，基础的放前面
- 控制在 5-10 个知识点`;

  const callOnce = (strict) => callDashScope(
    [
      { role: 'system', content: strict ? STRICT_JSON_SYSTEM : '你是深度学习教育专家，擅长分析代码并提取学习所需的前置知识。所有内容必须使用中文。返回严格有效的 JSON。' },
      { role: 'user', content: buildPrompt(strict) }
    ],
    { temperature: strict ? 0.2 : 0.7, maxTokens: 8000 }
  );

  try {
    const result1 = await callOnce(false);
    await deductAfterAI(userId, result1, `前置知识 ${filePath}`);

    const content1 = extractContent(result1);
    let data = extractJSON(content1);

    if (!data || !Array.isArray(data.prerequisites)) {
      console.warn('[prerequisites] 首次解析失败，触发重试', {
        filePath,
        rawHead: (content1 || '').slice(0, 400),
      });
      const result2 = await callOnce(true);
      const content2 = extractContent(result2);
      data = extractJSON(content2);

      if (!data || !Array.isArray(data.prerequisites)) {
        return res.status(500).json({
          error: '无法解析 AI 响应',
          raw: (content2 || content1 || '').slice(0, 600),
        });
      }
    }

    setCache('prerequisites', repoName || '', filePath, data);
    return res.json(data);
  } catch (error) {
    console.error('Prerequisites error:', error);
    return res.status(500).json({ error: error.message });
  }
}
