import { useState, useEffect, useRef, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import { MessageCircle, Bot, Check, Lightbulb, Maximize2, Minimize2, Code, BookOpen, Eye, EyeOff, Sun, Moon, GraduationCap, ArrowLeft, Play, X, GitBranch, Loader2, BarChart3 } from 'lucide-react';
import { getPrerequisites, simulateCode } from '../api';
import { useCallTree } from '../hooks/useCallTree';
import RunPanel from './RunPanel';
import TensorVisualizer from './TensorVisualizer';

export default function CodeEditor({
  codeFiles,
  activeFileIndex,
  loadingFilePath,
  currentExplanation,
  explaining,
  handleExplainFile,
  showChat,
  setShowChat,
  editorRef,
  explainBtnRef,
  chatBtnRef,
  isFullscreen,
  setIsFullscreen,
  isDemoMode,
  canExplain,
  demoPrerequisites,
  callTreeData,
  callTreeLoading,
  onFileNavigate,
  pendingNavigate,
  onPendingNavigateDone,
  onAskAI
}) {
  const [viewMode, setViewMode] = useState('code'); // 'code' | 'notebook' | 'prerequisites'
  const [showComments, setShowComments] = useState(true);
  const [isDarkTheme, setIsDarkTheme] = useState(true);
  const [isThemeTransitioning, setIsThemeTransitioning] = useState(false);
  const [prerequisites, setPrerequisites] = useState({}); // 按文件路径存储
  const [loadingPrerequisites, setLoadingPrerequisites] = useState(false);

  // 调用关系浮窗
  const {
    monacoEditorRef, callInfoPopup, setCallInfoPopup, handleEditorMount,
    navigateToFunction, getFuncCallInfo, resolveFilePath, filePathMatch
  } = useCallTree({ callTreeData, codeFiles, activeFileIndex, onFileNavigate, pendingNavigate, onPendingNavigateDone });

  // 模拟运行
  const [showRun, setShowRun] = useState(false);
  const [selectedCode, setSelectedCode] = useState('');
  const [selectionStartLine, setSelectionStartLine] = useState(1);
  const [selectionWidget, setSelectionWidget] = useState(null); // { top, left }
  const [selectionRunning, setSelectionRunning] = useState(false);
  const [selectionResult, setSelectionResult] = useState(null);

  // 可视化
  const [vizData, setVizData] = useState(null); // { steps: [...] } or null
  const [vizError, setVizError] = useState(''); // 不可可视化时的提示

  // 当解读完成后自动切换到 notebook 视图
  useEffect(() => {
    if (currentExplanation?.blocks && viewMode === 'code') {
      setViewMode('notebook');
    }
  }, [currentExplanation]);

  // 切换文件时重置视图模式
  useEffect(() => {
    if (viewMode !== 'prerequisites') {
      setViewMode(currentExplanation?.blocks ? 'notebook' : 'code');
    }
    // 切换文件时关闭运行面板
    setShowRun(false);
    setSelectedCode('');
  }, [activeFileIndex]);

  const currentFilePath = codeFiles[activeFileIndex]?.path;
  const currentPrerequisites = prerequisites[currentFilePath] || (isDemoMode && demoPrerequisites?.[currentFilePath]);

  // 关闭浮窗
  const closeCallInfoPopup = () => setCallInfoPopup(null);

  // 追踪编辑器选中的代码，鼠标松开后才显示浮动按钮
  useEffect(() => {
    const editor = monacoEditorRef.current;
    if (!editor) return;
    
    // 选区变化时只记录文本，不显示按钮（避免拖拽时按钮挡住鼠标）
    const selDisposable = editor.onDidChangeCursorSelection(() => {
      const selection = editor.getSelection();
      if (selection && !selection.isEmpty()) {
        const text = editor.getModel().getValueInRange(selection);
        if (text.trim()) {
          setSelectedCode(text.trim());
          setSelectionStartLine(selection.startLineNumber);
          // 先隐藏按钮，等 mouseup 再显示
          setSelectionWidget(null);
          return;
        }
      }
      setSelectedCode('');
      setSelectionWidget(null);
    });

    // mouseup 时如果有选中文本，显示浮动按钮
    const editorDom = editor.getDomNode();
    const handleMouseUp = () => {
      // 延迟一帧确保选区已更新
      requestAnimationFrame(() => {
        const selection = editor.getSelection();
        if (!selection || selection.isEmpty()) return;
        const text = editor.getModel().getValueInRange(selection);
        if (!text.trim()) return;
        
        try {
          // 用选区视觉上靠下的那个位置
          const startLine = selection.startLineNumber;
          const endLine = selection.endLineNumber;
          const bottomLine = Math.max(startLine, endLine);
          const pos = { lineNumber: bottomLine, column: 1 };
          const coords = editor.getScrolledVisiblePosition(pos);
          if (coords) {
            setSelectionWidget({ top: coords.top + 20, right: 16 });
          }
        } catch (e) {
          setSelectionWidget({ top: 60, right: 16 });
        }
      });
    };

    editorDom?.addEventListener('mouseup', handleMouseUp);
    
    return () => {
      selDisposable.dispose();
      editorDom?.removeEventListener('mouseup', handleMouseUp);
    };
  }, [monacoEditorRef.current]);

  // 运行选中代码
  const handleRunSelection = async () => {
    if (!selectedCode || selectionRunning) return;
    setSelectionRunning(true);
    setSelectionResult(null);
    setSelectionWidget(null);
    setShowRun(true); // 立刻打开面板显示 loading
    try {
      const res = await simulateCode(selectedCode);
      setSelectionResult(res);
    } catch (err) {
      setSelectionResult({ success: false, error: err.message });
    } finally {
      setSelectionRunning(false);
    }
  };

  // 问 AI：把选中代码发送到 Chat 侧栏
  const handleAskAI = () => {
    if (!selectedCode) return;
    setSelectionWidget(null);
    onAskAI?.(selectedCode);
  };

  // 可视化：解析选中代码中的 tensor/维度变化
  const handleVisualize = () => {
    if (!selectedCode) return;
    setSelectionWidget(null);
    const steps = parseTensorOps(selectedCode, selectionStartLine);
    if (steps.length > 0) {
      setVizData({ steps });
      setVizError('');
    } else {
      setVizError('选中的代码中没有检测到张量/维度变化操作（如 reshape、view、permute、conv、linear、matmul 等）。\n\n试试选中包含这类操作的代码段再点可视化。');
      setVizData(null);
    }
  };

  // 解析代码中的 tensor 操作
  const parseTensorOps = (code, startLine) => {
    const steps = [];
    const lines = code.split('\n');
    
    // 匹配常见的 tensor 操作模式
    const patterns = [
      // reshape / view: x.reshape(B, C, H, W) or x.view(...)
      { regex: /\.(?:reshape|view)\s*\(([^)]+)\)/i, type: 'reshape' },
      // permute / transpose: x.permute(0, 2, 1) or x.transpose(1, 2)
      { regex: /\.(?:permute|transpose)\s*\(([^)]+)\)/i, type: 'permute' },
      // squeeze / unsqueeze
      { regex: /\.(?:squeeze|unsqueeze)\s*\(([^)]*)\)/i, type: 'squeeze' },
      // flatten
      { regex: /\.flatten\s*\(([^)]*)\)/i, type: 'flatten' },
      // nn.Linear(in, out)
      { regex: /nn\.Linear\s*\(([^)]+)\)/i, type: 'linear' },
      // nn.Conv2d(in_ch, out_ch, kernel)
      { regex: /nn\.Conv[12]d\s*\(([^)]+)\)/i, type: 'conv' },
      // nn.BatchNorm / LayerNorm
      { regex: /nn\.(?:BatchNorm[12]d|LayerNorm)\s*\(([^)]+)\)/i, type: 'norm' },
      // matmul / @ / torch.mm / torch.bmm
      { regex: /(?:torch\.(?:matmul|mm|bmm)|@)\s*/i, type: 'matmul' },
      // cat / stack
      { regex: /torch\.(?:cat|stack)\s*\(([^)]*)\)/i, type: 'concat' },
      // nn.Embedding(num, dim)
      { regex: /nn\.Embedding\s*\(([^)]+)\)/i, type: 'embedding' },
      // softmax / attention
      { regex: /(?:F\.softmax|\.softmax|F\.scaled_dot_product_attention|attention)\s*\(/i, type: 'attention' },
      // nn.Dropout
      { regex: /nn\.Dropout\s*\(([^)]*)\)/i, type: 'dropout' },
      // nn.MaxPool / AvgPool
      { regex: /nn\.(?:Max|Avg)Pool[12]d\s*\(([^)]+)\)/i, type: 'pool' },
      // nn.ReLU / GELU / activation
      { regex: /nn\.(?:ReLU|GELU|SiLU|Sigmoid|Tanh|LeakyReLU)\s*\(/i, type: 'activation' },
      // .mean / .sum with dim
      { regex: /\.(?:mean|sum)\s*\(([^)]*)\)/i, type: 'reduce' },
      // expand / repeat / repeat_interleave
      { regex: /\.(?:expand|repeat|repeat_interleave)\s*\(([^)]+)\)/i, type: 'expand' },
      // chunk / split
      { regex: /(?:\.chunk|\.split|torch\.chunk|torch\.split)\s*\(([^)]+)\)/i, type: 'split' },
    ];
    
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      
      for (const { regex, type } of patterns) {
        const match = trimmed.match(regex);
        if (match) {
          steps.push({
            line: startLine + idx,
            code: trimmed,
            type,
            args: match[1]?.trim() || '',
            label: getOpLabel(type, match[1]?.trim() || '', trimmed),
          });
          break; // 每行只匹配一个操作
        }
      }
    });
    
    return steps;
  };

  // 获取操作的可读标签
  const getOpLabel = (type, args, code) => {
    const labels = {
      reshape: `Reshape → (${args})`,
      permute: `Permute → (${args})`,
      squeeze: args ? `Squeeze dim=${args}` : 'Squeeze',
      flatten: args ? `Flatten(${args})` : 'Flatten',
      linear: `Linear(${args})`,
      conv: `Conv(${args})`,
      norm: `Normalize(${args})`,
      matmul: 'MatMul',
      concat: 'Concat/Stack',
      embedding: `Embedding(${args})`,
      attention: 'Attention/Softmax',
      dropout: `Dropout(${args || '0.5'})`,
      pool: `Pool(${args})`,
      activation: code.match(/nn\.(\w+)/)?.[1] || 'Activation',
      reduce: `Reduce(${args})`,
      expand: `Expand(${args})`,
      split: `Split(${args})`,
    };
    return labels[type] || type;
  };

  // 演示模式下是否可以使用前置知识（只有第一个文件可用）
  const canUsePrerequisites = !isDemoMode || activeFileIndex === 0;

  // 获取前置知识
  const handleGetPrerequisites = async () => {
    const file = codeFiles[activeFileIndex];
    
    // 演示模式下只有第一个文件可用
    if (isDemoMode && activeFileIndex !== 0) {
      return;
    }
    
    if (!file || currentPrerequisites) {
      setViewMode('prerequisites');
      return;
    }
    
    setLoadingPrerequisites(true);
    try {
      const data = await getPrerequisites(file.path, file.content);
      setPrerequisites(prev => ({ ...prev, [file.path]: data.prerequisites }));
      setViewMode('prerequisites');
    } catch (err) {
      console.error('获取前置知识失败:', err);
    } finally {
      setLoadingPrerequisites(false);
    }
  };

  const toggleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
    document.body.style.overflow = !isFullscreen ? 'hidden' : '';
  };

  const handleThemeToggle = () => {
    setIsThemeTransitioning(true);
    setTimeout(() => {
      setIsDarkTheme(!isDarkTheme);
      setTimeout(() => setIsThemeTransitioning(false), 300);
    }, 150);
  };

  const stripComments = (code) => {
    return code.split('\n').map(line => {
      let inString = false;
      let stringChar = '';
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if ((char === '"' || char === "'") && (i === 0 || line[i-1] !== '\\')) {
          if (!inString) {
            inString = true;
            stringChar = char;
          } else if (char === stringChar) {
            inString = false;
          }
        }
        if (char === '#' && !inString) {
          return line.substring(0, i).trimEnd();
        }
      }
      return line;
    }).join('\n');
  };

  const getCodeBlocks = () => {
    if (!currentExplanation?.blocks || !codeFiles[activeFileIndex]) return null;
    
    const fileContent = codeFiles[activeFileIndex].content;
    const allLines = fileContent.split('\n');
    
    return currentExplanation.blocks.map((block, idx) => {
      const startLine = Math.max(1, block.startLine || 1);
      const endLine = Math.min(allLines.length, block.endLine || allLines.length);
      const startIdx = startLine - 1;
      const endIdx = endLine;
      const codeLines = [...allLines.slice(startIdx, endIdx)];
      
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

  // 分类图标和颜色
  const categoryConfig = {
    concept: { label: '概念', color: '#00d4ff' },
    math: { label: '数学', color: '#f59e0b' },
    api: { label: 'API', color: '#10b981' },
    domain: { label: '领域', color: '#8b5cf6' }
  };

  // 复制代码并打开 Colab
  const [editedCodes, setEditedCodes] = useState({}); // 存储用户编辑的代码
  const [runningIdx, setRunningIdx] = useState(null); // 正在运行的代码块索引
  const [codeOutputs, setCodeOutputs] = useState({}); // 存储运行结果
  
  // 运行代码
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
  
  // 获取当前代码（用户编辑过的或原始的）
  const getCode = (idx, originalCode) => {
    return editedCodes[idx] !== undefined ? editedCodes[idx] : originalCode;
  };

  return (
    <div className="code-main">
      <div className="code-editor-wrapper">
        <div className="editor-header">
          {viewMode === 'prerequisites' ? (
            <>
              <button className="back-btn" onClick={() => setViewMode(currentExplanation?.blocks ? 'notebook' : 'code')}>
                <ArrowLeft size={14} /> 返回代码
              </button>
              <span className="prereq-title">前置知识 - {codeFiles[activeFileIndex]?.path}</span>
            </>
          ) : (
            <>
              <span>{codeFiles[activeFileIndex]?.path}</span>
              <div className="editor-actions">
                {callTreeLoading && (
                  <span className="calltree-status loading" title="正在分析函数调用关系...">
                    <Loader2 size={14} className="spin" /> 调用树
                  </span>
                )}
                {!callTreeLoading && callTreeData && (
                  <span className="calltree-status ready" title="函数调用关系已就绪，在代码视图中查看">
                    <GitBranch size={14} /> 调用树
                  </span>
                )}
                <div className={`theme-switch ${isDarkTheme ? 'dark' : 'light'} ${isThemeTransitioning ? 'transitioning' : ''}`} onClick={handleThemeToggle} title={isDarkTheme ? '切换到亮色主题' : '切换到暗色主题'}>
                  <div className="switch-track">
                    <Sun size={12} className="switch-icon sun" />
                    <Moon size={12} className="switch-icon moon" />
                    <div className="switch-thumb" />
                  </div>
                </div>
                <button 
                  className={`run-toggle-btn ${showRun ? 'active' : ''}`}
                  onClick={() => setShowRun(!showRun)}
                  title="模拟运行"
                >
                  <Play size={14} />
                </button>
                
                {currentExplanation?.blocks && (
                  <>
                    <button className={`comment-toggle ${showComments ? 'active' : ''}`} onClick={() => setShowComments(!showComments)} title={showComments ? '隐藏注释' : '显示注释'}>
                      {showComments ? <Eye size={14} /> : <EyeOff size={14} />}
                    </button>
                    <div className="view-toggle">
                      <button className={viewMode === 'code' ? 'active' : ''} onClick={() => setViewMode('code')} title="代码视图">
                        <Code size={14} />
                      </button>
                      <button className={viewMode === 'notebook' ? 'active' : ''} onClick={() => setViewMode('notebook')} title="Notebook 视图">
                        <BookOpen size={14} />
                      </button>
                    </div>
                  </>
                )}
                <button 
                  className={`prereq-btn ${isDemoMode && !canUsePrerequisites ? 'demo-disabled-hint' : ''}`} 
                  onClick={handleGetPrerequisites} 
                  disabled={loadingPrerequisites || (isDemoMode && !canUsePrerequisites)}
                  title={isDemoMode && !canUsePrerequisites ? '演示模式下仅第一个文件支持前置知识' : ''}
                >
                  {loadingPrerequisites ? '生成中...' : currentPrerequisites ? <><Check size={14} /> 前置知识</> : <><GraduationCap size={14} /> 前置知识</>}
                </button>
                <button className={`chat-btn ${showChat ? 'active' : ''}`} onClick={() => setShowChat(!showChat)} ref={chatBtnRef}>
                  <MessageCircle size={14} /> AI 对话 {isDemoMode && <span style={{ fontSize: '10px', opacity: 0.7 }}>(演示)</span>}
                </button>
                <button 
                  ref={explainBtnRef} 
                  className={`explain-btn ${isDemoMode && !canExplain ? 'demo-disabled-hint' : ''}`} 
                  onClick={handleExplainFile} 
                  disabled={explaining || currentExplanation || (isDemoMode && !canExplain)}
                  title={isDemoMode && !canExplain ? '演示模式下仅第一个文件支持 AI 解读' : ''}
                >
                  {explaining ? '解读中...' : currentExplanation ? <><Check size={14} /> 已解读</> : <><Bot size={14} /> AI 解读</>}
                </button>
              </div>
            </>
          )}
        </div>
        
        {viewMode !== 'prerequisites' && currentExplanation && (
          <div className={`file-summary ${!isDarkTheme ? 'light-theme' : ''}`}>
            <Lightbulb size={14} /> {currentExplanation.summary}
          </div>
        )}
        
        {loadingFilePath && codeFiles[activeFileIndex]?.path === loadingFilePath ? (
          <div className="editor-loading">
            <div className="loading-spinner"></div>
            <p>加载文件中...</p>
          </div>
        ) : viewMode === 'prerequisites' ? (
          <div className={`prerequisites-view ${!isDarkTheme ? 'light-theme' : ''}`} ref={editorRef}>
            {loadingPrerequisites ? (
              <div className="editor-loading">
                <div className="loading-spinner"></div>
                <p>正在分析代码，生成前置知识...</p>
              </div>
            ) : currentPrerequisites ? (
              currentPrerequisites.map((item, idx) => (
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
                          <button 
                            className="run-btn" 
                            onClick={() => handleRunCode(getCode(idx, item.code), idx)}
                            disabled={runningIdx === idx}
                          >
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
                            const contentHeight = Math.max(editor.getContentHeight(), 40);
                            editor.getDomNode().parentElement.style.height = `${contentHeight}px`;
                            editor.onDidContentSizeChange(() => {
                              const newHeight = Math.max(editor.getContentHeight(), 40);
                              editor.getDomNode().parentElement.style.height = `${newHeight}px`;
                              editor.layout();
                            });
                          }}
                          options={{
                            minimap: { enabled: false },
                            fontSize: 13,
                            lineHeight: 20,
                            lineNumbers: 'on',
                            lineNumbersMinChars: 3,
                            scrollBeyondLastLine: false,
                            wordWrap: 'on',
                            automaticLayout: true,
                            folding: false,
                            scrollbar: { vertical: 'hidden', horizontal: 'hidden', handleMouseWheel: false },
                            overviewRulerLanes: 0,
                          }}
                        />
                      </div>
                      {codeOutputs[idx] && (
                        <div className={`code-output ${codeOutputs[idx].success ? 'success' : 'error'}`}>
                          <div className="output-header">{codeOutputs[idx].success ? '输出结果' : '错误'}</div>
                          <pre>{codeOutputs[idx].success ? codeOutputs[idx].output : codeOutputs[idx].error}</pre>
                          {codeOutputs[idx].explanation && (
                            <div className="output-explanation">{codeOutputs[idx].explanation}</div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="prereq-empty">点击"前置知识"按钮生成</div>
            )}
            <button className="fullscreen-btn" onClick={toggleFullscreen} title={isFullscreen ? '退出全屏' : '全屏'}>
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
          </div>
        ) : viewMode === 'notebook' && codeBlocks ? (
          <div className={`notebook-view ${!isDarkTheme ? 'light-theme' : ''} ${isThemeTransitioning ? 'theme-transitioning' : ''}`} ref={editorRef}>
            {codeBlocks.map((block) => {
              return (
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
                      const contentHeight = Math.max(editor.getContentHeight(), 60);
                      editor.getDomNode().parentElement.style.height = `${contentHeight}px`;
                      editor.onDidContentSizeChange(() => {
                        const newHeight = Math.max(editor.getContentHeight(), 60);
                        editor.getDomNode().parentElement.style.height = `${newHeight}px`;
                        editor.layout();
                      });
                    }}
                    options={{
                      readOnly: true,
                      minimap: { enabled: false },
                      fontSize: 13,
                      lineHeight: 22,
                      lineNumbers: (num) => String(block.actualStartLine + num - 1),
                      scrollBeyondLastLine: false,
                      wordWrap: 'on',
                      automaticLayout: true,
                      folding: false,
                      lineDecorationsWidth: 10,
                      lineNumbersMinChars: 4,
                      scrollbar: { vertical: 'hidden', horizontal: 'hidden', handleMouseWheel: false, alwaysConsumeMouseWheel: false },
                      overviewRulerLanes: 0,
                      hideCursorInOverviewRuler: true,
                      overviewRulerBorder: false,
                      domReadOnly: true,
                    }}
                  />
                </div>
              </div>
              );
            })}
            {/* 调用关系浮窗仅在代码视图显示 */}
            <button className="fullscreen-btn" onClick={toggleFullscreen} title={isFullscreen ? '退出全屏' : '全屏'}>
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
          </div>
        ) : (
          <div className={`editor-container ${!isDarkTheme ? 'light-theme' : ''} ${isThemeTransitioning ? 'theme-transitioning' : ''}`} ref={editorRef}>
            <Editor
              height="100%"
              language="python"
              value={codeFiles[activeFileIndex] ? (codeBlocks ? (showComments ? codeBlocks.map(b => b.code).join('\n') : codeBlocks.map(b => stripComments(b.code)).join('\n')) : codeFiles[activeFileIndex].content) : ''}
              theme={isDarkTheme ? 'vs-dark' : 'light'}
              onMount={(editor, monaco) => {
                handleEditorMount(editor, monaco);
              }}
              options={{ readOnly: true, minimap: { enabled: false }, fontSize: 14, lineNumbers: 'on', scrollBeyondLastLine: false, wordWrap: 'on', automaticLayout: true }}
            />
            {/* 调用关系浮窗 */}
            {callInfoPopup && (
              <div className="call-info-popup" style={{ top: 48, right: 16 }}>
                <div className="call-info-header">
                  <span className="call-info-func-name">
                    {callInfoPopup.data.className ? `${callInfoPopup.data.className}.` : ''}{callInfoPopup.funcName}
                  </span>
                  <button className="call-info-close" onClick={closeCallInfoPopup}><X size={14} /></button>
                </div>
                {callInfoPopup.data.description && (
                  <div className="call-info-desc">{callInfoPopup.data.description}</div>
                )}
                {callInfoPopup.data.params?.length > 0 && (
                  <div className="call-info-params">
                    参数: {callInfoPopup.data.params.join(', ')}
                  </div>
                )}
                {callInfoPopup.data.callsDetail?.length > 0 && (
                  <div className="call-info-section">
                    <div className="call-info-section-title">↓ 调用了</div>
                    {callInfoPopup.data.callsDetail.map((fn, i) => (
                      <div key={i} className="call-info-item" onClick={() => navigateToFunction(fn)}>
                        <span className="call-info-item-name">{fn.className ? `${fn.className}.` : ''}{fn.name}</span>
                        <span className="call-info-item-file">{fn.file?.split('/').pop()}</span>
                      </div>
                    ))}
                  </div>
                )}
                {callInfoPopup.data.calledByDetail?.length > 0 && (
                  <div className="call-info-section">
                    <div className="call-info-section-title">↑ 被调用</div>
                    {callInfoPopup.data.calledByDetail.map((fn, i) => (
                      <div key={i} className="call-info-item" onClick={() => navigateToFunction(fn)}>
                        <span className="call-info-item-name">{fn.className ? `${fn.className}.` : ''}{fn.name}</span>
                        <span className="call-info-item-file">{fn.file?.split('/').pop()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {/* 选中代码浮动操作按钮 - 固定在右侧竖直排列 */}
            {selectedCode && selectionWidget && (
              <div className="selection-actions">
                <button 
                  className="selection-action-btn run" 
                  onClick={handleRunSelection}
                  disabled={selectionRunning}
                  title="模拟运行选中代码"
                >
                  {selectionRunning ? <Loader2 size={12} className="spin" /> : '▶ 运行'}
                </button>
                <button 
                  className="selection-action-btn visualize" 
                  onClick={handleVisualize}
                  title="可视化选中代码"
                >
                  可视化
                </button>
                <button 
                  className="selection-action-btn ask" 
                  onClick={handleAskAI}
                  title="向 AI 提问选中代码"
                >
                  问 AI
                </button>
              </div>
            )}
            <button className="fullscreen-btn" onClick={toggleFullscreen} title={isFullscreen ? '退出全屏' : '全屏'}>
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
          </div>
        )}
      </div>
      {showRun && (
        <RunPanel
          code={codeFiles[activeFileIndex]?.content || ''}
          filePath={codeFiles[activeFileIndex]?.path || ''}
          externalResult={selectionResult}
          isExternalRunning={selectionRunning}
          isDarkTheme={isDarkTheme}
          onClose={() => { setShowRun(false); setSelectionResult(null); }}
        />
      )}
      {/* 可视化弹窗 */}
      {vizData && (
        <TensorVisualizer data={vizData} onClose={() => setVizData(null)} />
      )}
      {/* 不可可视化提示 */}
      {vizError && (
        <div className="viz-error-overlay" onClick={() => setVizError('')}>
          <div className="viz-error-modal" onClick={e => e.stopPropagation()}>
            <div className="viz-error-header">
              <BarChart3 size={18} />
              <span>可视化提示</span>
              <button onClick={() => setVizError('')}><X size={16} /></button>
            </div>
            <div className="viz-error-body">{vizError}</div>
          </div>
        </div>
      )}
    </div>
  );
}
