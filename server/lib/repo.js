// 仓库代码获取 & AI 核心文件识别
import { githubFetch } from './github.js';
import { callDashScope, extractContent, extractJSON, STRICT_JSON_SYSTEM } from './dashscope.js';
import { requireCredits, deductAfterAI } from './credits.js';
import { getCache, setCache } from './cache.js';

// 从 GitHub base64 响应解出 UTF-8 文本（atob 会把中文按字节输出，导致乱码）
function decodeGithubBase64(b64) {
  if (!b64) return null;
  try {
    return Buffer.from(b64, 'base64').toString('utf-8');
  } catch {
    return null;
  }
}

export async function handleRepoCode(req, res) {
  const { owner, repo } = req.query;
  if (!owner || !repo) {
    return res.status(400).json({ error: '缺少 owner 或 repo' });
  }

  const repoFullName = `${owner}/${repo}`;

  try {
    // 先查缓存：同一个仓库的核心文件识别结果可直接复用，不再扣积分
    // 注意：文件内容仍会实时从 GitHub 拉取（保证最新），只缓存 AI 识别出的 coreFiles 路径
    const cached = getCache('repo_core_files', repoFullName, 'v1');

    let userId = null;
    if (!cached) {
      // 无缓存才做积分检查 + AI 调用
      userId = await requireCredits(req, res);
      if (!userId) return;
    }

    // 获取仓库信息
    const repoRes = await githubFetch(`https://api.github.com/repos/${owner}/${repo}`);
    if (!repoRes.ok) {
      const errData = await repoRes.json().catch(() => ({}));
      return res.status(repoRes.status).json({
        error: `GitHub API 错误: ${errData.message || repoRes.statusText}`,
        status: repoRes.status
      });
    }
    const repoInfo = await repoRes.json();
    const defaultBranch = repoInfo.default_branch || 'main';

    // 获取文件树
    const treeRes = await githubFetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${defaultBranch}?recursive=1`);
    if (!treeRes.ok) {
      const errData = await treeRes.json().catch(() => ({}));
      return res.status(treeRes.status).json({
        error: `获取文件树失败: ${errData.message || treeRes.statusText}`
      });
    }
    const treeData = await treeRes.json();
    const allFiles = (treeData.tree || []).filter(f => f.type === 'blob').map(f => f.path);
    const codeFiles = allFiles.filter(p => p.endsWith('.py') || p.endsWith('.ipynb'));

    // 获取 README（两条路径都需要返回给前端）
    let readme = '';
    try {
      const readmeRes = await githubFetch(`https://api.github.com/repos/${owner}/${repo}/readme`);
      const readmeData = await readmeRes.json();
      if (readmeData.content) readme = decodeGithubBase64(readmeData.content) || '';
    } catch (e) {}

    // 缓存命中：直接使用缓存中的核心文件路径，跳过 AI 识别和扣费
    if (cached?.coreFiles) {
      const cachedCorePaths = cached.coreFiles.filter(p => allFiles.includes(p));
      const coreFilePaths = cachedCorePaths.length > 0 ? cachedCorePaths : codeFiles.slice(0, 5);
      const coreContents = await fetchCoreContents(owner, repo, coreFilePaths, defaultBranch);
      return res.json({
        allFiles,
        coreFiles: coreFilePaths,
        coreContents: coreContents.filter(Boolean),
        defaultBranch,
        readme,
        cached: true,
      });
    }

    // AI 识别核心文件
    const prompt = `你是一位深度学习专家。请分析 GitHub 项目 "${owner}/${repo}" 并找出核心算法文件。

## README 摘要：
${readme.slice(0, 2000) || '(无 README)'}

## 项目文件列表：
${codeFiles.join('\n')}

请选出所有核心算法实现文件，不要遗漏。

**应该包含的文件：**
- 神经网络模型定义（如 Model、Network 类）
- 核心算法实现（如 Attention、Loss 函数）
- 训练逻辑（如果包含关键算法）
- 数据处理中的核心变换逻辑

**不要选择：**
- 纯配置文件、工具函数、通用数据加载
- 测试文件、示例文件、可视化脚本
- __init__.py、setup.py 等

严格只输出一个 JSON 数组，不要任何额外文本、不要 markdown 围栏，数组元素为文件路径字符串：
["path/to/model.py", "path/to/network.py"]`;

    const aiRes = await callDashScope([
      { role: 'system', content: STRICT_JSON_SYSTEM },
      { role: 'user', content: prompt }
    ], { temperature: 0.2, maxTokens: 1500 });

    await deductAfterAI(userId, aiRes, '项目核心文件识别');

    let coreFilePaths = codeFiles.slice(0, 5);
    try {
      const aiContent = extractContent(aiRes);
      if (aiContent) {
        const parsed = extractJSON(aiContent, 'array');
        if (Array.isArray(parsed) && parsed.length > 0) coreFilePaths = parsed;
      }
    } catch (e) {
      console.error('AI parse error:', e);
    }

    // 写缓存：30天 TTL，后续同一用户或其他用户再次访问不再重复扣费
    setCache('repo_core_files', repoFullName, 'v1', { coreFiles: coreFilePaths }, 30 * 24 * 3600 * 1000);

    const coreContents = await fetchCoreContents(owner, repo, coreFilePaths, defaultBranch);

    res.json({
      allFiles,
      coreFiles: coreFilePaths,
      coreContents: coreContents.filter(Boolean),
      defaultBranch,
      readme,
    });
  } catch (error) {
    console.error('Repo code error:', error);
    res.status(500).json({ error: error.message || '服务器内部错误' });
  }
}

// 拉取核心文件的内容（共用逻辑）
async function fetchCoreContents(owner, repo, coreFilePaths, defaultBranch) {
  return Promise.all(
    coreFilePaths.map(async (filePath) => {
      try {
        const fileRes = await githubFetch(`https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(filePath)}?ref=${defaultBranch}`);
        const fileData = await fileRes.json();
        let content = fileData.content ? decodeGithubBase64(fileData.content) : null;

        if (!content && fileData.download_url) {
          const rawRes = await fetch(fileData.download_url);
          content = await rawRes.text();
        }

        if (content && filePath.endsWith('.ipynb')) {
          try {
            const nb = JSON.parse(content);
            content = nb.cells.filter(c => c.cell_type === 'code')
              .map(c => Array.isArray(c.source) ? c.source.join('') : c.source).join('\n\n');
          } catch (e) {}
        }

        return content ? { path: filePath, content } : null;
      } catch (e) { return null; }
    })
  );
}
