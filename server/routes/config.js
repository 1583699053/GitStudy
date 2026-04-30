import { Router } from 'express';
import { getAIConfig, saveAIConfig, getAIConfigPublic } from '../lib/config.js';

const router = Router();

// GET /api/config/ai — 获取当前 AI 配置（脱敏）
router.get('/ai', (_req, res) => {
  try {
    res.json({ config: getAIConfigPublic() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/config/ai — 保存 AI 配置
router.post('/ai', (req, res) => {
  try {
    const { baseURL, apiKey, model, temperature, githubGistToken, githubToken } = req.body;
    const config = saveAIConfig({ baseURL, apiKey, model, temperature, githubGistToken, githubToken });
    res.json({ success: true, config: getAIConfigPublic() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/config/models — 从 AI 服务商获取可用模型列表
router.get('/models', async (_req, res) => {
  try {
    const { baseURL, apiKey } = getAIConfig();
    if (!baseURL || !apiKey) {
      return res.json({ models: [] });
    }
    const url = `${baseURL.replace(/\/$/, '')}/models`;
    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
    });
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error('[models] fetch failed:', response.status, errText.slice(0, 200));
      return res.json({ models: [] });
    }
    const data = await response.json();
    const models = (data.data || []).map(m => ({ id: m.id }));
    res.json({ models });
  } catch (error) {
    console.error('[models] error:', error.message);
    res.json({ models: [] });
  }
});

export default router;
