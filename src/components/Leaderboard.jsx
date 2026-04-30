import { useState, useEffect } from 'react';
import { X, Trophy, Target, User, Award, Medal, Flame, Gift, Coins, Sparkles } from 'lucide-react';

const DAILY_REWARDS = { 1: 50, 2: 30, 3: 10 };

export default function Leaderboard({ isOpen, onClose, token, onCreditsChange }) {
  const [type, setType] = useState('yesterday');
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(false);
  const [myRewardStatus, setMyRewardStatus] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const [claimSuccess, setClaimSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setClaimSuccess(false);
    
    const fetchLeaderboard = async () => {
      setLoading(true);
      try {
        const headers = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch(`/api/leaderboard?type=${type}`, { headers });
        const data = await res.json();
        setLeaderboard(data.leaderboard || []);
        if (type === 'yesterday') {
          setMyRewardStatus(data.myRewardStatus || null);
        }
      } catch (err) {
        console.error('Fetch leaderboard error:', err);
      } finally {
        setLoading(false);
      }
    };
    
    fetchLeaderboard();
  }, [isOpen, type, token]);

  const handleClaimReward = async () => {
    if (claiming || !token) return;
    setClaiming(true);
    try {
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const data = await res.json();
      if (data.success) {
        setClaimSuccess(true);
        setMyRewardStatus(prev => prev ? { ...prev, claimed: true } : prev);
        if (data.credits !== undefined) {
          onCreditsChange?.(data.credits);
        }
      }
    } catch (err) {
      console.error('Claim reward error:', err);
    } finally {
      setClaiming(false);
    }
  };

  if (!isOpen) return null;

  const scoreLabel = (item) => {
    if (type === 'completed') return `${item.count} 个项目`;
    if (type === 'accuracy') return `${item.accuracy}%`;
    return `${item.count} 题`;
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target.className === 'modal-overlay' && onClose()}>
      <div className="modal-content leaderboard-modal">
        <button className="modal-close" onClick={onClose}><X size={20} /></button>
        
        <h2><Trophy size={24} /> 排行榜</h2>
        
        <div className="leaderboard-tabs">
          <button 
            className={type === 'yesterday' ? 'active' : ''} 
            onClick={() => setType('yesterday')}
          >
            <Flame size={14} /> 昨日活跃
          </button>
          <button 
            className={type === 'completed' ? 'active' : ''} 
            onClick={() => setType('completed')}
          >
            完成项目数
          </button>
          <button 
            className={type === 'accuracy' ? 'active' : ''} 
            onClick={() => setType('accuracy')}
          >
            正确率
          </button>
        </div>

        {/* 昨日活跃榜奖励提示 */}
        {type === 'yesterday' && (
          <div className="daily-reward-banner">
            <div className="reward-info">
              <Sparkles size={14} />
              <span>前三名奖励：<Trophy size={14} style={{ color: '#fbbf24', verticalAlign: 'middle' }} /> {DAILY_REWARDS[1]} · <Medal size={14} style={{ color: '#9ca3af', verticalAlign: 'middle' }} /> {DAILY_REWARDS[2]} · <Medal size={14} style={{ color: '#cd7f32', verticalAlign: 'middle' }} /> {DAILY_REWARDS[3]} 积分</span>
            </div>
            {myRewardStatus?.eligible && !myRewardStatus.claimed && !claimSuccess && (
              <button 
                className="claim-reward-btn"
                onClick={handleClaimReward}
                disabled={claiming}
              >
                <Gift size={14} />
                {claiming ? '领取中...' : `领取 ${myRewardStatus.reward} 积分`}
              </button>
            )}
            {(myRewardStatus?.claimed || claimSuccess) && myRewardStatus?.eligible && (
              <span className="reward-claimed-tag">
                <Coins size={12} /> 已领取
              </span>
            )}
          </div>
        )}
        
        {loading ? (
          <div className="loading-small">加载中...</div>
        ) : leaderboard.length === 0 ? (
          <div className="empty-state">
            {type === 'yesterday' ? '昨天还没有人做题，今天加油吧！' : '暂无数据'}
          </div>
        ) : (
          <div className="leaderboard-list">
            {leaderboard.map((item, idx) => (
              <div key={item.userId} className={`leaderboard-item rank-${idx + 1}`}>
                <span className="rank">
                  {idx === 0 ? <Trophy size={18} className="gold" /> : 
                   idx === 1 ? <Medal size={18} className="silver" /> : 
                   idx === 2 ? <Award size={18} className="bronze" /> : idx + 1}
                </span>
                <div className="user-info">
                  {item.avatar ? (
                    <img src={item.avatar} alt="" className="avatar" />
                  ) : (
                    <User size={20} className="avatar-placeholder" />
                  )}
                  <span className="name">{item.nickname}</span>
                </div>
                <span className="score">
                  {scoreLabel(item)}
                  {type === 'yesterday' && idx < 3 && (
                    <span className="reward-badge">+{DAILY_REWARDS[idx + 1]}</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
