import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const dataDir = path.resolve(path.dirname(__filename), '../../data');
const DB_FILE = path.join(dataDir, 'db.json');

function load() {
  if (!fs.existsSync(DB_FILE)) {
    return {
      users: [],
      learning_records: [],
      favorites: [],
      wrong_questions: [],
      ai_cache: []
    };
  }
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
  } catch {
    return { users: [], learning_records: [], favorites: [], wrong_questions: [], ai_cache: [] };
  }
}

function save(data) {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function now() {
  return new Date().toISOString();
}

export function createJsonDB() {
  const db = load();

  function persist() { save(db); }

  return {
    // Users
    getUser(id) {
      const u = db.users.find(x => x.id === id);
      return u ? { ...u } : null;
    },
    createUser(data) {
      db.users.push({ ...data, created_at: now() });
      persist();
      return data;
    },
    updateUser(id, updates) {
      const idx = db.users.findIndex(x => x.id === id);
      if (idx >= 0) {
        db.users[idx] = { ...db.users[idx], ...updates };
        persist();
      }
    },
    changeUserCredits(userId, amount) {
      const idx = db.users.findIndex(x => x.id === userId);
      if (idx >= 0) {
        db.users[idx].credits = (db.users[idx].credits || 0) + amount;
        persist();
        return db.users[idx].credits;
      }
      return 0;
    },

    // Learning records
    getLearningRecords(userId) {
      return db.learning_records
        .filter(r => r.user_id === userId)
        .map(r => ({ ...r, quiz_data: r.quiz_data ? JSON.parse(r.quiz_data) : null, answers: r.answers ? JSON.parse(r.answers) : {} }));
    },
    saveLearningRecord(data) {
      const idx = db.learning_records.findIndex(r => r.user_id === data.user_id && r.repo_name === data.repo_name);
      if (idx >= 0) {
        db.learning_records[idx] = { ...db.learning_records[idx], ...data, updated_at: now() };
      } else {
        db.learning_records.push({ ...data, id: Date.now(), created_at: now(), updated_at: now() });
      }
      persist();
    },

    // Favorites
    getFavorites(userId) {
      return db.favorites.filter(f => f.user_id === userId).map(f => ({ ...f, question_data: typeof f.question_data === 'string' ? JSON.parse(f.question_data) : f.question_data }));
    },
    addFavorite(data) {
      const exists = db.favorites.find(f => f.user_id === data.user_id && f.repo_name === data.repo_name && f.chapter_index === data.chapter_index && f.question_index === data.question_index);
      if (!exists) {
        db.favorites.push({ ...data, id: Date.now(), created_at: now() });
        persist();
      }
    },
    removeFavorite(userId, repoName, chapterIndex, questionIndex) {
      db.favorites = db.favorites.filter(f => !(f.user_id === userId && f.repo_name === repoName && f.chapter_index === chapterIndex && f.question_index === questionIndex));
      persist();
    },

    // Wrong questions
    getWrongQuestions(userId) {
      return db.wrong_questions.filter(w => w.user_id === userId).map(w => ({ ...w, question_data: typeof w.question_data === 'string' ? JSON.parse(w.question_data) : w.question_data, user_answer: typeof w.user_answer === 'string' ? JSON.parse(w.user_answer) : w.user_answer }));
    },
    addWrongQuestion(data) {
      const existing = db.wrong_questions.find(w => w.user_id === data.user_id && w.repo_name === data.repo_name && w.chapter_index === data.chapter_index && w.question_index === data.question_index);
      if (existing) {
        existing.wrong_count = (existing.wrong_count || 1) + 1;
        existing.last_wrong_at = now();
        existing.user_answer = data.user_answer;
      } else {
        db.wrong_questions.push({ ...data, id: Date.now(), wrong_count: 1, last_wrong_at: now(), created_at: now() });
      }
      persist();
    },
    removeWrongQuestion(id, userId) {
      db.wrong_questions = db.wrong_questions.filter(w => !(String(w.id) === String(id) && w.user_id === userId));
      persist();
    },

    // Leaderboard
    getLeaderboard() {
      const records = db.learning_records.filter(r => r.completed);
      const userMap = {};
      for (const r of records) {
        if (!userMap[r.user_id]) userMap[r.user_id] = { user_id: r.user_id, completed: 0, total_questions: 0, correct: 0 };
        userMap[r.user_id].completed += 1;
        userMap[r.user_id].total_questions += r.total_questions || 0;
        userMap[r.user_id].correct += r.correct_count || 0;
      }
      return Object.values(userMap)
        .map(u => {
          const user = db.users.find(x => x.id === u.user_id);
          return { ...u, nickname: user?.nickname || 'User', avatar: user?.avatar || null };
        })
        .sort((a, b) => b.completed - a.completed)
        .slice(0, 50);
    },
    addLeaderboardEntry(data) {
      // Leaderboard is computed from learning_records, no separate table needed
    },

    // Raw data access (for aggregated queries)
    _getRawData() {
      return db;
    },

    // AI Cache
    getAICache(key) {
      const entry = db.ai_cache.find(c => c.cache_key === key);
      if (!entry) return null;
      if (entry.expires_at && new Date(entry.expires_at) < new Date()) {
        db.ai_cache = db.ai_cache.filter(c => c.cache_key !== key);
        persist();
        return null;
      }
      try {
        return typeof entry.result === 'string' ? JSON.parse(entry.result) : entry.result;
      } catch {
        return entry.result;
      }
    },
    setAICache(key, type, repoName, filePath, result, ttlDays = 7) {
      const idx = db.ai_cache.findIndex(c => c.cache_key === key);
      const expires = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
      const entry = {
        cache_key: key,
        cache_type: type,
        repo_name: repoName || null,
        file_path: filePath || null,
        result: typeof result === 'string' ? result : JSON.stringify(result),
        created_at: now(),
        expires_at: expires
      };
      if (idx >= 0) {
        db.ai_cache[idx] = entry;
      } else {
        db.ai_cache.push(entry);
      }
      // Clean expired entries periodically (simple: every 10 writes)
      if (db.ai_cache.length % 10 === 0) {
        db.ai_cache = db.ai_cache.filter(c => !c.expires_at || new Date(c.expires_at) >= new Date());
      }
      persist();
    }
  };
}
