// In-memory implementation using Maps/Arrays
export function createMemoryDB() {
  const users = new Map();
  const learningRecords = [];
  const favorites = [];
  const wrongQuestions = [];
  const aiCache = new Map();
  const dailyRewards = [];
  let idCounters = {
    learningRecords: 1,
    favorites: 1,
    wrongQuestions: 1,
    dailyRewards: 1,
  };

  function makeUserId() {
    return `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function parseJSON(str) {
    if (typeof str !== 'string') return str;
    try {
      return JSON.parse(str);
    } catch {
      return str;
    }
  }

  return {
    getUser(userId) {
      return users.get(userId) || null;
    },
    getUserByEmail(email) {
      for (const user of users.values()) {
        if (user.email === email) return user;
      }
      return null;
    },
    createUser(user) {
      const id = user.id || makeUserId();
      const newUser = {
        id,
        email: user.email || null,
        nickname: user.nickname || 'User',
        avatar: user.avatar || null,
        credits: user.credits ?? 999999,
        created_at: new Date().toISOString(),
        last_login_at: new Date().toISOString(),
      };
      users.set(id, newUser);
      return newUser;
    },
    updateUserLogin(userId) {
      const user = users.get(userId);
      if (user) user.last_login_at = new Date().toISOString();
    },
    changeUserCredits(userId, amount) {
      const user = users.get(userId);
      if (!user) return 0;
      user.credits = (user.credits || 0) + amount;
      return user.credits;
    },
    getLearningRecords(userId) {
      return learningRecords
        .filter(r => r.user_id === userId)
        .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
        .map(r => ({
          ...r,
          quiz_data: parseJSON(r.quiz_data),
          answers: parseJSON(r.answers),
        }));
    },
    saveLearningRecord(userId, data) {
      const { repoName, repoFullName, quizData, answers, totalQuestions, correctCount, completed } = data;
      const existing = learningRecords.find(r => r.user_id === userId && r.repo_name === repoName);
      if (existing) {
        if (repoFullName !== undefined) existing.repo_full_name = repoFullName;
        if (quizData && !existing.quiz_data) existing.quiz_data = JSON.stringify(quizData);
        if (answers !== undefined) existing.answers = JSON.stringify(answers);
        if (totalQuestions !== undefined) existing.total_questions = totalQuestions;
        if (correctCount !== undefined) existing.correct_count = correctCount;
        if (completed !== undefined) existing.completed = completed ? 1 : 0;
        existing.updated_at = new Date().toISOString();
      } else {
        learningRecords.push({
          id: idCounters.learningRecords++,
          user_id: userId,
          repo_name: repoName,
          repo_full_name: repoFullName || null,
          quiz_data: quizData ? JSON.stringify(quizData) : null,
          answers: answers ? JSON.stringify(answers) : '{}',
          total_questions: totalQuestions || 0,
          correct_count: correctCount || 0,
          completed: completed ? 1 : 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }
      return { success: true };
    },
    getFavorites(userId) {
      return favorites
        .filter(f => f.user_id === userId)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map(f => ({ ...f, question_data: parseJSON(f.question_data) }));
    },
    addFavorite(userId, data) {
      const { repoName, chapterIndex, questionIndex, question } = data;
      const exists = favorites.some(
        f => f.user_id === userId && f.repo_name === repoName &&
             f.chapter_index === chapterIndex && f.question_index === questionIndex
      );
      if (!exists) {
        favorites.push({
          id: idCounters.favorites++,
          user_id: userId,
          repo_name: repoName,
          chapter_index: chapterIndex,
          question_index: questionIndex,
          question_data: JSON.stringify(question),
          created_at: new Date().toISOString(),
        });
      }
      return { success: true };
    },
    removeFavorite(userId, data) {
      const { repoName, chapterIndex, questionIndex } = data;
      const idx = favorites.findIndex(
        f => f.user_id === userId && f.repo_name === repoName &&
             f.chapter_index === chapterIndex && f.question_index === questionIndex
      );
      if (idx >= 0) favorites.splice(idx, 1);
      return { success: true };
    },
    getWrongQuestions(userId) {
      return wrongQuestions
        .filter(w => w.user_id === userId)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map(w => ({
          ...w,
          question_data: parseJSON(w.question_data),
          user_answer: parseJSON(w.user_answer),
        }));
    },
    addWrongQuestion(userId, data) {
      const { repoName, chapterIndex, questionIndex, question, userAnswer } = data;
      const existing = wrongQuestions.find(
        w => w.user_id === userId && w.repo_name === repoName &&
             w.chapter_index === chapterIndex && w.question_index === questionIndex
      );
      if (existing) {
        existing.wrong_count += 1;
        existing.last_wrong_at = new Date().toISOString();
        existing.user_answer = JSON.stringify(userAnswer);
      } else {
        wrongQuestions.push({
          id: idCounters.wrongQuestions++,
          user_id: userId,
          repo_name: repoName,
          chapter_index: chapterIndex,
          question_index: questionIndex,
          question_data: JSON.stringify(question),
          user_answer: JSON.stringify(userAnswer),
          wrong_count: 1,
          last_wrong_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        });
      }
      return { success: true };
    },
    deleteWrongQuestion(id, userId) {
      const idx = wrongQuestions.findIndex(w => w.id === id && w.user_id === userId);
      if (idx >= 0) wrongQuestions.splice(idx, 1);
      return { success: true };
    },
    getLeaderboard(type, dateRange) {
      if (type === 'completed') {
        const counts = {};
        learningRecords.filter(r => r.completed).forEach(r => {
          if (!counts[r.user_id]) counts[r.user_id] = { count: 0 };
          counts[r.user_id].count++;
        });
        return Object.entries(counts)
          .map(([userId, { count }]) => {
            const user = users.get(userId);
            return { userId, nickname: user?.nickname || '匿名用户', avatar: user?.avatar, count };
          })
          .sort((a, b) => b.count - a.count)
          .slice(0, 20);
      }
      if (type === 'accuracy') {
        const stats = {};
        learningRecords.forEach(r => {
          if (!stats[r.user_id]) stats[r.user_id] = { totalQuestions: 0, correctCount: 0 };
          stats[r.user_id].totalQuestions += r.total_questions || 0;
          stats[r.user_id].correctCount += r.correct_count || 0;
        });
        return Object.entries(stats)
          .map(([userId, { totalQuestions, correctCount }]) => {
            const user = users.get(userId);
            return { userId, nickname: user?.nickname || '匿名用户', avatar: user?.avatar, totalQuestions, correctCount, accuracy: Math.round((correctCount / totalQuestions) * 100) };
          })
          .filter(u => u.totalQuestions >= 10)
          .sort((a, b) => b.accuracy - a.accuracy)
          .slice(0, 20);
      }
      if (type === 'yesterday') {
        const counts = {};
        learningRecords
          .filter(r => r.updated_at >= dateRange.start && r.updated_at <= dateRange.end)
          .forEach(r => {
            if (!counts[r.user_id]) counts[r.user_id] = { count: 0 };
            const answered = Object.keys(parseJSON(r.answers) || {}).length;
            counts[r.user_id].count += answered;
          });
        return Object.entries(counts)
          .map(([userId, { count }]) => {
            const user = users.get(userId);
            return { userId, nickname: user?.nickname || '匿名用户', avatar: user?.avatar, count };
          })
          .filter(u => u.count > 0)
          .sort((a, b) => b.count - a.count)
          .slice(0, 20);
      }
      return [];
    },
    addLeaderboardEntry(userId, data) {
      const { rewardDate, rank, credits } = data;
      const existing = dailyRewards.find(r => r.user_id === userId && r.reward_date === rewardDate);
      if (existing) {
        existing.claimed = 1;
        existing.claimed_at = new Date().toISOString();
      } else {
        dailyRewards.push({
          id: idCounters.dailyRewards++,
          user_id: userId,
          reward_date: rewardDate,
          rank,
          credits,
          claimed: 1,
          claimed_at: new Date().toISOString(),
        });
      }
      return { success: true };
    },
    getDailyReward(userId, rewardDate) {
      return dailyRewards.find(r => r.user_id === userId && r.reward_date === rewardDate) || null;
    },
    getAICache(key) {
      const entry = aiCache.get(key);
      if (!entry) return null;
      if (entry.expiresAt < Date.now()) {
        aiCache.delete(key);
        return null;
      }
      return entry.value;
    },
    setAICache(key, type, repoName, filePath, result, ttlDays = 7) {
      const ttl = ttlDays > 0 ? ttlDays * 24 * 3600 * 1000 : 100 * 365 * 24 * 3600 * 1000;
      aiCache.set(key, {
        value: result,
        expiresAt: Date.now() + ttl,
      });
    },
  };
}
