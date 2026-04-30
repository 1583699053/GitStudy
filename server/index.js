import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const isDev = process.env.NODE_ENV !== 'production';

// CORS + JSON
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// API routes
app.use('/api/search', (await import('./routes/search.js')).default);
app.use('/api/repo/code', (await import('./routes/repo.js')).default);
app.use('/api/file', (await import('./routes/file.js')).default);
app.use('/api/quiz', (await import('./routes/quiz.js')).default);
app.use('/api/chat/code', (await import('./routes/chat.js')).default);
app.use('/api/judge/code', (await import('./routes/judge.js')).default);
app.use('/api/auth', (await import('./routes/auth.js')).default);
app.use('/api/learning', (await import('./routes/learning.js')).default);
app.use('/api/leaderboard', (await import('./routes/leaderboard.js')).default);
app.use('/api/config', (await import('./routes/config.js')).default);
app.use('/api/lab', (await import('./routes/lab.js')).default);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', mode: isDev ? 'dev' : 'production' });
});

// Production: serve static files
if (!isDev) {
  const distPath = path.resolve(__dirname, '../dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`GitStudy server running on http://localhost:${PORT}`);
  console.log(`Mode: ${isDev ? 'development' : 'production'}`);
});
