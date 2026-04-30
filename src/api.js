const API_BASE = import.meta.env.VITE_API_BASE || '';

function authHeaders(extra = {}) {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json', ...extra };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export async function searchGitHubProjects(query) {
  const response = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(query)}`);
  const data = await response.json();
  
  if (data.error) {
    throw new Error(data.error);
  }
  
  return data.items || [];
}

export async function getRepoCode(owner, repo, onStatus) {
  onStatus?.('正在获取项目代码...');
  
  const response = await fetch(`${API_BASE}/api/repo/code?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}`, {
    headers: authHeaders(),
  });
  const data = await response.json();
  
  if (data.error) {
    throw new Error(data.error);
  }
  
  return data;
}

export async function getFileContent(owner, repo, filePath, branch) {
  const response = await fetch(`${API_BASE}/api/file/content?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}&path=${encodeURIComponent(filePath)}&branch=${encodeURIComponent(branch)}`);
  const data = await response.json();
  
  if (data.error) {
    throw new Error(data.error);
  }
  
  return data.content;
}

export async function analyzeAndGenerateQuiz(codeFiles, repoName, onProgress) {
  onProgress?.('正在分析项目结构...');
  
  const structureRes = await fetch(`${API_BASE}/api/quiz/structure`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ codeFiles, repoName })
  });
  
  if (!structureRes.ok) {
    const err = await structureRes.json();
    throw new Error(err.error || '分析结构失败');
  }
  
  const structure = await structureRes.json();
  
  if (!structure.chapterTitles || structure.chapterTitles.length === 0) {
    throw new Error('未能生成章节结构');
  }
  
  onProgress?.(`已识别 ${structure.chapterTitles.length} 个章节，开始生成题目...`);
  
  const chapters = [];
  
  for (let i = 0; i < structure.chapterTitles.length; i++) {
    const chapterInfo = structure.chapterTitles[i];
    onProgress?.(`正在生成第 ${i + 1}/${structure.chapterTitles.length} 章：${chapterInfo.title}...`);
    
    const chapterRes = await fetch(`${API_BASE}/api/quiz/chapter`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        codeFiles,
        repoName,
        chapterInfo,
        projectSummary: structure.summary
      })
    });
    
    if (!chapterRes.ok) {
      const errData = await chapterRes.json().catch(() => ({}));
      console.error(`第 ${i + 1} 章生成失败:`, errData.error || '未知错误');
      if (errData.raw) {
        console.error('原始内容:', errData.raw);
      }
      continue;
    }
    
    // 后端已处理好流式响应，直接返回 JSON
    const chapterData = await chapterRes.json();
    let questions = chapterData.questions || [];
    
    chapters.push({
      title: chapterInfo.title,
      relatedFiles: chapterInfo.relatedFiles,
      questions
    });
    
    onProgress?.(`第 ${i + 1} 章完成，已生成 ${questions.length} 道题目`);
  }
  
  const totalQuestions = chapters.reduce((sum, c) => sum + (c.questions?.length || 0), 0);
  onProgress?.(`生成完成！共 ${chapters.length} 个章节，${totalQuestions} 道题目`);
  
  return {
    summary: structure.summary,
    fileOverview: structure.fileOverview,
    chapters
  };
}


export async function explainFile(filePath, content, onProgress, repoName) {
  const response = await fetch(`${API_BASE}/api/file/explain`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ filePath, content, repoName })
  });

  // 缓存命中时返回的是普通 JSON，不是流式
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await response.json();
    if (data.error) throw new Error(data.error);
    return data;
  }
  
  // 流式读取
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let result = null;
  let buffer = '';
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || ''; // 保留不完整的行
    
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const jsonStr = line.slice(6).trim();
        if (!jsonStr) continue;
        
        try {
          const data = JSON.parse(jsonStr);
          if (data.chunk) {
            onProgress?.(data.chunk);
          }
          if (data.done && data.result) {
            result = data.result;
          }
          if (data.error) {
            throw new Error(data.error);
          }
        } catch (e) {
          // 只抛出非 JSON 解析错误
          if (e.message && !e.message.includes('JSON') && !e.message.includes('Unexpected token')) {
            throw e;
          }
        }
      }
    }
  }
  
  // 处理最后的 buffer
  if (buffer.startsWith('data: ')) {
    try {
      const data = JSON.parse(buffer.slice(6).trim());
      if (data.done && data.result) {
        result = data.result;
      }
    } catch (e) {}
  }
  
  if (!result) {
    throw new Error('AI 解读失败');
  }
  
  return result;
}

export async function judgeCodeAnswer(question, correctAnswer, userAnswer) {
  const response = await fetch(`${API_BASE}/api/judge/code`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ question, correctAnswer, userAnswer })
  });
  
  const data = await response.json();
  
  if (data.error) {
    throw new Error(data.error);
  }
  
  return data;
}

export async function chatAboutCode(filePath, fileContent, chatHistory, message, onChunk, repoName, allFiles) {
  const response = await fetch(`${API_BASE}/api/chat/code`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ filePath, fileContent, chatHistory, message, repoName, allFiles })
  });
  
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error || '请求失败');
  }
  
  // 流式读取
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullContent = '';
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    
    const chunk = decoder.decode(value);
    const lines = chunk.split('\n');
    
    for (const line of lines) {
      if (line.startsWith('data: ') && line !== 'data: [DONE]') {
        try {
          const data = JSON.parse(line.slice(6));
          const content = data.choices?.[0]?.delta?.content;
          if (content) {
            fullContent += content;
            onChunk?.(fullContent);
          }
        } catch (e) {
          // 忽略解析错误
        }
      }
    }
  }
  
  return fullContent;
}


export function generateCallTree(codeFiles) {
  const allFunctions = [];

  for (const file of codeFiles) {
    const lines = file.content.split('\n');
    let currentClass = null;
    let classIndent = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trimStart();
      const indent = line.length - trimmed.length;

      // class 定义
      const classMatch = trimmed.match(/^class\s+(\w+)\s*[\(:]/);
      if (classMatch) {
        currentClass = classMatch[1];
        classIndent = indent;
        continue;
      }

      // 退出 class 作用域
      if (currentClass && trimmed && !trimmed.startsWith('#') && indent <= classIndent) {
        currentClass = null;
        classIndent = -1;
      }

      // def 定义（支持多行参数）
      const defMatch = trimmed.match(/^(?:async\s+)?def\s+(\w+)\s*\(/);
      if (defMatch) {
        const funcName = defMatch[1];
        // 收集参数（可能跨多行）
        let paramStr = lines[i].substring(lines[i].indexOf('(') + 1);
        let paramEndLine = i;
        while (!paramStr.includes(')') && paramEndLine < lines.length - 1) {
          paramEndLine++;
          paramStr += ' ' + lines[paramEndLine].trim();
        }
        paramStr = paramStr.substring(0, paramStr.indexOf(')') >= 0 ? paramStr.indexOf(')') : paramStr.length);
        const params = paramStr.split(',').map(p => p.trim()).filter(p => p && p !== 'self');
        const defIndent = indent;
        // 函数体从参数结束后的下一行开始
        const bodyStartLine = paramEndLine + 1;
        
        // 跳过参数行，避免外层循环重新处理
        i = paramEndLine;

        // 扫描函数体，提取调用
        const calls = new Set();
        for (let j = bodyStartLine; j < lines.length; j++) {
          const bodyLine = lines[j];
          const bodyTrimmed = bodyLine.trimStart();
          const bodyIndent = bodyLine.length - bodyTrimmed.length;
          if (!bodyTrimmed || bodyTrimmed.startsWith('#')) continue;
          if (bodyIndent <= defIndent) break;
          // 跳过字符串
          if (bodyTrimmed.startsWith('"""') || bodyTrimmed.startsWith("'''")) continue;

          // 匹配 self.xxx( → 同类方法调用
          const selfCalls = bodyTrimmed.matchAll(/self\.(\w+)\s*\(/g);
          for (const m of selfCalls) {
            calls.add(m[1]); // 按方法名
            if (currentClass) calls.add(`${currentClass}.${m[1]}`); // 按类.方法名
          }

          // 匹配 ClassName( → 实例化
          const classCalls = bodyTrimmed.matchAll(/\b([A-Z]\w+)\s*\(/g);
          for (const m of classCalls) {
            if (!['True', 'False', 'None', 'Tensor', 'Module'].includes(m[1])) {
              calls.add(m[1]);
            }
          }

          // 匹配 普通函数调用 func(
          const funcCalls = bodyTrimmed.matchAll(/(?<!\w)(?<!self\.)(?<!\.)\b([a-z_]\w*)\s*\(/g);
          for (const m of funcCalls) {
            const name = m[1];
            // 排除 Python 内置和常见库函数
            if (!['print', 'len', 'range', 'int', 'float', 'str', 'list', 'dict', 'tuple', 'set',
                  'super', 'isinstance', 'enumerate', 'zip', 'map', 'filter', 'sorted', 'reversed',
                  'min', 'max', 'sum', 'abs', 'round', 'type', 'getattr', 'setattr', 'hasattr',
                  'open', 'format', 'iter', 'next', 'any', 'all', 'assert'].includes(name)) {
              calls.add(name);
            }
          }
        }

        allFunctions.push({
          name: funcName,
          className: currentClass,
          file: file.path,
          params,
          line: i + 1,
          calls: [...calls]
        });
      }
    }
  }

  // 第二步：建立名称索引，解析调用关系
  const nameIndex = new Map(); // funcName -> [func entries]
  for (const fn of allFunctions) {
    nameIndex.set(fn.name, [...(nameIndex.get(fn.name) || []), fn]);
    if (fn.className) {
      const fullKey = `${fn.className}.${fn.name}`;
      nameIndex.set(fullKey, [...(nameIndex.get(fullKey) || []), fn]);
    }
    if (fn.name === '__init__' && fn.className) {
      nameIndex.set(fn.className, [...(nameIndex.get(fn.className) || []), fn]);
    }
  }

  // 第三步：计算 calledBy
  for (const fn of allFunctions) {
    fn.calledBy = [];
  }
  for (const caller of allFunctions) {
    for (const callName of caller.calls) {
      const targets = nameIndex.get(callName);
      if (targets) {
        for (const target of targets) {
          if (!target.calledBy.some(c => c.name === caller.name && c.className === caller.className)) {
            target.calledBy.push({ name: caller.name, className: caller.className, file: caller.file });
          }
        }
      }
    }
  }

  // 第四步：按文件分组为 features
  const fileGroups = new Map();
  for (const fn of allFunctions) {
    if (!fileGroups.has(fn.file)) fileGroups.set(fn.file, []);
    fileGroups.get(fn.file).push(fn);
  }

  const features = [...fileGroups.entries()].map(([filePath, funcs]) => ({
    name: filePath.split('/').pop().replace('.py', ''),
    description: filePath,
    entryPoint: funcs[0]?.name,
    entryFile: filePath,
    functions: funcs.map(fn => ({
      name: fn.name,
      file: fn.file,
      params: fn.params,
      description: '',
      calls: fn.calls.filter(c => nameIndex.has(c)),
      calledBy: fn.calledBy.map(c => c.className ? `${c.className}.${c.name}` : c.name),
      isClass: !!fn.className,
      className: fn.className
    }))
  }));

  return { features };
}

export async function generateSlides(codeFiles, repoName, summary, fileOverview, onProgress, prereqSummary) {
  const BATCH_SIZE = 4;

  // 第一步：请求大纲（或命中完整缓存）
  onProgress?.('正在生成课程大纲...');
  const outlineRes = await fetch(`${API_BASE}/api/file/explain`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ action: 'slides-outline', codeFiles, repoName, summary, fileOverview, prereqSummary })
  });
  const outlineData = await outlineRes.json();
  if (outlineData.error) throw new Error(outlineData.error);

  // 缓存命中，直接返回完整结果
  if (outlineData.cached) {
    return outlineData.result;
  }

  const outline = outlineData.outline;
  if (!outline || outline.length === 0) throw new Error('课程大纲生成失败');

  // 构建代码上下文（给 batch 用）
  const codeContext = codeFiles
    .slice(0, 5)
    .map(f => `### ${f.path}\n\`\`\`\n${f.content}\n\`\`\``)
    .join('\n\n');

  // 第二步：分批生成内容
  const allSlides = [];
  const totalBatches = Math.ceil(outline.length / BATCH_SIZE);

  for (let i = 0; i < totalBatches; i++) {
    const from = i * BATCH_SIZE + 1;
    const to = Math.min((i + 1) * BATCH_SIZE, outline.length);
    onProgress?.(`正在生成第 ${from}-${to} 页（共 ${outline.length} 页）...`);

    const batchRes = await fetch(`${API_BASE}/api/file/explain`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        action: 'slides-batch',
        outline,
        batchIndex: i,
        batchSize: BATCH_SIZE,
        repoName,
        codeContext,
        previousTitles: allSlides.map(s => s.title)
      })
    });
    const batchData = await batchRes.json();
    if (batchData.error) throw new Error(batchData.error);

    allSlides.push(...(batchData.slides || []));

  }

  if (allSlides.length === 0) throw new Error('幻灯片生成失败');

  // 第三步：缓存完整结果
  onProgress?.('正在保存课件...');
  fetch(`${API_BASE}/api/file/explain`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ action: 'slides-cache', slides: allSlides, repoName })
  }).catch(() => {}); // fire-and-forget

  return { slides: allSlides, repoName };
}

