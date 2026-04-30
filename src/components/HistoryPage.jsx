import { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft, BookOpen, CheckCircle, Clock, Play, Search as SearchIcon,
  Target, Trophy, TrendingUp, Calendar, Package, Sparkles, X
} from 'lucide-react';
import '../styles/history-page.css';

// 时间范围工具
const TIME_RANGES = {
  all: { label: '全部', test: () => true },
  today: { label: '今天', test: (d) => (Date.now() - d) < 86400000 },
  week: { label: '本周', test: (d) => (Date.now() - d) < 7 * 86400000 },
  month: { label: '本月', test: (d) => (Date.now() - d) < 30 * 86400000 },
};

const STATUS_FILTERS = {
  all: '全部',
  ongoing: '进行中',
  completed: '已完成',
};

const SORT_OPTIONS = {
  updated: { label: '最近更新', key: 'updated_at', reverse: true },
  created: { label: '最早开始', key: 'created_at', reverse: false },
  progress: { label: '完成度', key: 'progress', reverse: true },
  accuracy: { label: '正确率', key: 'accuracy', reverse: true },
};

export default function HistoryPage({ token, onBack, onContinue }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('updated');

  // 加载数据
  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/learning?action=history', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        const data = await res.json();
        if (!cancelled) setRecords(data.records || []);
      } catch (err) {
        if (!cancelled) setError('加载失败，请稍后重试');
        console.error('Fetch history error:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  // 预处理：给每条记录添加计算字段
  const enriched = useMemo(() => {
    return records.map(r => {
      const answered = r.answers ? Object.keys(r.answers).length : 0;
      const total = r.total_questions || 0;
      const correct = r.correct_count || 0;
      const progress = total > 0 ? (answered / total) * 100 : 0;
      const accuracy = answered > 0 ? (correct / answered) * 100 : 0;
      const updatedTs = new Date(r.updated_at).getTime();
      const createdTs = r.created_at ? new Date(r.created_at).getTime() : updatedTs;
      return { ...r, _answered: answered, _total: total, _correct: correct, progress, accuracy, _updatedTs: updatedTs, _createdTs: createdTs };
    });
  }, [records]);

  // 统计卡片数据
  const stats = useMemo(() => {
    const totalProjects = enriched.length;
    const completedCount = enriched.filter(r => r.completed).length;
    const totalAnswered = enriched.reduce((sum, r) => sum + r._answered, 0);
    const totalCorrect = enriched.reduce((sum, r) => sum + r._correct, 0);
    const avgAccuracy = totalAnswered > 0 ? (totalCorrect / totalAnswered) * 100 : 0;
    return { totalProjects, completedCount, totalAnswered, avgAccuracy };
  }, [enriched]);

  // 筛选 + 排序
  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const timeTest = TIME_RANGES[timeFilter].test;
    let list = enriched.filter(r => {
      const name = (r.repo_full_name || r.repo_name || '').toLowerCase();
      if (q && !name.includes(q)) return false;
      if (statusFilter === 'ongoing' && r.completed) return false;
      if (statusFilter === 'completed' && !r.completed) return false;
      if (!timeTest(r._updatedTs)) return false;
      return true;
    });
    const opt = SORT_OPTIONS[sortBy];
    list.sort((a, b) => {
      const av = opt.key === 'updated_at' ? a._updatedTs
               : opt.key === 'created_at' ? a._createdTs
               : a[opt.key] ?? 0;
      const bv = opt.key === 'updated_at' ? b._updatedTs
               : opt.key === 'created_at' ? b._createdTs
               : b[opt.key] ?? 0;
      return opt.reverse ? bv - av : av - bv;
    });
    return list;
  }, [enriched, searchQuery, statusFilter, timeFilter, sortBy]);

  const hasFilter = searchQuery || statusFilter !== 'all' || timeFilter !== 'all';
  const resetFilters = () => { setSearchQuery(''); setStatusFilter('all'); setTimeFilter('all'); };

  const handleContinue = (record) => { onContinue?.(record); };

  return (
    <div className="history-page">
      <div className="history-page-bg">
        <div className="history-bg-gradient" />
        <div className="history-bg-grid" />
      </div>

      <div className="history-container">
        <button className="history-back-btn" onClick={onBack}>
          <ArrowLeft size={18} />
          <span>返回</span>
        </button>

        <div className="history-hero">
          <div className="history-hero-badge">
            <BookOpen size={16} />
            <span>学习历史</span>
          </div>
          <h1 className="history-hero-title">
            <span>你的</span>
            <span className="history-highlight">学习足迹</span>
          </h1>
          <p className="history-hero-desc">
            回顾学习过的每一个项目，继续未完成的旅程
          </p>
        </div>

        <div className="history-stats-grid">
          <StatCard icon={Package} label="学习项目" value={stats.totalProjects} color="#00d4ff" />
          <StatCard icon={CheckCircle} label="已完成" value={stats.completedCount} color="#10b981" />
          <StatCard icon={Target} label="答题总数" value={stats.totalAnswered} color="#7c3aed" />
          <StatCard icon={Trophy} label="平均正确率" value={`${stats.avgAccuracy.toFixed(0)}%`} color="#ffa500" />
        </div>

        <div className="history-toolbar">
          <div className="history-search">
            <SearchIcon size={16} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索项目名称..."
            />
            {searchQuery && (
              <button className="history-search-clear" onClick={() => setSearchQuery('')}>
                <X size={14} />
              </button>
            )}
          </div>

          <FilterChips
            label="状态"
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUS_FILTERS}
          />

          <FilterChips
            label="时间"
            value={timeFilter}
            onChange={setTimeFilter}
            options={Object.fromEntries(Object.entries(TIME_RANGES).map(([k, v]) => [k, v.label]))}
          />

          <div className="history-sort">
            <span className="history-toolbar-label">排序</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              {Object.entries(SORT_OPTIONS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="history-loading">
            <div className="history-spinner" />
            <span>加载中...</span>
          </div>
        ) : error ? (
          <div className="history-empty">
            <div className="history-empty-icon"><X size={32} /></div>
            <h3>{error}</h3>
          </div>
        ) : enriched.length === 0 ? (
          <div className="history-empty">
            <div className="history-empty-icon"><Sparkles size={32} /></div>
            <h3>还没有学习记录</h3>
            <p>搜索一个 GitHub 项目，开始你的第一次学习吧！</p>
            <button className="history-empty-btn" onClick={onBack}>
              <ArrowLeft size={16} /> 返回搜索
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="history-empty">
            <div className="history-empty-icon"><SearchIcon size={32} /></div>
            <h3>没有符合条件的记录</h3>
            <p>尝试调整搜索关键词或筛选条件</p>
            {hasFilter && (
              <button className="history-empty-btn" onClick={resetFilters}>
                <X size={14} /> 清除筛选
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="history-result-meta">
              共 <strong>{visible.length}</strong> 条记录
              {visible.length !== enriched.length && ` · 已过滤 ${enriched.length - visible.length} 条`}
            </div>
            <div className="history-cards">
              {visible.map(record => (
                <HistoryCard
                  key={record.id}
                  record={record}
                  onContinue={() => handleContinue(record)}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="history-stat-card" style={{ '--accent': color }}>
      <div className="history-stat-icon"><Icon size={20} /></div>
      <div className="history-stat-info">
        <div className="history-stat-value">{value}</div>
        <div className="history-stat-label">{label}</div>
      </div>
    </div>
  );
}

function FilterChips({ label, value, onChange, options }) {
  return (
    <div className="history-chips-group">
      <span className="history-toolbar-label">{label}</span>
      <div className="history-chips">
        {Object.entries(options).map(([k, v]) => (
          <button
            key={k}
            className={`history-chip ${value === k ? 'active' : ''}`}
            onClick={() => onChange(k)}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

function HistoryCard({ record, onContinue }) {
  const answered = record._answered;
  const total = record._total;
  const progress = record.progress;
  const accuracy = record.accuracy;
  const isCompleted = record.completed;
  const repoName = record.repo_full_name || record.repo_name;

  const updatedDate = new Date(record._updatedTs);
  const relTime = relativeTime(record._updatedTs);

  return (
    <div className={`history-card ${isCompleted ? 'completed' : ''}`}>
      <div className="history-card-head">
        <div className="history-card-title">
          <Package size={16} className="history-card-repo-icon" />
          <h3 title={repoName}>{repoName}</h3>
          {isCompleted && (
            <span className="history-badge completed-badge">
              <CheckCircle size={12} /> 已完成
            </span>
          )}
          {!isCompleted && answered > 0 && (
            <span className="history-badge ongoing-badge">
              <TrendingUp size={12} /> 进行中
            </span>
          )}
        </div>
      </div>

      <div className="history-card-progress">
        <div className="history-progress-bar">
          <div className="history-progress-fill" style={{ width: `${Math.min(progress, 100)}%` }} />
        </div>
        <div className="history-progress-text">
          {answered}/{total || '?'}
        </div>
      </div>

      <div className="history-card-meta">
        <div className="history-meta-item">
          <Target size={13} />
          <span>正确率 <strong>{accuracy.toFixed(0)}%</strong></span>
        </div>
        <div className="history-meta-item">
          <Calendar size={13} />
          <span title={updatedDate.toLocaleString()}>{relTime}</span>
        </div>
      </div>

      <button className="history-card-btn" onClick={onContinue}>
        <Play size={14} />
        <span>{isCompleted ? '重新学习' : '继续学习'}</span>
      </button>
    </div>
  );
}

function relativeTime(ts) {
  const diff = Date.now() - ts;
  if (diff < 60 * 1000) return '刚刚';
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 7 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / 86400000)} 天前`;
  return new Date(ts).toLocaleDateString();
}
