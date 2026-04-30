import { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft, Star, Search as SearchIcon, Trash2, ChevronDown, ChevronUp,
  X, Package, Sparkles, List, FolderOpen, Code2, CheckSquare, HelpCircle
} from 'lucide-react';
import '../styles/favorites-page.css';

const TIME_RANGES = {
  all: { label: '全部', test: () => true },
  today: { label: '今天', test: (d) => (Date.now() - d) < 86400000 },
  week: { label: '本周', test: (d) => (Date.now() - d) < 7 * 86400000 },
  month: { label: '本月', test: (d) => (Date.now() - d) < 30 * 86400000 },
};

const TYPE_LABELS = {
  choice: { label: '选择题', icon: HelpCircle, color: '#00d4ff' },
  truefalse: { label: '判断题', icon: CheckSquare, color: '#10b981' },
  code: { label: '代码补全', icon: Code2, color: '#ffa500' },
  codewrite: { label: '代码默写', icon: Code2, color: '#ff6b00' },
  fillblank: { label: '代码填空', icon: Code2, color: '#ffa500' },
};

function isCodeLike(typeKey) {
  return typeKey === 'code' || typeKey === 'codewrite' || typeKey === 'fillblank';
}

const SORT_OPTIONS = {
  newest: { label: '最新收藏', fn: (a, b) => b._ts - a._ts },
  oldest: { label: '最早收藏', fn: (a, b) => a._ts - b._ts },
  repo: { label: '按项目', fn: (a, b) => (a.repo_name || '').localeCompare(b.repo_name || '') },
};

function getType(q) {
  const t = q?.type || 'choice';
  return TYPE_LABELS[t] ? t : 'choice';
}

