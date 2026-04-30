import express from 'express';
import { handleQuizChapter, handleQuizStructure } from '../lib/quiz.js';

const router = express.Router();

router.post('/structure', async (req, res) => {
  return handleQuizStructure(req, res);
});

router.post('/chapter', async (req, res) => {
  return handleQuizChapter(req, res);
});

export default router;
