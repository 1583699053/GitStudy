import { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft, XCircle, Search as SearchIcon, Trash2, ChevronDown, ChevronUp,
  X, Package, Sparkles, AlertTriangle, Code2, CheckSquare, HelpCircle,
  Flame, RefreshCw, Check, CheckCircle2, Send
} from 'lucide-react';
import '../styles/wrong-page.css';

const TYPE_LABELS = {
  choice: { label: '选择题', icon: HelpCircle, color: '#00d4ff' },
  truefalse: { label: '判断题', icon: CheckSquare, color: '#10b981' },
  code: { label: '代码补全', icon: Code2, color: '#ffa500' },
  codewrite: { label: '代码默写', icon: Code2, color: '#ff6b00' },
  fillblank: { label: '代码填空', icon: Code2, color: '#ffa500' },
};

const SORT_OPTIONS = {
  wrongDesc: {
    label: '错误次数最多',
    hint: '按错过的次数从多到少，最常错的题排最前（次数相同按最近答错时间）',
    fn: (a, b) => (b.wrong_count || 0) - (a.wrong_count || 0) || b._lastTs - a._lastTs,
  },
  recentWrong: {
    label: '最近答错',
    hint: '按"最后一次答错的时间"排序，今天又错一次的老题会排到最前',
    fn: (a, b) => b._lastTs - a._lastTs,
  },
  repo: {
    label: '按项目',
    hint: '按项目名字母顺序聚合同一项目的错题',
    fn: (a, b) => (a.repo_name || '').localeCompare(b.repo_name || ''),
  },
};

function getType(q) {
  const t = q?.type || 'choice';
  return TYPE_LABELS[t] ? t : 'choice';
}

function isCodeLike(typeKey) {
  return typeKey === 'code' || typeKey === 'codewrite' || typeKey === 'fillblank';
}

function normalizeText(s) {
  return (s ?? '').toString().trim().toLowerCase();
}

