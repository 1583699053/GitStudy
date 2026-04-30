import express from 'express';
import { githubFetch } from '../lib/github.js';
import { handleTTS } from '../lib/tts.js';
import { handleSlidesOutline, handleSlidesBatch, handleSlidesCache } from '../lib/slides.js';
import { handleExplain } from '../lib/explain.js';
import { handleImage } from '../lib/image.js';
import { handleFileOverview } from '../lib/fileOverview.js';
import { handleArticleOutline, handleArticleChapter } from '../lib/article.js';
import { handleSimulate, handlePrerequisites } from '../lib/prerequisites.js';

const router = express.Router();

// ==================== GET /content ====================
router.get('/content', async (req, res) => {
  const { owner, repo, path: filePath, branch = 'main' } = req.query;
  if (!owner || !repo || !filePath) {
    return res.status(400).json({ error: '缺少参数' });
  }

  try {
    const response = await githubFetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(filePath)}?ref=${branch}`
    );
    const data = await response.json();

    let content = null;
    if (data.content) {
      content = Buffer.from(data.content, 'base64').toString('utf-8');
    } else if (data.download_url) {
      const rawRes = await fetch(data.download_url);
      content = await rawRes.text();
    }

    // 处理 notebook
    if (content && filePath.endsWith('.ipynb')) {
      try {
        const nb = JSON.parse(content);
        content = nb.cells.filter(c => c.cell_type === 'code')
          .map(c => Array.isArray(c.source) ? c.source.join('') : c.source).join('\n\n');
      } catch (e) {}
    }

    res.json({ content });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== POST /explain ====================
router.post('/explain', async (req, res) => {
  const action = req.body?.action;

  if (action === 'slides-outline') return handleSlidesOutline(req, res);
  if (action === 'slides-batch') return handleSlidesBatch(req, res);
  if (action === 'slides-cache') return handleSlidesCache(req, res);
  if (action === 'tts') return handleTTS(req, res);
  if (action === 'image') return handleImage(req, res);
  if (action === 'fileOverview') return handleFileOverview(req, res);
  if (action === 'article-outline') return handleArticleOutline(req, res);
  if (action === 'article-chapter') return handleArticleChapter(req, res);

  return handleExplain(req, res);
});

// ==================== POST /prerequisites ====================
router.post('/prerequisites', async (req, res) => {
  if (req.body?.action === 'simulate') return handleSimulate(req, res);

  return handlePrerequisites(req, res);
});

export default router;
