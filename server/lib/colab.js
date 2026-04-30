import { callDashScope, extractContent, extractJSON, JSON_OUTPUT_RULES } from './dashscope.js';
import { getCache, setCache } from './cache.js';
import { getAIConfig } from './config.js';

function getGistToken() {
  return getAIConfig().githubGistToken || process.env.GITHUB_GIST_TOKEN || '';
}

// ---- AI 生成 step-by-step notebook cells ----

const NOTEBOOK_SPEC = `# 任务
你是一位 ML 教学助手。根据一个 GitHub 项目的 README 和文件列表，生成一个 Google Colab notebook 的 cell 列表。
用户打开 Colab 后，从头到尾一个个 cell 运行就能把项目跑起来。

# 规则
- 输出一个 JSON 数组，每个元素是一个 cell：{ "type": "markdown" | "code", "source": "内容" }
- 第一个 cell 必须是 markdown，简要介绍项目（用中文，2~3 句话，不要照搬 README）
- 之后根据项目实际情况安排步骤
- 每个 code cell 前面加一个 markdown cell 用 1~2 句话解释这一步在做什么
- markdown cell 是写给用户看的，语气要友好自然，像在指导用户操作，不要写成技术备注或内部注释
  - 好的例子："## 📦 安装依赖\n\n这个项目需要一些额外的 Python 包，运行下面的 cell 安装。"
  - 坏的例子："此处提示用户确认"、"README 未提供链接，此处提示用户确认"
- code cell 里的命令用 ! 前缀（shell 命令）或直接写 Python
- 如果 README 里有明确的运行步骤，按 README 的步骤来
- 如果 README 不够清晰，根据文件结构推断合理的运行方式（比如有 train.py 就跑 train.py）
- 总共 6~14 个 cell（markdown + code 交替）
- source 字段里的换行用 \\n 表示

# Colab 环境限制（重要）

## conda 处理
- Colab 默认没有 conda，但可以通过 condacolab 安装
- 如果项目只用 pip / requirements.txt / setup.py：直接 pip install，不需要装 conda
- 如果项目用 environment.yml 或 README 里明确要求 conda：必须在最开始（clone 之前）就装 condacolab
- 需要 conda 时的 cell 顺序必须是：
  1. [markdown] 说明需要安装 conda，运行后内核会自动重启，重启后从下一个 cell 继续
  2. [code] !pip install -q condacolab\\nimport condacolab\\ncondacolab.install()
  3. [markdown] ⚠️ 内核已重启，从这里继续
  4. [code] git clone + cd 进项目
  5. [code] !conda env create -f environment.yml -n myenv（或 conda install）
  6. [markdown] 说明激活环境
  7. [code] import subprocess, os\\nenv_path = subprocess.check_output(['conda', 'run', '-n', 'myenv', 'python', '-c', 'import sys; print(sys.prefix)']).decode().strip()\\nos.environ['PATH'] = env_path + '/bin:' + os.environ['PATH']\\nos.environ['CONDA_DEFAULT_ENV'] = 'myenv'
  8. 后续步骤用 !conda run -n myenv python xxx.py 来运行
- 关键：condacolab.install() 会重启内核，所以它之前不能有任何需要保留状态的代码

## Hugging Face 模型下载
- 只有当 README 里明确出现了 huggingface.co 的下载链接、或代码里有 from_pretrained("xxx") 调用时，才加 HF 登录 cell
- 不要根据项目名称或领域猜测是否需要 HF 登录——很多 ML 项目不用 HF
- 需要时加这个 cell（放在下载模型之前）：
  [markdown] 说明需要登录 Hugging Face 下载模型
  [code] !pip install -q huggingface_hub\\nfrom huggingface_hub import login\\nlogin()

## 准确性要求（非常重要）
- 运行命令的参数必须严格按照 README 里写的来，不要自己编造参数名
- 如果 README 里没有明确写出完整的运行命令，不要猜测参数，而是写一个带注释的占位 cell，例如：
  # TODO: 请根据项目文档填写具体参数\\n# 参考 README 或运行 !python xxx.py --help 查看可用参数\\n!python xxx.py --help
- 如果项目需要下载预训练模型/checkpoint 但 README 里没给明确的下载命令，加一个提示 cell：
  # TODO: 需要下载预训练模型，请查看项目 README 获取下载链接\\n# 下载后放到对应目录\\n!ls ckpt/ 2>/dev/null || echo "ckpt 目录不存在，请先下载模型"
- 宁可让用户自己补全，也不要生成会报错的命令

## 其他
- Colab 已预装 PyTorch、TensorFlow、numpy、pandas、matplotlib、scikit-learn，不需要重复安装
- 如果项目需要特定版本的 PyTorch/CUDA，加一个 cell 用 pip 安装对应版本
- 切换目录必须用 %cd，不能用 !cd 或 cd（!cd 在子 shell 里执行，退出后目录不变）`;


