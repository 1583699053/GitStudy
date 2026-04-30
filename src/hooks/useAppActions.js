import { useEffect, useCallback } from 'react';
import {
  searchGitHubProjects, getFileContent, explainFile, judgeCodeAnswer,
  chatAboutCode, generateCallTree, generateSlides, getPrerequisites,
  parsePythonDependencies, getFileOverviewDescriptions, openInColab,
} from '../api';
import { SpeechPrefetcher } from '../components/SlidePlayer';
import { useLearning } from './useLearning';
import { createProjectLoader } from './useProjectLoader';
import { DEMO_REPO, DEMO_REPO_DATA, DEMO_EXPLANATION, DEMO_QUIZ_DATA, DEMO_PREREQUISITES, DEMO_FILE_OVERVIEW } from '../demoData';

/**
 * App 组件的所有 actions / effects / handlers
 */
export function useAppActions(s) {
  // ---- 引导步骤定义 ----
  const tourSteps = [
    { ref: s.sidebarRef, title: '文件浏览器', desc: '这里显示项目的所有文件。星标是 AI 识别的核心算法文件，建议优先阅读。', position: 'right' },
    { ref: s.editorRef, title: '代码编辑器', desc: '点击左侧文件后，代码会显示在这里。支持语法高亮，可以滚动查看完整代码。', position: 'left' },
    { ref: s.explainBtnRef, title: 'AI 解读', desc: '点击这个按钮，AI 会为当前代码添加中文注释，帮助你理解每个函数的作用。', position: 'bottom' },
    { ref: s.chatBtnRef, title: 'AI 对话', desc: '有问题？点击这里打开 AI 对话，可以问任何关于代码的问题。', position: 'bottom' },
    { ref: s.quizRef, title: '学习题目', desc: '这里是根据代码生成的题目，包括选择题、判断题和代码题。完成题目检验学习效果！', position: 'top' },
  ];

  // ---- 初始化用户状态 ----
  useEffect(() => {
    const headers = {};
    if (s.token) headers['Authorization'] = `Bearer ${s.token}`;
    fetch('/api/auth?action=me', { headers })
      .then(r => {
        if (r.status === 403) {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          s.setToken(null);
          s.setUser(null);
          alert('账号已被封禁，如有疑问请联系客服');
          return null;
        }
        return r.json();
      })
      .then(data => {
        if (data?.user) {
          s.setUser(data.user);
          localStorage.setItem('user', JSON.stringify(data.user));
        }
      })
      .catch(() => {});
  }, []);

  // ---- 学习记录 hook ----
  const { getScore, getProgress, handleFavorite, handleUnfavorite, handleWrong } = useLearning({
    token: s.token, selectedRepo: s.selectedRepo, isDemoMode: s.isDemoMode,
    quizData: s.quizData, answers: s.answers, showResults: s.showResults,
    codeJudgments: s.codeJudgments, setFavoritedQuestions: s.setFavoritedQuestions,
  });

  // ---- 页面切换动画 ----
  const doTransition = useCallback((callback) => {
    s.setPageTransition('neural-out');
    setTimeout(() => {
      callback();
      s.setPageKey(k => k + 1);
      s.setPageTransition('neural-in');
      setTimeout(() => s.setPageTransition(''), 800);
    }, 600);
  }, []);

  // ---- 重置项目状态 ----
  const resetProjectState = useCallback(() => {
    s.setQuizData(null);
    s.setCodeFiles([]);
    s.setRepoData(null);
    s.setFileContents({});
    s.setChatHistories({});
    s.setFileExplanations({});
    s.setAnswers({});
    s.setShowResults({});
    s.setCodeJudgments({});
    s.setFavoritedQuestions(new Set());
    s.setActiveFileIndex(0);
    s.setExpandedFolders({});
    s.setShowChat(false);
    s.setChatInput('');
    s.setCallTreeData(null);
    s.setCallTreeLoading(false);
    s.setFileOverviewData(null);
    s.setLearningMode('unselected');
    s.setColabUrl(null);
  }, []);

  // ---- 登出 ----
  const handleLogout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    s.setToken(null);
    s.setUser(null);
    s.setShowHistory(false);
    s.setShowFavorites(false);
    s.setShowWrongQuestions(false);
    s.setShowProfile(false);
    s.setShowLeaderboard(false);
    doTransition(() => {
      s.setIsDemoMode(false);
      resetProjectState();
      s.setShowHomePage(true);
      s.setShowPricing(false);
      s.setShowContact(false);
    });
  }, [doTransition, resetProjectState]);

  // ---- 演示模式 ----
  const handleStartDemo = useCallback(() => {
    doTransition(() => {
      s.setShowHomePage(false);
      s.setShowPricing(false);
      s.setShowContact(false);
      s.setIsDemoMode(true);
      s.setSelectedRepo(DEMO_REPO);
      s.setRepoData(DEMO_REPO_DATA);
      s.setCodeFiles(DEMO_REPO_DATA.coreContents);
      const contents = {};
      DEMO_REPO_DATA.coreContents.forEach(f => { contents[f.path] = f.content; });
      s.setFileContents(contents);
      s.setFileExplanations(DEMO_EXPLANATION);
      s.setQuizData(DEMO_QUIZ_DATA);
      s.setFileOverviewData(DEMO_FILE_OVERVIEW);
      s.setCurrentChapter(0);
      s.setAnswers({});
      s.setShowResults({});
      s.setLearningMode('unselected');
    });
  }, [doTransition]);

  const handleExitDemo = useCallback(() => {
    doTransition(() => {
      s.setIsDemoMode(false);
      resetProjectState();
      s.setShowHomePage(true);
    });
  }, [doTransition, resetProjectState]);

  const handleStartSearch = useCallback(() => {
    doTransition(() => {
      s.setShowHomePage(false);
      s.setShowPricing(false);
      s.setShowContact(false);
    });
  }, [doTransition]);

  const handleBackToHome = useCallback(() => {
    doTransition(() => {
      if (s.isDemoMode) {
        s.setIsDemoMode(false);
        resetProjectState();
      }
      s.setShowHomePage(true);
      s.setShowPricing(false);
      s.setShowContact(false);
    });
  }, [doTransition, resetProjectState, s.isDemoMode]);

  // ---- 引导位置计算 ----
  useEffect(() => {
    if (!s.showTour) return;
    document.body.style.overflow = 'hidden';
    const step = tourSteps[s.tourStep];
    const el = step?.ref?.current;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      const rect = el.getBoundingClientRect();
      const pad = 8;
      s.setSpotlightStyle({ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 });
      const tw = 320, th = 180;
      let tp = {};
      if (step.position === 'right') tp = { top: rect.top, left: rect.right + 20 };
      else if (step.position === 'left') tp = { top: rect.top, left: rect.left - tw - 20 };
      else if (step.position === 'bottom') tp = { top: rect.bottom + 15, left: rect.left + rect.width / 2 - tw / 2 };
      else tp = { top: rect.top - th - 15, left: rect.left + rect.width / 2 - tw / 2 };
      tp.left = Math.max(20, Math.min(tp.left, window.innerWidth - tw - 20));
      tp.top = Math.max(20, Math.min(tp.top, window.innerHeight - th - 20));
      s.setTooltipStyle(tp);
    }, 300);
    return () => { document.body.style.overflow = ''; };
  }, [s.showTour, s.tourStep]);

  // ---- 对话历史 ----
  const currentFilePath = s.codeFiles[s.activeFileIndex]?.path;
  const chatHistory = s.chatHistories[currentFilePath] || [];
  const setChatHistory = (updater) => {
    s.setChatHistories(prev => ({
      ...prev,
      [currentFilePath]: typeof updater === 'function' ? updater(prev[currentFilePath] || []) : updater
    }));
  };

  const toggleSection = (section) => s.setCollapsedSections(prev => ({ ...prev, [section]: !prev[section] }));
  const toggleFolder = (folderPath) => s.setExpandedFolders(prev => ({ ...prev, [folderPath]: !prev[folderPath] }));

  // ---- 搜索 ----
  const handleSearch = async () => {
    if (!s.searchQuery.trim()) return;
    s.setLoading(true);
    s.setError('');
    s.setSearchResults([]);
    s.setQuizData(null);
    s.setCodeFiles([]);
    s.setSelectedRepo(null);
    try {
      s.setLoadingStatus('正在搜索 GitHub 项目...');
      const repos = await searchGitHubProjects(s.searchQuery);
      if (repos.length === 0) throw new Error('未找到相关项目，请尝试其他关键词');
      s.setSearchResults(repos);
    } catch (err) {
      s.setError(err.message || '搜索失败，请重试');
    } finally {
      s.setLoading(false);
      s.setLoadingStatus('');
    }
  };

  // ---- 项目加载 ----
  s.coreContentsRef.current = s.codeFiles;

  const projectLoader = createProjectLoader({
    setSelectedRepo: s.setSelectedRepo, setLoading: s.setLoading, setError: s.setError,
    setLoadingStatus: s.setLoadingStatus, setRepoData: s.setRepoData, setCodeFiles: s.setCodeFiles,
    setFileContents: s.setFileContents, setQuizData: s.setQuizData, setCurrentChapter: s.setCurrentChapter,
    setAnswers: s.setAnswers, setShowResults: s.setShowResults, setFavoritedQuestions: s.setFavoritedQuestions,
    setShowTour: s.setShowTour, setTourStep: s.setTourStep, resetProjectState,
    _getCoreContents: () => s.coreContentsRef.current,
  });

  const handleSelectRepo = (repo) => projectLoader.handleSelectRepo(repo, s.token);
  const handleContinueLearning = (record) => projectLoader.handleContinueLearning(record, s.token);

  const handleGenerateQuiz = async () => {
    if (!s.selectedRepo || !s.codeFiles.length || s.quizGenerating) return;
    s.setQuizGenerating(true);
    s.setError('');
    try {
      await projectLoader.handleGenerateQuiz(s.selectedRepo, s.codeFiles, s.token, (msg) => s.setLoadingStatus(msg));
    } finally {
      s.setQuizGenerating(false);
      s.setLoadingStatus('');
    }
  };

  const handleReset = (keepSearchResults = false) => {
    if (!keepSearchResults) s.setSearchResults([]);
    s.setSelectedRepo(null);
    resetProjectState();
    s.setError('');
    if (s.isDemoMode) {
      s.setIsDemoMode(false);
      s.setShowHomePage(true);
    }
  };

  // ---- URL 恢复 ----
  useEffect(() => {
    if (s.urlRestoredRef.current) return;
    s.urlRestoredRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const repoParam = params.get('repo');
    const pageParam = params.get('page');
    if (pageParam) {
      s.setShowHomePage(false);
      if (pageParam === 'history') s.setShowHistory(true);
      else if (pageParam === 'favorites') s.setShowFavorites(true);
      else if (pageParam === 'wrong') s.setShowWrongQuestions(true);
      else if (pageParam === 'pricing') s.setShowPricing(true);
      else if (pageParam === 'contact') s.setShowContact(true);
      else if (pageParam === 'lab') s.setShowLab(true);
    }
    if (repoParam) {
      const [owner, name] = repoParam.split('/');
      if (owner && name) {
        s.setShowHomePage(false);
        const repo = { name, full_name: repoParam, owner: { login: owner } };
        projectLoader.handleSelectRepo(repo, s.token);
      }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- URL 同步 ----
  useEffect(() => {
    const params = new URLSearchParams();
    let pageVal = null;
    if (s.showHistory) pageVal = 'history';
    else if (s.showFavorites) pageVal = 'favorites';
    else if (s.showWrongQuestions) pageVal = 'wrong';
    else if (s.showPricing) pageVal = 'pricing';
    else if (s.showContact) pageVal = 'contact';
    else if (s.showLab) pageVal = 'lab';
    if (pageVal) params.set('page', pageVal);
    if (s.selectedRepo && !s.showHomePage && !s.isDemoMode) params.set('repo', s.selectedRepo.full_name);
    const queryStr = params.toString();
    const newSearch = queryStr ? '?' + queryStr : '';
    if (newSearch !== window.location.search) window.history.replaceState(null, '', window.location.pathname + newSearch);
  }, [s.selectedRepo, s.showHomePage, s.isDemoMode, s.showHistory, s.showFavorites, s.showWrongQuestions, s.showPricing, s.showContact, s.showLab]);

  // ---- 文件点击 ----
  const handleFileClick = async (filePath, targetFunc) => {
    s.setLoadingFilePath(filePath);
    if (s.editorRef.current) {
      const rect = s.editorRef.current.getBoundingClientRect();
      const offset = window.scrollY + rect.top - 80;
      window.scrollTo({ top: Math.max(0, offset), behavior: 'smooth' });
    }
    if (s.fileContents[filePath]) {
      const existingIndex = s.codeFiles.findIndex(f => f.path === filePath);
      if (existingIndex >= 0) {
        s.setActiveFileIndex(existingIndex);
        if (targetFunc) s.setPendingNavigate(targetFunc);
      } else {
        const newFiles = [...s.codeFiles, { path: filePath, content: s.fileContents[filePath] }];
        s.setCodeFiles(newFiles);
        s.setActiveFileIndex(newFiles.length - 1);
        if (targetFunc) s.setPendingNavigate(targetFunc);
      }
      s.setLoadingFilePath(null);
      return;
    }
    const tempIndex = s.codeFiles.length;
    s.setCodeFiles([...s.codeFiles, { path: filePath, content: '// 加载中...' }]);
    s.setActiveFileIndex(tempIndex);
    try {
      const content = await getFileContent(s.selectedRepo.owner.login, s.selectedRepo.name, filePath, s.repoData.defaultBranch);
      s.setFileContents(prev => ({ ...prev, [filePath]: content }));
      s.setCodeFiles(prev => prev.map((f, i) => i === tempIndex ? { path: filePath, content } : f));
      if (targetFunc) s.setPendingNavigate(targetFunc);
    } catch (err) {
      s.setCodeFiles(prev => prev.map((f, i) => i === tempIndex ? { path: filePath, content: `// 加载失败: ${err.message}` } : f));
    } finally {
      s.setLoadingFilePath(null);
    }
  };

  // ---- AI 解读 ----
  const handleExplainFile = async () => {
    const file = s.codeFiles[s.activeFileIndex];
    if (!file) return;
    if (s.isDemoMode && s.activeFileIndex !== 0) {
      s.setError('演示模式下仅第一个文件支持 AI 解读，请登录后搜索项目体验完整功能');
      return;
    }
    if (s.fileExplanations[file.path]) return;
    s.setExplaining(true);
    try {
      const explanation = await explainFile(file.path, file.content, null, s.selectedRepo?.full_name);
      s.setFileExplanations(prev => ({ ...prev, [file.path]: explanation }));
    } catch (err) {
      s.setError('AI 解读失败: ' + err.message);
    } finally {
      s.setExplaining(false);
    }
  };

  // ---- 代码题提交 ----
  const handleCodeSubmit = async (chapterIdx, questionIdx, question, correctAnswer) => {
    const key = `${chapterIdx}-${questionIdx}`;
    const userAnswer = s.answers[key];
    if (!userAnswer?.trim()) return;
    s.setJudgingCode(prev => ({ ...prev, [key]: true }));
    try {
      const result = await judgeCodeAnswer(question, correctAnswer, userAnswer);
      s.setCodeJudgments(prev => ({ ...prev, [key]: result }));
      s.setShowResults(prev => ({ ...prev, [key]: true }));
      if (!result.correct && s.token && !s.isDemoMode && s.selectedRepo) {
        const chapter = s.quizData?.chapters?.[chapterIdx];
        const q = chapter?.questions?.[questionIdx];
        if (q) handleWrong(s.selectedRepo.full_name, chapterIdx, questionIdx, q, userAnswer);
      }
    } catch (err) {
      s.setError('判断失败: ' + err.message);
    } finally {
      s.setJudgingCode(prev => ({ ...prev, [key]: false }));
    }
  };

  // ---- 幻灯片 ----
  const handleGenerateSlides = async () => {
    if (s.slidesLoading || !s.selectedRepo) return;
    s.setSlidesLoading(true);
    s.setSlidesProgress('正在收集前置知识...');
    try {
      const coreSet = new Set(s.repoData?.coreFiles || []);
      const coreFiles_ = s.codeFiles.filter(f => coreSet.size === 0 || coreSet.has(f.path)).slice(0, 5);
      const prereqResults = await Promise.allSettled(coreFiles_.map(f => getPrerequisites(f.path, f.content)));
      const seenTitles = new Set();
      const allPrereqs = [];
      for (const r of prereqResults) {
        if (r.status === 'fulfilled' && r.value?.prerequisites) {
          for (const p of r.value.prerequisites) { if (!seenTitles.has(p.title)) { seenTitles.add(p.title); allPrereqs.push(p); } }
        }
      }
      s.setSlidesProgress('正在生成教学课件...');
      const prereqSummary = allPrereqs.length > 0 ? allPrereqs.map(p => `- [${p.category}] ${p.title}: ${p.description}`).join('\n') : '';
      const coreSummaries = coreFiles_.map(f => ({ path: f.path, content: f.content.split('\n').slice(0, 60).join('\n') }));
      const result = await generateSlides(coreSummaries, s.selectedRepo.full_name || s.selectedRepo.name, s.quizData?.summary || s.selectedRepo.description || '', s.quizData?.fileOverview || '', (p) => s.setSlidesProgress(p), prereqSummary);
      s.setSlidesData(result.slides);
      const rName = s.selectedRepo.full_name || s.selectedRepo.name;
      const pf = new SpeechPrefetcher({ slides: result.slides, repoName: rName, concurrency: 3 });
      const total = result.slides?.length || 0;
      for (let i = 0; i < Math.min(4, total); i++) pf.prefetch(i);
      s.setSlidesProgress('正在加载语音...');
      try {
        await Promise.race([pf.get(0), new Promise((resolve) => setTimeout(resolve, 15000))]);
      } catch { /* 忽略 */ }
      s.setSlidesPrefetcher(pf);
      s.setSlidesProgress('');
      s.setShowSlidePlayer(true);
    } catch (err) {
      s.setError('幻灯片生成失败: ' + err.message);
      s.setSlidesProgress('');
    } finally { s.setSlidesLoading(false); }
  };

  // ---- 聊天 ----
  const sendChat = async (directMessage) => {
    const message = directMessage || s.chatInput.trim();
    if (!message || s.chatLoading) return;
    const file = s.codeFiles[s.activeFileIndex];
    if (!file) return;
    if (!directMessage) s.setChatInput('');
    const isFirstMessage = chatHistory.length === 0;
    if (isFirstMessage) {
      setChatHistory([
        { role: 'user', content: `我正在学习这个文件的代码，请帮我理解：\n\n` + '```python\n' + file.content + '\n```' },
        { role: 'assistant', content: '好的，我已经看到这个文件的完整代码了。有什么想了解的？可以问我任何关于这段代码的问题。' },
        { role: 'user', content: message }, { role: 'assistant', content: '' }
      ]);
    } else {
      setChatHistory(prev => [...prev, { role: 'user', content: message }]);
      setChatHistory(prev => [...prev, { role: 'assistant', content: '' }]);
    }
    s.setChatLoading(true);
    const historyToSend = isFirstMessage ? [] : chatHistory;
    try {
      await chatAboutCode(file.path, file.content, historyToSend, message, (partialContent) => {
        setChatHistory(prev => { const h = [...prev]; h[h.length - 1] = { role: 'assistant', content: partialContent }; return h; });
      }, s.selectedRepo?.full_name, s.codeFiles.map(f => f.path));
    } catch (err) {
      setChatHistory(prev => { const h = [...prev]; h[h.length - 1] = { role: 'assistant', content: '抱歉，出错了：' + err.message }; return h; });
    } finally { s.setChatLoading(false); }
  };

  const currentExplanation = s.codeFiles[s.activeFileIndex] ? s.fileExplanations[s.codeFiles[s.activeFileIndex].path] : null;

  // ---- 调用树 ----
  const handleGenerateCallTree = () => {
    if (!s.codeFiles.length || s.callTreeData) return;
    try { s.setCallTreeData(generateCallTree(s.codeFiles)); } catch (err) { console.error('调用树生成失败:', err.message); }
  };

  useEffect(() => {
    if (s.codeFiles.length > 0 && !s.callTreeData && !s.isDemoMode && !s.loading) handleGenerateCallTree();
  }, [s.codeFiles, s.loading, s.callTreeData]);

  // ---- 文件全景图 ----
  useEffect(() => {
    if (!s.repoData?.allFiles || !s.codeFiles.length || s.loading || s.fileOverviewData || !s.selectedRepo) return;
    const allPyFiles = s.repoData.allFiles.filter(f => f.endsWith('.py'));
    if (allPyFiles.length === 0) return;
    const dependencies = parsePythonDependencies(allPyFiles, s.codeFiles);
    const hasRelation = new Set();
    for (const [f, deps] of Object.entries(dependencies)) {
      if (deps.length > 0) { hasRelation.add(f); for (const d of deps) hasRelation.add(d); }
    }
    const filteredPyFiles = allPyFiles.filter(f => hasRelation.has(f));
    s.setFileOverviewData({ allPyFiles, coreFiles: s.repoData.coreFiles || [], dependencies, descriptions: null, loading: true });
    const repoName = s.selectedRepo?.full_name || s.selectedRepo?.name || s.repoData?.repoName || 'unknown';
    getFileOverviewDescriptions(filteredPyFiles, s.codeFiles, repoName)
      .then(descriptions => { s.setFileOverviewData(prev => prev ? { ...prev, descriptions, loading: false } : prev); })
      .catch(err => { console.error('文件概览 AI 分析失败:', err); s.setFileOverviewData(prev => prev ? { ...prev, loading: false } : prev); });
  }, [s.repoData, s.codeFiles, s.loading, s.fileOverviewData, s.selectedRepo]);

  return {
    tourSteps,
    // 学习
    getScore, getProgress, handleFavorite, handleUnfavorite, handleWrong,
    // 导航
    doTransition, handleLogout, handleStartDemo, handleExitDemo, handleStartSearch, handleBackToHome,
    // 对话
    currentFilePath, chatHistory, setChatHistory, toggleSection, toggleFolder,
    // 搜索 & 项目
    handleSearch, handleSelectRepo, handleContinueLearning, handleGenerateQuiz, handleReset,
    // 文件
    handleFileClick, handleExplainFile, currentExplanation,
    // 题目
    handleCodeSubmit,
    // 幻灯片
    handleGenerateSlides,
    // 聊天
    sendChat,
    // 常量
    DEMO_PREREQUISITES,
  };
}