export default function FavoritesPage({ token, onBack }) {
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState({});

  const [searchQuery, setSearchQuery] = useState('');
  const [repoFilter, setRepoFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [viewMode, setViewMode] = useState('list'); // list | group

  useEffect(() => {
    if (!token) { setLoading(false); return; }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/learning?action=favorites', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        const data = await res.json();
        if (!cancelled) setFavorites(data.favorites || []);
      } catch (err) {
        if (!cancelled) setError('加载失败，请稍后重试');
        console.error('Fetch favorites error:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  // 预处理
  const enriched = useMemo(() => favorites.map(f => ({
    ...f,
    _ts: new Date(f.created_at).getTime(),
    _type: getType(f.question_data),
  })), [favorites]);

  // 项目列表（含数量）
  const repoOptions = useMemo(() => {
    const counter = new Map();
    enriched.forEach(f => {
      const key = f.repo_name || '(未知)';
      counter.set(key, (counter.get(key) || 0) + 1);
    });
    return Array.from(counter.entries()).sort((a, b) => b[1] - a[1]);
  }, [enriched]);

  // 统计
  const stats = useMemo(() => {
    const total = enriched.length;
    const repos = new Set(enriched.map(f => f.repo_name)).size;
    const typeCount = { choice: 0, truefalse: 0, codeAll: 0 };
    enriched.forEach(f => {
      if (isCodeLike(f._type)) typeCount.codeAll++;
      else if (typeCount[f._type] !== undefined) typeCount[f._type]++;
    });
    return { total, repos, typeCount };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const timeTest = TIME_RANGES[timeFilter].test;
    return enriched.filter(f => {
      if (repoFilter !== 'all' && f.repo_name !== repoFilter) return false;
      if (typeFilter !== 'all') {
        const t = isCodeLike(f._type) ? 'code' : f._type;
        if (t !== typeFilter) return false;
      }
      if (!timeTest(f._ts)) return false;
      if (q) {
        const name = (f.repo_name || '').toLowerCase();
        const qtext = (f.question_data?.question || '').toLowerCase();
        if (!name.includes(q) && !qtext.includes(q)) return false;
      }
      return true;
    }).sort(SORT_OPTIONS[sortBy].fn);
  }, [enriched, searchQuery, repoFilter, typeFilter, timeFilter, sortBy]);

  // 按项目分组
  const grouped = useMemo(() => {
    const g = new Map();
    filtered.forEach(f => {
      const key = f.repo_name || '(未知)';
      if (!g.has(key)) g.set(key, []);
      g.get(key).push(f);
    });
    return Array.from(g.entries());
  }, [filtered]);

  const toggleExpand = (id) => setExpanded(p => ({ ...p, [id]: !p[id] }));

  const handleRemove = async (item) => {
    try {
      const qs = new URLSearchParams({
        action: 'favorite',
        repoName: item.repo_name,
        chapterIndex: String(item.chapter_index),
        questionIndex: String(item.question_index),
      }).toString();
      const res = await fetch(`/api/learning?${qs}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          repoName: item.repo_name,
          chapterIndex: item.chapter_index,
          questionIndex: item.question_index,
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.error('Remove favorite failed:', res.status, text);
        return;
      }
      setFavorites(prev => prev.filter(f => f.id !== item.id));
    } catch (err) {
      console.error('Remove favorite error:', err);
    }
  };

  const hasFilter = searchQuery || repoFilter !== 'all' || typeFilter !== 'all' || timeFilter !== 'all';
  const resetFilters = () => {
    setSearchQuery(''); setRepoFilter('all'); setTypeFilter('all'); setTimeFilter('all');
  };

  return (
    <div className="history-page favorites-page">
      <div className="history-page-bg">
        <div className="history-bg-gradient favorites-bg-gradient" />
        <div className="history-bg-grid" />
      </div>

      <div className="history-container">
        <button className="history-back-btn" onClick={onBack}>
          <ArrowLeft size={18} /><span>返回</span>
        </button>

        <div className="history-hero">
          <div className="history-hero-badge favorites-hero-badge">
            <Star size={16} /><span>我的收藏</span>
          </div>
          <h1 className="history-hero-title">
            <span>精选的</span>
            <span className="history-highlight favorites-highlight">学习题目</span>
          </h1>
          <p className="history-hero-desc">反复学习收藏的题目，巩固你掌握的知识</p>
        </div>

        <div className="history-stats-grid">
          <StatCard icon={Star} label="收藏总数" value={stats.total} color="#ffd93d" />
          <StatCard icon={Package} label="涉及项目" value={stats.repos} color="#00d4ff" />
          <StatCard icon={HelpCircle} label="选择/判断题" value={stats.typeCount.choice + stats.typeCount.truefalse} color="#7c3aed" />
          <StatCard icon={Code2} label="代码题" value={stats.typeCount.codeAll} color="#ffa500" />
        </div>

        <div className="history-toolbar favorites-toolbar">
          <div className="history-search">
            <SearchIcon size={16} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索项目或题目内容..."
            />
            {searchQuery && (
              <button className="history-search-clear" onClick={() => setSearchQuery('')}>
                <X size={14} />
              </button>
            )}
          </div>

          <div className="favorites-select-wrap">
            <span className="history-toolbar-label">项目</span>
            <select
              className="history-sort-select"
              value={repoFilter}
              onChange={(e) => setRepoFilter(e.target.value)}
            >
              <option value="all">全部 ({enriched.length})</option>
              {repoOptions.map(([name, count]) => (
                <option key={name} value={name}>{name} ({count})</option>
              ))}
            </select>
          </div>

          <div className="history-chips-group">
            <span className="history-toolbar-label">题型</span>
            <div className="history-chips">
              {[['all', '全部'], ['choice', '选择'], ['truefalse', '判断'], ['code', '代码']].map(([k, v]) => (
                <button key={k} className={`history-chip ${typeFilter === k ? 'active' : ''}`} onClick={() => setTypeFilter(k)}>{v}</button>
              ))}
            </div>
          </div>

          <div className="history-chips-group">
            <span className="history-toolbar-label">时间</span>
            <div className="history-chips">
              {Object.entries(TIME_RANGES).map(([k, v]) => (
                <button key={k} className={`history-chip ${timeFilter === k ? 'active' : ''}`} onClick={() => setTimeFilter(k)}>{v.label}</button>
              ))}
            </div>
          </div>

          <div className="history-sort">
            <span className="history-toolbar-label">排序</span>
            <select className="history-sort-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              {Object.entries(SORT_OPTIONS).map(([k, v]) => (<option key={k} value={k}>{v.label}</option>))}
            </select>
          </div>

          <div className="favorites-view-toggle">
            <button
              className={`favorites-view-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
              title="列表视图"
            ><List size={15} /> 列表</button>
            <button
              className={`favorites-view-btn ${viewMode === 'group' ? 'active' : ''}`}
              onClick={() => setViewMode('group')}
              title="按项目分组"
            ><FolderOpen size={15} /> 分组</button>
          </div>
        </div>

        {loading ? (
          <div className="history-loading">
            <div className="history-spinner" /><span>加载中...</span>
          </div>
        ) : error ? (
          <div className="history-empty">
            <div className="history-empty-icon"><X size={32} /></div>
            <h3>{error}</h3>
          </div>
        ) : enriched.length === 0 ? (
          <div className="history-empty">
            <div className="history-empty-icon"><Sparkles size={32} /></div>
            <h3>还没有收藏的题目</h3>
            <p>做题时点击题目右上角的 ⭐ 即可收藏</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="history-empty">
            <div className="history-empty-icon"><SearchIcon size={32} /></div>
            <h3>没有符合条件的题目</h3>
            {hasFilter && (
              <button className="history-empty-btn" onClick={resetFilters}>
                <X size={14} /> 清除筛选
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="history-result-meta">
              共 <strong>{filtered.length}</strong> 条
              {filtered.length !== enriched.length && ` · 已过滤 ${enriched.length - filtered.length} 条`}
              {viewMode === 'group' && ` · ${grouped.length} 个项目`}
            </div>

            {viewMode === 'list' ? (
              <div className="favorites-list">
                {filtered.map(item => (
                  <FavoriteCard
                    key={item.id}
                    item={item}
                    expanded={!!expanded[item.id]}
                    onToggle={() => toggleExpand(item.id)}
                    onRemove={() => handleRemove(item)}
                  />
                ))}
              </div>
            ) : (
              <div className="favorites-groups">
                {grouped.map(([repo, items]) => (
                  <GroupSection
                    key={repo}
                    repo={repo}
                    items={items}
                    expanded={expanded}
                    onToggle={toggleExpand}
                    onRemove={handleRemove}
                  />
                ))}
              </div>
            )}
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

function GroupSection({ repo, items, expanded, onToggle, onRemove }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="favorites-group">
      <div className="favorites-group-head" onClick={() => setOpen(!open)}>
        <Package size={16} />
        <span className="favorites-group-name">{repo}</span>
        <span className="favorites-group-count">{items.length} 题</span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </div>
      {open && (
        <div className="favorites-list">
          {items.map(item => (
            <FavoriteCard
              key={item.id}
              item={item}
              expanded={!!expanded[item.id]}
              onToggle={() => onToggle(item.id)}
              onRemove={() => onRemove(item)}
              hideRepoName
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FavoriteCard({ item, expanded, onToggle, onRemove, hideRepoName }) {
  const q = item.question_data || {};
  const typeKey = getType(q);
  const typeMeta = TYPE_LABELS[typeKey];
  const TypeIcon = typeMeta.icon;
  const preview = (q.question || '').replace(/\s+/g, ' ').slice(0, 140);
  const codeLike = isCodeLike(typeKey);

  const renderCorrectAnswer = () => {
    if (q.type === 'choice' || !q.type) return q.options?.[q.answer];
    if (q.type === 'truefalse') return q.answer ? '正确' : '错误';
    return String(q.answer ?? '');
  };

  return (
    <div className={`favorites-card ${expanded ? 'expanded' : ''}`}>
      <div className="favorites-card-head" onClick={onToggle}>
        <span className="favorites-type-pill" style={{ '--pill': typeMeta.color }}>
          <TypeIcon size={12} /> {typeMeta.label}
        </span>

        <div className="favorites-card-main">
          {!hideRepoName && <div className="favorites-card-repo">{item.repo_name}</div>}
          <div className="favorites-card-chapter">
            第{item.chapter_index + 1}章 · 第{item.question_index + 1}题
          </div>
          {!expanded && preview && (
            <div className="favorites-card-preview">{preview}{q.question?.length > 140 ? '…' : ''}</div>
          )}
        </div>

        <div className="favorites-card-actions">
          <button
            className="favorites-icon-btn danger"
            onClick={(e) => { e.stopPropagation(); onRemove(); }}
            title="移除收藏"
          >
            <Trash2 size={14} />
          </button>
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </div>
      </div>

      {expanded && (
        <div className="favorites-card-body">
          <div className="favorites-question-text">{q.question}</div>

          {q.code && (
            <pre className="favorites-question-code">
              {q.blank ? q.code.replace(q.blank, '_____') : q.code}
            </pre>
          )}

          {typeKey === 'codewrite' && q.hint && (
            <div className="favorites-hint-box">
              <span className="favorites-hint-label">提示</span>
              <span>{q.hint}</span>
            </div>
          )}

          {q.options && (
            <div className="favorites-options">
              {q.options.map((opt, i) => (
                <div key={i} className={`favorites-option ${i === q.answer ? 'correct' : ''}`}>
                  <span className="favorites-option-idx">{String.fromCharCode(65 + i)}</span>
                  <span>{opt}</span>
                </div>
              ))}
            </div>
          )}

          <div className={`favorites-answer-row ${codeLike ? 'is-code' : ''}`}>
            <span className="favorites-answer-label">正确答案</span>
            {codeLike && !q.options ? (
              <pre className="favorites-answer-code">{renderCorrectAnswer()}</pre>
            ) : (
              <span className="favorites-answer-value">{renderCorrectAnswer()}</span>
            )}
          </div>

          {q.explanation && (
            <div className="favorites-explanation">
              <div className="favorites-explanation-label">解析</div>
              <div>{q.explanation}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
