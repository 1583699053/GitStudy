import express from 'express';
import { db } from '../lib/db.js';
import { requireAuth } from '../lib/auth.js';

const router = express.Router();

const routes = {
  'GET:history': getHistory,
  'GET:favorites': getFavorites,
  'GET:wrong': getWrongQuestions,
  'POST:save': saveLearningRecord,
  'POST:favorite': addFavorite,
  'POST:wrong': addWrongQuestion,
  'DELETE:favorite': removeFavorite,
  'DELETE:wrong': removeWrongQuestion,
};

router.all('/', async (req, res) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;

  const routeKey = `${req.method}:${req.query.action}`;
  const routeHandler = routes[routeKey];
  if (!routeHandler) return res.status(400).json({ error: '未知操作' });

  try {
    return await routeHandler(req, res, userId);
  } catch (error) {
    console.error('Learning error:', error);
    res.status(500).json({ error: '操作失败' });
  }
});

async function getHistory(req, res, userId) {
  const records = db.getLearningRecords(userId);
  return res.json({ records });
}

async function getFavorites(req, res, userId) {
  const favorites = db.getFavorites(userId);
  return res.json({ favorites });
}

async function getWrongQuestions(req, res, userId) {
  const wrongQuestions = db.getWrongQuestions(userId);
  return res.json({ wrongQuestions });
}

async function saveLearningRecord(req, res, userId) {
  const { repoName, repoFullName, quizData, answers, totalQuestions, correctCount, completed } = req.body;
  if (!repoName) return res.status(400).json({ error: '缺少项目信息' });

  const records = db.getLearningRecords(userId);
  const existing = records.find(r => r.repo_name === repoName);

  const data = {
    user_id: userId,
    repo_name: repoName,
    repo_full_name: repoFullName || (existing?.repo_full_name || null),
    quiz_data: quizData !== undefined ? quizData : (existing?.quiz_data || null),
    answers: answers !== undefined ? answers : (existing?.answers || {}),
    total_questions: totalQuestions !== undefined ? totalQuestions : (existing?.total_questions || 0),
    correct_count: correctCount !== undefined ? correctCount : (existing?.correct_count || 0),
    completed: completed !== undefined ? completed : (existing?.completed || false),
  };

  db.saveLearningRecord(data);
  return res.json({ success: true });
}

async function addFavorite(req, res, userId) {
  const { repoName, chapterIndex, questionIndex, question } = req.body;
  db.addFavorite({
    user_id: userId,
    repo_name: repoName,
    chapter_index: chapterIndex,
    question_index: questionIndex,
    question_data: question,
  });
  return res.json({ success: true });
}

async function addWrongQuestion(req, res, userId) {
  const { repoName, chapterIndex, questionIndex, question, userAnswer } = req.body;
  db.addWrongQuestion({
    user_id: userId,
    repo_name: repoName,
    chapter_index: chapterIndex,
    question_index: questionIndex,
    question_data: question,
    user_answer: userAnswer,
  });
  return res.json({ success: true });
}

async function removeFavorite(req, res, userId) {
  const body = req.body || {};
  const repoName = body.repoName ?? req.query.repoName;
  const chapterIndex = body.chapterIndex ?? req.query.chapterIndex;
  const questionIndex = body.questionIndex ?? req.query.questionIndex;
  if (!repoName || chapterIndex === undefined || questionIndex === undefined) {
    return res.status(400).json({ error: '参数不完整' });
  }
  db.removeFavorite(userId, repoName, Number(chapterIndex), Number(questionIndex));
  return res.json({ success: true });
}

async function removeWrongQuestion(req, res, userId) {
  const id = (req.body && req.body.id) || req.query.id;
  if (!id) {
    return res.status(400).json({ error: '缺少错题 id' });
  }
  db.removeWrongQuestion(id, userId);
  return res.json({ success: true });
}

export default router;
