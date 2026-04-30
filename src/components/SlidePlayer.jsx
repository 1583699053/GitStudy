// 幻灯片播放器主组件
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play, Pause, SkipForward, SkipBack, Volume2, VolumeX,
  Maximize2, Minimize2, X, ChevronLeft, ChevronRight,
  GraduationCap, LayoutGrid
} from 'lucide-react';
import { SlideCanvas, getBackgroundStyle } from './SlideLayouts';
import '../styles/slides.css';

const API_BASE = import.meta.env.VITE_API_BASE || '';

// speech 里有时候会混入 <code>...</code>、&nbsp; 等 HTML 残留：
// 发给 TTS 会被原样念出「小于 code 大于 get pbc distances 小于 斜杠 code 大于」；
// 渲染字幕会被转义成字面量 <code>...</code> 出现在画面上。
// 所以在 TTS 入口和字幕渲染入口都做一次剥离 / 实体解码 / 空白折叠。
function stripSpeechHtml(raw) {
  if (!raw) return '';
  let s = String(raw);
  s = s.replace(/<br\s*\/?>(?:\s*)/gi, ' ');
  s = s.replace(/<[^>]*>/g, '');
  s = s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      try { return String.fromCodePoint(parseInt(n, 10)); } catch { return ''; }
    });
  return s.replace(/\s+/g, ' ').trim();
}

// 语音 Blob 预加载池：把每页 speech -> Blob/null 结果缓存起来
// key: slide index；value: { status: 'pending' | 'done' | 'error' | 'empty', blob?: Blob, promise?: Promise }
export class SpeechPrefetcher {
  constructor({ slides, repoName, concurrency = 2 }) {
    this.slides = slides || [];
    this.repoName = repoName;
    this.concurrency = concurrency;
    this.cache = new Map();
    this._aborts = new Map();
    // 真正的并发信号量：DashScope TTS 限流较严（QPS 2），一次只放行 concurrency 个请求
    this._running = 0;
    this._waiters = [];
  }

  _acquire() {
    if (this._running < this.concurrency) {
      this._running++;
      return Promise.resolve();
    }
    return new Promise((resolve) => { this._waiters.push(resolve); });
  }

  _release() {
    this._running--;
    const next = this._waiters.shift();
    if (next) { this._running++; next(); }
  }

  // 返回该页的 speech Blob，可能复用缓存，也可能触发新请求
  async get(index) {
    const slide = this.slides[index];
    if (!slide || !slide.speech || slide.layout === 'quiz') return null;

    const cached = this.cache.get(index);
    if (cached?.status === 'done') return cached.blob;
    if (cached?.status === 'empty') return null;
    // error 状态不永久缓存：再次请求时允许重新 fetch（用户回翻 / 重新播放 / 切页再回都会重试）
    if (cached?.status === 'error') {
      this.cache.delete(index);
      return this._fetch(index);
    }
    if (cached?.promise) return cached.promise;

    return this._fetch(index);
  }

  // 预加载指定页；fire-and-forget
  prefetch(index) {
    if (index < 0 || index >= this.slides.length) return;
    const slide = this.slides[index];
    if (!slide?.speech || slide.layout === 'quiz') return;
    const cached = this.cache.get(index);
    // 已有 done / empty / pending 时直接跳过；error 时允许重新 prefetch
    if (cached && cached.status !== 'error') return;
    if (cached?.status === 'error') this.cache.delete(index);
    this._fetch(index).catch(() => {});
  }

  // 根据当前播放的 index，预加载后续几页
  schedulePrefetch(currentIndex) {
    for (let offset = 1; offset <= this.concurrency; offset++) {
      this.prefetch(currentIndex + offset);
    }
  }

