// GitHub API wrapper with multi-token rotation, mirror and proxy support
import { HttpsProxyAgent } from 'https-proxy-agent';
import { getAIConfig } from './config.js';

function getProxyAgent() {
  const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  if (!proxy) return undefined;
  return new HttpsProxyAgent(proxy);
}

function isRawURL(url) {
  return url.includes('raw.githubusercontent.com');
}

function rewriteMirror(url) {
  const mirror = process.env.GITHUB_MIRROR_URL;
  if (!mirror || !isRawURL(url)) return url;
  return url.replace('https://raw.githubusercontent.com', mirror.replace(/\/$/, ''));
}

let cachedTokens = null;
let rrCounter = 0;

function loadTokens() {
  if (cachedTokens) return cachedTokens;
  const multi = process.env.GITHUB_TOKENS;
  const single = process.env.GITHUB_TOKEN;
  const cfgToken = getAIConfig().githubToken;
  const raw = (multi || single || cfgToken || '').trim();
  if (!raw) {
    cachedTokens = [];
    return cachedTokens;
  }
  cachedTokens = raw
    .split(/[,;\s]+/)
    .map(t => t.trim())
    .filter(Boolean);
  return cachedTokens;
}

function tokenAt(index) {
  const list = loadTokens();
  if (list.length === 0) return '';
  return list[((index % list.length) + list.length) % list.length];
}

function indexAt(index) {
  const list = loadTokens();
  if (list.length === 0) return -1;
  return ((index % list.length) + list.length) % list.length;
}

function nextBaseIndex() {
  return rrCounter++;
}

function buildHeaders(token, extra = {}) {
  const h = {
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'GitStudy-Open',
    ...extra,
  };
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

function tokenFp(token) {
  if (!token) return 'none';
  if (token.length <= 10) return token.slice(0, 4) + '…';
  return token.slice(0, 6) + '…' + token.slice(-2);
}

const ROTATABLE_STATUS = new Set([401, 403, 429]);
const LOG_ENABLED = String(process.env.GITHUB_DEBUG_LOG || '').toLowerCase() !== 'off';

export async function githubFetch(url, init = {}) {
  const list = loadTokens();
  const base = nextBaseIndex();
  const attempts = Math.max(1, Math.min(list.length || 1, 3));

  const { headers: extraHeaders, ...rest } = init || {};

  let lastRes = null;
  for (let i = 0; i < attempts; i++) {
    const token = list.length > 0 ? tokenAt(base + i) : '';
    const idx = list.length > 0 ? indexAt(base + i) : -1;
    const agent = getProxyAgent();
    const fetchOpts = {
      ...rest,
      headers: buildHeaders(token, extraHeaders),
    };
    if (agent) fetchOpts.dispatcher = agent;
    const res = await fetch(url, fetchOpts);

    if (LOG_ENABLED) {
      const remaining = res.headers.get('x-ratelimit-remaining');
      const reset = res.headers.get('x-ratelimit-reset');
      const u = typeof url === 'string' ? url.replace('https://api.github.com', '') : String(url);
      console.log(
        `[gh] try=${i + 1}/${attempts} token#${idx}/${list.length} ${tokenFp(token)} ${res.status} remaining=${remaining} reset=${reset} url=${u.slice(0, 80)}`
      );
    }

    if (res.ok) return res;
    if (!ROTATABLE_STATUS.has(res.status)) return res;

    lastRes = res;
    if (list.length <= 1) break;
  }

  return lastRes;
}

export function nextGitHubHeaders(extra = {}) {
  const list = loadTokens();
  if (list.length === 0) return buildHeaders('', extra);
  const token = tokenAt(nextBaseIndex());
  return buildHeaders(token, extra);
}

export function getTokenCount() {
  return loadTokens().length;
}

export async function getGitHubTokensStatus() {
  const list = loadTokens();
  const source = process.env.GITHUB_TOKENS
    ? 'GITHUB_TOKENS'
    : process.env.GITHUB_TOKEN
      ? 'GITHUB_TOKEN'
      : null;

  if (list.length === 0) {
    return { source, count: 0, counter: rrCounter, tokens: [] };
  }

  const tokens = await Promise.all(
    list.map(async (tk, idx) => {
      try {
        const agent = getProxyAgent();
        const fetchOpts = { headers: buildHeaders(tk) };
        if (agent) fetchOpts.dispatcher = agent;
        const r = await fetch('https://api.github.com/rate_limit', fetchOpts);
        if (!r.ok) {
          const text = await r.text().catch(() => '');
          return {
            index: idx,
            prefix: tokenFp(tk),
            status: r.status,
            error: text.slice(0, 200),
          };
        }
        const d = await r.json();
        const core = d.resources?.core || d.rate || {};
        const search = d.resources?.search || {};
        return {
          index: idx,
          prefix: tokenFp(tk),
          status: 200,
          core: {
            limit: core.limit ?? null,
            remaining: core.remaining ?? null,
            used: core.used ?? null,
            reset: core.reset ?? null,
          },
          search: {
            limit: search.limit ?? null,
            remaining: search.remaining ?? null,
            used: search.used ?? null,
            reset: search.reset ?? null,
          },
        };
      } catch (e) {
        return {
          index: idx,
          prefix: tokenFp(tk),
          error: e?.message || String(e),
        };
      }
    })
  );

  return {
    source,
    count: list.length,
    counter: rrCounter,
    tokens,
  };
}

export async function githubRawFetch(url) {
  const rewritten = rewriteMirror(url);
  const agent = getProxyAgent();
  const fetchOpts = {};
  if (agent) fetchOpts.dispatcher = agent;
  const response = await fetch(rewritten, fetchOpts);
  return response;
}

export async function fetchFileContent(owner, repo, path, branch = 'main') {
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}?ref=${branch}`;
  const res = await githubFetch(apiUrl);
  if (!res.ok) return null;
  const data = await res.json();

  let content = null;
  if (data.content) {
    content = Buffer.from(data.content, 'base64').toString('utf-8');
  } else if (data.download_url) {
    const rawRes = await githubRawFetch(data.download_url);
    if (rawRes.ok) content = await rawRes.text();
  }

  if (content && path.endsWith('.ipynb')) {
    try {
      const nb = JSON.parse(content);
      content = nb.cells
        .filter(c => c.cell_type === 'code')
        .map(c => Array.isArray(c.source) ? c.source.join('') : c.source)
        .join('\n\n');
    } catch (e) {
      // ignore parse error
    }
  }

  return content;
}