function buildPrompt(owner, repo, branch, description, readme, files) {
  const fileList = (files || []).slice(0, 60).join('\n');

  return `# 项目信息
Repo: ${owner}/${repo}
分支: ${branch}
${description ? `简介: ${description}` : ''}

## README
${readme ? String(readme).slice(0, 3000) : '（无 README）'}

## 文件列表（部分）
${fileList || '（无）'}

${JSON_OUTPUT_RULES}

${NOTEBOOK_SPEC}`;
}

// ---- 修正 AI 生成的 code cell 中的常见问题 ----

function fixCodeCells(cells) {
  return cells.map(c => {
    if (c.type !== 'code') return c;
    // 修正 cd 命令：!cd 和行首 cd 在 Jupyter 里不生效，必须用 %cd
    const fixed = c.source
      .split('\n')
      .map(line => {
        // !cd xxx → %cd xxx
        if (/^!cd\s/.test(line)) return line.replace(/^!cd\s/, '%cd ');
        // 单独的 cd xxx（不在 Python 代码里）→ %cd xxx
        if (/^cd\s/.test(line) && !/^cd\(/.test(line)) return line.replace(/^cd\s/, '%cd ');
        return line;
      })
      .join('\n');
    return { ...c, source: fixed };
  });
}

// ---- 组装 .ipynb JSON ----

function buildNotebookJSON(owner, repo, branch, cells) {
  const nbCells = cells.map(c => {
    if (c.type === 'markdown') {
      return { cell_type: 'markdown', metadata: {}, source: c.source.split('\n') };
    }
    return {
      cell_type: 'code', metadata: {},
      source: c.source.split('\n').map((line, i, arr) => i < arr.length - 1 ? line + '\n' : line),
      execution_count: null, outputs: [],
    };
  });
  return {
    nbformat: 4, nbformat_minor: 0,
    metadata: {
      colab: { provenance: [], name: `${owner}/${repo} — 一键运行`, collapsed_sections: [] },
      kernelspec: { name: 'python3', display_name: 'Python 3' },
      language_info: { name: 'python' },
    },
    cells: nbCells,
  };
}

// ---- 兜底 notebook ----

function buildFallbackCells(owner, repo, branch, description) {
  return [
    { type: 'markdown', source: `# 🚀 ${owner}/${repo}\n\n${description ? `> ${description}\n\n` : ''}这个 notebook 会自动克隆项目到 Colab，你可以直接运行和修改代码。\n\n**分支**: \`${branch}\` | [GitHub](https://github.com/${owner}/${repo})` },
    { type: 'markdown', source: `## 📦 第一步：克隆项目` },
    { type: 'code', source: `!git clone https://github.com/${owner}/${repo}.git\n%cd ${repo}\n!ls -la` },
    { type: 'markdown', source: `## 📥 第二步：安装依赖` },
    { type: 'code', source: `import os\nif os.path.exists('requirements.txt'):\n    !pip install -r requirements.txt\nelif os.path.exists('setup.py'):\n    !pip install -e .\nelse:\n    print('没找到 pip 依赖文件，跳过安装')` },
    { type: 'markdown', source: `## 🔍 第三步：探索项目\n\n查看项目结构，找到入口脚本开始运行。` },
    { type: 'code', source: `!find . -maxdepth 2 -name "*.py" | head -20` },
  ];
}

// ---- Gist 操作 ----

const GIST_HEADERS = (token) => ({
  'Authorization': `Bearer ${token}`,
  'Content-Type': 'application/json',
  'Accept': 'application/vnd.github.v3+json',
  'User-Agent': 'DL-Code-Quiz',
});

async function createOrUpdateGist(token, filename, notebookJson, description, existingGistId) {
  const body = JSON.stringify({
    description,
    public: false,
    files: { [filename]: { content: JSON.stringify(notebookJson, null, 2) } },
  });
  const headers = GIST_HEADERS(token);

  // 尝试更新已有 Gist（复用，避免无限创建）
  if (existingGistId) {
    const patchRes = await fetch(`https://api.github.com/gists/${existingGistId}`, {
      method: 'PATCH', headers, body,
    });
    if (patchRes.ok) return patchRes.json();
    // 更新失败（Gist 被删了等），继续创建新的
  }

  // 创建新 Gist
  const createRes = await fetch('https://api.github.com/gists', {
    method: 'POST', headers, body,
  });
  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new Error(`Gist creation failed: ${createRes.status} ${errText.slice(0, 200)}`);
  }
  return createRes.json();
}

