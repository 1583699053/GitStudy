// 项目加载逻辑：选择仓库、继续学习、加载收藏
import { getRepoCode, analyzeAndGenerateQuiz } from '../api';

// 加载代码并设置到 state
async function loadRepoCode(repo, setLoadingStatus, setters) {
  const data = await getRepoCode(repo.owner.login, repo.name, setLoadingStatus);
  setters.setRepoData(data);
  setters.setCodeFiles(data.coreContents);
  const contents = {};
  data.coreContents.forEach(f => { contents[f.path] = f.content; });
  setters.setFileContents(contents);
  return data;
}

// 恢复答题进度
function restoreAnswers(record, setters) {
  if (record?.answers && typeof record.answers === 'object') {
    setters.setAnswers(record.answers);
    const results = {};
    Object.keys(record.answers).forEach(key => { results[key] = true; });
    setters.setShowResults(results);
  } else {
    setters.setAnswers({});
    setters.setShowResults({});
  }
}

// 获取已收藏的题目
async function loadFavorites(token, repoFullName, setFavoritedQuestions) {
  try {
    const favRes = await fetch('/api/learning?action=favorites', {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const { favorites } = await favRes.json();
    const favSet = new Set(
      favorites?.filter(f => f.repo_name === repoFullName)
        .map(f => `${f.chapter_index}-${f.question_index}`)
    );
    setFavoritedQuestions(favSet);
  } catch (e) { /* 忽略 */ }
}

export function createProjectLoader(stateSetters) {
  const {
    setSelectedRepo, setLoading, setError, setLoadingStatus,
    setRepoData, setCodeFiles, setFileContents,
    setQuizData, setCurrentChapter, setAnswers, setShowResults,
    setFavoritedQuestions, setShowTour, setTourStep, resetProjectState,
  } = stateSetters;

  // 选择仓库：只加载代码文件，题目不自动生成（由用户在进入项目后主动触发）
  const handleSelectRepo = async (repo, token) => {
    setSelectedRepo(repo);
    setLoading(true);
    setError('');
    resetProjectState();

    try {
      let existingRecord = null;
      if (token) {
        try {
          setLoadingStatus('检查学习记录...');
          const res = await fetch('/api/learning?action=history', {
            headers: { 'Authorization': `Bearer ${token}` },
          });
          const { records } = await res.json();
          existingRecord = records?.find(r =>
            r.repo_name === repo.name || r.repo_full_name === repo.full_name
          );
          await loadFavorites(token, repo.full_name, setFavoritedQuestions);
        } catch (e) { /* 忽略 */ }
      }

      await loadRepoCode(repo, setLoadingStatus, stateSetters);

      if (existingRecord?.quiz_data) {
        setLoadingStatus('恢复学习进度...');
        setQuizData(existingRecord.quiz_data);
        setCurrentChapter(0);
        restoreAnswers(existingRecord, stateSetters);
      } else {
        setCurrentChapter(0);
        setAnswers({});
        setShowResults({});
        if (!localStorage.getItem('tourCompleted')) {
          setShowTour(true);
          setTourStep(0);
        }
      }
    } catch (err) {
      setError(err.message || '获取代码失败，请选择其他项目');
      setSelectedRepo(null);
    } finally {
      setLoading(false);
      setLoadingStatus('');
    }
  };

  // 从学习历史继续学习
  const handleContinueLearning = async (record, token) => {
    const [owner, name] = (record.repo_full_name || record.repo_name).split('/');
    if (!owner || !name) { setError('无法解析项目信息'); return; }

    const repo = { name, full_name: record.repo_full_name || record.repo_name, owner: { login: owner } };
    setSelectedRepo(repo);
    setLoading(true);
    setError('');
    resetProjectState();

    try {
      if (token) await loadFavorites(token, repo.full_name, setFavoritedQuestions);

      setLoadingStatus('加载代码文件...');
      await loadRepoCode(repo, setLoadingStatus, stateSetters);

      if (record.quiz_data) {
        setLoadingStatus('恢复学习进度...');
        setQuizData(record.quiz_data);
      }
      setCurrentChapter(0);
      restoreAnswers(record, stateSetters);
    } catch (err) {
      setError(err.message || '获取代码失败');
      setSelectedRepo(null);
    } finally {
      setLoading(false);
      setLoadingStatus('');
    }
  };

  // 主动生成题目（用户点击"生成题目"按钮时调用）
  const handleGenerateQuiz = async (repo, codeFiles, token, onProgress) => {
    if (!repo || !codeFiles?.length) return null;
    try {
      onProgress?.('AI 正在分析代码并生成题目...');
      const quiz = await analyzeAndGenerateQuiz(
        codeFiles, repo.full_name, onProgress
      );
      setQuizData(quiz);
      setCurrentChapter(0);
      setAnswers({});
      setShowResults({});
      return quiz;
    } catch (err) {
      setError(err.message || '题目生成失败，请重试');
      return null;
    }
  };

  return { handleSelectRepo, handleContinueLearning, handleGenerateQuiz };
}
