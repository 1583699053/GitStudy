import { useState, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import { FileText, Lightbulb, Folder, File, Check, X, CheckCircle, XCircle, Star, Sparkles, Loader } from 'lucide-react';
import FileOverviewGraph from './FileOverviewGraph';

export default function Quiz({
  quizData,
  currentChapter,
  setCurrentChapter,
  answers,
  setAnswers,
  showResults,
  setShowResults,
  codeJudgments,
  judgingCode,
  handleCodeSubmit,
  getProgress,
  getScore,
  handleReset,
  quizRef,
  onFavorite,
  onUnfavorite,
  onWrong,
  repoName,
  favoritedQuestions,
  isDemoMode,
  fileOverviewData,
  onFileClick,
  onGenerateQuiz,
  quizGenerating,
  loadingStatus,
  canGenerateQuiz,
}) {
  if (!quizData && !canGenerateQuiz) return null;

  if (!quizData) {
    return (
      <section className="quiz-section" ref={quizRef}>
        {fileOverviewData && fileOverviewData.allPyFiles?.length > 0 && (
          <FileOverviewGraph
            allPyFiles={fileOverviewData.allPyFiles}
            coreFiles={fileOverviewData.coreFiles}
            dependencies={fileOverviewData.dependencies}
            descriptions={fileOverviewData.descriptions}
            loading={fileOverviewData.loading}
            onFileClick={onFileClick}
          />
        )}
        <div className="quiz-generate-card">
          <div className="quiz-generate-icon">
            <Sparkles size={32} />
          </div>
          <h2>开始做题，检验学习成果</h2>
          <p className="quiz-generate-desc">
            AI 会分析当前项目的核心代码，自动为你生成选择题、判断题、填空题与代码默写题，帮你验证理解是否到位。
          </p>
          {isDemoMode ? (
            <>
              <p className="quiz-generate-hint">演示模式下题目已预生成，无需此步骤。</p>
            </>
          ) : (
            <>
              <button
                className="quiz-generate-btn"
                onClick={onGenerateQuiz}
                disabled={quizGenerating}
              >
                {quizGenerating ? (
                  <>
                    <Loader size={18} className="spin" />
                    <span>{loadingStatus || '生成中...'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={18} />
                    <span>AI 生成题目</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="quiz-section" ref={quizRef}>
      <h2><FileText size={20} /> 学习题目</h2>
      
      <div className="summary-box">
        <strong><Lightbulb size={16} /> 项目核心思想：</strong>
        <p>{quizData.summary}</p>
      </div>

      {fileOverviewData && fileOverviewData.allPyFiles?.length > 0 && (
        <FileOverviewGraph
          allPyFiles={fileOverviewData.allPyFiles}
          coreFiles={fileOverviewData.coreFiles}
          dependencies={fileOverviewData.dependencies}
          descriptions={fileOverviewData.descriptions}
          loading={fileOverviewData.loading}
          onFileClick={onFileClick}
        />
      )}

      <div className="progress-bar">
        <div className="progress-fill" style={{ width: `${getProgress()}%` }}></div>
      </div>

      <div className="chapter-tabs">
        {quizData.chapters.map((chapter, idx) => (
          <button
            key={idx}
            className={`chapter-tab ${currentChapter === idx ? 'active' : ''}`}
            onClick={() => setCurrentChapter(idx)}
          >
            {chapter.title}
          </button>
        ))}
      </div>

      {quizData.chapters[currentChapter]?.relatedFiles && (
        <div className="related-files">
          <span className="related-files-label"><File size={14} /> 相关文件：</span>
          {quizData.chapters[currentChapter].relatedFiles.map((file, idx) => (
            <span key={idx} className="related-file-tag">{file.split('/').pop()}</span>
          ))}
        </div>
      )}

      {quizData.chapters[currentChapter]?.questions.map((q, qIdx) => {
        const key = `${currentChapter}-${qIdx}`;
        const userAnswer = answers[key];
        const showResult = showResults[key];
        const questionType = q.type || 'choice';
        const questionText = q.question.replace(/\\n/g, ' ');

        return (
          <QuestionCard
            key={qIdx}
            q={q}
            qIdx={qIdx}
            questionType={questionType}
            questionText={questionText}
            userAnswer={userAnswer}
            showResult={showResult}
            answers={answers}
            setAnswers={setAnswers}
            showResults={showResults}
            setShowResults={setShowResults}
            currentChapter={currentChapter}
            codeJudgments={codeJudgments}
            judgingCode={judgingCode}
            handleCodeSubmit={handleCodeSubmit}
            keyStr={key}
            onFavorite={isDemoMode ? null : onFavorite}
            onUnfavorite={isDemoMode ? null : onUnfavorite}
            onWrong={isDemoMode ? null : onWrong}
            repoName={repoName}
            isFavoritedInitial={favoritedQuestions?.has(key)}
            isDemoMode={isDemoMode}
          />
        );
      })}

      {Object.keys(showResults).length === quizData.chapters.reduce((sum, c) => sum + c.questions.length, 0) && (
        <div className="score-display">
          <h3><CheckCircle size={20} /> 学习完成！</h3>
          <p className="final-score">得分：{getScore().correct} / {getScore().total}</p>
          <p className="score-message">
            {getScore().correct === getScore().total 
              ? '太棒了！你已经完全掌握了这个项目的核心概念！' 
              : '继续加油！可以回顾错题加深理解。'}
          </p>
          <button className="reset-btn" onClick={handleReset}>学习其他项目</button>
        </div>
      )}
    </section>
  );
}

function QuestionCard({
  q, qIdx, questionType, questionText, userAnswer, showResult,
  answers, setAnswers, showResults, setShowResults,
  currentChapter, codeJudgments, judgingCode, handleCodeSubmit, keyStr,
  onFavorite, onUnfavorite, onWrong, repoName, isFavoritedInitial, isDemoMode
}) {
  const [isFavorited, setIsFavorited] = useState(isFavoritedInitial || false);
  
  // 同步外部收藏状态
  useEffect(() => {
    setIsFavorited(isFavoritedInitial || false);
  }, [isFavoritedInitial]);

  const handleAnswer = (optionIdx) => {
    if (showResult) return;
    setAnswers(prev => ({ ...prev, [keyStr]: optionIdx }));
    setShowResults(prev => ({ ...prev, [keyStr]: true }));
    
    // 检查是否答错，记录错题（演示模式下不记录）
    const isCorrect = questionType === 'truefalse' 
      ? optionIdx === q.answer 
      : optionIdx === q.answer;
    
    if (!isCorrect && onWrong && !isDemoMode) {
      onWrong(repoName, currentChapter, qIdx, q, optionIdx);
    }
  };

  const handleFavorite = async () => {
    // 演示模式下不允许收藏
    if (isDemoMode) return;
    
    if (isFavorited) {
      // 取消收藏
      if (onUnfavorite) {
        await onUnfavorite(repoName, currentChapter, qIdx);
        setIsFavorited(false);
      }
    } else {
      // 添加收藏
      if (onFavorite) {
        await onFavorite(repoName, currentChapter, qIdx, q);
        setIsFavorited(true);
      }
    }
  };

  // 题目头部（包含收藏按钮）
  const QuestionHeader = ({ prefix = '' }) => (
    <div className="question-header">
      <h3>Q{qIdx + 1}. {prefix}{questionText}</h3>
      {!isDemoMode && (
        <button 
          className={`favorite-btn ${isFavorited ? 'favorited' : ''}`} 
          onClick={handleFavorite}
          title={isFavorited ? '取消收藏' : '收藏题目'}
        >
          <Star size={16} fill={isFavorited ? 'currentColor' : 'none'} />
        </button>
      )}
    </div>
  );

  // 选择题
  if (questionType === 'choice') {
    let options = q.options || [];
    if (typeof options === 'string') {
      options = options.split(/[;；\n]/).map(s => s.trim()).filter(Boolean);
    }
    
    return (
      <div className="question-card">
        <QuestionHeader />
        <div className="options">
          {options.map((option, oIdx) => {
            let className = 'option';
            if (showResult) {
              if (oIdx === q.answer) className += ' correct';
              else if (oIdx === userAnswer && userAnswer !== q.answer) className += ' wrong';
            } else if (userAnswer === oIdx) {
              className += ' selected';
            }
            return (
              <button key={oIdx} className={className} onClick={() => handleAnswer(oIdx)} disabled={showResult}>
                {option}
              </button>
            );
          })}
        </div>
        {showResult && (
          <div className="explanation">
            <h4>{userAnswer === q.answer ? <><CheckCircle size={16} /> 回答正确！</> : <><XCircle size={16} /> 回答错误</>}</h4>
            <p>{q.explanation}</p>
          </div>
        )}
      </div>
    );
  }

  // 判断题
  if (questionType === 'truefalse') {
    return (
      <div className="question-card">
        <QuestionHeader prefix="[判断] " />
        <div className="options truefalse-options">
          {[true, false].map((val) => {
            let className = 'option';
            if (showResult) {
              if (val === q.answer) className += ' correct';
              else if (val === userAnswer && userAnswer !== q.answer) className += ' wrong';
            } else if (userAnswer === val) {
              className += ' selected';
            }
            return (
              <button key={val.toString()} className={className} onClick={() => handleAnswer(val)} disabled={showResult}>
                {val ? <><Check size={14} /> 正确</> : <><X size={14} /> 错误</>}
              </button>
            );
          })}
        </div>
        {showResult && (
          <div className="explanation">
            <h4>{userAnswer === q.answer ? <><CheckCircle size={16} /> 回答正确！</> : <><XCircle size={16} /> 回答错误</>}</h4>
            <p>{q.explanation}</p>
          </div>
        )}
      </div>
    );
  }

  // 填空题
  if (questionType === 'fillblank') {
    const handleFillblankSubmit = () => {
      setShowResults(prev => ({ ...prev, [keyStr]: true }));
      if (userAnswer?.toLowerCase() !== q.answer?.toLowerCase() && onWrong && !isDemoMode) {
        onWrong(repoName, currentChapter, qIdx, q, userAnswer);
      }
    };
    
    return (
      <div className="question-card">
        <QuestionHeader prefix="[填空] " />
        <div className="fillblank-input">
          <input
            type="text"
            placeholder="输入答案..."
            value={userAnswer || ''}
            onChange={(e) => setAnswers(prev => ({ ...prev, [keyStr]: e.target.value }))}
            disabled={showResult}
          />
          {!showResult && (
            <button className="submit-btn" onClick={handleFillblankSubmit}>
              提交
            </button>
          )}
        </div>
        {showResult && (
          <div className="explanation">
            <h4>{userAnswer?.toLowerCase() === q.answer?.toLowerCase() ? <><CheckCircle size={16} /> 回答正确！</> : <><XCircle size={16} /> 正确答案：{q.answer}</>}</h4>
            <p>{q.explanation}</p>
          </div>
        )}
      </div>
    );
  }

  // 代码补全题
  if (questionType === 'code') {
    let displayCode = q.code || '';
    if (q.blank && displayCode.includes(q.blank)) {
      displayCode = displayCode.replace(q.blank, '_____');
    }
    const judgment = codeJudgments[keyStr];
    const isJudging = judgingCode[keyStr];

    return (
      <div className="question-card">
        <QuestionHeader prefix="[代码补全] " />
        <div className="code-question">
          <pre className="code-snippet">{displayCode}</pre>
          <div className="fillblank-input">
            <input
              type="text"
              placeholder="填写 _____ 处的代码..."
              value={userAnswer || ''}
              onChange={(e) => setAnswers(prev => ({ ...prev, [keyStr]: e.target.value }))}
              disabled={showResult}
            />
            {!showResult && (
              <button className="submit-btn" onClick={() => handleCodeSubmit(currentChapter, qIdx, q.question, q.answer)} disabled={isJudging}>
                {isJudging ? '判断中...' : '提交'}
              </button>
            )}
          </div>
        </div>
        {showResult && (
          <div className="explanation">
            <h4>{judgment?.correct ? <><CheckCircle size={16} /> 回答正确！</> : <><XCircle size={16} /> 参考答案：{q.answer}</>}</h4>
            {judgment?.feedback && <p className="ai-feedback">AI 反馈：{judgment.feedback}</p>}
            <p>{q.explanation}</p>
          </div>
        )}
      </div>
    );
  }

  // 代码默写题
  if (questionType === 'codewrite') {
    const judgment = codeJudgments[keyStr];
    const isJudging = judgingCode[keyStr];

    return (
      <div className="question-card">
        <QuestionHeader prefix="[代码默写] " />
        {q.hint && <p className="code-hint"><Lightbulb size={14} /> 提示：{q.hint}</p>}
        <div className="code-question">
          <div className="code-editor-small">
            <Editor
              height="120px"
              language="python"
              value={userAnswer || ''}
              theme="vs-dark"
              onChange={(value) => setAnswers(prev => ({ ...prev, [keyStr]: value }))}
              options={{
                readOnly: showResult,
                minimap: { enabled: false },
                fontSize: 14,
                lineNumbers: 'off',
                scrollBeyondLastLine: false,
                wordWrap: 'on',
                automaticLayout: true,
                tabSize: 4,
                insertSpaces: true,
                folding: false,
                glyphMargin: false,
                lineDecorationsWidth: 0,
                lineNumbersMinChars: 0,
                renderLineHighlight: 'none',
                scrollbar: { vertical: 'hidden', horizontal: 'hidden' },
              }}
            />
          </div>
          {!showResult && (
            <button className="submit-btn" onClick={() => handleCodeSubmit(currentChapter, qIdx, q.question, q.answer)} disabled={isJudging}>
              {isJudging ? 'AI 判断中...' : '提交'}
            </button>
          )}
        </div>
        {showResult && (
          <div className="explanation">
            <h4>{judgment?.correct ? <><CheckCircle size={16} /> 回答正确！</> : <><XCircle size={16} /> 回答错误</>}</h4>
            {judgment?.feedback && <p className="ai-feedback">AI 反馈：{judgment.feedback}</p>}
            <p><strong>参考答案：</strong><code>{q.answer}</code></p>
            <p>{q.explanation}</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="question-card">
      <QuestionHeader />
      <p>未知题型</p>
    </div>
  );
}
