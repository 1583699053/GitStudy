import express from 'express';
import { handleChat } from '../lib/chat.js';

const router = express.Router();

router.post('/', async (req, res) => {
  return handleChat(req, res);
});

export default router;
