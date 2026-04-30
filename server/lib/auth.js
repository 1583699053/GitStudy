// JWT tools and auth helpers
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { db } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'gitstudy-open-secret-change-me';

export function isAuthDisabled() {
  return process.env.DISABLE_AUTH === 'true';
}

export function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

export function generateToken(userId, email) {
  return jwt.sign({ userId, email }, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export function getUserFromRequest(req) {
  if (isAuthDisabled()) {
    return { userId: 'local-user', email: 'local@gitstudy.dev', credits: 999999 };
  }
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7);
  return verifyToken(token);
}

export function generateCode() {
  return Math.random().toString().slice(2, 8);
}

const ALLOWED_DOMAINS = new Set([
  'qq.com', 'foxmail.com', '163.com', '126.com', 'yeah.net',
  'sina.com', 'sina.cn', 'sohu.com',
  'aliyun.com', 'alibaba-inc.com',
  '139.com', '189.cn', '188.com',
  'gmail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
  'yahoo.com', 'yahoo.co.jp',
  'icloud.com', 'me.com', 'mac.com',
  'protonmail.com', 'proton.me',
  'zoho.com',
]);

const EDU_SUFFIXES = ['.edu', '.edu.cn', '.ac.cn', '.ac.jp', '.ac.uk', '.edu.au'];

export function isAllowedEmail(email) {
  if (!email || !email.includes('@')) return false;
  const domain = email.split('@')[1].toLowerCase();
  if (ALLOWED_DOMAINS.has(domain)) return true;
  return EDU_SUFFIXES.some(suffix => domain.endsWith(suffix));
}

export async function requireAuth(req, res) {
  if (isAuthDisabled()) {
    return 'local-user';
  }
  const tokenData = getUserFromRequest(req);
  if (!tokenData) {
    res.status(401).json({ error: '请先登录' });
    return null;
  }
  return tokenData.userId;
}

export async function requireCredits(req, res) {
  if (isAuthDisabled()) {
    return 'local-user';
  }
  const tokenData = getUserFromRequest(req);
  if (!tokenData) {
    res.status(401).json({ error: '请先登录' });
    return null;
  }
  const user = db.getUser(tokenData.userId);
  if (!user) {
    res.status(401).json({ error: '用户不存在' });
    return null;
  }
  if ((user.credits || 0) <= 0) {
    res.status(403).json({ error: '积分不足，请充值后继续使用' });
    return null;
  }
  return tokenData.userId;
}

export async function deductAfterAI(userId, result, description) {
  if (isAuthDisabled()) return 0;
  const usage = result?.usage;
  const tokensIn = usage?.prompt_tokens || 0;
  const tokensOut = usage?.completion_tokens || 0;
  const totalTokens = tokensIn + tokensOut;
  const cost = Math.max(1, Math.ceil(totalTokens / 1000));
  try {
    db.changeUserCredits(userId, -cost);
  } catch (e) {
    console.error('扣费失败:', e);
  }
  return cost;
}