  _fetch(index) {
    const slide = this.slides[index];
    const text = stripSpeechHtml(slide?.speech || '').slice(0, 500);
    if (!text) {
      this.cache.set(index, { status: 'empty' });
      return Promise.resolve(null);
    }

    const promise = (async () => {
      // DashScope TTS 偶尔会被 QPS 限流、网络抖动打断；重试 3 次，指数退避。
      // 真的连续 3 次都失败才标记 error（此时前端会走「显示字幕 + 按阅读时长推进」逻辑，
      // 绝不降级到浏览器 TTS）。
      const maxAttempts = 3;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const blob = await this._fetchOnce(index, text, attempt);
        if (blob) {
          this.cache.set(index, { status: 'done', blob });
          return blob;
        }
        if (attempt < maxAttempts) {
          const backoff = 800 * attempt + Math.floor(Math.random() * 400);
          await new Promise((r) => setTimeout(r, backoff));
        }
      }
      this.cache.set(index, { status: 'error' });
      return null;
    })();

    this.cache.set(index, { status: 'pending', promise });
    return promise;
  }

  async _fetchOnce(index, text, attempt) {
    const abort = new AbortController();
    this._aborts.set(index, abort);
    const startAt = Date.now();
    const timeoutId = setTimeout(() => {
      try { abort.abort('timeout'); } catch { /* noop */ }
    }, 30000);

    await this._acquire();
    try {
      const res = await fetch(`${API_BASE}/api/file/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'tts', text, repoName: this.repoName }),
        signal: abort.signal,
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        console.warn(`[TTS] slide ${index} attempt ${attempt} HTTP ${res.status} in ${Date.now() - startAt}ms:`, body.slice(0, 200));
        return null;
      }
      const blob = await res.blob();
      if (!blob || blob.size === 0) {
        console.warn(`[TTS] slide ${index} attempt ${attempt} empty blob in ${Date.now() - startAt}ms`);
        return null;
      }
      return blob;
    } catch (e) {
      const reason = e?.name === 'AbortError' || e === 'timeout' ? 'timeout/abort' : (e?.message || String(e));
      console.warn(`[TTS] slide ${index} attempt ${attempt} failed in ${Date.now() - startAt}ms: ${reason}`);
      return null;
    } finally {
      clearTimeout(timeoutId);
      this._aborts.delete(index);
      this._release();
    }
  }

  cancelAll() {
    for (const a of this._aborts.values()) a.abort();
    this._aborts.clear();
  }

  resetFor(slides, repoName) {
    this.cancelAll();
    this.cache.clear();
    this.slides = slides || [];
    this.repoName = repoName;
  }
}

// TTS 引擎：只播放 SpeechPrefetcher 下载好的 Blob。
// 绝不会降级到 window.speechSynthesis —— 浏览器 TTS 质量差、语速怪，
// 拿到 null blob 时宁可「显示字幕 + 按阅读时长推进」，也不播放机器音。
class TTSEngine {
  constructor() {
    this._audio = null;
    this._speakId = 0;
    this._paused = false;
    this._currentBlobUrl = null;
    this._timer = null;
    // 静默推进（TTS blob 为空时的保底计时器）上下文，用来支持 pause/resume
    this._silentCtx = null;
  }

  async playBlob(blob, text, onEnd, onTextUpdate) {
    this.stop();
    const id = ++this._speakId;
    onTextUpdate?.(text);

    if (!blob) {
      this._scheduleSilentAdvance(text, id, onEnd);
      return;
    }

    const url = URL.createObjectURL(blob);
    this._currentBlobUrl = url;
    const audio = new Audio(url);
    this._audio = audio;

    audio.onended = () => { this._releaseBlob(url); this._audio = null; if (id === this._speakId) onEnd?.(); };
    audio.onerror = () => {
      console.warn('[TTS] blob playback error, showing subtitle-only until next slide');
      this._releaseBlob(url);
      this._audio = null;
      if (id === this._speakId) this._scheduleSilentAdvance(text, id, onEnd);
    };

    try {
      await audio.play();
    } catch (playErr) {
      console.warn('[TTS] audio.play failed, showing subtitle-only:', playErr.message);
      this._releaseBlob(url);
      this._audio = null;
      if (id === this._speakId) this._scheduleSilentAdvance(text, id, onEnd);
    }
  }

  _releaseBlob(url) {
    if (url && url.startsWith('blob:')) URL.revokeObjectURL(url);
    if (this._currentBlobUrl === url) this._currentBlobUrl = null;
  }

  // TTS 取不到 blob（连重试 3 次都失败）时的保底方案：不播音，
  // 但让字幕停留一段阅读时长后自动推进下一页，避免卡在一页上。
  _scheduleSilentAdvance(text, id, onEnd) {
    const readTime = Math.max(3500, (text?.length || 0) * 140);
    this._silentCtx = { text, id, onEnd, remaining: readTime, startedAt: Date.now() };
    this._armSilentTimer();
  }

  _armSilentTimer() {
    const ctx = this._silentCtx;
    if (!ctx) return;
    ctx.startedAt = Date.now();
    this._timer = setTimeout(() => {
      this._timer = null;
      const fired = this._silentCtx;
      this._silentCtx = null;
      if (fired && fired.id === this._speakId) fired.onEnd?.();
    }, ctx.remaining);
  }

  pause() {
    if (!this._audio && !this._timer) return;
    this._paused = true;
    if (this._audio && !this._audio.paused) this._audio.pause();
    if (this._timer && this._silentCtx) {
      clearTimeout(this._timer);
      this._timer = null;
      const elapsed = Date.now() - this._silentCtx.startedAt;
      this._silentCtx.remaining = Math.max(500, this._silentCtx.remaining - elapsed);
    }
  }

  resume() {
    this._paused = false;
    if (this._audio && this._audio.paused) { this._audio.play(); return; }
    if (this._silentCtx && !this._timer) this._armSilentTimer();
  }

  stop() {
    this._paused = false;
    this._speakId++;
    if (this._audio) {
      this._audio.pause(); this._audio.onended = null; this._audio.onerror = null;
      if (this._audio.src?.startsWith('blob:')) URL.revokeObjectURL(this._audio.src);
      this._audio = null;
    }
    this._currentBlobUrl = null;
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    this._silentCtx = null;
  }
}

// 小组件
function Subtitle({ text, visible, loading }) {
  if (!visible || (!text && !loading)) return null;
  const clean = stripSpeechHtml(text);
  return (
    <div className="slide-subtitle">
      {loading && (
        <p className="slide-subtitle-loading">
          <span className="slide-subtitle-spinner" />
          正在合成语音…
        </p>
      )}
      {clean && <p>{clean}</p>}
    </div>
  );
}

function ThumbnailNav({ slides, currentIndex, onSelect }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.children[currentIndex]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [currentIndex]);
  return (
    <div className="slide-thumbnails" ref={ref}>
      {slides.map((s, i) => (
        <div key={s.id || i} className={`slide-thumbnail ${i === currentIndex ? 'active' : ''}`} onClick={() => onSelect(i)}>
          <div className="slide-thumbnail-inner" style={getBackgroundStyle(s.background)}>
            <span className="slide-thumbnail-number">{i + 1}</span>
            <span className="slide-thumbnail-title">{s.title}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function ProgressBar({ current, total, onSeek }) {
  const pct = total > 0 ? ((current + 1) / total) * 100 : 0;
  return (
    <div className="slide-progress-bar" onClick={(e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      onSeek(Math.max(0, Math.min(total - 1, Math.floor(((e.clientX - rect.left) / rect.width) * total))));
    }}>
      <div className="slide-progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

// 主组件
export default function SlidePlayer({ slides, repoName, onClose, initialPrefetcher }) {
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [subtitle, setSubtitle] = useState('');
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [showSub, setShowSub] = useState(true);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [fullscreen, setFullscreen] = useState(false);
  const [thumbs, setThumbs] = useState(false);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 450 });

  const tts = useRef(new TTSEngine());
  const prefetcher = useRef(null);
  const runIdRef = useRef(0);
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  // 用户意图层的播放标记；不依赖 React render 同步，避免 await 后
  // 读到还未 flush 的旧 state（跳页后立即播放被错杀的 race condition）
  const playingRef = useRef(false);

  const slide = slides?.[idx];

  useEffect(() => {
    const update = () => {
      const p = canvasRef.current?.parentElement;
      if (!p) return;
      const w = p.clientWidth;
      setCanvasSize({ width: w, height: Math.min(p.clientHeight, w * 0.5625) });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [fullscreen]);

  // 初始化 / 重置 语音预加载池；打开 player 时立即预下载前几页音频
  // 如果外部传入了已在运行的 prefetcher（例如 App 层在生成课件后就开始预热了），
  // 首次 mount 直接复用，避免在这里重建丢失掉已经下载好的缓存。
  useEffect(() => {
    if (!prefetcher.current) {
      if (initialPrefetcher) {
        prefetcher.current = initialPrefetcher;
        prefetcher.current.slides = slides;
        prefetcher.current.repoName = repoName;
      } else {
        prefetcher.current = new SpeechPrefetcher({ slides, repoName, concurrency: 3 });
      }
    } else {
      prefetcher.current.resetFor(slides, repoName);
    }
    const total = slides?.length || 0;
    for (let i = 0; i < Math.min(4, total); i++) {
      prefetcher.current.prefetch(i);
    }
  }, [slides, repoName]);

  useEffect(() => () => {
    playingRef.current = false;
    tts.current.stop();
    prefetcher.current?.cancelAll();
  }, []);

  const playAt = useCallback(async (i) => {
    const s = slides?.[i];
    if (!s) return;

    tts.current.stop();
    // 同步标记意图，后续 await 守卫读这里，不会被 React batched state 拖慢
    playingRef.current = true;
    setPlaying(true);
    setSubtitle('');
    setLoadingAudio(false);
    setIdx(i);

    if (s.layout === 'quiz') {
      playingRef.current = false;
      setPlaying(false);
      return;
    }

    // 每次调用生成一个运行编号，避免 await 期间被切页/停止导致的错乱
    const myRun = ++runIdRef.current;

    prefetcher.current?.schedulePrefetch(i);

    if (!s.speech) {
      const timer = setTimeout(() => {
        if (runIdRef.current !== myRun || !playingRef.current) return;
        if (i < slides.length - 1) playAt(i + 1);
        else { playingRef.current = false; setPlaying(false); }
      }, 3000);
      tts.current._timer = timer;
      return;
    }

    // 字幕先出；音频异步等待（多数情况下预加载已完成，可立即返回）
    setSubtitle(s.speech);
    // 若 blob 还没下载好，顶部显示「正在合成语音…」，让用户知道不是卡了
    const cached = prefetcher.current?.cache?.get(i);
    if (!cached || cached.status === 'pending') setLoadingAudio(true);
    // 45 秒兜底：SpeechPrefetcher 内部已有 3 次重试（每次最长 30s + 指数退避），
    // 给足时间让重试链路跑完再放弃；不够成功就走静默推进，绝不降级浏览器 TTS。
    const blobPromise = prefetcher.current?.get(i) ?? Promise.resolve(null);
    const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), 45000));
    const blob = await Promise.race([blobPromise, timeoutPromise]);
    setLoadingAudio(false);

    if (runIdRef.current !== myRun || !playingRef.current) return;

    tts.current.playBlob(
      blob,
      s.speech,
      () => {
        setSubtitle('');
        if (runIdRef.current !== myRun || !playingRef.current) return;
        if (i < slides.length - 1) playAt(i + 1);
        else { playingRef.current = false; setPlaying(false); }
      },
      (text) => setSubtitle(text)
    );
  }, [slides, repoName]);

  const doStop = () => {
    playingRef.current = false;
    tts.current.stop();
    setPlaying(false);
    setSubtitle('');
    setLoadingAudio(false);
  };

  const handlePlayPause = () => {
    if (playing) {
      playingRef.current = false;
      tts.current.pause();
      setPlaying(false);
    } else if (tts.current._paused) {
      playingRef.current = true;
      tts.current.resume();
      setPlaying(true);
    } else {
      playAt(idx);
    }
  };

  const goPrev = () => { const was = playingRef.current; doStop(); const next = Math.max(0, idx - 1); setIdx(next); if (was) setTimeout(() => playAt(next), 60); };
  const goNext = () => { const was = playingRef.current; doStop(); const next = Math.min(slides.length - 1, idx + 1); setIdx(next); if (was) setTimeout(() => playAt(next), 60); };
  const goSeek = (i) => { const was = playingRef.current; doStop(); setIdx(i); if (was) setTimeout(() => playAt(i), 60); };

  const toggleFs = () => { if (!fullscreen) containerRef.current?.requestFullscreen?.(); else document.exitFullscreen?.(); };

  useEffect(() => {
    const h = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, []);

  useEffect(() => {
    const h = (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); goNext(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [idx]);

  if (!slides?.length) return null;

  return (
    <div className={`slide-player ${fullscreen ? 'fullscreen' : ''}`} ref={containerRef}>
      <div className="slide-player-header">
        <div className="slide-player-title">
          <GraduationCap size={18} />
          <span>{repoName} — AI 课堂</span>
          <span className="slide-page-indicator">{idx + 1} / {slides.length}</span>
        </div>
        <div className="slide-player-header-actions">
          <button onClick={toggleFs} className="slide-btn">{fullscreen ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}</button>
          <button onClick={onClose} className="slide-btn"><X size={16}/></button>
        </div>
      </div>

      <div className="slide-canvas-container" ref={canvasRef}>
        <SlideCanvas slide={slide} canvasSize={canvasSize} />
        <Subtitle text={subtitle} visible={showSub && (playing || loadingAudio)} loading={loadingAudio} />
        {idx > 0 && <button className="slide-nav-btn slide-nav-prev" onClick={goPrev}><ChevronLeft size={24}/></button>}
        {idx < slides.length - 1 && <button className="slide-nav-btn slide-nav-next" onClick={goNext}><ChevronRight size={24}/></button>}
      </div>

      <ProgressBar current={idx} total={slides.length} onSeek={goSeek} />
      <div className="slide-controls">
        <div className="slide-controls-left">
          <button className="slide-btn" onClick={goPrev} disabled={idx === 0}><SkipBack size={16}/></button>
          <button className="slide-btn slide-btn-primary" onClick={handlePlayPause}>{playing ? <Pause size={18}/> : <Play size={18}/>}</button>
          <button className="slide-btn" onClick={goNext} disabled={idx === slides.length - 1}><SkipForward size={16}/></button>
        </div>
        <div className="slide-controls-center">
          <span className="slide-current-title">{slide?.title}</span>
        </div>
        <div className="slide-controls-right">
          <select className="slide-speed-select" value={speed} onChange={e => setSpeed(+e.target.value)}>
            <option value={0.75}>0.75x</option><option value={1}>1.0x</option>
            <option value={1.25}>1.25x</option><option value={1.5}>1.5x</option><option value={2}>2.0x</option>
          </select>
          <button className="slide-btn" onClick={() => setMuted(!muted)}>{muted ? <VolumeX size={16}/> : <Volume2 size={16}/>}</button>
          <button className={`slide-btn ${showSub ? 'active' : ''}`} onClick={() => setShowSub(!showSub)}>CC</button>
          <button className={`slide-btn ${thumbs ? 'active' : ''}`} onClick={() => setThumbs(!thumbs)}><LayoutGrid size={16}/></button>
        </div>
      </div>

      {thumbs && <ThumbnailNav slides={slides} currentIndex={idx} onSelect={(i) => { goSeek(i); setThumbs(false); }} />}
    </div>
  );
}
