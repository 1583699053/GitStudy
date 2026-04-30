// AI 判断代码答案
import { callDashScope, extractContent, extractJSON, STRICT_JSON_SYSTEM } from './dashscope.js';
import { requireCredits, deductAfterAI } from './credits.js';

export async function handleJudge(req, res) {
  const { question, correctAnswer, userAnswer } = req.body;
  if (!question || !correctAnswer || !userAnswer) {
    return res.status(400).json({ error: '缺少参数' });
  }

  const userId = await requireCredits(req, res);
  if (!userId) return;

  try {
    const prompt = `判断学生的代码答案是否正确。

题目：${question}
参考答案：${correctAnswer}
学生答案：${userAnswer}

判断标准：功能等价、语法正确、实现要求功能

严格只输出一个合法 JSON，不要任何额外文本、不要 markdown 围栏：
{ "correct": true 或 false, "feedback": "简短反馈" }`;

    const result = await callDashScope([
      { role: 'system', content: STRICT_JSON_SYSTEM },
      { role: 'user', content: prompt }
    ], { temperature: 0.2, maxTokens: 500 });

    await deductAfterAI(userId, result, 'AI判题');

    const content = extractContent(result);
    const parsed = extractJSON(content);
    if (parsed && typeof parsed.correct === 'boolean') {
      res.json(parsed);
    } else {
      res.json({ correct: false, feedback: '无法判断' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
