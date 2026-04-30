import { lazy, Suspense } from 'react';
import { Package, Star, Search, AlertCircle, LogIn, AlertTriangle, ArrowLeft, GraduationCap, Settings } from 'lucide-react';
import { openInColab } from './api';
import logoImg from './assets/logo.png';
import Sidebar from './components/Sidebar';
import CodeEditor from './components/CodeEditor';
import ChatSidebar from './components/ChatSidebar';
import Quiz from './components/Quiz';
import Tour from './components/Tour';
import AuthModal from './components/AuthModal';
import UserMenu from './components/UserMenu';
import Leaderboard from './components/Leaderboard';
import HistoryPage from './components/HistoryPage';
import FavoritesPage from './components/FavoritesPage';
import WrongQuestionsPage from './components/WrongQuestionsPage';
import ResizeHandle from './components/ResizeHandle';
import HomePage from './components/HomePage';
import LoadingScreen from './components/LoadingScreen';
import SlidePlayer from './components/SlidePlayer';
import UserProfile from './components/UserProfile';
import AISettingsModal from './components/AISettingsModal';
import LearningModeModal from './components/LearningModeModal';
import ArticleMode from './components/ArticleMode';
const LabMode = lazy(() => import('./components/lab/LabMode'));
import TransitionOverlay from './components/TransitionOverlay';
import { useAppState } from './hooks/useAppState';
import { useAppActions } from './hooks/useAppActions';

