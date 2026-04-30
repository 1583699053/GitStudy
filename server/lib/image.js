// AI 图片生成（z-image-turbo via DashScope）
import { getAIConfig } from './config.js';

export async function handleImage(req, res) {
  const { prompt } = req.body;
  if (!prompt) return res.status(400).json({ error: '缺少 prompt' });

  try {
    const { apiKey } = getAIConfig();
    const response = await fetch('https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'z-image-turbo',
        input: {
          messages: [{
            role: 'user',
            content: [{ text: prompt }]
          }]
        },
        parameters: {
          size: '1280*720',
          prompt_extend: false
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error('z-image-turbo error:', response.status, errText);
      return res.status(500).json({ error: '图片生成失败', detail: errText.slice(0, 200) });
    }

    const data = await response.json();
    const imageUrl = data?.output?.choices?.[0]?.message?.content?.find(c => c.image)?.image;

    if (!imageUrl) {
      return res.status(500).json({ error: '未返回图片', detail: JSON.stringify(data).slice(0, 300) });
    }

    return res.json({ url: imageUrl });
  } catch (error) {
    console.error('Image generation error:', error);
    return res.status(500).json({ error: error.message || '图片生成失败' });
  }
}
