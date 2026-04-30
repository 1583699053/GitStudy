// 文件解读（流式）
import { getCache, setCache } from './cache.js';
import { callDashScopeStream, extractJSON, JSON_OUTPUT_RULES } from './dashscope.js';
import { requireCredits, deductAfterAI } from './credits.js';

export async function handleExplain(req, res) {
  const { filePath, content, repoName } = req.body;
  if (!filePath || !content) {
    return res.status(400).json({ error: '缺少参数' });
  }

  const cached = getCache('explain', repoName || '', filePath);
  if (cached) {
    return res.json(cached);
  }

  // 积分检查
  const userId = await requireCredits(req, res);
  if (!userId) return;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const lines = content.split('\n');
  const numberedContent = lines.map((line, i) => `${String(i + 1).padStart(4, ' ')} | ${line}`).join('\n');

  const prompt = `请解读以下代码文件，将代码分成逻辑块，并为关键代码行添加注释。

文件: ${filePath}

代码（左侧是行号）：
\`\`\`
${numberedContent}
\`\`\`

请完成：
1. summary: 2-3 句话总结文件功能
2. blocks: 代码块数组，每个块包含：
   - title: 块标题（如"导入依赖"、"ResGen 类定义"、"forward 方法"）
   - description: 功能说明（1-2句话）
   - startLine: 起始行号（必须精确，参考左侧行号）
   - endLine: 结束行号（必须精确，该块最后一行代码的行号）
   - comments: 注释数组

行号要求（非常重要）：
- startLine 和 endLine 必须精确对应左侧显示的行号
- 每个块的 endLine 必须是该块最后一行代码的行号
- 下一个块的 startLine 应该紧接上一个块的 endLine + 1（或跳过空行）
- 不要让代码块之间有重叠或遗漏

comments 说明：
- line: 要注释的行号（必须精确）
- comment: 简短的中文注释
- 每个块 5-15 条注释

${JSON_OUTPUT_RULES}

JSON 结构：
{
  "summary": "...",
  "blocks": [
    { 
      "title": "导入依赖", 
      "description": "导入核心模块", 
      "startLine": 1, 
      "endLine": 15,
      "comments": [
        { "line": 1, "comment": "PyTorch 框架" },
        { "line": 3, "comment": "神经网络模块" }
      ]
    }
  ]
}`;

  try {
    const response = await callDashScopeStream([
      { role: 'system', content: '你是深度学习代码专家。将代码分成逻辑块，用 comments 数组标注关键行。严格只返回一个合法 JSON 对象，不要 markdown 围栏，字符串内部的换行和双引号必须转义。' },
      { role: 'user', content: prompt }
    ], { temperature: 0.5, maxTokens: 12000 });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullContent = '';
    let lastUsage = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const chunkLines = chunk.split('\n');

      for (const line of chunkLines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') continue;
          try {
            const parsed = JSON.parse(data);
            if (parsed.usage) lastUsage = parsed;
            const c = parsed.choices?.[0]?.delta?.content || '';
            if (c) {
              fullContent += c;
              res.write(`data: ${JSON.stringify({ chunk: c })}\n\n`);
            }
          } catch (e) {}
        }
      }
    }

    const result = extractJSON(fullContent, 'object');
    if (result && (result.summary || Array.isArray(result.blocks))) {
      setCache('explain', repoName || '', filePath, result);
      res.write(`data: ${JSON.stringify({ done: true, result })}\n\n`);
      await deductAfterAI(userId, lastUsage, `AI解读 ${filePath}`);
    } else {
      console.warn('[explain] JSON 解析失败', {
        filePath,
        rawHead: (fullContent || '').slice(0, 400),
        rawTail: (fullContent || '').slice(-200),
      });
      res.write(`data: ${JSON.stringify({
        done: true,
        error: '无法解析响应',
        raw: (fullContent || '').slice(0, 600),
      })}\n\n`);
    }

    res.end();
  } catch (error) {
    res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
    res.end();
  }
}
