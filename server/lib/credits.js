import { db } from './db.js';
import crypto from 'crypto';
import { isAuthDisabled } from './auth.js';

export const REGISTER_BONUS = 20;
export const INVITE_BONUS = 20;

export const RECHARGE_PLANS = {
  1:   { base: 30,    bonus: 0 },
  5:   { base: 150,   bonus: 15 },
  20:  { base: 600,   bonus: 90 },
  50:  { base: 1500,  bonus: 300 },
  100: { base: 3000,  bonus: 600 },
  500: { base: 15000, bonus: 4500 },
};

const CREDITS_PER_1K_INPUT = 0.2;
const CREDITS_PER_1K_OUTPUT = 0.6;

export function generateInviteCode() {
  return crypto.randomBytes(4).toString('hex').slice(0, 8).toUpperCase();
}

export async function getUserCredits(userId) {
  if (isAuthDisabled()) return 999999;
  const user = db.getUser(userId);
  return user?.credits || 0;
}

export async function changeCredits(userId, amount, type, description, extra = {}) {
  if (isAuthDisabled()) return 999999;
  const user = db.getUser(userId);
  if (!user) throw new Error('用户不存在');
  const currentCredits = user.credits || 0;
  const newBalance = currentCredits + amount;
  if (newBalance < 0) {
    throw new Error('积分不足');
  }
  db.changeUserCredits(userId, amount);
  return newBalance;
}

export function calcTokenCredits(tokensIn, tokensOut) {
  const credits = (tokensIn || 0) / 1000 * CREDITS_PER_1K_INPUT
                + (tokensOut || 0) / 1000 * CREDITS_PER_1K_OUTPUT;
  return Math.max(1, Math.ceil(credits));
}

export async function consumeCredits(userId, tokensIn, tokensOut, description) {
  if (isAuthDisabled()) return { cost: 0, balance: 999999 };
  const cost = calcTokenCredits(tokensIn, tokensOut);
  const newBalance = await changeCredits(userId, -cost, 'consume', description, {
    tokensIn,
    tokensOut,
  });
  return { cost, balance: newBalance };
}

export async function checkCredits(userId) {
  if (isAuthDisabled()) return 999999;
  const credits = await getUserCredits(userId);
  if (credits <= 0) {
    throw new Error('积分不足，请充值后继续使用');
  }
  return credits;
}

export async function initUserCredits(userId) {
  if (isAuthDisabled()) return 999999;
  const user = db.getUser(userId);
  if (user && (user.credits === undefined || user.credits === null)) {
    db.changeUserCredits(userId, REGISTER_BONUS);
    return REGISTER_BONUS;
  }
  return user?.credits || 0;
}

// 邀请系统：开源版简化，保留 API 但返回空结果
export async function processInviteCode(inviteCode, newUserId, newUserIp) {
  return null;
}

export async function claimInviteReward(userId) {
  return [];
}

export async function markInviteeActivated(userId) {
  // no-op
}

export async function getCreditLogs(userId, limit = 20, offset = 0) {
  return { logs: [], total: 0 };
}

export async function getInviteRecords(userId) {
  return [];
}

export async function requireCredits(req, res) {
  if (isAuthDisabled()) {
    return 'local-user';
  }
  const { getUserFromRequest } = await import('./auth.js');
  const tokenData = getUserFromRequest(req);
  if (!tokenData) {
    res.status(401).json({ error: '请先登录' });
    return null;
  }
  const user = db.getUser(tokenData.userId);
  if (!user || (user.credits || 0) <= 0) {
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
  const cost = calcTokenCredits(tokensIn, tokensOut);
  try {
    await changeCredits(userId, -cost, 'consume', description, { tokensIn, tokensOut });
  } catch (e) {
    console.error('扣费失败:', e);
  }
  return cost;
}
