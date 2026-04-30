import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MessageCircle, X, User, Bot, AlertTriangle } from 'lucide-react';

export default function ChatSidebar({
  showChat,
  setShowChat,
  chatHistory,
  chatInput,
  setChatInput,
  chatLoading,
  handleSendChat,
  width,
  isDemoMode,
  onExitDemo,
  onLogin
}) {
  const messagesContainerRef = useRef(null);
  const prevHistoryLengthRef = useRef(0);
  const [showDemoNotice, setShowDemoNotice] = useState(false);

  // 只在消息数量变化或 AI 回复时滚动聊天容器到底部
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    
    const currentLength = chatHistory.length;
    if (currentLength > prevHistoryLengthRef.current || chatLoading) {
      // 滚动聊天容器到底部，而不是整个页面
      container.scrollTop = container.scrollHeight;
    }
    prevHistoryLengthRef.current = currentLength;
  }, [chatHistory, chatLoading]);

  // 演示模式下尝试发送消息时显示提示
  const handleSendWithDemo = () => {
    if (isDemoMode) {
      setShowDemoNotice(true);
      return;
    }
    handleSendChat();
  };

  if (!showChat) return null;

  // 过滤掉注入的代码上下文消息（前两条），只显示用户实际的对话
  const visibleHistory = chatHistory.length > 2 
    ? chatHistory.slice(2)  // 跳过前两条（代码注入 + AI确认）
    : chatHistory;

  return (
    <div className="chat-sidebar" style={{ width: `${width}px` }}>
      <div className="chat-header">
        <span><MessageCircle size={14} /> AI 对话 {isDemoMode && <span style={{ color: '#f59e0b', fontSize: '11px' }}>(演示)</span>}</span>
        <button className="chat-close" onClick={() => setShowChat(false)}><X size={16} /></button>
      </div>
      <div className="chat-messages" ref={messagesContainerRef}>
        {isDemoMode && showDemoNotice ? (
          <div className="demo-chat-notice">
            <AlertTriangle size={32} style={{ color: '#f59e0b', marginBottom: '12px' }} />
            <p>演示模式下 AI 对话功能不可用</p>
            <p style={{ fontSize: '13px', color: '#666' }}>登录后搜索项目即可体验完整的 AI 对话功能</p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '16px' }}>
              <button onClick={() => { onExitDemo?.(); onLogin?.(); }}>登录使用</button>
              <button onClick={() => setShowDemoNotice(false)} style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)' }}>继续浏览</button>
            </div>
          </div>
        ) : (
          <>
            {visibleHistory.length === 0 && (
              <div className="chat-welcome">
                {isDemoMode ? (
                  <p>演示模式下 AI 对话功能受限。登录后搜索项目可体验完整功能。</p>
                ) : (
                  <p>有什么问题？可以问我关于这个文件的任何问题，或者分享你的理解让我帮你检查。</p>
                )}
              </div>
            )}
            {visibleHistory.map((msg, idx) => (
              <div key={idx} className={`chat-message ${msg.role}`}>
                <div className="chat-avatar">{msg.role === 'user' ? <User size={18} /> : <Bot size={18} />}</div>
                <div className="chat-content">
                  {msg.content ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  ) : (
                    chatLoading && idx === visibleHistory.length - 1 ? '思考中...' : ''
                  )}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
      <div className="chat-input-area">
        <input
          type="text"
          placeholder={isDemoMode ? "演示模式下不可用..." : "输入问题..."}
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          onKeyPress={(e) => e.key === 'Enter' && handleSendWithDemo()}
          disabled={chatLoading}
        />
        <button onClick={handleSendWithDemo} disabled={chatLoading || !chatInput.trim()}>
          发送
        </button>
      </div>
    </div>
  );
}
