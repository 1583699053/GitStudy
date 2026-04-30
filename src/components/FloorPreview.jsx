import { useState, useRef, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import { FileText, Lightbulb, Folder, Check, X, CheckCircle, XCircle, Star, GraduationCap, Play, Code, BookOpen, Eye, EyeOff, Sun, Moon, ArrowLeft } from 'lucide-react';
import { DEMO_REPO_DATA, DEMO_EXPLANATION, DEMO_PREREQUISITES, DEMO_QUIZ_DATA, DEMO_FILE_OVERVIEW } from '../demoData';
import { simulateCode } from '../api';
import FileOverviewGraph from './FileOverviewGraph';

// 第1层：搜索截图
export function SearchPreview() {
  return (
    <div className="floor-preview search-preview">
      <img src="/images/search-preview.png" alt="搜索界面" />
    </div>
  );
}

// 第2层：前置知识（可交互）
export function PrerequisitesPreview() {
  const [editedCodes, setEditedCodes] = useState({});
  const [runningIdx, setRunningIdx] = useState(null);
  const [codeOutputs, setCodeOutputs] = useState({});
  const [isDarkTheme, setIsDarkTheme] = useState(true);

  const prerequisites = DEMO_PREREQUISITES['model.py'];

  const categoryConfig = {
    concept: { label: '概念', color: '#00d4ff' },
    math: { label: '数学', color: '#f59e0b' },
    api: { label: 'API', color: '#10b981' },
    domain: { label: '领域', color: '#8b5cf6' }
  };

  const getCode = (idx, originalCode) => editedCodes[idx] !== undefined ? editedCodes[idx] : originalCode;

  const handleRunCode = async (code, idx) => {
    setRunningIdx(idx);
    try {
      const result = await simulateCode(code);
      setCodeOutputs(prev => ({ ...prev, [idx]: result }));
    } catch (err) {
      setCodeOutputs(prev => ({ ...prev, [idx]: { success: false, error: err.message } }));
    } finally {
      setRunningIdx(null);
    }
  };

  return (
    <div className="floor-preview prereq-preview">
      <div className="code-editor-wrapper">
        <div className="editor-header">
          <span className="prereq-title">前置知识 - model.py</span>
        </div>
        <div className={`prerequisites-view ${!isDarkTheme ? 'light-theme' : ''}`}>
          {prerequisites.map((item, idx) => (
            <div key={idx} className="prereq-cell">
              <div className="prereq-header">
                <span className="prereq-number">[{idx + 1}]</span>
                <span className="prereq-category" style={{ background: categoryConfig[item.category]?.color || '#666' }}>
                  {categoryConfig[item.category]?.label || item.category}
                </span>
                <span className="prereq-title-text">{item.title}</span>
              </div>
              <div className="prereq-description">{item.description}</div>
              {item.code && (
                <div className="prereq-code-wrapper">
                  <div className="prereq-code-header">
                    <span>可编辑代码</span>
                    {item.runnable && (
                      <button className="run-btn" onClick={() => handleRunCode(getCode(idx, item.code), idx)} disabled={runningIdx === idx}>
                        <Play size={12} /> {runningIdx === idx ? '运行中...' : '运行'}
                      </button>
                    )}
                  </div>
                  <div className="prereq-code">
                    <Editor
                      height="auto"
                      language={item.codeLanguage || 'python'}
                      value={getCode(idx, item.code)}
                      theme={isDarkTheme ? 'vs-dark' : 'light'}
                      onChange={(value) => setEditedCodes(prev => ({ ...prev, [idx]: value }))}
                      onMount={(editor) => {
                        const h = Math.max(editor.getContentHeight(), 40);
                        editor.getDomNode().parentElement.style.height = `${h}px`;
                        editor.onDidContentSizeChange(() => {
                          const nh = Math.max(editor.getContentHeight(), 40);
                          editor.getDomNode().parentElement.style.height = `${nh}px`;
                          editor.layout();
                        });
                      }}
                      options={{
                        minimap: { enabled: false }, fontSize: 13, lineHeight: 20,
                        lineNumbers: 'on', lineNumbersMinChars: 3, scrollBeyondLastLine: false,
                        wordWrap: 'on', automaticLayout: true, folding: false,
                        scrollbar: { vertical: 'hidden', horizontal: 'hidden', handleMouseWheel: false },
                        overviewRulerLanes: 0,
                      }}
                    />
                  </div>
                  {codeOutputs[idx] && (
                    <div className={`code-output ${codeOutputs[idx].success ? 'success' : 'error'}`}>
                      <div className="output-header">{codeOutputs[idx].success ? '输出结果' : '错误'}</div>
                      <pre>{codeOutputs[idx].success ? codeOutputs[idx].output : codeOutputs[idx].error}</pre>
                      {codeOutputs[idx].explanation && <div className="output-explanation">{codeOutputs[idx].explanation}</div>}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


// 第3层：代码编辑器 Notebook 视图（可交互）
export function CodeEditorPreview() {
  const [viewMode, setViewMode] = useState('notebook');
  const [showComments, setShowComments] = useState(true);
  const [isDarkTheme, setIsDarkTheme] = useState(true);

  const file = DEMO_REPO_DATA.coreContents[0]; // model.py
  const explanation = DEMO_EXPLANATION['model.py'];

  const stripComments = (code) => {
    return code.split('\n').map(line => {
      let inString = false, stringChar = '';
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if ((char === '"' || char === "'") && (i === 0 || line[i-1] !== '\\')) {
          if (!inString) { inString = true; stringChar = char; }
          else if (char === stringChar) { inString = false; }
        }
        if (char === '#' && !inString) return line.substring(0, i).trimEnd();
      }
      return line;
    }).join('\n');
  };

  const getCodeBlocks = () => {
    if (!explanation?.blocks) return null;
    const allLines = file.content.split('\n');
    return explanation.blocks.map((block, idx) => {
      const startLine = Math.max(1, block.startLine || 1);
      const endLine = Math.min(allLines.length, block.endLine || allLines.length);
      const codeLines = [...allLines.slice(startLine - 1, endLine)];
      if (block.comments && Array.isArray(block.comments)) {
        block.comments.forEach(({ line, code, comment }) => {
          if (!comment) return;
          if (line) {
            const lineIdx = line - startLine;
            if (lineIdx >= 0 && lineIdx < codeLines.length && !codeLines[lineIdx].includes('#')) {
              codeLines[lineIdx] = `${codeLines[lineIdx]}  # ${comment}`;
            }
          } else if (code) {
            for (let i = 0; i < codeLines.length; i++) {
              if (codeLines[i].includes(code) && !codeLines[i].includes('#')) {
                codeLines[i] = `${codeLines[i]}  # ${comment}`;
                break;
              }
            }
          }
        });
      }
      return { ...block, idx, code: codeLines.join('\n'), actualStartLine: startLine, actualEndLine: endLine };
    });
  };

  const codeBlocks = getCodeBlocks();

  return (
    <div className="floor-preview code-editor-preview">
      <div className="code-editor-wrapper">
        <div className="editor-header">
          <span>{file.path}</span>
          <div className="editor-actions">
            <button className={`comment-toggle ${showComments ? 'active' : ''}`} onClick={() => setShowComments(!showComments)} title={showComments ? '隐藏注释' : '显示注释'}>
              {showComments ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
            <div className="view-toggle">
              <button className={viewMode === 'code' ? 'active' : ''} onClick={() => setViewMode('code')} title="代码视图"><Code size={14} /></button>
              <button className={viewMode === 'notebook' ? 'active' : ''} onClick={() => setViewMode('notebook')} title="Notebook 视图"><BookOpen size={14} /></button>
            </div>
          </div>
        </div>
        {explanation && (
          <div className={`file-summary ${!isDarkTheme ? 'light-theme' : ''}`}>
            <Lightbulb size={14} /> {explanation.summary}
          </div>
        )}
        {viewMode === 'notebook' && codeBlocks ? (
          <div className={`notebook-view ${!isDarkTheme ? 'light-theme' : ''}`}>
            {codeBlocks.map((block) => (
              <div key={block.idx} className="notebook-cell">
                <div className="cell-header">
                  <span className="cell-number">[{block.idx + 1}]</span>
                  <span className="cell-title">{block.title}</span>
                </div>
                {block.description && <div className="cell-description">{block.description}</div>}
                <div className="cell-code">
                  <Editor
                    height="auto"
                    language="python"
                    value={showComments ? block.code : stripComments(block.code)}
                    theme={isDarkTheme ? 'vs-dark' : 'light'}
                    onMount={(editor) => {
                      const h = Math.max(editor.getContentHeight(), 60);
                      editor.getDomNode().parentElement.style.height = `${h}px`;
                      editor.onDidContentSizeChange(() => {
                        const nh = Math.max(editor.getContentHeight(), 60);
                        editor.getDomNode().parentElement.style.height = `${nh}px`;
                        editor.layout();
                      });
                    }}
                    options={{
                      readOnly: true, minimap: { enabled: false }, fontSize: 13, lineHeight: 22,
                      lineNumbers: (num) => String(block.actualStartLine + num - 1),
                      scrollBeyondLastLine: false, wordWrap: 'on', automaticLayout: true, folding: false,
                      lineDecorationsWidth: 10, lineNumbersMinChars: 4,
                      scrollbar: { vertical: 'hidden', horizontal: 'hidden', handleMouseWheel: false, alwaysConsumeMouseWheel: false },
                      overviewRulerLanes: 0, hideCursorInOverviewRuler: true, overviewRulerBorder: false, domReadOnly: true,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={`editor-container ${!isDarkTheme ? 'light-theme' : ''}`}>
            <Editor
              height="60vh"
              language="python"
              value={codeBlocks ? (showComments ? codeBlocks.map(b => b.code).join('\n') : codeBlocks.map(b => stripComments(b.code)).join('\n')) : file.content}
              theme={isDarkTheme ? 'vs-dark' : 'light'}
              options={{ readOnly: true, minimap: { enabled: false }, fontSize: 14, lineNumbers: 'on', scrollBeyondLastLine: false, wordWrap: 'on', automaticLayout: true }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

// 第4层：做题（可交互）
export function QuizPreview() {
  const [currentChapter, setCurrentChapter] = useState(0);
  const [answers, setAnswers] = useState({});
  const [showResults, setShowResults] = useState({});

  const quizData = DEMO_QUIZ_DATA;

  const handleAnswer = (key, optionIdx, q) => {
    if (showResults[key]) return;
    setAnswers(prev => ({ ...prev, [key]: optionIdx }));
    setShowResults(prev => ({ ...prev, [key]: true }));
  };

  const handleFillblankSubmit = (key) => {
    setShowResults(prev => ({ ...prev, [key]: true }));
  };

  return (
    <div className="floor-preview quiz-preview">
      <section className="quiz-section">
        <h2><FileText size={20} /> 学习题目</h2>
        <div className="summary-box">
          <strong><Lightbulb size={16} /> 项目核心思想：</strong>
          <p>{quizData.summary}</p>
        </div>
        {DEMO_FILE_OVERVIEW && (
          <FileOverviewGraph
            allPyFiles={DEMO_FILE_OVERVIEW.allPyFiles}
            coreFiles={DEMO_FILE_OVERVIEW.coreFiles}
            dependencies={DEMO_FILE_OVERVIEW.dependencies}
            descriptions={DEMO_FILE_OVERVIEW.descriptions}
            loading={false}
          />
        )}
        <div className="chapter-tabs">
          {quizData.chapters.map((chapter, idx) => (
            <button key={idx} className={`chapter-tab ${currentChapter === idx ? 'active' : ''}`} onClick={() => setCurrentChapter(idx)}>
              {chapter.title}
            </button>
          ))}
        </div>
        {quizData.chapters[currentChapter]?.questions.map((q, qIdx) => {
          const key = `${currentChapter}-${qIdx}`;
          const userAnswer = answers[key];
          const showResult = showResults[key];
          const questionType = q.type || 'choice';
          const questionText = q.question.replace(/\\n/g, ' ');

          if (questionType === 'choice') {
            let options = q.options || [];
            if (typeof options === 'string') options = options.split(/[;；\n]/).map(s => s.trim()).filter(Boolean);
            return (
              <div key={qIdx} className="question-card">
                <div className="question-header"><h3>Q{qIdx + 1}. {questionText}</h3></div>
                <div className="options">
                  {options.map((option, oIdx) => {
                    let className = 'option';
                    if (showResult) {
                      if (oIdx === q.answer) className += ' correct';
                      else if (oIdx === userAnswer && userAnswer !== q.answer) className += ' wrong';
                    } else if (userAnswer === oIdx) className += ' selected';
                    return <button key={oIdx} className={className} onClick={() => handleAnswer(key, oIdx, q)} disabled={showResult}>{option}</button>;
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

          if (questionType === 'truefalse') {
            return (
              <div key={qIdx} className="question-card">
                <div className="question-header"><h3>Q{qIdx + 1}. [判断] {questionText}</h3></div>
                <div className="options truefalse-options">
                  {[true, false].map((val) => {
                    let className = 'option';
                    if (showResult) {
                      if (val === q.answer) className += ' correct';
                      else if (val === userAnswer && userAnswer !== q.answer) className += ' wrong';
                    } else if (userAnswer === val) className += ' selected';
                    return <button key={val.toString()} className={className} onClick={() => handleAnswer(key, val, q)} disabled={showResult}>{val ? <><Check size={14} /> 正确</> : <><X size={14} /> 错误</>}</button>;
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

          if (questionType === 'fillblank') {
            return (
              <div key={qIdx} className="question-card">
                <div className="question-header"><h3>Q{qIdx + 1}. [填空] {questionText}</h3></div>
                <div className="fillblank-input">
                  <input type="text" placeholder="输入答案..." value={userAnswer || ''} onChange={(e) => setAnswers(prev => ({ ...prev, [key]: e.target.value }))} disabled={showResult} />
                  {!showResult && <button className="submit-btn" onClick={() => handleFillblankSubmit(key)}>提交</button>}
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

          return null;
        })}
      </section>
    </div>
  );
}
