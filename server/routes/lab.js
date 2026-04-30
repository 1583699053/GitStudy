import express from 'express';
import { handleLabClassify } from '../lib/lab.js';
import { handleColabOpen } from '../lib/colab.js';

const router = express.Router();

router.post('/classify', async (req, res) => {
  return handleLabClassify(req, res);
});

router.post('/colab', async (req, res) => {
  return handleColabOpen(req, res);
});

export default router;
