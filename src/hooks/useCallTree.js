// 调用树相关逻辑：函数查找、CodeLens、导航
import { useState, useEffect, useRef, useCallback } from 'react';

export function useCallTree({ callTreeData, codeFiles, activeFileIndex, onFileNavigate, pendingNavigate, onPendingNavigateDone }) {
  const [callInfoPopup, setCallInfoPopup] = useState(null);
  const monacoEditorRef = useRef(null);
  const codeLensProviderRef = useRef(null);
  const calltreeCommandIdRef = useRef(null);
  const codeLensChangeEmitterRef = useRef(null);
  const [editorMounted, setEditorMounted] = useState(false);

  const currentFilePath = codeFiles[activeFileIndex]?.path;

  // 文件路径模糊匹配
  const filePathMatch = useCallback((aiPath, realPath) => {
    if (!aiPath || !realPath) return false;
    if (aiPath === realPath) return true;
    const aiName = aiPath.split('/').pop();
    const realName = realPath.split('/').pop();
    if (aiName === realName) return true;
    return realPath.endsWith(aiPath) || aiPath.endsWith(realPath);
  }, []);

  const resolveFilePath = useCallback((aiPath) => {
    if (!aiPath) return null;
    const exact = codeFiles.find(f => f.path === aiPath);
    if (exact) return exact.path;
    const fuzzy = codeFiles.find(f => filePathMatch(aiPath, f.path));
    return fuzzy ? fuzzy.path : aiPath;
  }, [codeFiles, filePathMatch]);

  // 从 callTreeData 中查找函数调用信息
  const getFuncCallInfo = useCallback((funcKey) => {
    if (!callTreeData?.features) return null;
    const calls = [], calledBy = [];
    let funcInfo = null;
    const [queryClass, queryName] = funcKey.includes('.') ? funcKey.split('.') : [null, funcKey];

    // 精确匹配
    for (const feature of callTreeData.features) {
      for (const fn of feature.functions) {
        const isMatch = queryClass
          ? (fn.className === queryClass && fn.name === queryName)
          : (fn.name === funcKey && !fn.className);
        if (isMatch) { funcInfo = fn; break; }
      }
      if (funcInfo) break;
    }
    // 忽略大小写匹配类名
    if (!funcInfo && queryClass) {
      const qcLower = queryClass.toLowerCase();
      for (const feature of callTreeData.features) {
        for (const fn of feature.functions) {
          if (fn.className?.toLowerCase() === qcLower && fn.name === queryName) { funcInfo = fn; break; }
        }
        if (funcInfo) break;
      }
    }
    // fallback 按名字匹配
    if (!funcInfo && !queryClass) {
      for (const feature of callTreeData.features) {
        for (const fn of feature.functions) { if (fn.name === funcKey) { funcInfo = fn; break; } }
        if (funcInfo) break;
      }
    }
    if (!funcInfo) return null;

    // 找出它调用了谁
    for (const callName of (funcInfo.calls || [])) {
      let found = false;
      const [cClass, cName] = callName.includes('.') ? callName.split('.') : [null, callName];
      for (const feature of callTreeData.features) {
        const target = cClass
          ? feature.functions.find(f => f.className === cClass && f.name === cName)
          : feature.functions.find(f => f.name === callName);
        if (target) { calls.push({ name: target.name, file: target.file, description: target.description, className: target.className }); found = true; break; }
      }
      if (!found && !cClass) {
        for (const feature of callTreeData.features) {
          const target = feature.functions.find(f => f.className === callName && f.name === '__init__');
          if (target) { calls.push({ name: target.name, file: target.file, description: target.description, className: target.className }); found = true; break; }
        }
      }
      if (!found && cClass) {
        for (const feature of callTreeData.features) {
          const target = feature.functions.find(f => f.name === cName);
          if (target) { calls.push({ name: target.name, file: target.file, description: target.description, className: target.className }); break; }
        }
      }
    }

    const uniqueCalls = [];
    const seenCalls = new Set();
    for (const c of calls) { const key = `${c.className || ''}.${c.name}.${c.file}`; if (!seenCalls.has(key)) { seenCalls.add(key); uniqueCalls.push(c); } }

    // 找出谁调用了它
    if (funcInfo.calledBy?.length) {
      for (const callerKey of funcInfo.calledBy) {
        const [cClass, cName] = callerKey.includes('.') ? callerKey.split('.') : [null, callerKey];
        let found = false;
        for (const feature of callTreeData.features) {
          const caller = feature.functions.find(f => cClass ? (f.className === cClass && f.name === cName) : (f.name === cName && !f.className));
          if (caller) { calledBy.push({ name: caller.name, file: caller.file, description: caller.description, className: caller.className }); found = true; break; }
        }
        if (!found && !cClass) {
          for (const feature of callTreeData.features) {
            const caller = feature.functions.find(f => f.className === callerKey && f.name === '__init__');
            if (caller) { calledBy.push({ name: caller.name, file: caller.file, description: caller.description, className: caller.className }); break; }
          }
        }
      }
    } else {
      const funcFullName = funcInfo.className ? `${funcInfo.className}.${funcInfo.name}` : funcInfo.name;
      for (const feature of callTreeData.features) {
        for (const fn of feature.functions) {
          if ((fn.calls || []).some(c => c === funcInfo.name || c === funcFullName)) {
            calledBy.push({ name: fn.name, file: fn.file, description: fn.description, className: fn.className });
          }
        }
      }
    }
    return { ...funcInfo, callsDetail: uniqueCalls, calledByDetail: calledBy };
  }, [callTreeData]);

  // 获取当前文件中所有函数的行号映射
  const getFuncLineMap = useCallback(() => {
    const file = codeFiles[activeFileIndex];
    if (!file || !callTreeData?.features) return {};
    const lines = file.content.split('\n');
    const funcMap = {};
    const knownFuncs = new Map();
    for (const feature of callTreeData.features) {
      for (const fn of feature.functions) {
        if (filePathMatch(fn.file, file.path)) {
          const key = fn.className ? `${fn.className}.${fn.name}` : fn.name;
          knownFuncs.set(fn.name, [...(knownFuncs.get(fn.name) || []), { className: fn.className, key }]);
        }
      }
    }
    let currentClass = null, classIndent = -1;
    lines.forEach((line, idx) => {
      const indent = line.length - line.trimStart().length;
      const trimmed = line.trimStart();
      const classMatch = trimmed.match(/^class\s+(\w+)\s*[\(:]/);
      if (classMatch) { currentClass = classMatch[1]; classIndent = indent; return; }
      if (!trimmed || trimmed.startsWith('#')) return;
      if (currentClass && indent <= classIndent) { currentClass = null; classIndent = -1; }
      const defMatch = trimmed.match(/^(?:async\s+)?def\s+(\w+)\s*\(/);
      if (defMatch) {
        const entries = knownFuncs.get(defMatch[1]);
        if (entries) {
          const scoped = currentClass ? entries.find(e => e.className === currentClass) : entries.find(e => !e.className);
          funcMap[idx + 1] = (scoped || entries[0]).key;
        }
      }
    });
    return funcMap;
  }, [codeFiles, activeFileIndex, callTreeData, filePathMatch]);

  const getFuncCallInfoRef = useRef(getFuncCallInfo);
  const getFuncLineMapRef = useRef(getFuncLineMap);
  getFuncCallInfoRef.current = getFuncCallInfo;
  getFuncLineMapRef.current = getFuncLineMap;

  const handleEditorMount = useCallback((editor, monaco) => {
    monacoEditorRef.current = editor;
    editor._monaco = monaco;
    calltreeCommandIdRef.current = null;
    setEditorMounted(prev => !prev);
  }, []);

  // 注册 CodeLens provider
  useEffect(() => {
    if (!monacoEditorRef.current || !callTreeData) return;
    const editor = monacoEditorRef.current;
    const monaco = editor._monaco;
    if (!monaco) return;
    if (codeLensProviderRef.current) { codeLensProviderRef.current.dispose(); codeLensProviderRef.current = null; }
    if (!calltreeCommandIdRef.current) {
      calltreeCommandIdRef.current = editor.addCommand(0, (_, funcKey) => {
        const info = getFuncCallInfoRef.current(funcKey);
        if (!info) return;
        const displayName = funcKey.includes('.') ? funcKey.split('.').pop() : funcKey;
        setCallInfoPopup({ funcName: displayName, data: info });
      });
    }
    const cmdId = calltreeCommandIdRef.current;
    const emitter = new monaco.Emitter();
    codeLensChangeEmitterRef.current = emitter;
    codeLensProviderRef.current = monaco.languages.registerCodeLensProvider('python', {
      onDidChange: emitter.event,
      provideCodeLenses: () => {
        const currentFuncLineMap = getFuncLineMapRef.current();
        if (!cmdId) return { lenses: [], dispose: () => {} };
        const lenses = [];
        for (const [lineStr, funcKey] of Object.entries(currentFuncLineMap)) {
          const lineNum = parseInt(lineStr);
          const info = getFuncCallInfoRef.current(funcKey);
          if (!info) continue;
          const callsCount = info.callsDetail?.length || 0;
          const calledByCount = info.calledByDetail?.length || 0;
          if (callsCount === 0 && calledByCount === 0) continue;
          const parts = [];
          if (calledByCount > 0) parts.push(`↑ 被 ${calledByCount} 处调用`);
          if (callsCount > 0) parts.push(`↓ 调用了 ${callsCount} 个函数`);
          lenses.push({ range: new monaco.Range(lineNum, 1, lineNum, 1), command: { id: cmdId, title: parts.join('  |  '), arguments: [funcKey, lineNum] } });
        }
        return { lenses, dispose: () => {} };
      },
      resolveCodeLens: (_, lens) => lens
    });
    return () => { if (codeLensProviderRef.current) { codeLensProviderRef.current.dispose(); codeLensProviderRef.current = null; } emitter.dispose(); codeLensChangeEmitterRef.current = null; };
  }, [callTreeData, editorMounted]);

  // 文件切换时刷新 CodeLens
  useEffect(() => {
    if (!codeLensChangeEmitterRef.current || !callTreeData) return;
    const timer = setTimeout(() => { codeLensChangeEmitterRef.current?.fire(); }, 50);
    return () => clearTimeout(timer);
  }, [activeFileIndex, callTreeData]);

  // 在文件内容中查找函数定义的行号
  const findFuncLineInContent = useCallback((content, funcName, className) => {
    const lines = content.split('\n');
    let currentClass = null, classIndent = -1;
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trimStart();
      const indent = lines[i].length - trimmed.length;
      if (!trimmed || trimmed.startsWith('#')) continue;
      const classMatch = trimmed.match(/^class\s+(\w+)\s*[\(:]/);
      if (classMatch) { currentClass = classMatch[1]; classIndent = indent; continue; }
      if (currentClass && indent <= classIndent) { currentClass = null; classIndent = -1; }
      const defMatch = trimmed.match(/^(?:async\s+)?def\s+(\w+)\s*\(/);
      if (defMatch && defMatch[1] === funcName) { if (!className || currentClass === className) return i + 1; }
    }
    return -1;
  }, []);

  // 跳转到函数位置
  const navigateToFunction = useCallback((fn) => {
    setCallInfoPopup(null);
    const targetFile = resolveFilePath(fn.file);
    const isSameFile = filePathMatch(fn.file, currentFilePath);
    if (isSameFile && monacoEditorRef.current) {
      const file = codeFiles[activeFileIndex];
      if (file) {
        const line = findFuncLineInContent(file.content, fn.name, fn.className);
        if (line > 0) { monacoEditorRef.current.revealLineInCenter(line); monacoEditorRef.current.setPosition({ lineNumber: line, column: 1 }); }
      }
    } else if (targetFile) { onFileNavigate?.(targetFile, { name: fn.name, className: fn.className }); }
  }, [currentFilePath, codeFiles, activeFileIndex, filePathMatch, resolveFilePath, onFileNavigate, findFuncLineInContent]);

  // 跨文件跳转后定位
  useEffect(() => {
    if (!pendingNavigate || !monacoEditorRef.current) return;
    const file = codeFiles[activeFileIndex];
    if (!file || file.content === '// 加载中...') return;
    const line = findFuncLineInContent(file.content, pendingNavigate.name, pendingNavigate.className);
    if (line > 0) { setTimeout(() => { monacoEditorRef.current?.revealLineInCenter(line); monacoEditorRef.current?.setPosition({ lineNumber: line, column: 1 }); }, 100); }
    onPendingNavigateDone?.();
  }, [activeFileIndex, pendingNavigate, codeFiles, findFuncLineInContent, onPendingNavigateDone]);

  // 切换文件时关闭浮窗
  useEffect(() => { setCallInfoPopup(null); }, [activeFileIndex]);

  return { monacoEditorRef, callInfoPopup, setCallInfoPopup, handleEditorMount, navigateToFunction, getFuncCallInfo, resolveFilePath, filePathMatch };
}
