import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CONFIG_FILE = path.resolve(__dirname, '../../data/config.json');
const DATA_DIR = path.resolve(__dirname, '../../data');

function loadFileConfig() {
  if (!fs.existsSync(CONFIG_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function saveFileConfig(config) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

// 获取 AI 配置：文件配置 > 环境变量 > 默认值
export function getAIConfig() {
  const fileConfig = loadFileConfig();
  return {
    baseURL: fileConfig.baseURL || process.env.AI_BASE_URL || 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    apiKey: fileConfig.apiKey || process.env.AI_API_KEY || process.env.DASHSCOPE_API_KEY || '',
    model: fileConfig.model || process.env.AI_MODEL || 'qwen-plus',
    temperature: fileConfig.temperature !== undefined ? fileConfig.temperature : (parseFloat(process.env.AI_TEMPERATURE) || 0.7),
    githubGistToken: fileConfig.githubGistToken || process.env.GITHUB_GIST_TOKEN || '',
    githubToken: fileConfig.githubToken || process.env.GITHUB_TOKEN || '',
  };
}

// 保存 AI 配置到文件
export function saveAIConfig({ baseURL, apiKey, model, temperature, githubGistToken, githubToken }) {
  const existing = loadFileConfig();
  const updated = { ...existing };
  if (baseURL !== undefined) updated.baseURL = baseURL;
  if (apiKey !== undefined) updated.apiKey = apiKey;
  if (model !== undefined) updated.model = model;
  if (temperature !== undefined) updated.temperature = temperature;
  if (githubGistToken !== undefined) updated.githubGistToken = githubGistToken;
  if (githubToken !== undefined) updated.githubToken = githubToken;
  saveFileConfig(updated);
  return updated;
}

// 获取当前配置（脱敏，用于前端展示）
export function getAIConfigPublic() {
  const cfg = getAIConfig();
  return {
    baseURL: cfg.baseURL,
    apiKey: cfg.apiKey ? `${cfg.apiKey.slice(0, 8)}...` : '',
    model: cfg.model,
    temperature: cfg.temperature,
    githubGistToken: cfg.githubGistToken ? `${cfg.githubGistToken.slice(0, 8)}...` : '',
    githubToken: cfg.githubToken ? `${cfg.githubToken.slice(0, 8)}...` : '',
  };
}
