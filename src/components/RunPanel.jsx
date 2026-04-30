import { useState, useEffect } from 'react';
import { Play, X, Loader2, Terminal, AlertCircle } from 'lucide-react';
import { simulateCode } from '../api';

export default function RunPanel({
  code,
  filePath,
  externalResult,
  isExternalRunning,
  isDarkTheme,
  onClose,
}) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  // 如果有外部结果（选中代码运行），直接展示
  useEffect(() => {
    if (externalResult) setResult(externalResult);
  }, [externalResult]);

  const hasTopLevel = (() => {
    if (!code) return false;
    const lines = code.split('\n');
    let inBlock = false;
    let blockIndent = -1;
    for (const line of lines) {
      const trimmed = line.trimStart();
      const indent = line.length - trimmed.length;
      if (!trimmed || trimmed.startsWith('#')) continue;
      if (trimmed.startsWith('class ') || trimmed.match(/^(?:async\s+)?def\s/)) {
        inBlock = true; blockIndent = indent; continue;
      }
      if (inBlock && indent > blockIndent) continue;
      inBlock = false;
      if (!trimmed.startsWith('import ') && !trimmed.startsWith('from ') &&
          !trimmed.startsWith('@') && indent === 0) {
        if (trimmed.match(/^[A-Z_]+\s*=/) || trimmed.match(/^__\w+__\s*=/)) continue;
        return true;
      }
    }
    return false;
  })();

  const handleRunFile = async () => {
    if (!hasTopLevel) {
      setResult({
        success: true,
        output: null,
        explanation: '该文件仅包含类和函数定义，没有可直接执行的顶层代码。可以选中部分代码单独运行。'
      });
      return;
    }
    setRunning(true);
    setResult(null);
    try {
      const res = await simulateCode(code);
      setResult(res);
    } catch (err) {
      setResult({ success: false, error: err.message });
    } finally {
      setRunning(false);
    }
  };

  // 面板打开时如果没有外部结果且不是外部运行中，自动运行文件
  useEffect(() => {
    if (!externalResult && !isExternalRunning && !result && !running) {
      handleRunFile();
    }
  }, []);

  return (
    <div className={`run-panel ${!isDarkTheme ? 'light-theme' : ''}`}>
      <div className="run-toolbar">
        <div className="run-toolbar-left">
          <Terminal size={14} className="run-icon" />
          <span className="run-title">运行结果</span>
          <span className="run-file">{filePath?.split('/').pop()}</span>
        </div>
        <div className="run-toolbar-actions">
          {!running && (
            <button className="run-btn primary" onClick={handleRunFile} title="重新运行">
              <Play size={14} />
            </button>
          )}
          {running && (
            <span className="run-loading"><Loader2 size={14} className="spin" /> 运行中...</span>
          )}
          <button className="run-btn close" onClick={onClose} title="关闭">
            <X size={14} />
          </button>
        </div>
      </div>

      {result && (
        <div className="run-result">
          {result.success ? (
            result.output ? (
              <>
                <div className="run-result-header success"><Terminal size={14} /> 输出</div>
                <pre className="run-output">{result.output}</pre>
              </>
            ) : (
              <div className="run-no-output">
                {result.explanation || '运行完成，无输出'}
              </div>
            )
          ) : (
            <>
              <div className="run-result-header error"><AlertCircle size={14} /> 错误</div>
              <pre className="run-output error">{result.error}</pre>
            </>
          )}
          {result.explanation && result.output && (
            <div className="run-explanation">{result.explanation}</div>
          )}
        </div>
      )}

      {!result && (running || isExternalRunning) && (
        <div className="run-no-output">
          <Loader2 size={16} className="spin" style={{ marginRight: 6, verticalAlign: 'middle' }} />
          运行中，请稍候...
        </div>
      )}
    </div>
  );
}