export async function getPrerequisites(filePath, content) {
  const response = await fetch(`${API_BASE}/api/file/prerequisites`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ filePath, content })
  });
  
  const data = await response.json();
  
  if (data.error) {
    throw new Error(data.error);
  }
  
  return data;
}


const EXTERNAL_MODULES = new Set([
  // Python 标准库
  'os', 'sys', 'json', 'math', 'typing', 'collections', 'abc', 'functools', 'pathlib',
  'argparse', 'logging', 'copy', 'warnings', 'time', 'datetime', 're', 'glob', 'shutil',
  'pickle', 'random', 'itertools', 'dataclass', 'io', 'subprocess', 'multiprocessing',
  'threading', 'concurrent', 'contextlib', 'enum', 'struct', 'hashlib', 'yaml', 'toml',
  'configparser', 'csv', 'xml', 'html', 'http', 'urllib', 'tempfile', 'platform', 'signal',
  'socket', 'traceback', 'inspect', 'textwrap', 'string', 'codecs', 'zipfile', 'tarfile',
  'gzip', 'bz2', 'lzma', 'binascii', 'base64', 'hmac', 'secrets', 'uuid', 'decimal',
  'fractions', 'statistics', 'operator', 'bisect', 'heapq', 'queue', 'array', 'weakref',
  'types', 'pprint', 'dis', 'ast', 'token', 'keyword', 'linecache', 'tokenize', 'symtable',
  'compile', 'codeop', 'code', 'cProfile', 'profile', 'pstats', 'resource', 'atexit',
  'builtins', '__future__', 'site', 'sysconfig', 'distutils', 'importlib', 'pkgutil',
  'pytest', 'unittest',
  // ML / 科学计算
  'torch', 'torchvision', 'torchaudio', 'torchtext', 'numpy', 'scipy', 'sklearn',
  'transformers', 'datasets', 'einops', 'timm', 'accelerate', 'wandb', 'tensorboard',
  'lightning', 'fairseq', 'sentencepiece', 'tokenizers', 'diffusers', 'huggingface',
  'safetensors', 'omegaconf', 'hydra',
  // 数据 / 可视化
  'pandas', 'matplotlib', 'seaborn', 'plotly', 'bokeh', 'PIL', 'cv2',
  // Web / 工具
  'requests', 'flask', 'django', 'fastapi', 'pydantic', 'tqdm', 'gradio', 'streamlit',
  'setuptools', 'networkx', 'igraph', 'rdkit', 'openbabel', 'biopython', 'Bio',
]);

