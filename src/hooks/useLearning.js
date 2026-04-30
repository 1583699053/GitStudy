// 学习记录相关逻辑：得分计算、保存进度、收藏、错题
import { useCallback, useEffect } from 'react';

export function useLearning({ token, selectedRepo, isDemoMode, quizData, answers, showResults, codeJudgments, setFavoritedQuestions }) {
  // 计算得分
  const getScore = useCallback(() => {
    if (!quizData) return { correct: 0, total: 0 };
    let correct = 0, total = 0;
    quizData.chapters.forEach((chapter, cIdx) => {
      chapter.questions.forEach((q, qIdx) => {
        total++;
        const key = `${cIdx}-${qIdx}`;
        const userAnswer = answers[key];
        const questionType = q.type || 'choice';
        if (questionType === 'code' || questionType === 'codewrite') {
          if (codeJudgments[key]?.correct) correct++;
        } else if (questionType === 'fillblank') {
          if (userAnswer?.toLowerCase() === q.answer?.toLowerCase()) correct++;
        } else {
          if (userAnswer === q.answer) correct++;
        }
      });
    });
    return { correct, total };
  }, [quizData, answers, codeJudgments]);

  // 保存学习记录
  const saveLearningRecord = useCallback(async (completed = false, includeQuizData = false) => {
    if (!token || !selectedRepo || isDemoMode) return;
    const totalQuestions = quizData?.chapters.reduce((sum, c) => sum + c.questions.length, 0) || 0;
    const correctCount = getScore().correct;
    try {
      const body = {
        repoName: selectedRepo.name, repoFullName: selectedRepo.full_name,
        answers, totalQuestions, correctCount, completed,
      };
      if (includeQuizData && quizData) body.quizData = quizData;
      await fetch('/api/learning?action=save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(body),
      });
    } catch (err) { console.error('Save learning record error:', err); }
  }, [token, selectedRepo, quizData, answers, getScore, isDemoMode]);

  // 进入项目即加入学习记录：不带答题数据，仅用于在历史里登记"来访过"
  // 后端 saveLearningRecord 已改为按字段条件更新，因此对已有进度的记录只会刷新 updated_at
  useEffect(() => {
    if (!selectedRepo || !token || isDemoMode) return;
    const repoName = selectedRepo.name;
    if (!repoName) return;
    fetch('/api/learning?action=save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({
        repoName,
        repoFullName: selectedRepo.full_name,
      }),
    }).catch(err => console.error('Touch learning record error:', err));
  }, [selectedRepo, token, isDemoMode]);

  // 题目生成后保存
  useEffect(() => {
    if (quizData && selectedRepo && token && Object.keys(answers).length === 0) {
      saveLearningRecord(false, true);
    }
  }, [quizData, selectedRepo, token]);

  // 答题时保存进度
  useEffect(() => {
    if (Object.keys(showResults).length > 0 && selectedRepo && token) {
      const totalQuestions = quizData?.chapters.reduce((sum, c) => sum + c.questions.length, 0) || 0;
      const completed = Object.keys(showResults).length === totalQuestions;
      saveLearningRecord(completed, false);
    }
  }, [showResults]);

  const getProgress = () => {
    if (!quizData) return 0;
    return (Object.keys(showResults).length / getScore().total) * 100;
  };

  // 收藏题目
  const handleFavorite = async (repoName, chapterIndex, questionIndex, question) => {
    if (!token) return;
    try {
      await fetch('/api/learning?action=favorite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ repoName, chapterIndex, questionIndex, question }),
      });
      setFavoritedQuestions(prev => new Set([...prev, `${chapterIndex}-${questionIndex}`]));
    } catch (err) { console.error('Favorite error:', err); }
  };

  // 取消收藏
  const handleUnfavorite = async (repoName, chapterIndex, questionIndex) => {
    if (!token) return;
    try {
      const qs = new URLSearchParams({
        action: 'favorite',
        repoName,
        chapterIndex: String(chapterIndex),
        questionIndex: String(questionIndex),
      }).toString();
      await fetch(`/api/learning?${qs}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ repoName, chapterIndex, questionIndex }),
      });
      setFavoritedQuestions(prev => {
        const newSet = new Set(prev);
        newSet.delete(`${chapterIndex}-${questionIndex}`);
        return newSet;
      });
    } catch (err) { console.error('Unfavorite error:', err); }
  };

  // 记录错题
  const handleWrong = async (repoName, chapterIndex, questionIndex, question, userAnswer) => {
    if (!token) return;
    try {
      await fetch('/api/learning?action=wrong', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ repoName, chapterIndex, questionIndex, question, userAnswer }),
      });
    } catch (err) { console.error('Wrong question error:', err); }
  };

  return { getScore, getProgress, handleFavorite, handleUnfavorite, handleWrong };
}
