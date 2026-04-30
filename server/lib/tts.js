// TTS 语音合成（Qwen3 TTS Instruct Flash）+ 缓存
// 使用 instruct 模型，通过 instructions 参数固定语调风格，解决跨页语调不一致问题
import { getAIConfig } from './config.js';
import { getCache, setCache } from './cache.js';

// 简单哈希，用于生成缓存 key
function hashText(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = ((h << 5) - h + text.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}

// 永久缓存的项目列表
const PERMANENT_REPOS = ['demo/SimpleNet'];

// 统一的教学语调指令，确保跨页语调一致
const TTS_INSTRUCTIONS = '用平稳、温和的教学语气朗读，语速适中偏慢，语调自然流畅，像一位耐心的老师在课堂上讲解知识点。保持沉稳、清晰的风格，不要过于激动或平淡。';

export async function handleTTS(req, res) {
  const { text, repoName } = req.body;
  if (!text) {
    return res.status(400).json({ error: '缺少 text 参数' });
  }

  const truncated = text.slice(0, 500);
  const cacheKey = `tts_v2_${hashText(truncated)}`;

  // 查缓存
  const cached = getCache('tts', repoName || '', cacheKey);
  if (cached?.base64) {
    const buffer = Buffer.from(cached.base64, 'base64');
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', buffer.length);
    return res.send(buffer);
  }

  try {
    const { apiKey } = getAIConfig();
    const ttsRes = await fetch('https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json; charset=utf-8'
      },
      body: JSON.stringify({
        model: 'qwen3-tts-instruct-flash',
        input: {
          text: truncated,
          voice: 'Kai',
          instructions: TTS_INSTRUCTIONS,
          optimize_instructions: true
        }
      })
    });

    if (!ttsRes.ok) {
      const err = await ttsRes.text();
      console.error('Qwen TTS error:', err);
      return res.status(500).json({ error: 'TTS 请求失败' });
    }

    const data = await ttsRes.json();

    if (data?.output?.audio?.url) {
      const audioRes = await fetch(data.output.audio.url);
      if (!audioRes.ok) {
        return res.status(500).json({ error: '音频下载失败' });
      }
      const arrayBuffer = await audioRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // 写缓存（演示项目永久，其他 7 天）
      const ttl = PERMANENT_REPOS.includes(repoName) ? 0 : undefined;
      setCache('tts', repoName || '', cacheKey, { base64: buffer.toString('base64') }, ttl);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', buffer.length);
      return res.send(buffer);
    }

    return res.status(500).json({ error: 'TTS 无音频返回', detail: JSON.stringify(data).slice(0, 300) });
  } catch (error) {
    console.error('TTS error:', error);
    return res.status(500).json({ error: error.message });
  }
}
