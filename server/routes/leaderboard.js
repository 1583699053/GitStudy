import express from 'express';
import { db } from '../lib/db.js';
import { getUserFromRequest } from '../lib/auth.js';

const router = express.Router();

const DAILY_REWARDS = { 1: 50, 2: 30, 3: 10 };

router.post('/', async (req, res) => {
  // 开源版移除积分奖励领取功能
  return res.json({ success: false, message: '排行榜奖励功能已关闭' });
});

router.get('/', async (req, res) => {
  const { type = 'completed' } = req.query;

  try {
    let leaderboard = [];

    if (type === 'completed') {
      leaderboard = db.getLeaderboard();
    }

    if (type === 'accuracy') {
      // 从所有学习记录计算正确率排行
      const { learning_records } = db._getRawData ? db._getRawData() : { learning_records: [] };
      const userStats = {};
      for (const record of learning_records) {
        const uid = record.user_id;
        if (!userStats[uid]) {
          const user = db.getUser(uid);
          userStats[uid] = {
            userId: uid,
            nickname: user?.nickname || '匿名用户',
            avatar: user?.avatar || null,
            totalQuestions: 0,
            correctCount: 0,
          };
        }
        userStats[uid].totalQuestions += record.total_questions || 0;
        userStats[uid].correctCount += record.correct_count || 0;
      }
      leaderboard = Object.values(userStats)
        .filter(u => u.totalQuestions >= 10)
        .map(u => ({
          ...u,
          accuracy: Math.round((u.correctCount / u.totalQuestions) * 100),
        }))
        .sort((a, b) => b.accuracy - a.accuracy)
        .slice(0, 20);
    }

    if (type === 'yesterday') {
      const now = new Date();
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().slice(0, 10);

      // 昨日活跃榜简化：从所有记录中筛选
      const { learning_records } = db._getRawData ? db._getRawData() : { learning_records: [] };
      const yesterdayStart = yesterdayStr + 'T00:00:00.000Z';
      const yesterdayEnd = yesterdayStr + 'T23:59:59.999Z';
      const userCounts = {};

      for (const record of learning_records) {
        if (record.updated_at < yesterdayStart || record.updated_at > yesterdayEnd) continue;
        const uid = record.user_id;
        if (!userCounts[uid]) {
          const user = db.getUser(uid);
          userCounts[uid] = {
            userId: uid,
            nickname: user?.nickname || '匿名用户',
            avatar: user?.avatar || null,
            count: 0,
          };
        }
        const answeredCount = record.answers ? Object.keys(record.answers).length : 0;
        userCounts[uid].count += answeredCount;
      }

      leaderboard = Object.values(userCounts)
        .filter(u => u.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 20);

      let myRewardStatus = null;
      const tokenData = getUserFromRequest(req);
      if (tokenData) {
        const myRank = leaderboard.findIndex(u => u.userId === tokenData.userId) + 1;
        myRewardStatus = {
          rank: myRank || null,
          claimed: false,
          eligible: myRank >= 1 && myRank <= 3,
          reward: myRank >= 1 && myRank <= 3 ? DAILY_REWARDS[myRank] : 0,
        };
      }

      return res.json({ leaderboard, rewards: DAILY_REWARDS, myRewardStatus, date: yesterdayStr });
    }

    res.json({ leaderboard });
  } catch (error) {
    console.error('Leaderboard error:', error);
    res.status(500).json({ error: '获取排行榜失败' });
  }
});

export default router;
