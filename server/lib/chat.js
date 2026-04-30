// AI 代码对话（流式输出）
import { callDashScopeStream } from './dashscope.js';
import { requireCredits, deductAfterAI } from './credits.js';

export async function handleChat(req, res) {
  const { filePath, fileContent, chatHistory, message, repoName, allFiles } = req.body;
  if (!filePath || !message) {
    return res.status(400).json({ error: '缺少参数' });
  }

  // 积分检查
  const userId = await requireCredits(req, res);
  if (!userId) return;

  const isFirstMessage = !chatHistory || chatHistory.length === 0;

  const fileOverview = allFiles?.length > 0
    ? `\n项目核心文件：${allFiles.join(', ')}`
    : '';

  try {
    const messages = [
      {
        role: 'system',
        content: `你是一位友好的深度学习导师，正在帮助用户学习 GitHub 开源项目。

${repoName ? `当前项目：${repoName}` : ''}${fileOverview}
当前文件：${filePath}

对话原则：
1. 自然交流，像朋友聊天一样
2. 如果用户只是打招呼（如"你好"、"hi"），就简短友好地回应，比如"你好！有什么想了解的吗？"，不要主动列举功能或代码结构
3. 只有当用户明确提问时，才给出详细解答
4. 回答要简洁，一两句话能说清的就不要写一大段
5. 基于用户提供的实际代码回答，不要猜测
6. 不要使用过多 emoji`
      }
    ];

    if (isFirstMessage && fileContent) {
      messages.push({
        role: 'user',
        content: `我正在学习这个文件的代码，请帮我理解：\n\n\`\`\`python\n${fileContent}\n\`\`\``
      });
      messages.push({
        role: 'assistant',
        content: '好的，我已经看到这个文件的完整代码了。有什么想了解的？可以问我任何关于这段代码的问题。'
      });
    }

    if (chatHistory && chatHistory.length > 0) {
      messages.push(...chatHistory);
    }

    messages.push({ role: 'user', content: message });

    const response = await callDashScopeStream(messages, { temperature: 0.7 });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let lastUsage = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');
      for (const line of lines) {
        if (line.startsWith('data: ') && line !== 'data: [DONE]') {
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.usage) lastUsage = parsed;
          } catch (e) {}
        }
      }
      res.write(chunk);
    }

    // 按实际 token 用量扣积分
    await deductAfterAI(userId, lastUsage, `AI对话 ${filePath}`);

    res.end();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
