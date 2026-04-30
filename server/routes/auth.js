import express from 'express';
import { supabase } from '../lib/supabase.js';
import { hashPassword, verifyPassword, generateToken, getUserFromRequest, generateCode, isAllowedEmail } from '../lib/auth.js';
import { sendVerificationCode, sendWelcomeEmail, sendContactEmail } from '../lib/email.js';
import { initUserCredits, processInviteCode, generateInviteCode } from '../lib/credits.js';
import { handleCreditsAction } from '../lib/creditsHandler.js';
import { handleCardAction } from '../lib/cardKeys.js';

const router = express.Router();

router.all('/', async (req, res) => {
  const { action } = req.query;

  // 免登录模式：跳过所有认证和数据库查询
  if (process.env.DISABLE_AUTH === 'true') {
    if (req.method === 'GET' && action === 'me') {
      return res.json({
        user: {
          id: 'local-user',
          email: 'local@gitstudy.dev',
          nickname: '本地用户',
          avatar: null,
          credits: 999999,
          invite_code: null,
          created_at: new Date().toISOString(),
          banned: false,
          stats: { completedProjects: 0, totalProjects: 0 },
        },
      });
    }
    // 积分/卡密相关 action 返回空结果
    const creditsActions = ['credits-balance', 'credits-logs', 'credits-plans', 'invite-info', 'claim-invite'];
    const cardActions = ['redeem-card', 'gen-cards', 'list-cards'];
    if (creditsActions.includes(action) || cardActions.includes(action)) {
      return res.json({ success: true, data: [] });
    }
    return res.json({ success: true });
  }

  try {
    // GET /api/auth?action=me - 获取当前用户
    if (req.method === 'GET' && action === 'me') {
      const tokenData = getUserFromRequest(req);
      if (!tokenData) return res.status(401).json({ error: '未登录' });

      const { data: user } = await supabase
        .from('users')
        .select('id, email, nickname, avatar, credits, invite_code, created_at, banned')
        .eq('id', tokenData.userId)
        .single();

      if (!user) return res.status(401).json({ error: '用户不存在' });
      if (user.banned) return res.status(403).json({ error: '账号已被封禁，如有疑问请联系客服' });

      const { data: stats } = await supabase
        .from('learning_records')
        .select('repo_name, completed')
        .eq('user_id', user.id);

      return res.json({
        user: {
          ...user,
          stats: {
            completedProjects: stats?.filter(s => s.completed).length || 0,
            totalProjects: stats?.length || 0,
          },
        },
      });
    }

    // 积分相关 action 委托给 creditsHandler（支持 GET 和 POST）
    const creditsActions = ['credits-balance', 'credits-logs', 'credits-plans', 'invite-info', 'claim-invite'];
    if (creditsActions.includes(action)) {
      return handleCreditsAction(req, res, action);
    }

    // 卡密相关 action
    const cardActions = ['redeem-card', 'gen-cards', 'list-cards'];
    if (cardActions.includes(action)) {
      return handleCardAction(req, res, action);
    }

    // GET /api/auth?action=github-tokens - 管理员查看 GitHub Token 轮询状态
    if (req.method === 'GET' && action === 'github-tokens') {
      const adminKey = req.query.adminKey;
      if (adminKey !== process.env.ADMIN_KEY) {
        return res.status(403).json({ error: '无权限' });
      }
      const { getGitHubTokensStatus } = await import('../lib/github.js');
      const data = await getGitHubTokensStatus();
      return res.json(data);
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const { email, password, code, nickname, type } = req.body;

    // POST /api/auth?action=send-code - 发送验证码
    if (action === 'send-code') {
      if (!email) return res.status(400).json({ error: '请输入邮箱' });
      if (!isAllowedEmail(email)) {
        return res.status(400).json({ error: '暂不支持该邮箱，请使用 QQ、网易、Gmail、Outlook 等主流邮箱或教育邮箱注册' });
      }

      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('email', email)
        .single();

      if (type === 'register' && existingUser) {
        return res.status(400).json({ error: '该邮箱已注册' });
      }
      if ((type === 'login' || type === 'reset') && !existingUser) {
        return res.status(400).json({ error: '该邮箱未注册' });
      }

      const verifyCode = generateCode();
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

      const { error: deleteError } = await supabase.from('verification_codes').delete().eq('email', email);
      if (deleteError) console.error('Delete old codes error:', deleteError);

      const { error: insertError } = await supabase.from('verification_codes').insert({
        email, code: verifyCode, type, expires_at: expiresAt.toISOString(),
      });
      if (insertError) {
        console.error('Insert code error:', insertError);
        return res.status(500).json({ error: '验证码保存失败: ' + insertError.message });
      }

      try {
        await sendVerificationCode(email, verifyCode);
      } catch (emailError) {
        console.error('Email send error:', emailError);
        return res.status(500).json({ error: '邮件发送失败: ' + emailError.message });
      }

      return res.json({ success: true, message: '验证码已发送' });
    }

    // POST /api/auth?action=register - 注册
    if (action === 'register') {
      if (!email || !code || !password) {
        return res.status(400).json({ error: '请填写完整信息' });
      }
      if (!isAllowedEmail(email)) {
        return res.status(400).json({ error: '暂不支持该邮箱注册' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: '密码至少6位' });
      }

      const { data: codeRecord } = await supabase
        .from('verification_codes')
        .select('*')
        .eq('email', email)
        .eq('code', code)
        .eq('type', 'register')
        .single();

      if (!codeRecord) return res.status(400).json({ error: '验证码错误' });
      if (new Date(codeRecord.expires_at) < new Date()) {
        return res.status(400).json({ error: '验证码已过期' });
      }

      const { data: user, error } = await supabase
        .from('users')
        .insert({
          email,
          password_hash: hashPassword(password),
          nickname: nickname || email.split('@')[0],
          invite_code: generateInviteCode(),
          register_ip: req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || null,
        })
        .select()
        .single();

      if (error) {
        if (error.code === '23505') return res.status(400).json({ error: '该邮箱已注册' });
        throw error;
      }

      // 初始化积分（新用户 20 积分）
      const credits = await initUserCredits(user.id);

      // 处理邀请码
      const { inviteCode: inviteCodeInput } = req.body;
      if (inviteCodeInput) {
        const registerIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress;
        await processInviteCode(inviteCodeInput, user.id, registerIp);
      }

      await supabase.from('verification_codes').delete().eq('email', email);

      try { await sendWelcomeEmail(email, user.nickname); } catch (e) {}

      const token = generateToken(user.id, user.email);
      return res.json({
        success: true,
        user: { id: user.id, email: user.email, nickname: user.nickname, avatar: user.avatar, credits, invite_code: user.invite_code },
        token,
      });
    }

    // POST /api/auth?action=login - 登录
    if (action === 'login') {
      if (!email) return res.status(400).json({ error: '请输入邮箱' });

      const { data: user } = await supabase
        .from('users')
        .select('*')
        .eq('email', email)
        .single();

      if (!user) return res.status(400).json({ error: '用户不存在' });
      if (user.banned) return res.status(403).json({ error: '账号已被封禁，如有疑问请联系客服' });

      if (code) {
        const { data: codeRecord } = await supabase
          .from('verification_codes')
          .select('*')
          .eq('email', email)
          .eq('code', code)
          .eq('type', 'login')
          .single();

        if (!codeRecord) return res.status(400).json({ error: '验证码错误' });
        if (new Date(codeRecord.expires_at) < new Date()) {
          return res.status(400).json({ error: '验证码已过期' });
        }
        await supabase.from('verification_codes').delete().eq('email', email);
      } else if (password) {
        if (!verifyPassword(password, user.password_hash)) {
          return res.status(400).json({ error: '密码错误' });
        }
      } else {
        return res.status(400).json({ error: '请输入密码或验证码' });
      }

      await supabase.from('users').update({ last_login_at: new Date().toISOString() }).eq('id', user.id);

      const token = generateToken(user.id, user.email);
      return res.json({
        success: true,
        user: { id: user.id, email: user.email, nickname: user.nickname, avatar: user.avatar, credits: user.credits || 0, invite_code: user.invite_code },
        token,
      });
    }

    // POST /api/auth?action=contact - 联系我们
    if (action === 'contact') {
      const { message } = req.body;

      if (!email || !message) {
        return res.status(400).json({ error: '请填写邮箱和问题内容' });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({ error: '邮箱格式不正确' });
      }

      if (message.length < 10) {
        return res.status(400).json({ error: '问题描述至少需要10个字符' });
      }

      await sendContactEmail(email, message);
      return res.json({ success: true, message: '发送成功，我们会尽快回复您！' });
    }

    res.status(400).json({ error: '未知操作' });
  } catch (error) {
    console.error('Auth error:', error);
    res.status(500).json({ error: '操作失败，请稍后重试' });
  }
});

export default router;