function isExternalModule(mod) {
  return EXTERNAL_MODULES.has(mod.split('.')[0]);
}

export function extractPythonFileInfo(filePath, content) {
  const lines = content.split('\n');
  const imports = [];
  const functions = [];
  const classes = [];
  const rawImports = [];

  for (const line of lines) {
    const trimmed = line.trim();

    const fromMatch = trimmed.match(/^from\s+([\w.]+)\s+import\s+/);
    if (fromMatch) {
      rawImports.push(trimmed);
      const mod = fromMatch[1];
      if (mod.startsWith('.')) {
        imports.push(mod);
      } else if (!isExternalModule(mod)) {
        imports.push(mod);
      }
      continue;
    }

    const importMatch = trimmed.match(/^import\s+([\w.]+)/);
    if (importMatch) {
      rawImports.push(trimmed);
      continue;
    }

    const defMatch = trimmed.match(/^(?:async\s+)?def\s+(\w+)\s*\(/);
    if (defMatch) {
      functions.push(defMatch[1]);
      continue;
    }

    const classMatch = trimmed.match(/^class\s+(\w+)\s*[\(:]/);
    if (classMatch) {
      classes.push(classMatch[1]);
    }
  }

  return { path: filePath, imports: rawImports, functions, classes };
}

export function parsePythonDependencies(allFiles, codeFiles) {
  const pyFiles = allFiles.filter(f => f.endsWith('.py'));

  // 建立模块名 → 文件路径的映射
  const moduleMap = new Map();
  for (const filePath of pyFiles) {
    // model.py → model
    // utils/helper.py → utils.helper
    // package/__init__.py → package
    const withoutExt = filePath.replace(/\.py$/, '');
    const moduleName = withoutExt.replace(/\//g, '.');
    moduleMap.set(moduleName, filePath);

    // __init__.py 的包名
    if (filePath.endsWith('/__init__.py')) {
      const pkgName = filePath.replace('/__init__.py', '').replace(/\//g, '.');
      moduleMap.set(pkgName, filePath);
    }

    // 也映射最后一段（短名）
    const parts = withoutExt.split('/');
    const shortName = parts[parts.length - 1];
    if (shortName !== '__init__' && !moduleMap.has(shortName)) {
      moduleMap.set(shortName, filePath);
    }
  }

  const dependencies = {}; // { filePath: [dependsOnFilePath, ...] }

  for (const file of codeFiles) {
    if (!file.path.endsWith('.py')) continue;
    const deps = new Set();
    const lines = file.content.split('\n');
    const fileDir = file.path.includes('/') ? file.path.substring(0, file.path.lastIndexOf('/')) : '';

    for (const line of lines) {
      const trimmed = line.trim();

      // from xxx import yyy
      const fromMatch = trimmed.match(/^from\s+([\w.]+)\s+import/);
      if (fromMatch) {
        const mod = fromMatch[1];

        // 相对导入
        if (mod.startsWith('.')) {
          const relMod = mod.substring(1); // 去掉前导点
          // 在当前目录下查找
          const candidates = [
            fileDir ? `${fileDir}/${relMod.replace(/\./g, '/')}` : relMod.replace(/\./g, '/'),
            fileDir ? `${fileDir}/${relMod.replace(/\./g, '/')}.py` : `${relMod.replace(/\./g, '/')}.py`,
            fileDir ? `${fileDir}/${relMod.replace(/\./g, '/')}/__init__.py` : `${relMod.replace(/\./g, '/')}/__init__.py`,
          ];
          if (!relMod) {
            // from . import xxx → 当前包的 __init__.py
            candidates.push(`${fileDir}/__init__.py`);
          }
          for (const c of candidates) {
            const resolved = pyFiles.find(f => f === c || f === c + '.py' || f.startsWith(c + '/'));
            if (resolved && resolved !== file.path) {
              deps.add(resolved);
              break;
            }
          }
        } else {
          // 绝对导入 - 尝试匹配项目内文件
          const resolved = moduleMap.get(mod);
          if (resolved && resolved !== file.path) {
            deps.add(resolved);
          } else {
            // 尝试匹配父模块 (from model.layers import xxx → model/layers.py)
            const parts = mod.split('.');
            for (let i = parts.length; i > 0; i--) {
              const partial = parts.slice(0, i).join('.');
              const r = moduleMap.get(partial);
              if (r && r !== file.path) {
                deps.add(r);
                break;
              }
            }
          }
        }
        continue;
      }

      // import xxx
      const importMatch = trimmed.match(/^import\s+([\w.]+)/);
      if (importMatch) {
        const mod = importMatch[1];
        const resolved = moduleMap.get(mod);
        if (resolved && resolved !== file.path) {
          deps.add(resolved);
        }
      }
    }

    dependencies[file.path] = [...deps];
  }

  return dependencies;
}

export async function getFileOverviewDescriptions(allPyFiles, codeFiles, repoName) {
  const contentMap = {};
  for (const f of codeFiles) {
    if (f.path.endsWith('.py')) contentMap[f.path] = f.content;
  }

  // 提取每个有内容的文件的信息
  const fileInfos = [];
  for (const f of codeFiles) {
    if (!f.path.endsWith('.py')) continue;
    fileInfos.push(extractPythonFileInfo(f.path, f.content));
  }

  // 对于没有内容的文件，只发文件名
  const loadedPaths = new Set(fileInfos.map(f => f.path));
  for (const p of allPyFiles) {
    if (!loadedPaths.has(p)) {
      fileInfos.push({ path: p, imports: [], functions: [], classes: [] });
    }
  }

  const response = await fetch(`${API_BASE}/api/file/explain`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ action: 'fileOverview', files: fileInfos, repoName })
  });

  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data; // [{ path, desc }]
}

export async function simulateCode(code) {
  const response = await fetch(`${API_BASE}/api/file/prerequisites`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ action: 'simulate', code })
  });
  
  const data = await response.json();
  
  if (data.error && !data.output) {
    throw new Error(data.error);
  }
  
  return data;
}

