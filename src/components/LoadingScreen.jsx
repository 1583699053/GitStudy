import { useState, useEffect, useRef } from 'react';
import { Brain, Code, Sparkles, Cpu, Database, Zap } from 'lucide-react';
import '../styles/loading-screen.css';

export default function LoadingScreen({ status, progress }) {
  const [particles, setParticles] = useState([]);
  const [codeLines, setCodeLines] = useState([]);
  const [activeNode, setActiveNode] = useState(0);
  const canvasRef = useRef(null);
  
  const nodes = [
    { icon: Code, label: '解析代码', x: 10, y: 50 },
    { icon: Database, label: '提取结构', x: 30, y: 50 },
    { icon: Cpu, label: 'AI 分析', x: 50, y: 50 },
    { icon: Brain, label: '生成题目', x: 70, y: 50 },
    { icon: Sparkles, label: '完成', x: 90, y: 50 },
  ];

  // 根据状态更新活跃节点
  useEffect(() => {
    if (status.includes('搜索')) setActiveNode(0);
    else if (status.includes('获取') || status.includes('加载')) setActiveNode(1);
    else if (status.includes('分析') || status.includes('识别')) setActiveNode(2);
    else if (status.includes('生成')) setActiveNode(3);
    else if (status.includes('完成') || status.includes('恢复')) setActiveNode(4);
  }, [status]);

  // 代码行动画
  useEffect(() => {
    const codeSnippets = [
      'import torch.nn as nn',
      'class Model(nn.Module):',
      '    def forward(self, x):',
      '        return self.layer(x)',
      'optimizer.step()',
      'loss.backward()',
      'model.train()',
      'data = DataLoader()',
    ];
    
    const interval = setInterval(() => {
      setCodeLines(prev => {
        const newLines = [...prev, {
          id: Date.now(),
          text: codeSnippets[Math.floor(Math.random() * codeSnippets.length)],
          x: Math.random() * 80 + 10,
        }];
        return newLines.slice(-8);
      });
    }, 400);
    
    return () => clearInterval(interval);
  }, []);

  // 粒子系统
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    };
    resize();
    
    const particles = [];
    for (let i = 0; i < 50; i++) {
      particles.push({
        x: Math.random() * canvas.width / dpr,
        y: Math.random() * canvas.height / dpr,
        vx: (Math.random() - 0.5) * 0.5,
        vy: (Math.random() - 0.5) * 0.5,
        r: Math.random() * 2 + 1,
        o: Math.random() * 0.5 + 0.2,
      });
    }
    
    let animId;
    const animate = () => {
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.clearRect(0, 0, w, h);
      
      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0, 212, 255, ${p.o})`;
        ctx.fill();
      });
      
      // 连线
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 100) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(0, 212, 255, ${0.1 * (1 - dist / 100)})`;
            ctx.stroke();
          }
        }
      }
      
      animId = requestAnimationFrame(animate);
    };
    animate();
    
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="loading-screen">
      <canvas ref={canvasRef} className="loading-canvas" />
      
      {/* 飘落的代码行 */}
      <div className="code-rain">
        {codeLines.map(line => (
          <div 
            key={line.id} 
            className="code-line-float"
            style={{ left: `${line.x}%` }}
          >
            {line.text}
          </div>
        ))}
      </div>
      
      {/* 中心内容 */}
      <div className="loading-content">
        {/* Logo */}
        <div className="loading-logo">
          <div className="logo-ring ring-1" />
          <div className="logo-ring ring-2" />
          <div className="logo-ring ring-3" />
          <Brain size={48} className="logo-icon" />
        </div>
        
        {/* 神经网络节点 */}
        <div className="loading-neural-network">
          <svg className="loading-network-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
            {/* 连接线 */}
            {nodes.slice(0, -1).map((node, i) => (
              <line
                key={i}
                x1={node.x}
                y1={node.y}
                x2={nodes[i + 1].x}
                y2={nodes[i + 1].y}
                className={`loading-network-line ${i < activeNode ? 'active' : ''}`}
              />
            ))}
            {/* 进度线 */}
            <line
              x1={nodes[0].x}
              y1={nodes[0].y}
              x2={nodes[Math.min(activeNode, nodes.length - 1)].x}
              y2={nodes[Math.min(activeNode, nodes.length - 1)].y}
              className="loading-network-progress"
            />
          </svg>
          
          {/* 节点 */}
          {nodes.map((node, i) => (
            <div
              key={i}
              className={`loading-network-node ${i <= activeNode ? 'active' : ''} ${i === activeNode ? 'current' : ''}`}
              style={{ left: `${node.x}%`, top: `${node.y}%` }}
            >
              <div className="loading-node-circle">
                <node.icon size={20} />
                {i === activeNode && <div className="loading-node-pulse" />}
              </div>
              <span className="loading-node-label">{node.label}</span>
            </div>
          ))}
        </div>
        
        {/* 状态文字 */}
        <div className="loading-status">
          <div className="status-text">
            <Zap size={16} className="status-icon" />
            <span>{status || '准备中...'}</span>
          </div>
        </div>
        
        {/* 装饰元素 */}
        <div className="loading-decoration">
          <div className="hex hex-1" />
          <div className="hex hex-2" />
          <div className="hex hex-3" />
        </div>
      </div>
    </div>
  );
}