function normalizeCode(s) {
  return (s ?? '')
    .toString()
    .replace(/\r\n?/g, '\n')
    .replace(/#.*$/gm, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function judgeAnswer(typeKey, userAns, correctAns) {
  if (userAns === undefined || userAns === null || userAns === '') return null;
  if (typeKey === 'choice') return Number(userAns) === Number(correctAns);
  if (typeKey === 'truefalse') return Boolean(userAns) === Boolean(correctAns);
  if (typeKey === 'code' || typeKey === 'fillblank') {
    return normalizeText(userAns) === normalizeText(correctAns);
  }
  if (typeKey === 'codewrite') {
    return normalizeCode(userAns) === normalizeCode(correctAns);
  }
  return normalizeText(userAns) === normalizeText(correctAns);
}

export default function WrongQuestionsPage({ token, onBack }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState({});

  const [searchQuery, setSearchQuery] = useState('');
  const [repoFilter, setRepoFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('wrongDesc');
  const [onlyHighFreq, setOnlyHighFreq] = useState(false); // 只看 wrong_count >= 2
  const [practiceMode, setPracticeMode] = useState(false); // 重练模式：可重新答题
  const [practiceAnswers, setPracticeAnswers] = useState({}); // { id: userAnswer }
  const [practiceSubmitted, setPracticeSubmitted] = useState({}); // { id: true } 已提交

  useEffect(() => {
    if (!token) { setLoading(false); return; }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/learning?action=wrong', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        const data = await res.json();
        if (!cancelled) setItems(data.wrongQuestions || []);
      } catch (err) {
        if (!cancelled) setError('加载失败，请稍后重试');
        console.error('Fetch wrong error:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  const enriched = useMemo(() => items.map(w => ({
    ...w,
    _createdTs: new Date(w.created_at).getTime(),
    _lastTs: new Date(w.last_wrong_at || w.created_at).getTime(),
    _type: getType(w.question_data),
  })), [items]);

  const repoOptions = useMemo(() => {
    const counter = new Map();
    enriched.forEach(w => counter.set(w.repo_name, (counter.get(w.repo_name) || 0) + 1));
    return Array.from(counter.entries()).sort((a, b) => b[1] - a[1]);
  }, [enriched]);

  const stats = useMemo(() => {
    const total = enriched.length;
    const highFreq = enriched.filter(w => (w.wrong_count || 0) >= 2).length;
    const repos = new Set(enriched.map(w => w.repo_name)).size;
    const todayTs = Date.now() - 86400000;
    const todayWrong = enriched.filter(w => w._lastTs > todayTs).length;
    return { total, highFreq, repos, todayWrong };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enriched.filter(w => {
      if (repoFilter !== 'all' && w.repo_name !== repoFilter) return false;
      if (typeFilter !== 'all') {
        const t = isCodeLike(w._type) ? 'code' : w._type;
        if (t !== typeFilter) return false;
      }
      if (onlyHighFreq && (w.wrong_count || 0) < 2) return false;
      if (q) {
        const name = (w.repo_name || '').toLowerCase();
        const qtext = (w.question_data?.question || '').toLowerCase();
        if (!name.includes(q) && !qtext.includes(q)) return false;
      }
      return true;
    }).sort(SORT_OPTIONS[sortBy].fn);
  }, [enriched, searchQuery, repoFilter, typeFilter, onlyHighFreq, sortBy]);

  const cardRefs = useRef({});

  const toggleExpand = (id) => {
    setExpanded(prev => {
      const willExpand = !prev[id];
      if (willExpand) {
        requestAnimationFrame(() => {
          const el = cardRefs.current[id];
          if (el) {
            const headerOffset = 80;
            const rect = el.getBoundingClientRect();
            const top = window.scrollY + rect.top - headerOffset;
            window.scrollTo({ top, behavior: 'smooth' });
          }
        });
      }
      return { ...prev, [id]: willExpand };
    });
  };

  const handleRemove = async (item) => {
    try {
      const res = await fetch(`/api/learning?action=wrong&id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ id: item.id }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        console.error('Remove wrong failed:', res.status, text);
        return;
      }
      setItems(prev => prev.filter(w => w.id !== item.id));
    } catch (err) {
      console.error('Remove wrong error:', err);
    }
  };

  const setPracticeAnswer = (id, value) => {
    setPracticeAnswers(prev => ({ ...prev, [id]: value }));
  };

  const submitPractice = (id) => {
    setPracticeSubmitted(prev => ({ ...prev, [id]: true }));
    const item = items.find(w => w.id === id);
    if (!item) return;
    const q = item.question_data || {};
    const typeKey = getType(q);
    const userAns = practiceAnswers[id];
    const correct = judgeAnswer(typeKey, userAns, q.answer);
    if (correct !== false) return;

    const nowIso = new Date().toISOString();
    setItems(prev => prev.map(w => w.id === id
      ? { ...w, wrong_count: (w.wrong_count || 1) + 1, last_wrong_at: nowIso, user_answer: userAns }
      : w
    ));

    (async () => {
      try {
        const res = await fetch('/api/learning?action=wrong', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({
            repoName: item.repo_name,
            chapterIndex: item.chapter_index,
            questionIndex: item.question_index,
            question: q,
            userAnswer: userAns,
          }),
        });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          console.error('Increment wrong_count failed:', res.status, text);
        }
      } catch (err) {
        console.error('Increment wrong_count error:', err);
      }
    })();
  };

  const resetPractice = (id) => {
    setPracticeAnswers(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setPracticeSubmitted(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const togglePracticeMode = () => {
    setPracticeMode(prev => {
      const next = !prev;
      if (!next) {
        setPracticeAnswers({});
        setPracticeSubmitted({});
      }
      return next;
    });
  };

  const hasFilter = searchQuery || repoFilter !== 'all' || typeFilter !== 'all' || onlyHighFreq;
  const resetFilters = () => {
    setSearchQuery(''); setRepoFilter('all'); setTypeFilter('all'); setOnlyHighFreq(false);
  };

  return (
    <div className="history-page wrong-page">
      <div className="history-page-bg">
        <div className="history-bg-gradient wrong-bg-gradient" />
        <div className="history-bg-grid" />
      </div>

      <div className="history-container">
        <button className="history-back-btn" onClick={onBack}>
          <ArrowLeft size={18} /><span>返回</span>
        </button>

        <div className="history-hero">
          <div className="history-hero-badge wrong-hero-badge">
            <XCircle size={16} /><span>错题本</span>
          </div>
          <h1 className="history-hero-title">
            <span>从</span>
            <span className="history-highlight wrong-highlight">错题</span>
            <span>中成长</span>
          </h1>
          <p className="history-hero-desc">反复练习曾经答错的题目，直到完全掌握</p>
        </div>

        <div className="history-stats-grid">
          <StatCard icon={XCircle} label="错题总数" value={stats.total} color="#ef4444" />
          <StatCard icon={Flame} label="高频错题" value={stats.highFreq} color="#ff6b00" hint="错过 2 次或以上的题目" />
          <StatCard icon={Package} label="涉及项目" value={stats.repos} color="#00d4ff" />
          <StatCard icon={AlertTriangle} label="近 24 小时" value={stats.todayWrong} color="#ffa500" hint="最近一次答错发生在 24 小时内的题" />
        </div>

        <div className="history-toolbar wrong-toolbar">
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
            <select className="history-sort-select" value={repoFilter} onChange={(e) => setRepoFilter(e.target.value)}>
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

          <div className="history-sort">
            <span className="history-toolbar-label">排序</span>
            <select
              className="history-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              title={SORT_OPTIONS[sortBy]?.hint || ''}
            >
              {Object.entries(SORT_OPTIONS).map(([k, v]) => (
                <option key={k} value={k} title={v.hint}>{v.label}</option>
              ))}
            </select>
          </div>

          <button
            className={`wrong-toggle-btn ${onlyHighFreq ? 'active' : ''}`}
            onClick={() => setOnlyHighFreq(!onlyHighFreq)}
            title="只看错过 2 次或以上的题（wrong_count ≥ 2）"
          >
            <Flame size={14} /> 只看高频
          </button>

          <button
            className={`wrong-practice-btn ${practiceMode ? 'active' : ''}`}
            onClick={togglePracticeMode}
            title={practiceMode ? '退出重练模式' : '进入重练模式：隐藏答案自己重做一遍，提交后对照'}
          >
            <RefreshCw size={14} /> {practiceMode ? '退出重练' : '重练模式'}
          </button>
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
            <h3>没有错题记录，继续保持！</h3>
            <p>做错的题目会自动收录到这里供你复习</p>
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
              {practiceMode && <span className="wrong-practice-tag"><RefreshCw size={11} /> 重练模式</span>}
            </div>

            <div className="wc-list">
              {filtered.map(item => (
                <WrongCard
                  key={item.id}
                  item={item}
                  cardRef={(el) => { cardRefs.current[item.id] = el; }}
                  expanded={practiceMode ? true : !!expanded[item.id]}
                  onToggle={() => toggleExpand(item.id)}
                  onRemove={() => handleRemove(item)}
                  practiceMode={practiceMode}
                  practiceAnswer={practiceAnswers[item.id]}
                  practiceIsSubmitted={!!practiceSubmitted[item.id]}
                  onPracticeAnswer={(v) => setPracticeAnswer(item.id, v)}
                  onPracticeSubmit={() => submitPractice(item.id)}
                  onPracticeReset={() => resetPractice(item.id)}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color, hint }) {
  return (
    <div className="history-stat-card" style={{ '--accent': color }} title={hint || ''}>
      <div className="history-stat-icon"><Icon size={20} /></div>
      <div className="history-stat-info">
        <div className="history-stat-value">{value}</div>
        <div className="history-stat-label">{label}</div>
      </div>
    </div>
  );
}

function WrongCard({
  item, cardRef, expanded, onToggle, onRemove,
  practiceMode, practiceAnswer, practiceIsSubmitted,
  onPracticeAnswer, onPracticeSubmit, onPracticeReset,
}) {
  const q = item.question_data || {};
  const typeKey = getType(q);
  const typeMeta = TYPE_LABELS[typeKey];
  const TypeIcon = typeMeta.icon;
  const wrongCount = item.wrong_count || 1;
  const isHighFreq = wrongCount >= 2;
  const preview = (q.question || '').replace(/\s+/g, ' ').slice(0, 120);
  const lastTime = relativeTime(new Date(item.last_wrong_at || item.created_at).getTime());
  const codeLike = isCodeLike(typeKey);

  const correctness = practiceMode && practiceIsSubmitted
    ? judgeAnswer(typeKey, practiceAnswer, q.answer)
    : null;

  return (
    <div ref={cardRef} className={`wc-card ${expanded ? 'expanded' : ''} ${isHighFreq ? 'high-freq' : ''} ${practiceMode ? 'practice' : ''}`}>
      <div
        className="wc-head"
        role={practiceMode ? undefined : 'button'}
        tabIndex={practiceMode ? undefined : 0}
        aria-expanded={expanded}
        onClick={practiceMode ? undefined : onToggle}
        onKeyDown={practiceMode ? undefined : (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}
      >
        <span className="wc-pill" style={{ '--pill': typeMeta.color }}>
          <TypeIcon size={12} /> {typeMeta.label}
        </span>

        <div className="wc-meta">
          <div className="wc-line wc-line-top">
            <span className="wc-repo">{item.repo_name}</span>
            {isHighFreq ? (
              <span className="wc-freq">
                <Flame size={11} /> 错{wrongCount}次
              </span>
            ) : (
              <span className="wc-freq wc-freq-subtle">错{wrongCount}次</span>
            )}
            {practiceMode && practiceIsSubmitted && correctness === true && (
              <span className="wc-status-tag correct-tag"><Check size={11} /> 答对</span>
            )}
            {practiceMode && practiceIsSubmitted && correctness === false && (
              <span className="wc-status-tag wrong-tag"><X size={11} /> 答错</span>
            )}
          </div>
          <div className="wc-line wc-line-sub">
            第{item.chapter_index + 1}章 · 第{item.question_index + 1}题 · {lastTime}
          </div>
          {!expanded && (
            <div className="wc-line wc-line-preview" title={q.question || ''}>
              {preview || <span className="wc-empty">（题目内容缺失）</span>}
              {q.question && q.question.length > 120 ? '…' : ''}
            </div>
          )}
        </div>

        <div className="wc-actions">
          <button
            className="wc-icon-btn danger"
            onClick={(e) => { e.stopPropagation(); onRemove(); }}
            title="从错题本移除"
          >
            <Trash2 size={14} />
          </button>
          {!practiceMode && (expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />)}
        </div>
      </div>

      {expanded && (
        <div className="wc-body">
          <div className="wc-question">{q.question || <span className="wc-empty">（题目内容缺失）</span>}</div>

          {q.code && (
            <pre className="wc-code-block">
              {q.blank ? q.code.replace(q.blank, '_____') : q.code}
            </pre>
          )}

          {typeKey === 'codewrite' && q.hint && (
            <div className="wc-hint">
              <span className="wc-hint-label">提示</span>
              <span>{q.hint}</span>
            </div>
          )}

          {practiceMode ? (
            <PracticeArea
              typeKey={typeKey}
              codeLike={codeLike}
              q={q}
              value={practiceAnswer}
              submitted={practiceIsSubmitted}
              correctness={correctness}
              originalUserAnswer={item.user_answer}
              onChange={onPracticeAnswer}
              onSubmit={onPracticeSubmit}
              onReset={onPracticeReset}
              onRemove={onRemove}
            />
          ) : (
            <ReviewArea
              typeKey={typeKey}
              codeLike={codeLike}
              q={q}
              userAnswer={item.user_answer}
            />
          )}

          {q.explanation && (!practiceMode || practiceIsSubmitted) && (
            <div className="wc-explanation">
              <div className="wc-explanation-label">解析</div>
              <div className="wc-explanation-text">{q.explanation}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ReviewArea({ typeKey, codeLike, q, userAnswer }) {
  return (
    <>
      {q.options && (
        <div className="wc-options">
          {q.options.map((opt, i) => {
            const isCorrect = i === q.answer;
            const isUserWrong = i === userAnswer && userAnswer !== q.answer;
            return (
              <div
                key={i}
                className={`wc-option${isCorrect ? ' correct' : ''}${isUserWrong ? ' wrong' : ''}`}
              >
                <span className="wc-option-idx">{String.fromCharCode(65 + i)}</span>
                <span className="wc-option-text">{opt}</span>
                {isCorrect && <span className="wc-tag correct-tag">✓ 正确答案</span>}
                {isUserWrong && <span className="wc-tag wrong-tag">✗ 你的答案</span>}
              </div>
            );
          })}
        </div>
      )}
      {!q.options && (
        <AnswerPair
          typeKey={typeKey}
          codeLike={codeLike}
          userAnswer={userAnswer}
          correctAnswer={q.answer}
        />
      )}
    </>
  );
}

function PracticeArea({
  typeKey, codeLike, q, value, submitted, correctness, originalUserAnswer,
  onChange, onSubmit, onReset, onRemove,
}) {
  const isChoice = typeKey === 'choice';
  const isTrueFalse = typeKey === 'truefalse';
  const isFillLike = typeKey === 'code' || typeKey === 'fillblank';
  const isCodeWrite = typeKey === 'codewrite';

  const submittable = !submitted && value !== undefined && value !== null && value !== '';

  return (
    <div className="wc-practice">
      {isChoice && q.options && (
        <div className="wc-options wc-options-interactive">
          {q.options.map((opt, i) => {
            const isSelected = value === i;
            const isCorrectOpt = i === q.answer;
            const isWrongPick = submitted && isSelected && !isCorrectOpt;
            const showCorrect = submitted && isCorrectOpt;
            const cls = ['wc-option'];
            if (!submitted && isSelected) cls.push('selected');
            if (showCorrect) cls.push('correct');
            if (isWrongPick) cls.push('wrong');
            return (
              <button
                key={i}
                className={cls.join(' ')}
                disabled={submitted}
                onClick={() => onChange(i)}
                type="button"
              >
                <span className="wc-option-idx">{String.fromCharCode(65 + i)}</span>
                <span className="wc-option-text">{opt}</span>
                {showCorrect && <span className="wc-tag correct-tag">✓ 正确答案</span>}
                {isWrongPick && <span className="wc-tag wrong-tag">✗ 你选的</span>}
              </button>
            );
          })}
        </div>
      )}

      {isTrueFalse && (
        <div className="wc-options wc-options-interactive wc-options-tf">
          {[true, false].map((val) => {
            const label = val ? '正确' : '错误';
            const isSelected = value === val;
            const isCorrectOpt = q.answer === val;
            const showCorrect = submitted && isCorrectOpt;
            const isWrongPick = submitted && isSelected && !isCorrectOpt;
            const cls = ['wc-option'];
            if (!submitted && isSelected) cls.push('selected');
            if (showCorrect) cls.push('correct');
            if (isWrongPick) cls.push('wrong');
            return (
              <button
                key={label}
                className={cls.join(' ')}
                disabled={submitted}
                onClick={() => onChange(val)}
                type="button"
              >
                {val ? <Check size={14} /> : <X size={14} />} {label}
                {showCorrect && <span className="wc-tag correct-tag">✓ 正确答案</span>}
                {isWrongPick && <span className="wc-tag wrong-tag">✗ 你选的</span>}
              </button>
            );
          })}
        </div>
      )}

      {isFillLike && (
        <div className="wc-practice-input">
          <input
            type="text"
            className="wc-input"
            placeholder={typeKey === 'code' ? '填写 _____ 处的代码...' : '输入答案...'}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            disabled={submitted}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && submittable) { e.preventDefault(); onSubmit(); }
            }}
          />
        </div>
      )}

      {isCodeWrite && (
        <div className="wc-practice-input">
          <textarea
            className="wc-textarea"
            placeholder="在这里写出你的代码..."
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            disabled={submitted}
            spellCheck={false}
            rows={6}
          />
        </div>
      )}

      {!submitted ? (
        <div className="wc-practice-actions">
          <button className="wc-submit-btn" onClick={onSubmit} disabled={!submittable} type="button">
            <Send size={14} /> 提交答案
          </button>
        </div>
      ) : (
        <div className="wc-practice-feedback">
          <div className={`wc-feedback-banner ${correctness ? 'ok' : 'bad'}`}>
            {correctness ? (
              <><CheckCircle2 size={16} /> 答对了{isCodeWrite ? '（代码按去空格/注释后比对，有差异请看参考答案）' : ''}</>
            ) : (
              <><XCircle size={16} /> 答错了{isCodeWrite ? '，看下参考答案' : ''}</>
            )}
          </div>

          {(isFillLike || isCodeWrite) && (
            <AnswerPair
              typeKey={typeKey}
              codeLike={codeLike}
              userAnswer={value}
              correctAnswer={q.answer}
              userCorrect={correctness}
            />
          )}

          {originalUserAnswer !== undefined && originalUserAnswer !== null && originalUserAnswer !== '' && (
            <div className="wc-prev-attempt">
              上次你答的：<span className="wc-prev-attempt-val">
                {typeKey === 'truefalse'
                  ? (originalUserAnswer ? '正确' : '错误')
                  : typeKey === 'choice' && q.options
                    ? `${String.fromCharCode(65 + Number(originalUserAnswer))}. ${q.options[originalUserAnswer] ?? ''}`
                    : String(originalUserAnswer)}
              </span>
            </div>
          )}

          <div className="wc-practice-actions">
            <button className="wc-submit-btn secondary" onClick={onReset} type="button">
              <RefreshCw size={14} /> 再练一次
            </button>
            {correctness && (
              <button className="wc-submit-btn success" onClick={onRemove} type="button">
                <CheckCircle2 size={14} /> 已掌握，移出错题本
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AnswerPair({ typeKey, codeLike, userAnswer, correctAnswer, userCorrect }) {
  const formatUser = () => {
    if (typeKey === 'truefalse') {
      if (userAnswer === null || userAnswer === undefined) return '（未作答）';
      return userAnswer ? '正确' : '错误';
    }
    if (userAnswer === null || userAnswer === undefined || userAnswer === '') return '（未作答）';
    return String(userAnswer);
  };
  const formatCorrect = () => {
    if (typeKey === 'truefalse') return correctAnswer ? '正确' : '错误';
    if (correctAnswer === null || correctAnswer === undefined || correctAnswer === '') return '（无参考答案）';
    return String(correctAnswer);
  };
  const userText = formatUser();
  const correctText = formatCorrect();
  const userMissing = userAnswer === null || userAnswer === undefined || userAnswer === '';
  const correctMissing = correctAnswer === null || correctAnswer === undefined || correctAnswer === '';

  const yoursClass = userCorrect === true ? 'yours ok' : 'yours';

  return (
    <div className="wc-answer-pair">
      <div className={`wc-answer-row ${yoursClass}`}>
        <span className="wc-answer-label">你的答案</span>
        {codeLike && !userMissing ? (
          <pre className="wc-answer-code">{userText}</pre>
        ) : (
          <span className={`wc-answer-value${userMissing ? ' missing' : ''}`}>{userText}</span>
        )}
      </div>
      <div className="wc-answer-row correct">
        <span className="wc-answer-label">正确答案</span>
        {codeLike && !correctMissing ? (
          <pre className="wc-answer-code">{correctText}</pre>
        ) : (
          <span className={`wc-answer-value${correctMissing ? ' missing' : ''}`}>{correctText}</span>
        )}
      </div>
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
