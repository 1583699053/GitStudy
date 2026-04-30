// 卡密生成与激活（开源版使用本地 JSON 文件存储）
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { changeCredits, RECHARGE_PLANS } from './credits.js';
import { getUserFromRequest, isAuthDisabled } from './auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const CARD_KEYS_FILE = path.join(DATA_DIR, 'card_keys.json');

function loadCardKeys() {
  if (!fs.existsSync(CARD_KEYS_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(CARD_KEYS_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function saveCardKeys(keys) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CARD_KEYS_FILE, JSON.stringify(keys, null, 2));
}

function genCode() {
  return crypto.randomBytes(9).toString('base64url').slice(0, 12).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
}

export async function generateCardKeys(yuan, count) {
  const plan = RECHARGE_PLANS[yuan];
  if (!plan) throw new Error('无效面额');
  if (count < 1 || count > 500) throw new Error('数量 1-500');

  const credits = plan.base + plan.bonus;
  const batchId = `B${Date.now()}`;
  const codeSet = new Set();
  while (codeSet.size < count) {
    codeSet.add(genCode());
  }

  const keys = loadCardKeys();
  const rows = [...codeSet].map(code => ({
    code,
    yuan,
    credits,
    status: 'unused',
    batch_id: batchId,
    used_by: null,
    used_at: null,
  }));

  const existingCodes = new Set(keys.map(k => k.code));
  for (const row of rows) {
    if (existingCodes.has(row.code)) {
      throw new Error('卡密冲突，请重试');
    }
  }

  keys.push(...rows);
  saveCardKeys(keys);

  return { batchId, codes: [...codeSet], yuan, credits, count };
}

export async function redeemCardKey(userId, code) {
  if (isAuthDisabled()) {
    return { credits: 0, yuan: 0, balance: 999999 };
  }

  const trimmed = code.trim().toUpperCase();
  if (!trimmed) throw new Error('请输入卡密');

  const keys = loadCardKeys();
  const card = keys.find(k => k.code === trimmed);

  if (!card || card.status === 'used') {
    throw new Error(card?.status === 'used' ? '该卡密已被使用' : '卡密不存在');
  }

  const plan = RECHARGE_PLANS[card.yuan];
  const creditsToGive = plan ? plan.base + plan.bonus : card.credits;

  card.status = 'used';
  card.used_by = userId;
  card.used_at = new Date().toISOString();
  card.credits = creditsToGive;
  saveCardKeys(keys);

  const newBalance = await changeCredits(
    userId,
    creditsToGive,
    'recharge',
    `卡密充值 ¥${card.yuan}（${creditsToGive}积分）`,
    { relatedId: card.code }
  );

  return { credits: creditsToGive, yuan: card.yuan, balance: newBalance };
}

export async function listUnusedCards(yuan) {
  let keys = loadCardKeys().filter(k => k.status === 'unused');
  if (yuan) keys = keys.filter(k => k.yuan === yuan);
  return keys.map(k => ({
    code: k.code,
    yuan: k.yuan,
    credits: k.credits,
    batch_id: k.batch_id,
    created_at: k.created_at || null,
  }));
}

export async function handleCardAction(req, res, action) {
  try {
    if (action === 'redeem-card') {
      const tokenData = getUserFromRequest(req);
      if (!tokenData) return res.status(401).json({ error: '未登录' });

      const { code } = req.body;
      const result = await redeemCardKey(tokenData.userId, code);
      return res.json({ success: true, ...result });
    }

    if (action === 'gen-cards') {
      const { adminKey, yuan, count } = req.body;
      if (adminKey !== process.env.ADMIN_KEY) {
        return res.status(403).json({ error: '无权限' });
      }
      const result = await generateCardKeys(Number(yuan), Number(count));
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.status(200).send(result.codes.join('\n'));
    }

    if (action === 'list-cards') {
      const adminKey = req.query.adminKey;
      if (adminKey !== process.env.ADMIN_KEY) {
        return res.status(403).json({ error: '无权限' });
      }
      const cards = await listUnusedCards(req.query.yuan || null);
      return res.json({ cards });
    }

    return res.status(400).json({ error: '未知操作' });
  } catch (error) {
    return res.status(500).json({ error: error.message || '操作失败' });
  }
}
