import { useState, useEffect, useRef, useCallback } from 'react';
import { Code, MessageCircle, Sparkles, Play, Zap, ArrowRight, Star, GraduationCap, Search, BookOpen, CheckCircle, Mail, Send, Clock, CheckCircle2, Presentation, Cpu, Database, GitBranch, Target, Coins, Menu, X as XIcon, MessageSquare, FlaskConical, Settings, AlertTriangle } from 'lucide-react';
import { getAIConfig } from '../api';
import '../styles/homepage.css';
import logoImg from '../assets/logo.png';
import CyberBuilding from './CyberBuilding';

export default function HomePage({ onStartDemo, onSearch, onLogin, user, onShowPricing, onShowContact, onShowLab, onShowAISettings }) {
  const [isVisible, setIsVisible] = useState(false);
  const [typedText, setTypedText] = useState('');
  const [visibleSections, setVisibleSections] = useState({});
  const [pathProgress, setPathProgress] = useState(0);
  const [dotPosition, setDotPosition] = useState({ x: 50, y: 50 });
  const [pathLength, setPathLength] = useState(1200);
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState('');
  const [contactError, setContactError] = useState('');
  const [codeTypingStates, setCodeTypingStates] = useState([]);
  const [visibleCodeCards, setVisibleCodeCards] = useState([false, false, false, false]);
  const [aiMissing, setAiMissing] = useState(false);
  
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const featuresRef = useRef(null);
  const workflowRef = useRef(null);
  const ctaRef = useRef(null);
  const contactRef = useRef(null);
  const pathRef = useRef(null);
  const codeCardsRef = useRef([]);
  const [navScrolled, setNavScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  
  const features = [
    { icon: Code, title: 'AI 代码解读', desc: '智能分析代码结构，自动添加中文注释，复杂逻辑一目了然', color: '#00d4ff' },
    { icon: MessageCircle, title: 'AI 对话助手', desc: '随时提问，AI 助手实时解答代码中的任何疑惑', color: '#7c3aed' },
    { icon: GraduationCap, title: '前置知识梳理', desc: '自动提取代码涉及的概念、数学公式和 API 用法', color: '#f59e0b' },
    { icon: Target, title: '智能题目生成', desc: '根据代码自动生成选择题、判断题、代码补全题', color: '#10b981' },
    {
      icon: FlaskConical,
      title: 'AI 代码实验室',
      desc: '浏览器里亲手训练一个简化模型，调参数看曲线，再对照项目真实代码',
      color: '#ec4899',
      badge: 'Beta',
      onClick: onShowLab,
    },
    { icon: Presentation, title: 'AI 课堂', desc: 'AI 自动生成教学幻灯片，像上课一样系统学习代码', color: '#06b6d4' },
  ];

  const workflowSteps = [
    { step: '01', title: '搜索项目', desc: '输入关键词搜索 GitHub 开源项目', icon: Search },
    { step: '02', title: 'AI 分析', desc: 'AI 识别核心文件并生成学习内容', icon: Cpu },
    { step: '03', title: '学习知识', desc: '阅读前置知识，理解核心概念', icon: BookOpen },
    { step: '04', title: '阅读代码', desc: '浏览源码，AI 解读辅助理解', icon: Code },
    { step: '05', title: '做题巩固', desc: '完成测验题目，检验学习效果', icon: CheckCircle },
  ];

  const codeSnippets = [
    { 
      code: `class Transformer(nn.Module):
    def __init__(self, d_model=512):
        super().__init__()
        self.attention = MultiHead()`,
      x: '2%', y: '18%', delay: 0 
    },
    { 
      code: `def forward(self, x, mask=None):
    attn = self.attention(x)
    return self.ffn(attn)`,
      x: '75%', y: '72%', delay: 0.5 
    },
  ];
  
  const typewriterText = 'transformer, yolo, diffusion, resnet...';

  // 检查 AI 配置
  useEffect(() => {
    getAIConfig()
      .then((cfg) => {
        if (!cfg.apiKey) setAiMissing(true);
      })
      .catch(() => setAiMissing(true));
  }, []);

  // 代码片段打字机效果
  useEffect(() => {
    const typeCode = (snippetIndex) => {
      const code = codeSnippets[snippetIndex].code;
      let charIndex = 0;
      
      const timer = setInterval(() => {
        charIndex++;
        setCodeTypingStates(prev => {
          const newStates = [...prev];
          newStates[snippetIndex] = code.slice(0, charIndex);
          return newStates;
        });
        
        if (charIndex >= code.length) {
          clearInterval(timer);
        }
      }, 25);
      
      return timer;
    };
    
    // 初始化空状态
    setCodeTypingStates(codeSnippets.map(() => ''));
    
    // 监听代码卡片进入视口
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const index = parseInt(entry.target.dataset.index);
          setVisibleCodeCards(prev => {
            const newVisible = [...prev];
            newVisible[index] = true;
            return newVisible;
          });
          // 延迟开始打字效果
          setTimeout(() => typeCode(index), 300);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.3 });
    
    // 延迟注册观察器，等待 DOM 渲染
    setTimeout(() => {
      codeCardsRef.current.forEach(card => {
        if (card) observer.observe(card);
      });
    }, 100);
    
    return () => observer.disconnect();
  }, []);

  // 粒子系统 - 银河效果
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    
    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
      canvas.style.width = rect.width + 'px';
      canvas.style.height = rect.height + 'px';
    };
    
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    // 更多粒子，更密集的连线
    const particleCount = Math.min(100, Math.floor(window.innerWidth / 15));
    const particles = [];
    const mouse = { x: null, y: null };
    
    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        radius: Math.random() * 2 + 1,
        opacity: Math.random() * 0.5 + 0.3
      });
    }
    
    const handleMouseMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    
    const handleMouseLeave = () => {
      mouse.x = null;
      mouse.y = null;
    };
    
    const handleClick = (e) => {
      // 在点击位置创建一组新星星形成星链
      const clickX = e.clientX;
      const clickY = e.clientY;
      const newStarCount = 5 + Math.floor(Math.random() * 4); // 5-8颗新星
      
      for (let i = 0; i < newStarCount; i++) {
        const angle = (Math.PI * 2 * i) / newStarCount + Math.random() * 0.5;
        const distance = 20 + Math.random() * 30;
        particles.push({
          x: clickX + Math.cos(angle) * distance,
          y: clickY + Math.sin(angle) * distance,
          vx: Math.cos(angle) * (1 + Math.random()),
          vy: Math.sin(angle) * (1 + Math.random()),
          radius: Math.random() * 2.5 + 1.5,
          opacity: 0.8,
          isNew: true, // 标记为新创建的星星
          life: 1, // 生命值，会逐渐衰减
        });
      }
      
      // 同时推开附近的旧粒子
      particles.forEach(p => {
        if (p.isNew) return;
        const dx = clickX - p.x;
        const dy = clickY - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 200) {
          const force = (200 - dist) / 200;
          p.vx -= (dx / dist) * force * 3;
          p.vy -= (dy / dist) * force * 3;
        }
      });
    };
    
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('click', handleClick);
    
    const animate = () => {
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.clearRect(0, 0, w, h);
      
      // 移除已消失的新星星
      for (let i = particles.length - 1; i >= 0; i--) {
        if (particles[i].isNew && particles[i].life <= 0) {
          particles.splice(i, 1);
        }
      }
      
      // 更新和绘制粒子
      particles.forEach(p => {
        if (mouse.x && mouse.y) {
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 150) {
            const force = (150 - dist) / 150;
            p.vx -= (dx / dist) * force * 0.05;
            p.vy -= (dy / dist) * force * 0.05;
          }
        }
        
        p.x += p.vx;
        p.y += p.vy;
        
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        
        p.vx *= 0.99;
        p.vy *= 0.99;
        
        // 新星星逐渐消失
        if (p.isNew) {
          p.life -= 0.003;
          p.opacity = p.life * 0.8;
        }
        
        // 绘制粒子 - 带发光效果
        const glowIntensity = p.isNew ? 15 : 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.isNew 
          ? `rgba(124, 58, 237, ${p.opacity})` // 新星星用紫色
          : `rgba(0, 212, 255, ${p.opacity})`;
        ctx.shadowBlur = glowIntensity;
        ctx.shadowColor = p.isNew 
          ? 'rgba(124, 58, 237, 0.8)' 
          : 'rgba(0, 212, 255, 0.5)';
        ctx.fill();
        ctx.shadowBlur = 0;
      });
      
      // 绘制连线 - 银河效果
      ctx.shadowBlur = 0;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          
          if (dist < 150) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            const opacity = 0.2 * (1 - dist / 150);
            ctx.strokeStyle = `rgba(0, 212, 255, ${opacity})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      
      animationRef.current = requestAnimationFrame(animate);
    };
    
    animate();
    
    return () => {
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('click', handleClick);
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, []);

  // Intersection Observer
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const sectionId = entry.target.id;
          if (!visibleSections[sectionId]) {
            setVisibleSections(prev => ({ ...prev, [sectionId]: true }));
            if (sectionId === 'workflow-section') animatePath();
          }
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });

    [featuresRef, workflowRef, ctaRef, contactRef].forEach(ref => {
      if (ref.current) observer.observe(ref.current);
    });

    return () => observer.disconnect();
  }, [visibleSections]);

  // 路径动画
  const animatePath = () => {
    if (!pathRef.current) return;
    const totalLength = pathRef.current.getTotalLength();
    setPathLength(totalLength);
    setPathProgress(0);
    
    let progress = 0;
    const interval = setInterval(() => {
      if (!pathRef.current) { clearInterval(interval); return; }
      progress += 0.5;
      if (progress > 100) progress = 100;
      setPathProgress(progress);
      const point = pathRef.current.getPointAtLength((progress / 100) * totalLength);
      setDotPosition({ x: point.x, y: point.y });
      if (progress >= 100) clearInterval(interval);
    }, 20);
  };
  
  // 打字机效果
  useEffect(() => {
    setIsVisible(true);
    
    let i = 0, direction = 1;
    const timer = setInterval(() => {
      if (direction === 1) {
        if (i <= typewriterText.length) { setTypedText(typewriterText.slice(0, i)); i++; }
        else { direction = 0; setTimeout(() => { direction = -1; }, 1500); }
      } else if (direction === -1) {
        if (i > 0) { i--; setTypedText(typewriterText.slice(0, i)); }
        else { direction = 0; setTimeout(() => { direction = 1; }, 500); }
      }
    }, 80);
    
    return () => { clearInterval(timer); };
  }, []);

  // 导航栏滚动效果
  useEffect(() => {
    const handleScroll = () => setNavScrolled(window.scrollY > 60);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // 3D 卡片倾斜效果
  const handleCardMouseMove = useCallback((e) => {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const rotateX = (y - centerY) / 8;
    const rotateY = (centerX - x) / 8;
    card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.02, 1.02, 1.02)`;
  }, []);

  const handleCardMouseLeave = useCallback((e) => {
    const card = e.currentTarget;
    card.style.transform = '';
  }, []);

  // 联系表单
  const handleContactSubmit = async (e) => {
    e.preventDefault();
    if (!contactEmail.trim() || !contactMessage.trim()) return;
    
    setContactStatus('sending');
    setContactError('');
    
    try {
      const res = await fetch('/api/auth?action=contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: contactEmail, message: contactMessage }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '发送失败');
      
      setContactStatus('success');
      setContactEmail('');
      setContactMessage('');
      setTimeout(() => setContactStatus(''), 3000);
    } catch (err) {
      setContactStatus('error');
      setContactError(err.message);
    }
  };

  return (
    <div className={`homepage ${isVisible ? 'visible' : ''}`}>
      {/* 导航菜单 */}
      <nav className={`homepage-nav ${navScrolled ? 'scrolled' : ''}`}>
        <div className="homepage-nav-inner">
          <div className="homepage-nav-brand">
            <img src={logoImg} alt="GitStudy" className="nav-logo" />
            <span className="nav-brand-text">GitStudy</span>
          </div>
          <div className={`homepage-nav-links ${mobileMenuOpen ? 'open' : ''}`}>
            <button className="nav-link" onClick={() => { onShowPricing?.(); setMobileMenuOpen(false); }}>
              <Coins size={15} />
              <span>定价</span>
            </button>
            <button className="nav-link" onClick={() => { onShowContact?.(); setMobileMenuOpen(false); }}>
              <MessageSquare size={15} />
              <span>联系我们</span>
            </button>
            <div className="nav-divider" />
            {user ? (
              <button className="nav-link nav-cta" onClick={(e) => { onSearch?.(e); setMobileMenuOpen(false); }}>
                开始学习
              </button>
            ) : (
              <button className="nav-link nav-cta" onClick={() => { onLogin?.(); setMobileMenuOpen(false); }}>
                登录
              </button>
            )}
          </div>
          <button className="nav-mobile-toggle" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <XIcon size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>

      {/* AI 配置缺失提示 */}
      {aiMissing && (
        <div
          style={{
            position: 'fixed',
            top: 64,
            left: 0,
            right: 0,
            zIndex: 90,
            background: 'linear-gradient(90deg, rgba(245,158,11,0.15), rgba(245,158,11,0.05))',
            borderBottom: '1px solid rgba(245,158,11,0.3)',
            backdropFilter: 'blur(10px)',
            padding: '10px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            fontSize: 14,
            color: '#fbbf24',
          }}
        >
          <AlertTriangle size={16} />
          <span>尚未配置 AI 服务，部分功能（代码解读、题目生成、AI 课堂等）将无法使用</span>
          <button
            onClick={() => onShowAISettings?.()}
            style={{
              padding: '4px 12px',
              borderRadius: 6,
              border: '1px solid rgba(245,158,11,0.5)',
              background: 'rgba(245,158,11,0.15)',
              color: '#fbbf24',
              fontSize: 13,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <Settings size={13} />
            去配置
          </button>
        </div>
      )}

      {/* 粒子背景 -->
      <canvas ref={canvasRef} className="particle-canvas" />
      
      {/* 多层背景 */}
      <div className="homepage-bg">
        <div className="bg-gradient-deep" />
        <div className="bg-grid-cyber" />
        <div className="floating-orbs">
          <div className="orb orb-1" />
          <div className="orb orb-2" />
          <div className="orb orb-3" />
        </div>
        <div className="scan-lines" />
      </div>

      {/* Hero */}
      <section className="hero-section">
        {/* 代码片段 - 只在 hero 区域显示 */}
        <div className="floating-code">
          {codeSnippets.map((snippet, i) => (
            <div 
              key={i}
              ref={el => codeCardsRef.current[i] = el}
              data-index={i}
              className={`code-float-card ${visibleCodeCards[i] ? 'visible' : ''}`}
              style={{ left: snippet.x, top: snippet.y, '--float-delay': `${i * 0.5}s` }}
            >
              <div className="code-float-header">
                <span className="dot red" />
                <span className="dot yellow" />
                <span className="dot green" />
              </div>
              <code><pre>{codeTypingStates[i] || ''}<span className="code-cursor">|</span></pre></code>
            </div>
          ))}
        </div>
        
        <div className="homepage-brand">
          <div className="brand-icon-wrapper">
            <img src={logoImg} alt="GitStudy" className="brand-icon" style={{ width: 72, height: 72 }} />
            <div className="brand-icon-ring" />
            <div className="brand-icon-ring ring-2" />
          </div>
          <h1 className="brand-name">GitStudy</h1>
        </div>
        
        <div className="hero-badge">
          <Sparkles size={14} />
          <span>AI 驱动的代码学习平台</span>
          <div className="badge-shine" />
        </div>
        
        <h2 className="hero-title">
          <span className="title-line">通过做题学习</span>
          <span className="title-highlight neon-text">GitHub 开源项目</span>
        </h2>
        
        <p className="hero-desc">
          搜索任意深度学习项目，AI 自动解读代码、生成题目，让你真正理解核心算法
        </p>
        
        <div className="hero-search-preview">
          <div className="search-icon"><Search size={20} /></div>
          <span className="search-placeholder">搜索项目：{typedText}<span className="cursor">|</span></span>
        </div>
        
        <div className="hero-actions">
          <button className="cyber-btn" onClick={(e) => onStartDemo?.(e)}>
            <Play size={18} />
            <span>体验演示</span>
            <div className="btn-shine" />
          </button>
          {user ? (
            <button className="cyber-btn-outline" onClick={(e) => onSearch?.(e)}>
              <span>开始学习</span>
              <ArrowRight size={18} />
            </button>
          ) : (
            <button className="cyber-btn-outline" onClick={onLogin}>
              <span>登录开始</span>
              <ArrowRight size={18} />
            </button>
          )}
        </div>

        {onShowLab && (
          <button className="hero-lab-entry" onClick={onShowLab}>
            <FlaskConical size={15} />
            <span>进入代码实验室 · 在浏览器里训练一个真·神经网络</span>
            <span className="hero-lab-entry-badge">New</span>
          </button>
        )}

        <div className="hero-stats">
          <div className="stat-item">
            <div className="stat-icon-wrapper"><Star size={18} /></div>
            <div className="stat-content">
              <span className="stat-value">1000+</span>
              <span className="stat-label">项目可学</span>
            </div>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <div className="stat-icon-wrapper"><Cpu size={18} /></div>
            <div className="stat-content">
              <span className="stat-value">AI</span>
              <span className="stat-label">智能解读</span>
            </div>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <div className="stat-icon-wrapper"><Database size={18} /></div>
            <div className="stat-content">
              <span className="stat-value">题库</span>
              <span className="stat-label">自动生成</span>
            </div>
          </div>
        </div>
      </section>


      {/* 功能卡片 - 3D 翻转效果 */}
      <section 
        className={`features-section ${visibleSections['features-section'] ? 'animate-in' : ''}`} 
        id="features-section"
        ref={featuresRef}
      >
        <div className="section-header">
          <div className="section-line" />
          <h2 className="section-title">
            <Zap size={24} />
            <span>核心功能</span>
          </h2>
          <div className="section-line" />
        </div>
        
        <div className="features-grid">
          {features.map((feature, idx) => (
            <div 
              key={idx} 
              className={`feature-card-3d ${feature.onClick ? 'feature-card-clickable' : ''}`}
              style={{ '--accent-color': feature.color, '--delay': `${idx * 0.1}s` }}
              onMouseMove={handleCardMouseMove}
              onMouseLeave={handleCardMouseLeave}
              onClick={feature.onClick}
              role={feature.onClick ? 'button' : undefined}
              tabIndex={feature.onClick ? 0 : undefined}
            >
              <div className="card-inner">
                <div className="card-glow" style={{ background: `radial-gradient(circle at 50% 0%, ${feature.color}30, transparent 70%)` }} />
                {feature.badge && <span className="feature-card-badge">{feature.badge}</span>}
                <div className="feature-icon-wrapper">
                  <feature.icon size={26} />
                </div>
                <h3>{feature.title}</h3>
                <p>{feature.desc}</p>
                <div className="card-border" />
                <div className="card-corner tl" />
                <div className="card-corner tr" />
                <div className="card-corner bl" />
                <div className="card-corner br" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 科技大厦滚动动画 */}
      <CyberBuilding />

      {/* 学习流程 */}
      <section 
        className={`workflow-section ${visibleSections['workflow-section'] ? 'animate-in' : ''}`}
        id="workflow-section"
        ref={workflowRef}
      >
        <div className="section-header">
          <div className="section-line" />
          <h2 className="section-title">
            <GitBranch size={24} />
            <span>学习流程</span>
          </h2>
          <div className="section-line" />
        </div>
        
        <div className="workflow-map">
          <svg className="workflow-path-svg" viewBox="0 0 1000 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id="pathGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#00d4ff" />
                <stop offset="50%" stopColor="#7c3aed" />
                <stop offset="100%" stopColor="#10b981" />
              </linearGradient>
            </defs>
            <path 
              d="M 50 50 C 150 20, 200 80, 300 50 S 400 20, 500 50 S 600 80, 700 50 S 800 20, 950 50"
              fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" strokeLinecap="round"
            />
            <path 
              ref={pathRef}
              d="M 50 50 C 150 20, 200 80, 300 50 S 400 20, 500 50 S 600 80, 700 50 S 800 20, 950 50"
              fill="none" stroke="url(#pathGradient)" strokeWidth="3" strokeLinecap="round"
              style={{
                strokeDasharray: pathLength,
                strokeDashoffset: pathLength - (pathProgress / 100 * pathLength),
              }}
            />
            {pathProgress > 0 && pathProgress < 100 && (
              <circle cx={dotPosition.x} cy={dotPosition.y} r="5" fill="#00d4ff" />
            )}
          </svg>

          <div className="workflow-nodes">
            {workflowSteps.map((item, idx) => {
              const nodePosition = (idx / (workflowSteps.length - 1)) * 100;
              const isActive = pathProgress >= nodePosition;
              return (
                <div 
                  key={idx} 
                  className={`workflow-node ${isActive ? 'active' : ''}`}
                  style={{ '--delay': `${idx * 0.12}s` }}
                >
                  <div className="node-dot">
                    <item.icon size={26} className="node-icon" />
                    <div className="node-ring" />
                    <div className="node-pulse" />
                  </div>
                  <div className="node-content">
                    <span className="node-step">{item.step}</span>
                    <h4>{item.title}</h4>
                    <p>{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section 
        className={`cta-section ${visibleSections['cta-section'] ? 'animate-in' : ''}`}
        id="cta-section"
        ref={ctaRef}
      >
        {/* CTA 区域的代码卡片装饰 */}
        <div className="cta-code-cards">
          <div className="code-float-card cta-code-card left visible">
            <div className="code-float-header">
              <span className="dot red" />
              <span className="dot yellow" />
              <span className="dot green" />
            </div>
            <code><pre>{`# 计算注意力权重
scores = Q @ K.T / sqrt(d_k)
attention = softmax(scores)`}</pre></code>
          </div>
          <div className="code-float-card cta-code-card right visible">
            <div className="code-float-header">
              <span className="dot red" />
              <span className="dot yellow" />
              <span className="dot green" />
            </div>
            <code><pre>{`loss = criterion(output, target)
loss.backward()
optimizer.step()`}</pre></code>
          </div>
        </div>

        <div className="cta-bg">
          <div className="cta-grid" />
          <div className="cta-glow" />
        </div>
        <div className="cta-content">
          <h2>准备好开始学习了吗？</h2>
          <p>先体验演示版本，了解平台功能</p>
          <button className="cyber-btn cta-btn" onClick={(e) => onStartDemo?.(e)}>
            <Play size={18} />
            <span>立即体验演示</span>
            <div className="btn-shine" />
          </button>
        </div>
        <div className="cta-decoration">
          <div className="deco-hex hex-1" />
          <div className="deco-hex hex-2" />
          <div className="deco-hex hex-3" />
        </div>
      </section>

      {/* 联系我们 */}
      <section 
        className={`contact-section ${visibleSections['contact-section'] ? 'animate-in' : ''}`}
        id="contact-section"
        ref={contactRef}
      >
        <div className="contact-container">
          <div className="contact-info">
            <h2 className="contact-title">
              <Mail size={26} />
              联系我们
            </h2>
            <p className="contact-desc">
              有任何问题、建议或合作意向？<br />
              随时给我们留言，我们很乐意听取您的想法。
            </p>
            <div className="contact-promise">
              <Clock size={16} />
              <span>工作日 24 小时内回复</span>
            </div>
            
            <pre className="ascii-art">{`  ╔═══════════════════════╗
  ║   def contact():      ║
  ║     send(message)     ║
  ║     return success    ║
  ╚═══════════════════════╝`}</pre>
          </div>
          
          <form className="contact-form" onSubmit={handleContactSubmit}>
            <div className="form-group">
              <label>您的邮箱</label>
              <div className="input-wrapper">
                <Mail size={16} className="input-icon" />
                <input
                  type="email"
                  placeholder="example@email.com"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  disabled={contactStatus === 'sending'}
                  required
                />
              </div>
            </div>
            
            <div className="form-group">
              <label>问题或建议</label>
              <textarea
                placeholder="请描述您的问题或建议..."
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                disabled={contactStatus === 'sending'}
                rows={4}
                required
              />
            </div>
            
            {contactStatus === 'error' && <div className="contact-error">{contactError}</div>}
            
            {contactStatus === 'success' ? (
              <div className="contact-success">
                <CheckCircle2 size={18} />
                <span>发送成功！我们会尽快回复您</span>
              </div>
            ) : contactStatus === 'sending' ? (
              <div className="contact-sending">
                <div className="sending-animation">
                  <div className="plane-wrapper"><Send size={24} className="flying-plane" /></div>
                  <div className="plane-trail-line" />
                </div>
                <span className="sending-text">消息发送中...</span>
              </div>
            ) : (
              <button type="submit" className="cyber-btn contact-submit">
                <Send size={16} />
                <span>发送消息</span>
              </button>
            )}
          </form>
        </div>
        
        <div className="contact-bg-decoration">
          <div className="contact-glow" />
        </div>
      </section>
      
      <div className="footer-line" />
    </div>
  );
}
