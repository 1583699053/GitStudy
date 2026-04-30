import express from 'express';
import { handleJudge } from '../lib/judge.js';

const router = express.Router();

router.post('/', async (req, res) => {
  return handleJudge(req, res);
});

export default router;