function App() {
  const s = useAppState();
  const a = useAppActions(s);

  const showFullscreenPage = s.showHistory || s.showFavorites || s.showWrongQuestions || s.showLab;
  return (
    <div className={`app ${(s.showHomePage || showFullscreenPage) ? 'show-homepage' : ''} ${s.isDemoMode ? 'demo-mode' : ''}`}>
      <TransitionOverlay transition={s.pageTransition} />

      {/* 主页 */}
      {s.showHomePage && !showFullscreenPage && (
        <HomePage
          onStartDemo={a.handleStartDemo}
          onSearch={a.handleStartSearch}
          onLogin={() => s.setShowAuthModal(true)}
          user={s.user}
          onShowLab={() => { s.setShowHomePage(false); s.setShowLab(true); }}
          onShowAISettings={() => s.setShowAISettings(true)}
        />
      )}

      {/* 全屏页面 */}
      {s.showHistory && (
        <HistoryPage
          token={s.token}
          onBack={() => s.setShowHistory(false)}
          onContinue={(record) => { s.setShowHistory(false); a.handleContinueLearning(record); }}
        />
      )}

      {s.showFavorites && <FavoritesPage token={s.token} onBack={() => s.setShowFavorites(false)} />}
      {s.showWrongQuestions && <WrongQuestionsPage token={s.token} onBack={() => s.setShowWrongQuestions(false)} />}

      {s.showLab && (
        <Suspense fallback={<div className="loading"><div className="loading-spinner"></div><p>加载实验室...</p></div>}>
          <LabMode onExit={() => { s.setShowLab(false); s.setShowHomePage(true); }} />
        </Suspense>
      )}

      {/* 演示模式横幅 */}
      {s.isDemoMode && (
        <div className="demo-mode-banner">
          <AlertTriangle size={16} />
          <span>演示模式 - AI 功能受限，{s.user ? '搜索项目' : '登录后搜索项目'}可体验完整功能</span>
          <button onClick={a.handleExitDemo}>退出演示</button>
          {s.user ? (
            <button onClick={a.handleExitDemo}>开始学习</button>
          ) : (
            <button onClick={() => { a.handleExitDemo(); s.setShowAuthModal(true); }}>登录使用</button>
          )}
        </div>
      )}

      {!s.showHomePage && !showFullscreenPage && (
        <>
          <header className="header" key={`header-${s.pageKey}`}>
            <div className="header-content">
              {!s.isDemoMode && (
                <button className="header-home-btn" onClick={a.handleBackToHome} disabled={s.loading} title="返回首页">
                  <ArrowLeft size={16} /><span>返回首页</span>
                </button>
              )}
              <div className="header-title">
                <h1 onClick={a.handleBackToHome} style={{ cursor: 'pointer' }}>
                  <img src={logoImg} alt="GitStudy" className="header-icon" style={{ width: 40, height: 40 }} /> GitStudy
                </h1>
                <p>通过做题学习 GitHub 开源项目的核心代码</p>
              </div>
              {!s.isDemoMode && (
                <div className="header-actions">
                  <button
                    className="settings-btn"
                    onClick={() => s.setShowAISettings(true)}
                    disabled={s.loading}
                    title="AI 设置"
                    style={{
                      background: 'none',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: 8,
                      color: '#ccc',
                      cursor: 'pointer',
                      padding: '6px 10px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.2s',
                      marginRight: 8,
                    }}
                  >
                    <Settings size={18} />
                  </button>
                  {s.user ? (
                    <UserMenu
                      user={s.user}
                      onLogout={a.handleLogout}
                      onShowHistory={() => s.setShowHistory(true)}
                      onShowFavorites={() => s.setShowFavorites(true)}
                      onShowWrong={() => s.setShowWrongQuestions(true)}
                      onShowLeaderboard={() => s.setShowLeaderboard(true)}
                      onShowProfile={() => s.setShowProfile(true)}
                      disabled={s.loading}
                    />
                  ) : (
                    <button className="login-btn" onClick={() => s.setShowAuthModal(true)} disabled={s.loading}>
                      <LogIn size={18} /> 登录
                    </button>
                  )}
                </div>
              )}
            </div>
          </header>

          {!s.isDemoMode && (
            <section className="search-section" key={`search-${s.pageKey}`}>
              <div className="search-box">
                <input
                  type="text"
                  placeholder="搜索深度学习项目，如：transformer, yolo, diffusion..."
                  value={s.searchQuery}
                  onChange={(e) => s.setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && a.handleSearch()}
                />
                <button onClick={a.handleSearch} disabled={s.loading}>
                  {s.loading && !s.selectedRepo ? '搜索中...' : '搜索项目'}
                </button>
              </div>

            </section>
          )}
        </>
      )}

      {/* Loading */}
      {!s.showHomePage && !showFullscreenPage && s.loading && !s.selectedRepo && (
        <div className="loading"><div className="loading-spinner"></div><p>{s.loadingStatus}</p></div>
      )}
      {!s.showHomePage && !showFullscreenPage && s.loading && s.selectedRepo && (
        <LoadingScreen status={s.loadingStatus} />
      )}
      {!s.showHomePage && !showFullscreenPage && s.error && (
        <div className="error-message"><p><AlertCircle size={16} /> {s.error}</p></div>
      )}

      {/* 搜索结果 */}
      {!s.showHomePage && !showFullscreenPage && s.searchResults.length > 0 && !s.loading && !s.selectedRepo && (
        <section className="results-section">
          <h2><Search size={20} /> 搜索结果 - 选择一个项目开始学习</h2>
          <div className="repo-list">
            {s.searchResults.map((repo, idx) => (
              <div key={repo.id} className="repo-card" onClick={() => a.handleSelectRepo(repo)} style={{ animationDelay: `${idx * 0.08}s` }}>
                <div className="repo-header">
                  <span className="repo-index">{idx + 1}</span>
                  <h3>{repo.full_name}</h3>
                  <span className="repo-stars"><Star size={14} /> {repo.stargazers_count.toLocaleString()}</span>
                </div>
                <p className="repo-desc">{repo.description || '暂无描述'}</p>
                <div className="repo-meta">
                  {repo.language && <span className="repo-lang">{repo.language}</span>}
                  <span className="repo-updated">更新于 {new Date(repo.updated_at).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 代码区域 */}
      {!s.showHomePage && !showFullscreenPage && s.selectedRepo && s.codeFiles.length > 0 && !s.loading && (
        <section className="code-section">
          <div className="section-header">
            <h2>
              <Package size={20} /> {s.selectedRepo.full_name}
              {s.selectedRepo.stargazers_count && (
                <span className="repo-stars-small"><Star size={14} /> {s.selectedRepo.stargazers_count.toLocaleString()}</span>
              )}
              {s.isDemoMode && <span className="demo-badge">演示</span>}
            </h2>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {!s.isDemoMode && (
                s.colabUrl ? (
                  <a className="colab-btn" href={s.colabUrl} target="_blank" rel="noopener noreferrer">
                    <img src="https://colab.research.google.com/img/colab_favicon_256px.png" alt="" width={16} height={16} style={{ borderRadius: 2 }} />
                    打开 Colab
                  </a>
                ) : (
                  <button
                    className="colab-btn"
                    disabled={s.colabLoading}
                    onClick={async () => {
                      if (!s.selectedRepo || s.colabLoading) return;
                      s.setColabLoading(true);
                      try {
                        const owner = s.selectedRepo.owner?.login || s.selectedRepo.full_name?.split('/')[0];
                        const repoName = s.selectedRepo.name || s.selectedRepo.full_name?.split('/')[1];
                        const branch = s.repoData?.defaultBranch || s.selectedRepo.default_branch || 'main';
                        const readmeFile = (s.repoData?.coreContents || s.codeFiles || []).find(f => /readme/i.test(f.path));
                        const readme = s.repoData?.readme || readmeFile?.content || s.selectedRepo.description || '';
                        const allFiles = (s.repoData?.allFiles || s.codeFiles?.map(f => f.path) || []).slice(0, 60);
                        const { colabUrl: url } = await openInColab({ owner, repo: repoName, branch, description: s.selectedRepo.description || '', readme, files: allFiles });
                        s.setColabUrl(url);
                      } catch (err) {
                        console.error('[colab]', err);
                        alert('生成 Colab 链接失败：' + (err.message || '未知错误'));
                      } finally { s.setColabLoading(false); }
                    }}
                    title="AI 会根据项目生成一个 step-by-step 的 Colab notebook"
                  >
                    <img src="https://colab.research.google.com/img/colab_favicon_256px.png" alt="" width={16} height={16} style={{ borderRadius: 2 }} />
                    {s.colabLoading ? '生成中...' : '在 Colab 中打开'}
                  </button>
                )
              )}
              <button
                className="slides-generate-btn"
                onClick={() => a.handleGenerateSlides()}
                disabled={s.slidesLoading || s.codeFiles.length === 0}
              >
                {s.slidesLoading ? '生成中...' : (<><GraduationCap size={16} /> AI 课堂</>)}
              </button>
              <button className="reset-btn" onClick={() => s.isDemoMode ? a.handleExitDemo() : a.handleReset(true)}>
                {s.isDemoMode ? '退出演示' : '重新选择'}
              </button>
            </div>
          </div>
          {s.selectedRepo.description && <p className="repo-description">{s.selectedRepo.description}</p>}

          {s.slidesLoading && (
            <div className="slides-generating-bar">
              <div className="slides-generating-bar-inner">
                <div className="slides-generating-spinner" />
                <span>{s.slidesProgress || '准备中...'}</span>
              </div>
              <div className="slides-generating-track"><div className="slides-generating-fill" /></div>
            </div>
          )}

          <div className={`code-layout ${s.showChat ? 'with-chat' : ''} ${s.isFullscreen ? 'fullscreen' : ''}`}>
            <Sidebar
              repoData={s.repoData} codeFiles={s.codeFiles} activeFileIndex={s.activeFileIndex}
              fileExplanations={s.fileExplanations} collapsedSections={s.collapsedSections}
              toggleSection={a.toggleSection} handleFileSwitch={s.setActiveFileIndex}
              expandedFolders={s.expandedFolders} toggleFolder={a.toggleFolder}
              handleFileClick={a.handleFileClick} sidebarRef={s.sidebarRef} width={s.sidebarWidth}
            />
            <ResizeHandle position="left" onResize={s.setSidebarWidth} minWidth={150} maxWidth={400} />

            <CodeEditor
              codeFiles={s.codeFiles} activeFileIndex={s.activeFileIndex}
              loadingFilePath={s.loadingFilePath} currentExplanation={a.currentExplanation}
              explaining={s.explaining} handleExplainFile={a.handleExplainFile}
              showChat={s.showChat} setShowChat={s.setShowChat}
              editorRef={s.editorRef} explainBtnRef={s.explainBtnRef} chatBtnRef={s.chatBtnRef}
              isFullscreen={s.isFullscreen} setIsFullscreen={s.setIsFullscreen}
              isDemoMode={s.isDemoMode} canExplain={!s.isDemoMode || s.activeFileIndex === 0}
              demoPrerequisites={s.isDemoMode ? a.DEMO_PREREQUISITES : null}
              callTreeData={s.callTreeData} callTreeLoading={s.callTreeLoading}
              onFileNavigate={a.handleFileClick}
              pendingNavigate={s.pendingNavigate}
              onPendingNavigateDone={() => s.setPendingNavigate(null)}
              onAskAI={(code) => {
                if (s.isDemoMode) return;
                const message = '请帮我解释一下这段代码：\n```python\n' + code + '\n```';
                s.setShowChat(true);
                a.sendChat(message);
              }}
            />

            {s.showChat && <ResizeHandle position="right" onResize={s.setChatWidth} minWidth={280} maxWidth={600} />}
            <ChatSidebar
              showChat={s.showChat} setShowChat={s.setShowChat}
              chatHistory={a.chatHistory} chatInput={s.chatInput}
              setChatInput={s.setChatInput} chatLoading={s.chatLoading}
              handleSendChat={a.sendChat} width={s.chatWidth}
              isDemoMode={s.isDemoMode} onExitDemo={a.handleExitDemo}
              onLogin={() => s.setShowAuthModal(true)}
            />
          </div>
        </section>
      )}

      {!s.showHomePage && !showFullscreenPage && (
        <Quiz
          quizData={s.quizData} currentChapter={s.currentChapter} setCurrentChapter={s.setCurrentChapter}
          answers={s.answers} setAnswers={s.setAnswers} showResults={s.showResults} setShowResults={s.setShowResults}
          codeJudgments={s.codeJudgments} judgingCode={s.judgingCode} handleCodeSubmit={a.handleCodeSubmit}
          getProgress={a.getProgress} getScore={a.getScore} handleReset={a.handleReset} quizRef={s.quizRef}
          onFavorite={a.handleFavorite} onUnfavorite={a.handleUnfavorite} onWrong={a.handleWrong}
          repoName={s.selectedRepo?.full_name} favoritedQuestions={s.favoritedQuestions}
          isDemoMode={s.isDemoMode} fileOverviewData={s.fileOverviewData} onFileClick={a.handleFileClick}
          onGenerateQuiz={a.handleGenerateQuiz} quizGenerating={s.quizGenerating}
          loadingStatus={s.loadingStatus} canGenerateQuiz={!!s.selectedRepo && s.codeFiles.length > 0 && !s.loading}
        />
      )}

      <Tour
        showTour={s.showTour} tourStep={s.tourStep} setTourStep={s.setTourStep}
        setShowTour={s.setShowTour} tourSteps={a.tourSteps}
        spotlightStyle={s.spotlightStyle} tooltipStyle={s.tooltipStyle}
      />

      <AuthModal
        isOpen={s.showAuthModal} onClose={() => s.setShowAuthModal(false)}
        onLogin={(userData) => { s.setUser(userData); s.setToken(localStorage.getItem('token')); }}
      />

      {s.showProfile && (
        <UserProfile
          user={s.user} token={s.token} onClose={() => s.setShowProfile(false)}
          onShowLeaderboard={() => s.setShowLeaderboard(true)}
          onCreditsChange={(newCredits) => {
            const updated = { ...s.user, credits: newCredits };
            s.setUser(updated);
            localStorage.setItem('user', JSON.stringify(updated));
          }}
        />
      )}

      <Leaderboard
        isOpen={s.showLeaderboard} onClose={() => s.setShowLeaderboard(false)} token={s.token}
        onCreditsChange={(newCredits) => {
          const updated = { ...s.user, credits: newCredits };
          s.setUser(updated);
          localStorage.setItem('user', JSON.stringify(updated));
        }}
      />

      {s.showSlidePlayer && s.slidesData && (
        <SlidePlayer
          slides={s.slidesData} repoName={s.selectedRepo?.full_name || ''}
          initialPrefetcher={s.slidesPrefetcher}
          onClose={() => { s.setShowSlidePlayer(false); s.slidesPrefetcher?.cancelAll?.(); s.setSlidesPrefetcher(null); }}
        />
      )}

      <AISettingsModal
        isOpen={s.showAISettings}
        onClose={() => s.setShowAISettings(false)}
      />

      {/* 学习方式选择 */}
      {s.selectedRepo && s.codeFiles.length > 0 && !s.loading && !s.showHomePage
        && !showFullscreenPage && s.learningMode === 'unselected' && (
          <LearningModeModal
            repoName={s.selectedRepo.full_name || s.selectedRepo.name}
            onSelect={(mode) => s.setLearningMode(mode)}
            onClose={() => s.setLearningMode('explore')}
          />
        )}

      {s.learningMode === 'lab' && s.codeFiles.length > 0 && s.selectedRepo && (
        <Suspense fallback={<div className="loading"><div className="loading-spinner"></div><p>加载实验室...</p></div>}>
          <LabMode repo={s.selectedRepo} repoData={s.repoData} codeFiles={s.codeFiles} token={s.token} onExit={() => s.setLearningMode('explore')} />
        </Suspense>
      )}

      {s.learningMode === 'article' && s.codeFiles.length > 0 && s.selectedRepo && (
        <ArticleMode
          codeFiles={s.codeFiles} repoData={s.repoData}
          repoName={s.selectedRepo.full_name || s.selectedRepo.name}
          token={s.token} onExit={() => s.setLearningMode('explore')}
          onSwitchToExplore={() => s.setLearningMode('explore')}
        />
      )}
    </div>
  );
}

export default App;