// 代码杂志（Article）相关 API

export async function generateArticleOutline({ repoName, repoFullName, coreFiles, coreContents, readme, summary }) {
  const response = await fetch(`${API_BASE}/api/file/explain`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      action: 'article-outline',
      repoName, repoFullName, coreFiles, coreContents, readme, summary,
    }),
  });
  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

export async function generateArticleChapter({ repoName, repoFullName, chapterNo, outline, guide, fileContent, filePath, previousSummary }) {
  const response = await fetch(`${API_BASE}/api/file/explain`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      action: 'article-chapter',
      repoName, repoFullName, chapterNo, outline, guide,
      fileContent, filePath, previousSummary,
    }),
  });
  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

// 代码实验室：根据项目内容挑一个最合适的交互实验模板
export async function classifyLabProject({ repoName, repoFullName, description, readme, files, language, availableTemplates }) {
  const response = await fetch(`${API_BASE}/api/lab/classify`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      repoName, repoFullName, description, readme, files, language, availableTemplates,
    }),
  });
  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data;
}

// 在 Google Colab 中打开项目
export async function openInColab({ owner, repo, branch, description, readme, files }) {
  const response = await fetch(`${API_BASE}/api/lab/colab`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ owner, repo, branch, description, readme, files }),
  });
  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data;
}

// ==================== AI 配置 API ====================

// 获取当前 AI 配置（脱敏）
export async function getAIConfig() {
  const response = await fetch(`${API_BASE}/api/config/ai`);
  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data.config;
}

// 保存 AI 配置到后端
export async function saveAIConfig({ baseURL, apiKey, model, temperature, githubGistToken, githubToken }) {
  const response = await fetch(`${API_BASE}/api/config/ai`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ baseURL, apiKey, model, temperature, githubGistToken, githubToken }),
  });
  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data.config;
}

// 获取 AI 服务商可用模型列表
export async function getAIModels() {
  const response = await fetch(`${API_BASE}/api/config/models`);
  const data = await response.json();
  return data.models || [];
  return data;
}
