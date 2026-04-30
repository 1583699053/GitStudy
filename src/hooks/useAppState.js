import { useState, useRef } from 'react';

/**
 * App 组件的所有 state 声明，集中管理避免 App.jsx 过长
 */
export function useAppState() {
  // 主页和演示模式状态
  const [showHomePage, setShowHomePage] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return !params.get('repo') && !params.get('page');
    } catch { return true; }
  });
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [pageTransition, setPageTransition] = useState('');
  const [pageKey, setPageKey] = useState(0);

  // 用户状态
  const [user, setUser] = useState(() => {
    try { const u = localStorage.getItem('user'); return u ? JSON.parse(u) : null; } catch { return null; }
  });
  const [token, setToken] = useState(() => {
    try { return localStorage.getItem('token'); } catch { return null; }
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showFavorites, setShowFavorites] = useState(false);
  const [showWrongQuestions, setShowWrongQuestions] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [showContact, setShowContact] = useState(false);
  const [showLab, setShowLab] = useState(false);
  const [showAISettings, setShowAISettings] = useState(false);

  // 基础状态
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('');
  const [error, setError] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedRepo, setSelectedRepo] = useState(null);

  // 代码相关
  const [codeFiles, setCodeFiles] = useState([]);
  const [activeFileIndex, setActiveFileIndex] = useState(0);
  const [repoData, setRepoData] = useState(null);
  const [fileContents, setFileContents] = useState({});
  const [expandedFolders, setExpandedFolders] = useState({});
  const [collapsedSections, setCollapsedSections] = useState({});
  const [loadingFilePath, setLoadingFilePath] = useState(null);
  const [fileExplanations, setFileExplanations] = useState({});
  const [explaining, setExplaining] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // 调用树
  const [callTreeData, setCallTreeData] = useState(null);
  const [callTreeLoading, setCallTreeLoading] = useState(false);
  const [pendingNavigate, setPendingNavigate] = useState(null);

  // 文件全景图
  const [fileOverviewData, setFileOverviewData] = useState(null);

  // 面板宽度
  const [sidebarWidth, setSidebarWidth] = useState(200);
  const [chatWidth, setChatWidth] = useState(350);

  // 题目相关
  const [quizData, setQuizData] = useState(null);
  const [currentChapter, setCurrentChapter] = useState(0);
  const [answers, setAnswers] = useState({});
  const [showResults, setShowResults] = useState({});
  const [judgingCode, setJudgingCode] = useState({});
  const [codeJudgments, setCodeJudgments] = useState({});
  const [favoritedQuestions, setFavoritedQuestions] = useState(new Set());
  const [quizGenerating, setQuizGenerating] = useState(false);

  // 学习方式
  const [learningMode, setLearningMode] = useState('unselected');

  // 对话相关
  const [showChat, setShowChat] = useState(false);
  const [chatHistories, setChatHistories] = useState({});
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // 引导相关
  const [showTour, setShowTour] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [spotlightStyle, setSpotlightStyle] = useState({});

  // 幻灯片课堂
  const [showSlidePlayer, setShowSlidePlayer] = useState(false);
  const [slidesData, setSlidesData] = useState(null);
  const [slidesLoading, setSlidesLoading] = useState(false);
  const [slidesProgress, setSlidesProgress] = useState('');
  const [slidesPrefetcher, setSlidesPrefetcher] = useState(null);
  const [colabLoading, setColabLoading] = useState(false);
  const [colabUrl, setColabUrl] = useState(null);
  const [tooltipStyle, setTooltipStyle] = useState({});

  // Refs
  const sidebarRef = useRef(null);
  const editorRef = useRef(null);
  const explainBtnRef = useRef(null);
  const chatBtnRef = useRef(null);
  const quizRef = useRef(null);
  const coreContentsRef = useRef([]);
  const urlRestoredRef = useRef(false);

  return {
    // 主页
    showHomePage, setShowHomePage, isDemoMode, setIsDemoMode,
    pageTransition, setPageTransition, pageKey, setPageKey,
    // 用户
    user, setUser, token, setToken,
    showAuthModal, setShowAuthModal, showLeaderboard, setShowLeaderboard,
    showHistory, setShowHistory, showFavorites, setShowFavorites,
    showWrongQuestions, setShowWrongQuestions, showProfile, setShowProfile,
    showPricing, setShowPricing, showContact, setShowContact, showLab, setShowLab,
    showAISettings, setShowAISettings,
    // 基础
    searchQuery, setSearchQuery, loading, setLoading,
    loadingStatus, setLoadingStatus, error, setError,
    searchResults, setSearchResults, selectedRepo, setSelectedRepo,
    // 代码
    codeFiles, setCodeFiles, activeFileIndex, setActiveFileIndex,
    repoData, setRepoData, fileContents, setFileContents,
    expandedFolders, setExpandedFolders, collapsedSections, setCollapsedSections,
    loadingFilePath, setLoadingFilePath, fileExplanations, setFileExplanations,
    explaining, setExplaining, isFullscreen, setIsFullscreen,
    // 调用树 & 全景图
    callTreeData, setCallTreeData, callTreeLoading, setCallTreeLoading,
    pendingNavigate, setPendingNavigate, fileOverviewData, setFileOverviewData,
    // 面板
    sidebarWidth, setSidebarWidth, chatWidth, setChatWidth,
    // 题目
    quizData, setQuizData, currentChapter, setCurrentChapter,
    answers, setAnswers, showResults, setShowResults,
    judgingCode, setJudgingCode, codeJudgments, setCodeJudgments,
    favoritedQuestions, setFavoritedQuestions, quizGenerating, setQuizGenerating,
    // 学习
    learningMode, setLearningMode,
    // 对话
    showChat, setShowChat, chatHistories, setChatHistories,
    chatInput, setChatInput, chatLoading, setChatLoading,
    // 引导
    showTour, setShowTour, tourStep, setTourStep,
    spotlightStyle, setSpotlightStyle, tooltipStyle, setTooltipStyle,
    // 幻灯片
    showSlidePlayer, setShowSlidePlayer, slidesData, setSlidesData,
    slidesLoading, setSlidesLoading, slidesProgress, setSlidesProgress,
    slidesPrefetcher, setSlidesPrefetcher,
    colabLoading, setColabLoading, colabUrl, setColabUrl,
    // Refs
    sidebarRef, editorRef, explainBtnRef, chatBtnRef, quizRef,
    coreContentsRef, urlRestoredRef,
  };
}
