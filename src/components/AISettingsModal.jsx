import { useState, useEffect } from 'react';
import { X, Settings, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { getAIConfig, saveAIConfig, getAIModels } from '../api';

export default function AISettingsModal({ isOpen, onClose }) {
  const [config, setConfig] = useState({
    baseURL: '',
    apiKey: '',
    model: '',
    temperature: 0.7,
    githubGistToken: '',
    githubToken: '',
  });
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      setError('');
      setMessage('');
      getAIConfig()
        .then((cfg) => {
          setConfig({
            baseURL: cfg.baseURL || '',
            apiKey: '',
            model: cfg.model || '',
            temperature: cfg.temperature ?? 0.7,
            githubGistToken: '',
            githubToken: '',
          });
        })
        .catch((err) => {
          setError('获取配置失败: ' + err.message);
        })
        .finally(() => setLoading(false));
    }
  }, [isOpen]);

  const handleFetchModels = async () => {
    if (!config.baseURL || !config.apiKey) {
      setError('请先填写 Base URL 和 API Key');
      return;
    }
    setFetchingModels(true);
    setError('');
    try {
      await saveAIConfig({
        baseURL: config.baseURL,
        apiKey: config.apiKey,
        model: config.model,
        temperature: config.temperature,
        githubGistToken: config.githubGistToken,
        githubToken: config.githubToken,
      });
      const list = await getAIModels();
      setModels(list);
      if (list.length === 0) {
        setError('未获取到模型列表，请检查 Base URL 和 API Key 是否正确');
      }
    } catch (err) {
      setError('获取模型列表失败: ' + err.message);
    } finally {
      setFetchingModels(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await saveAIConfig(config);
      setMessage('保存成功');
      setTimeout(() => {
        onClose();
        setMessage('');
      }, 800);
    } catch (err) {
      setError('保存失败: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
        <button className="modal-close" onClick={onClose}>
          <X size={20} />
        </button>

        <h2 style={{ display: 'flex', alignItems: 'center', gap: 12, color: '#00d4ff', marginBottom: 20 }}>
          <Settings size={22} />
          AI 设置
        </h2>

        <p style={{ color: '#888', fontSize: 13, marginBottom: 16 }}>
          <span style={{ color: '#f87171' }}>*</span> 标记为必选配置，<span style={{ color: '#888' }}>可选</span> 标记为非必选
        </p>

        {loading && <p style={{ color: '#888', textAlign: 'center' }}>加载中...</p>}

        {!loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

            {/* Base URL */}
            <div>
              <label style={labelStyle}>
                Base URL <span style={{ color: '#f87171' }}>*必选</span>
              </label>
              <input
                type="text"
                placeholder="https://api.openai.com/v1"
                value={config.baseURL}
                onChange={(e) => setConfig({ ...config, baseURL: e.target.value })}
                style={inputStyle}
              />
              <p style={hintStyle}>AI 服务商的 OpenAI Compatible API 地址</p>
            </div>

            {/* API Key */}
            <div>
              <label style={labelStyle}>
                API Key <span style={{ color: '#f87171' }}>*必选</span>
              </label>
              <input
                type="password"
                placeholder="sk-..."
                value={config.apiKey}
                onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
                style={inputStyle}
              />
              <p style={hintStyle}>AI 服务商提供的 API Key，保存后后端持久化</p>
            </div>

            {/* Model */}
            <div>
              <label style={labelStyle}>
                Model <span style={{ color: '#f87171' }}>*必选</span>
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <select
                  value={config.model}
                  onChange={(e) => setConfig({ ...config, model: e.target.value })}
                  style={{ ...inputStyle, flex: 1 }}
                >
                  <option value="">手动输入或点击刷新获取...</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>{m.id}</option>
                  ))}
                </select>
                <button
                  onClick={handleFetchModels}
                  disabled={fetchingModels}
                  title="获取模型列表"
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid rgba(255,255,255,0.2)',
                    background: 'rgba(255,255,255,0.05)',
                    color: '#ccc',
                    cursor: fetchingModels ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <RefreshCw size={16} style={{ animation: fetchingModels ? 'spin 1s linear infinite' : 'none' }} />
                </button>
              </div>
              <input
                type="text"
                placeholder="或手动输入模型名，如 gpt-4 / qwen-plus / deepseek-v3"
                value={config.model}
                onChange={(e) => setConfig({ ...config, model: e.target.value })}
                style={{ ...inputStyle, marginTop: 6 }}
              />
            </div>

            {/* Temperature */}
            <div>
              <label style={labelStyle}>
                Temperature <span style={{ color: '#f87171' }}>*必选</span>
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={config.temperature}
                onChange={(e) => setConfig({ ...config, temperature: parseFloat(e.target.value) })}
                style={{ width: '100%', accentColor: '#00d4ff' }}
              />
              <p style={hintStyle}>当前值: {config.temperature}（0=保守，1=创意）</p>
            </div>

            {/* GitHub Token */}
            <div>
              <label style={labelStyle}>
                GitHub Token <span style={{ color: '#888' }}>可选</span>
              </label>
              <input
                type="password"
                placeholder="ghp_..."
                value={config.githubToken}
                onChange={(e) => setConfig({ ...config, githubToken: e.target.value })}
                style={inputStyle}
              />
              <p style={hintStyle}>
                用于提升 GitHub API 请求限额（未认证 60/h，认证后 5000/h）。如遇"API rate limit exceeded"错误，请配置此项。
              </p>
            </div>

            {/* GitHub Gist Token */}
            <div>
              <label style={labelStyle}>
                GitHub Gist Token <span style={{ color: '#888' }}>可选</span>
              </label>
              <input
                type="password"
                placeholder="ghp_..."
                value={config.githubGistToken}
                onChange={(e) => setConfig({ ...config, githubGistToken: e.target.value })}
                style={inputStyle}
              />
              <p style={hintStyle}>
                如需使用「在 Colab 中打开」功能，请填写具有 gist 权限的 GitHub Personal Access Token
              </p>
            </div>

            {message && (
              <p style={{ color: '#4ade80', display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                <Check size={16} /> {message}
              </p>
            )}
            {error && (
              <p style={{ color: '#f87171', display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                <AlertCircle size={16} /> {error}
              </p>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            style={{
              flex: 1,
              padding: '12px',
              borderRadius: 10,
              border: 'none',
              background: saving ? 'rgba(0,212,255,0.5)' : 'linear-gradient(90deg, #00d4ff, #7c3aed)',
              color: '#fff',
              fontWeight: 600,
              fontSize: 15,
              cursor: saving || loading ? 'not-allowed' : 'pointer',
            }}
          >
            {saving ? '保存中...' : '保存'}
          </button>
          <button
            onClick={onClose}
            disabled={saving}
            style={{
              flex: 1,
              padding: '12px',
              borderRadius: 10,
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(255,255,255,0.05)',
              color: '#ccc',
              fontWeight: 600,
              fontSize: 15,
              cursor: saving ? 'not-allowed' : 'pointer',
            }}
          >
            取消
          </button>
        </div>
      </div>
    </div>
  );
}

const labelStyle = {
  display: 'block',
  color: '#ccc',
  fontSize: 14,
  marginBottom: 6,
  fontWeight: 500,
};

const inputStyle = {
  width: '100%',
  padding: '10px 14px',
  borderRadius: 10,
  border: '1px solid rgba(255,255,255,0.1)',
  background: 'rgba(0,0,0,0.3)',
  color: '#fff',
  fontSize: 14,
  outline: 'none',
};

const hintStyle = {
  color: '#666',
  fontSize: 12,
  marginTop: 4,
};
