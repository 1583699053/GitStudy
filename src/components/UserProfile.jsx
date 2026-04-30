import { useState, useEffect } from 'react';
import { X, Coins, Gift, Copy, Check, ChevronRight, Sparkles, CreditCard, Users, Clock, Trophy, Share2 } from 'lucide-react';
// 开源版已移除积分系统

export default function UserProfile({ user, token, onClose, onCreditsChange, onShowLeaderboard, onShowContact }) {
  const [tab, setTab] = useState('overview'); // overview, recharge, invite, logs
  const [inviteInfo, setInviteInfo] = useState(null);
  const [creditLogs, setCreditLogs] = useState([]);
  const [plans, setPlans] = useState([]);
  const [copied, setCopied] = useState(false);
  const [cardCode, setCardCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [redeemMsg, setRedeemMsg] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [logFilter, setLogFilter] = useState('all'); // all, income, expense

  useEffect(() => {
    if (!token) return;
    loadData();
  }, [token, tab]);

  const loadData = async () => {
    setLoading(true);
    try {
      // 开源版已移除积分系统
      setInviteInfo(null);
      setCreditLogs([]);
      setPlans([]);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyInvite = () => {
    if (!inviteInfo?.inviteCode) return;
    const url = `${window.location.origin}/?invite=${inviteInfo.inviteCode}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClaim = async () => {
    // 开源版已移除积分系统
  };

  const handleRedeem = async () => {
    // 开源版已移除积分系统
  };

  const showCelebration = () => {
    const container = document.createElement('div');
    container.className = 'redeem-celebration';
    document.body.appendChild(container);
    
    const colors = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff6bd6', '#ffa94d', '#00d4ff', '#a78bfa'];
    
    // 5 波烟花，覆盖整个屏幕
    for (let f = 0; f < 5; f++) {
      const cx = 15 + Math.random() * 70;
      const cy = 25 + Math.random() * 30; // 爆炸高度
      const launchDelay = f * 350;
      
      // 发射轨迹
      const trail = document.createElement('div');
      trail.className = 'firework-trail';
      trail.style.left = `${cx}%`;
      trail.style.setProperty('--target-y', `${cy}%`);
      trail.style.animationDelay = `${launchDelay}ms`;
      container.appendChild(trail);
      
      // 主爆炸粒子 - 更多更大
      const burstColor = colors[Math.floor(Math.random() * colors.length)];
      const burstColor2 = colors[Math.floor(Math.random() * colors.length)];
      const particleCount = 30 + Math.floor(Math.random() * 15);
      
      for (let i = 0; i < particleCount; i++) {
        const p = document.createElement('div');
        p.className = 'firework-particle';
        const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.4;
        const dist = 100 + Math.random() * 150;
        p.style.left = `${cx}%`;
        p.style.top = `${cy}%`;
        p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
        p.style.setProperty('--dy', `${Math.sin(angle) * dist - 40}px`);
        const c = i % 3 === 0 ? burstColor2 : burstColor;
        p.style.background = c;
        p.style.boxShadow = `0 0 8px ${c}, 0 0 16px ${c}`;
        p.style.animationDelay = `${launchDelay + 450}ms`;
        // 随机大小
        const size = 4 + Math.random() * 5;
        p.style.width = `${size}px`;
        p.style.height = `${size}px`;
        container.appendChild(p);
      }
      
      // 星星碎片（小拖尾）
      for (let s = 0; s < 8; s++) {
        const spark = document.createElement('div');
        spark.className = 'firework-spark';
        const angle = (Math.PI * 2 * s) / 8 + Math.random() * 0.5;
        const dist = 50 + Math.random() * 60;
        spark.style.left = `${cx}%`;
        spark.style.top = `${cy}%`;
        spark.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
        spark.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
        spark.style.background = '#fff';
        spark.style.animationDelay = `${launchDelay + 600}ms`;
        container.appendChild(spark);
      }
    }
    
    setTimeout(() => container.remove(), 4000);
  };

  // 卡密平台购买链接（按面额从小到大）
  const buyLinks = {
    1: 'https://pay.ldxp.cn/item/eifsym',
    5: 'https://pay.ldxp.cn/item/ugxwaz',
    20: 'https://pay.ldxp.cn/item/pkcjdy',
    50: 'https://pay.ldxp.cn/item/7qerxt',
    100: 'https://pay.ldxp.cn/item/9mer4z',
    500: 'https://pay.ldxp.cn/item/2ye93o',
  };

  const formatTime = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  const typeLabels = {
    register_bonus: '注册奖励',
    invite_bonus: '邀请奖励',
    consume: 'AI 消耗',
    recharge: '充值',
    admin_grant: '系统发放',
  };

  return (
    <div className="profile-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="profile-container">
        <button className="profile-close" onClick={onClose}><X size={20} /></button>

        <div className="profile-header">
          <div className="profile-avatar">
            {user.nickname?.[0]?.toUpperCase() || '?'}
          </div>
          <div className="profile-user-info">
            <div className="profile-nickname">{user.nickname}</div>
            <div className="profile-email">{user.email}</div>
          </div>
          <div className="profile-credits-card">
            <Coins size={18} />
            <span className="profile-credits-num" style={{ fontSize: `${Math.max(14, 22 - String(user.credits ?? 0).length * 1.5)}px` }}>{user.credits ?? 0}</span>
            <span className="profile-credits-unit">积分</span>
          </div>
        </div>

        <div className="profile-tabs">
          {[
            { key: 'overview', label: '奖励中心', icon: <Gift size={14} /> },
            { key: 'recharge', label: '充值', icon: <CreditCard size={14} /> },
            { key: 'invite', label: '邀请好友', icon: <Users size={14} /> },
            { key: 'logs', label: '积分明细', icon: <Clock size={14} /> },
          ].map(t => (
            <button key={t.key} className={`profile-tab ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        <div className="profile-content">
          {/* 奖励中心 */}
          {tab === 'overview' && (
            <div className="profile-rewards">
              <div className="reward-item claimed">
                <div className="reward-icon"><Sparkles size={16} /></div>
                <div className="reward-info">
                  <div className="reward-title">新人注册奖励</div>
                  <div className="reward-desc">注册即送 {inviteInfo?.registerBonus || 20} 积分</div>
                </div>
                <div className="reward-amount">+{inviteInfo?.registerBonus || 20}</div>
                <div className="reward-status claimed">已领取</div>
              </div>

              <div className={`reward-item ${inviteInfo?.claimableCount > 0 ? 'claimable' : ''}`}>
                <div className="reward-icon"><Users size={16} /></div>
                <div className="reward-info">
                  <div className="reward-title">邀请好友奖励</div>
                  <div className="reward-desc">邀请好友注册并使用，双方各得 {inviteInfo?.inviteBonus || 20} 积分</div>
                </div>
                <div className="reward-amount">+{inviteInfo?.inviteBonus || 20}</div>
                {inviteInfo?.claimableCount > 0 ? (
                  <button className="reward-claim-btn" onClick={handleClaim} disabled={claiming}>
                    {claiming ? '领取中...' : `领取 (${inviteInfo.claimableCount})`}
                  </button>
                ) : (
                  <button className="reward-invite-btn" onClick={() => setTab('invite')}>
                    去邀请 <ChevronRight size={12} />
                  </button>
                )}
              </div>

              <div className="reward-item">
                <div className="reward-icon"><Trophy size={16} /></div>
                <div className="reward-info">
                  <div className="reward-title">排行榜奖励</div>
                  <div className="reward-desc">每日排行榜前三名可领取积分奖励</div>
                </div>
                <div className="reward-amount">+50</div>
                <button className="reward-invite-btn" onClick={() => { onClose(); onShowLeaderboard?.(); }}>
                  去领取 <ChevronRight size={12} />
                </button>
              </div>

              <div className="reward-item">
                <div className="reward-icon"><Share2 size={16} /></div>
                <div className="reward-info">
                  <div className="reward-title">分享奖励</div>
                  <div className="reward-desc">分享使用体验至朋友圈、小红书、抖音等平台并集齐10个赞，可领取100积分</div>
                </div>
                <div className="reward-amount">+100</div>
                <button className="reward-invite-btn" onClick={() => { onClose(); onShowContact?.(); }}>
                  去领取 <ChevronRight size={12} />
                </button>
              </div>
            </div>
          )}

          {/* 充值 */}
          {tab === 'recharge' && (
            <div className="profile-recharge">
              <div className="redeem-section">
                <div className="redeem-title">卡密充值</div>
                <div className="redeem-input-row">
                  <input
                    type="text"
                    className="redeem-input"
                    placeholder="请输入卡密"
                    value={cardCode}
                    onChange={(e) => setCardCode(e.target.value.toUpperCase())}
                    maxLength={20}
                    onKeyDown={(e) => e.key === 'Enter' && handleRedeem()}
                  />
                  <button className="redeem-btn" onClick={handleRedeem} disabled={redeeming || !cardCode.trim()}>
                    {redeeming ? '激活中...' : '激活'}
                  </button>
                </div>
                {redeemMsg && (
                  <div className={`redeem-msg ${redeemMsg.type}`}>{redeemMsg.text}</div>
                )}
              </div>

              <div className="recharge-divider">
                <span>在线充值</span>
              </div>

              <div className="recharge-plans">
                {plans.map(plan => (
                  <div key={plan.yuan} className="recharge-plan">
                    <div className="plan-price">¥{plan.yuan}</div>
                    <div className="plan-credits">{plan.credits} 积分</div>
                    {plan.bonus > 0 && <div className="plan-bonus">含赠送 {plan.bonus}</div>}
                    <a className="plan-buy-btn" href={buyLinks[plan.yuan]} target="_blank" rel="noopener noreferrer">
                      购买
                    </a>
                  </div>
                ))}
              </div>
              <div className="recharge-note">
                <p>支付完成后，在上方输入卡密激活即可到账</p>
              </div>
            </div>
          )}

          {/* 邀请好友 */}
          {tab === 'invite' && (
            <div className="profile-invite">
              <div className="invite-card">
                <div className="invite-title">你的专属邀请链接</div>
                <div className="invite-link-box" onClick={handleCopyInvite}>
                  <span className="invite-link-text">
                    {inviteInfo?.inviteCode
                      ? `${window.location.origin}/?invite=${inviteInfo.inviteCode}`
                      : '加载中...'}
                  </span>
                  {copied ? <Check size={14} className="invite-copied-icon" /> : <Copy size={14} />}
                </div>
                <div className="invite-tip">好友通过此链接注册并使用 AI 功能后，双方各得 {inviteInfo?.inviteBonus || 20} 积分</div>
              </div>

              {inviteInfo?.records?.length > 0 && (
                <div className="invite-records">
                  <div className="invite-records-title">邀请记录</div>
                  {inviteInfo.records.map((r, i) => (
                    <div key={i} className="invite-record-item">
                      <span className="invite-record-name">{r.invitee?.nickname || r.invitee?.email || '用户'}</span>
                      <span className="invite-record-time">{formatTime(r.created_at)}</span>
                      <span className={`invite-record-status ${r.invitee_activated ? 'activated' : ''}`}>
                        {r.invitee_activated ? (r.inviter_rewarded ? '已领取' : '可领取') : '待激活'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 积分明细 */}
          {tab === 'logs' && (
            <div className="profile-logs">
              <div className="logs-filter">
                <button className={`logs-filter-btn ${logFilter === 'all' ? 'active' : ''}`} onClick={() => setLogFilter('all')}>全部</button>
                <button className={`logs-filter-btn ${logFilter === 'income' ? 'active' : ''}`} onClick={() => setLogFilter('income')}>获得</button>
                <button className={`logs-filter-btn ${logFilter === 'expense' ? 'active' : ''}`} onClick={() => setLogFilter('expense')}>消费</button>
              </div>
              {creditLogs.filter(log => {
                if (logFilter === 'income') return log.amount > 0;
                if (logFilter === 'expense') return log.amount < 0;
                return true;
              }).length === 0 ? (
                <div className="logs-empty">暂无{logFilter === 'income' ? '获得' : logFilter === 'expense' ? '消费' : '积分'}记录</div>
              ) : (
                creditLogs.filter(log => {
                  if (logFilter === 'income') return log.amount > 0;
                  if (logFilter === 'expense') return log.amount < 0;
                  return true;
                }).map((log, i) => (
                  <div key={i} className="log-item">
                    <div className="log-info">
                      <div className="log-desc">{log.description || typeLabels[log.type] || log.type}</div>
                      <div className="log-time">{formatTime(log.created_at)}</div>
                    </div>
                    <div className={`log-amount ${log.amount > 0 ? 'income' : 'expense'}`}>
                      {log.amount > 0 ? '+' : ''}{log.amount}
                    </div>
                    <div className="log-balance">余额 {log.balance_after}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
