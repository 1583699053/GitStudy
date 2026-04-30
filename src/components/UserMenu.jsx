import { useState, useRef, useEffect } from 'react';
import { User, LogOut, BookOpen, Star, XCircle, Trophy, Coins, UserCircle } from 'lucide-react';

export default function UserMenu({ user, onLogout, onShowHistory, onShowFavorites, onShowWrong, onShowLeaderboard, onShowProfile, disabled }) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (disabled) setIsOpen(false);
  }, [disabled]);

  return (
    <div className="user-menu" ref={menuRef}>
      <button className="user-avatar-btn" onClick={() => !disabled && setIsOpen(!isOpen)} disabled={disabled}>
        {user.avatar ? (
          <img src={user.avatar} alt={user.nickname} />
        ) : (
          <User size={20} />
        )}
        <span>{user.nickname}</span>
        <span className="user-credits-badge">
          <Coins size={12} />
          {user.credits ?? 0}
        </span>
      </button>
      
      {isOpen && (
        <div className="user-dropdown">
          <div className="user-info">
            <div className="user-name">{user.nickname}</div>
            <div className="user-email">{user.email}</div>
            <div className="user-credits-display">
              <Coins size={14} />
              <span className="credits-amount" style={{ fontSize: `${Math.max(13, 20 - String(user.credits ?? 0).length * 1.5)}px` }}>{user.credits ?? 0}</span>
              <span className="credits-label">积分</span>
              <button className="credits-recharge-btn" onClick={() => { onShowProfile?.(); setIsOpen(false); }}>个人中心</button>
            </div>
          </div>
          
          <div className="user-menu-items">
            <button onClick={() => { onShowProfile?.(); setIsOpen(false); }}>
              <UserCircle size={16} /> 个人中心
            </button>
            <button onClick={() => { onShowHistory(); setIsOpen(false); }}>
              <BookOpen size={16} /> 学习历史
            </button>
            <button onClick={() => { onShowFavorites(); setIsOpen(false); }}>
              <Star size={16} /> 我的收藏
            </button>
            <button onClick={() => { onShowWrong(); setIsOpen(false); }}>
              <XCircle size={16} /> 错题本
            </button>
            <button onClick={() => { onShowLeaderboard(); setIsOpen(false); }}>
              <Trophy size={16} /> 排行榜
            </button>
          </div>
          
          <button className="logout-btn" onClick={onLogout}>
            <LogOut size={16} /> 退出登录
          </button>
        </div>
      )}
    </div>
  );
}
