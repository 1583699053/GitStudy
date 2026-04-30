// Unified AI caller (OpenAI compatible)
import { HttpsProxyAgent } from 'https-proxy-agent';
import { getAIConfig as getConfigFromFile } from './config.js';

function getAIConfig() {
  return getConfigFromFile();
}

function getProxyAgent() {
  const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  if (!proxy) return undefined;
  return new HttpsProxyAgent(proxy);
}

function buildURL(baseURL) {
  const url = baseURL.replace(/\/$/, '');
  return `${url}/chat/completions`;
}

// Non-streaming call
export async function callAI(messages, options = {}) {
  const { temperature = 0.7, maxTokens, model: optModel } = options;
  const { baseURL, apiKey, model } = getAIConfig();
  const body = {
    model: optModel || model,
    messages,
    temperature,
  };
  if (maxTokens) body.max_tokens = maxTokens;

  const fetchOpts = {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  };
  const agent = getProxyAgent();
  if (agent) fetchOpts.dispatcher = agent;

  const response = await fetch(buildURL(baseURL), fetchOpts);
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    console.error('[AI] request failed:', response.status, response.statusText, errBody.slice(0, 500));
    throw new Error(`AI 服务请求失败 (${response.status}): ${errBody.slice(0, 200)}`);
  }
  return response.json();
}

// Streaming call, returns Response for caller to read
export async function callAIStream(messages, options = {}) {
  const { temperature = 0.7, maxTokens, model: optModel } = options;
  const { baseURL, apiKey, model } = getAIConfig();
  const body = {
    model: optModel || model,
    messages,
    temperature,
    stream: true,
  };
  if (maxTokens) body.max_tokens = maxTokens;

  const fetchOpts = {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  };
  const agent = getProxyAgent();
  if (agent) fetchOpts.dispatcher = agent;

  const response = await fetch(buildURL(baseURL), fetchOpts);
  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    console.error('[AI] stream request failed:', response.status, response.statusText, errBody.slice(0, 500));
    throw new Error(`AI 服务请求失败 (${response.status}): ${errBody.slice(0, 200)}`);
  }
  return response;
}

export function extractContent(result) {
  return result?.choices?.[0]?.message?.content || '';
}

export function extractUsage(result) {
  const usage = result?.usage;
  return {
    tokensIn: usage?.prompt_tokens || 0,
    tokensOut: usage?.completion_tokens || 0,
    tokensTotal: usage?.total_tokens || 0,
  };
}

export function extractJSON(text, type = 'object') {
  const pattern = type === 'array' ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/;
  const match = text.match(pattern);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}