// ---- 主处理函数 ----

export async function handleColabOpen(req, res) {
  const {
    owner, repo,
    branch = 'main',
    description = '',
    readme = '',
    files = [],
  } = req.body || {};

  if (!owner || !repo) {
    return res.status(400).json({ error: '缺少 owner 或 repo' });
  }

  const gistToken = getGistToken();
  if (!gistToken) {
    return res.status(500).json({ error: '服务端未配置 GITHUB_GIST_TOKEN' });
  }

  // 检查缓存（命中则直接返回已有的 Colab 链接）
  const cacheKey = `${owner}/${repo}__${branch}`;
  const cached = getCache('colab_notebook', cacheKey, 'v2');
  if (cached?.colabUrl) {
    return res.json({ cached: true, ...cached });
  }

  // 用 AI 生成 notebook cells
  let cells;
  try {
    const prompt = buildPrompt(owner, repo, branch, description, readme, files);
    const result = await callDashScope(
      [
        { role: 'system', content: '你是一位 ML 教学助手，擅长把 GitHub 项目变成 step-by-step 的 Colab notebook。只输出合法 JSON 数组。' },
        { role: 'user', content: prompt },
      ],
      { model: 'qwen-plus', temperature: 0.3, maxTokens: 2000 }
    );
    const content = extractContent(result);
    const parsed = extractJSON(content, 'array');
    if (Array.isArray(parsed) && parsed.length >= 3) {
      cells = fixCodeCells(parsed.slice(0, 16).map(c => ({
        type: c.type === 'code' ? 'code' : 'markdown',
        source: String(c.source || ''),
      })));
    } else {
      cells = buildFallbackCells(owner, repo, branch, description);
    }
  } catch (err) {
    console.error('[colab] AI error, using fallback:', err?.message);
    cells = buildFallbackCells(owner, repo, branch, description);
  }

  // 组装 notebook → 创建/更新 Gist
  const notebook = buildNotebookJSON(owner, repo, branch, cells);
  const filename = `${repo}_colab.ipynb`;

  try {
    const gist = await createOrUpdateGist(
      gistToken, filename, notebook,
      `${owner}/${repo} — Colab notebook (auto-generated)`,
      cached?.gistId || null
    );

    const gistId = gist.id;
    const gistOwner = gist.owner?.login || 'anonymous';
    const colabUrl = `https://colab.research.google.com/gist/${gistOwner}/${gistId}/${encodeURIComponent(filename)}`;

    const payload = { colabUrl, gistId, gistUrl: gist.html_url };
    setCache('colab_notebook', cacheKey, 'v2', payload);

    return res.json({ cached: false, ...payload });
  } catch (err) {
    console.error('[colab] error:', err);
    return res.status(500).json({ error: err?.message || '生成 Colab 链接失败' });
  }
}
