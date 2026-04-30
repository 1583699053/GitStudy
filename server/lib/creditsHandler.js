// 积分相关请求处理（从 auth.js 委托调用）
import { getUserFromRequest, isAuthDisabled } from './auth.js';
import { getUserCredits, getCreditLogs, getInviteRecords, claimInviteReward, RECHARGE_PLANS, REGISTER_BONUS, INVITE_BONUS } from './credits.js';

export async function handleCreditsAction(req, res, action) {
  const tokenData = getUserFromRequest(req);
  if (!tokenData) return res.status(401).json({ error: '未登录' });

  try {
    if (action === 'credits-balance') {
      const credits = await getUserCredits(tokenData.userId);
      return res.json({ credits });
    }

    if (action === 'credits-logs') {
      const limit = parseInt(req.query.limit) || 20;
      const offset = parseInt(req.query.offset) || 0;
      const { logs, total } = await getCreditLogs(tokenData.userId, limit, offset);
      return res.json({ logs, total });
    }

    if (action === 'credits-plans') {
      const plans = Object.entries(RECHARGE_PLANS).map(([yuan, plan]) => ({
        yuan: Number(yuan),
        credits: plan.base + plan.bonus,
        base: plan.base,
        bonus: plan.bonus,
      }));
      return res.json({ plans });
    }

    if (action === 'invite-info') {
      const records = await getInviteRecords(tokenData.userId);
      return res.json({
        inviteCode: isAuthDisabled() ? 'OPEN-SOURCE' : (tokenData.inviteCode || ''),
        inviteBonus: INVITE_BONUS,
        registerBonus: REGISTER_BONUS,
        records,
        claimableCount: 0,
      });
    }

    if (action === 'claim-invite') {
      const rewards = await claimInviteReward(tokenData.userId);
      if (rewards.length === 0) {
        return res.json({ success: true, message: '暂无可领取的奖励', rewards: [] });
      }
      const totalReward = rewards.reduce((sum, r) => sum + r.amount, 0);
      const credits = await getUserCredits(tokenData.userId);
      return res.json({ success: true, message: `成功领取 ${totalReward} 积分`, rewards, credits });
    }

    return res.status(400).json({ error: '未知操作' });
  } catch (error) {
    console.error('Credits error:', error);
    return res.status(500).json({ error: error.message || '操作失败' });
  }
}
