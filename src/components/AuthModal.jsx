import { useState, useEffect } from 'react';
import { X, Mail, Lock, User, Loader, Sparkles, ArrowRight, Eye, EyeOff, Gift } from 'lucide-react';
import logoImg from '../assets/logo.png';

export default function AuthModal({ isOpen, onClose, onLogin }) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [loginMode, setLoginMode] = useState('password'); // password | code
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  // 从 URL 读取邀请码，自动切换到注册模式
  useState(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('invite');
    if (invite) {
      setInviteCode(invite.toUpperCase());
      setIsSignUp(true);
    }
  });

  if (!isOpen) return null;

  const validateEmail = (email) => {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  };

  const handleEmailChange = (e) => {
    const value = e.target.value;
    setEmail(value);
    if (value && !validateEmail(value)) {
      setEmailError('请输入有效的邮箱地址');
    } else {
      setEmailError('');
    }
    // 切换邮箱时清空密码与验证码，避免用上一个账号的密码误提交
    setPassword('');
    setCode('');
    setCodeSent(false);
    setError('');
  };

  const resetForm = () => {
    setEmail('');
    setPassword('');
    setNickname('');
    setCode('');
    setError('');
    setCodeSent(false);
    setInviteCode('');
  };

  const toggleMode = () => {
    setIsSignUp(!isSignUp);
    resetForm();
  };

  const startCountdown = () => {
    setCountdown(60);
    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleSendCode = async () => {
    if (!email || countdown > 0) return;
    setError('');
    setLoading(true);
    
    try {
      const res = await fetch('/api/auth?action=send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, type: isSignUp ? 'register' : 'login' }),
      });
      const data = await res.json();
      
      if (!res.ok) throw new Error(data.error);
      
      setCodeSent(true);
      startCountdown();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    
    try {
      let res, data;
      
      if (isSignUp) {
        res = await fetch('/api/auth?action=register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, code, password, nickname, inviteCode: inviteCode.trim() || undefined }),
        });
      } else {
        res = await fetch('/api/auth?action=login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            email, 
            password: loginMode === 'password' ? password : undefined, 
            code: loginMode === 'code' ? code : undefined 
          }),
        });
      }
      
      data = await res.json();
      if (!res.ok) throw new Error(data.error);
      
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      onLogin(data.user);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-overlay">
      <div className={`auth-container ${isSignUp ? 'sign-up-mode' : ''}`}>
        <button className="auth-close" onClick={onClose}><X size={20} /></button>
        
        {/* 表单容器 */}
        <div className="forms-container">
          {/* 登录表单 */}
          <form className="auth-form sign-in-form" onSubmit={handleSubmit}>
            <h2>登录</h2>
            
            <div className={`auth-field ${emailError && !isSignUp ? 'error' : ''}`}>
              <Mail size={18} />
              <input
                type="email"
                placeholder="邮箱"
                value={email}
                onChange={handleEmailChange}
                required
                pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
              />
            </div>
            {emailError && !isSignUp && <p className="auth-error field-error">{emailError}</p>}
            
            {loginMode === 'password' ? (
              <div className={`auth-field password-field ${showPassword ? 'revealed' : ''}`}>
                <Lock size={18} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="密码"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="off"
                />
                <button 
                  type="button" 
                  className="eye-btn"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
                <div className="light-beam"></div>
              </div>
            ) : (
              <>
                {codeSent && <p className="auth-success">验证码已发送</p>}
                <div className="auth-field with-btn">
                  <input
                    type="text"
                    placeholder="验证码"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="send-code-btn"
                    onClick={handleSendCode}
                    disabled={!email || countdown > 0 || loading}
                  >
                    {countdown > 0 ? `${countdown}s` : '发送'}
                  </button>
                </div>
              </>
            )}
            
            {error && !isSignUp && <p className="auth-error">{error}</p>}
            
            <button type="submit" className="auth-submit" disabled={loading}>
              {loading ? <Loader size={18} className="spin" /> : '登录'}
            </button>
            
            <p className="login-mode-switch">
              {loginMode === 'password' ? (
                <button type="button" onClick={() => { setLoginMode('code'); setError(''); }}>
                  验证码登录
                </button>
              ) : (
                <button type="button" onClick={() => { setLoginMode('password'); setError(''); }}>
                  密码登录
                </button>
              )}
            </p>
          </form>

          {/* 注册表单 */}
          <form className="auth-form sign-up-form" onSubmit={handleSubmit}>
            <h2>注册</h2>
            
            <div className={`auth-field ${emailError && isSignUp ? 'error' : ''}`}>
              <Mail size={18} />
              <input
                type="email"
                placeholder="邮箱"
                value={email}
                onChange={handleEmailChange}
                required
                pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
              />
            </div>
            {emailError && isSignUp && <p className="auth-error field-error">{emailError}</p>}
            
            <div className="auth-field">
              <User size={18} />
              <input
                type="text"
                placeholder="昵称（可选）"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
            </div>

            <div className="auth-field">
              <Gift size={18} />
              <input
                type="text"
                placeholder="邀请码（可选，双方各得20积分）"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                maxLength={8}
              />
            </div>
            
            {codeSent && <p className="auth-success">验证码已发送</p>}
            <div className="auth-field with-btn">
              <input
                type="text"
                placeholder="验证码"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
              <button
                type="button"
                className="send-code-btn"
                onClick={handleSendCode}
                disabled={!email || countdown > 0 || loading}
              >
                {countdown > 0 ? `${countdown}s` : '发送'}
              </button>
            </div>
            
            <div className={`auth-field password-field ${showRegPassword ? 'revealed' : ''}`}>
              <Lock size={18} />
              <input
                type={showRegPassword ? 'text' : 'password'}
                placeholder="设置密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete="off"
              />
              <button 
                type="button" 
                className="eye-btn"
                onClick={() => setShowRegPassword(!showRegPassword)}
              >
                {showRegPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
              <div className="light-beam"></div>
            </div>
            
            {error && isSignUp && <p className="auth-error">{error}</p>}
            
            <button type="submit" className="auth-submit" disabled={loading}>
              {loading ? <Loader size={18} className="spin" /> : '注册'}
            </button>
          </form>
        </div>

        {/* 滑动面板 */}
        <div className="panels-container">
          <div className="panel left-panel">
            <div className="panel-content">
              <img src={logoImg} alt="GitStudy" className="panel-icon" style={{ width: 80, height: 80, filter: 'drop-shadow(0 0 20px rgba(255,255,255,0.5))' }} />
              <h3>欢迎回来！</h3>
              <p>登录您的账号，继续学习 GitHub 开源项目</p>
              <button className="panel-btn" onClick={toggleMode}>
                <span>去登录</span>
                <ArrowRight size={18} />
              </button>
            </div>
            <div className="panel-decoration">
              <Sparkles size={24} className="sparkle s1" />
              <Sparkles size={16} className="sparkle s2" />
              <Sparkles size={20} className="sparkle s3" />
            </div>
          </div>
          
          <div className="panel right-panel">
            <div className="panel-content">
              <img src={logoImg} alt="GitStudy" className="panel-icon" style={{ width: 80, height: 80, filter: 'drop-shadow(0 0 20px rgba(255,255,255,0.5))' }} />
              <h3>加入我们！</h3>
              <p>注册账号，开启 AI 驱动的代码学习之旅</p>
              <button className="panel-btn" onClick={toggleMode}>
                <span>去注册</span>
                <ArrowRight size={18} />
              </button>
            </div>
            <div className="panel-decoration">
              <Sparkles size={24} className="sparkle s1" />
              <Sparkles size={16} className="sparkle s2" />
              <Sparkles size={20} className="sparkle s3" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
