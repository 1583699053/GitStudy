import express from 'express';
import { handleRepoCode } from '../lib/repo.js';

const router = express.Router();

router.get('/', async (req, res) => {
  return handleRepoCode(req, res);
});

export default router;
