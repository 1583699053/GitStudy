import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Loader, Maximize2, Minimize2, ChevronDown, ChevronRight, File } from 'lucide-react';

// 分层布局算法

// 拓扑排序 + 分层：调用最多文件的在最上面
function computeLayers(files, deps) {
  const fileSet = new Set(files);
  const revDeps = {};
  for (const f of files) {
    if (!revDeps[f]) revDeps[f] = new Set();
  }
  for (const [f, ds] of Object.entries(deps)) {
    if (!fileSet.has(f)) continue;
    for (const d of ds) {
      if (revDeps[d]) revDeps[d].add(f);
    }
  }

  // 计算每个文件的层级：用最长路径法
  const level = {};
  const computing = new Set(); // 循环依赖保护

  function getLevel(f) {
    if (level[f] !== undefined) return level[f];
    if (computing.has(f)) return 0;
    computing.add(f);
    const myDeps = (deps[f] || []).filter(d => fileSet.has(d));
    if (myDeps.length === 0) {
      level[f] = 0;
    } else {
      let maxChildLevel = 0;
      for (const d of myDeps) {
        maxChildLevel = Math.max(maxChildLevel, getLevel(d) + 1);
      }
      level[f] = maxChildLevel;
    }
    computing.delete(f);
    return level[f];
  }

  for (const f of files) getLevel(f);

  // 按层级分确保所有文件都被分
  const maxLevel = Math.max(0, ...files.map(f => level[f] || 0));
  const layers = [];
  for (let i = maxLevel; i >= 0; i--) {
    const layerFiles = files.filter(f => (level[f] || 0) === i);
    if (layerFiles.length > 0) {
      layerFiles.sort((a, b) => (revDeps[b]?.size || 0) - (revDeps[a]?.size || 0));
      layers.push(layerFiles);
    }
  }

  return { layers, level, revDeps };
}

// 计算节点位置
function layoutNodes(layers, containerWidth) {
  const NODE_W = 140;
  const NODE_H = 40;
  const LAYER_GAP = 90;
  const NODE_GAP = 24;
  const TOP_PADDING = 50;

  const positions = {};
  const totalHeight = TOP_PADDING + layers.length * (NODE_H + LAYER_GAP);

  layers.forEach((layer, layerIdx) => {
    const totalWidth = layer.length * NODE_W + (layer.length - 1) * NODE_GAP;
    const startX = (containerWidth - totalWidth) / 2;
    const y = TOP_PADDING + layerIdx * (NODE_H + LAYER_GAP);

    layer.forEach((file, fileIdx) => {
      positions[file] = {
        x: startX + fileIdx * (NODE_W + NODE_GAP),
        y,
        w: NODE_W,
        h: NODE_H,
        cx: startX + fileIdx * (NODE_W + NODE_GAP) + NODE_W / 2,
        cy: y + NODE_H / 2,
      };
    });
  });

  return { positions, totalHeight, NODE_W, NODE_H };
}

// 主组件

export default function FileOverviewGraph({
  allPyFiles,
  coreFiles,
  dependencies,
  descriptions,
  loading,
  onFileClick,
}) {
  const [hoveredFile, setHoveredFile] = useState(null);
  const [isMaximized, setIsMaximized] = useState(false);
  const [showOrphans, setShowOrphans] = useState(false);
  const [tooltip, setTooltip] = useState(null);
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(900);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const canvasRef = useRef(null);

  // 全屏时锁body 滚动
  useEffect(() => {
    if (isMaximized) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isMaximized]);

  // 描述映射
  const descMap = useMemo(() => {
    const map = {};
    if (descriptions) {
      for (const d of descriptions) map[d.path] = d.desc;
    }
    return map;
  }, [descriptions]);

  // 规范化依赖：确保所有依赖目标都allPyFiles 
  const normalizedDeps = useMemo(() => {
    if (!dependencies) return {};
    const fileSet = new Set(allPyFiles);
    const result = {};
    for (const [from, deps] of Object.entries(dependencies)) {
      if (!fileSet.has(from)) continue;
      result[from] = deps.filter(d => fileSet.has(d));
    }
    return result;
  }, [dependencies, allPyFiles]);

  // 反向依赖
  const revDeps = useMemo(() => {
    const rev = {};
    for (const f of allPyFiles) rev[f] = [];
    for (const [file, deps] of Object.entries(normalizedDeps)) {
      for (const dep of deps) {
        if (rev[dep]) rev[dep].push(file);
      }
    }
    return rev;
  }, [normalizedDeps, allPyFiles]);

  // 有依赖关系的文件集合
  const filesWithDeps = useMemo(() => {
    const withDeps = new Set();
    for (const [file, deps] of Object.entries(normalizedDeps)) {
      if (deps.length > 0) {
        withDeps.add(file);
        deps.forEach(d => withDeps.add(d));
      }
    }
    return withDeps;
  }, [normalizedDeps]);

  // 图中显示的文件（始终只显示有依赖关系的）
  const displayFiles = useMemo(() => {
    const filtered = allPyFiles.filter(f => filesWithDeps.has(f));
    return filtered.length > 0 ? filtered : allPyFiles;
  }, [allPyFiles, filesWithDeps]);

  // 孤立文件（无任何依赖关系
  const orphanFiles = useMemo(() => {
    return allPyFiles.filter(f => !filesWithDeps.has(f));
  }, [allPyFiles, filesWithDeps]);

  // 分层布局
  const { layers } = useMemo(
    () => computeLayers(displayFiles, normalizedDeps),
    [displayFiles, normalizedDeps]
  );

  const { positions, totalHeight } = useMemo(
    () => layoutNodes(layers, containerWidth),
    [layers, containerWidth]
  );

  // 连线数据
  const edges = useMemo(() => {
    const displaySet = new Set(displayFiles);
    const result = [];
    for (const [from, deps] of Object.entries(normalizedDeps)) {
      if (!displaySet.has(from)) continue;
      for (const to of deps) {
        if (displaySet.has(to)) {
          result.push({ from, to });
        }
      }
    }
    return result;
  }, [normalizedDeps, displayFiles]);

  // 高亮相关
  const highlighted = useMemo(() => {
    if (!hoveredFile) return { nodes: new Set(), edges: new Set() };
    const nodes = new Set([hoveredFile]);
    const edgeKeys = new Set();
    for (const d of (normalizedDeps[hoveredFile] || [])) {
      nodes.add(d);
      edgeKeys.add(`${hoveredFile}->${d}`);
    }
    for (const d of (revDeps[hoveredFile] || [])) {
      nodes.add(d);
      edgeKeys.add(`${d}->${hoveredFile}`);
    }
    return { nodes, edges: edgeKeys };
  }, [hoveredFile, normalizedDeps, revDeps]);

  // 容器宽度监听
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isMaximized]);

  // 鼠标拖拽平移
  const handleMouseDown = useCallback((e) => {
    if (e.target.closest('.fog-node')) return;
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  }, [pan]);

  const handleMouseMove = useCallback((e) => {
    if (!dragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    setPan({ x: dragStart.current.panX + dx, y: dragStart.current.panY + dy });
  }, [dragging]);

  const handleMouseUp = useCallback(() => setDragging(false), []);

  // 滚轮缩放 用原生事件监听，passive: false 才能 preventDefault
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const handler = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY > 0 ? 0.92 : 1.08;
      setZoom(z => Math.max(0.3, Math.min(2.5, z * delta)));
    };
    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  }, []);

  // Tooltip
  const handleNodeHover = useCallback((file, e) => {
    setHoveredFile(file);
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      setTooltip({
        file,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top - 10,
      });
    }
  }, []);

  const handleNodeLeave = useCallback(() => {
    setHoveredFile(null);
    setTooltip(null);
  }, []);

  const svgHeight = Math.max(450, totalHeight + 60);
  const isCore = (f) => coreFiles?.includes(f);

  return (
    <div className={`file-overview-graph ${isMaximized ? 'maximized' : ''}`} ref={containerRef}>
      <div className="fog-header">
        <h3>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="5" r="3"/><circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/>
            <line x1="12" y1="8" x2="5" y2="16"/><line x1="12" y1="8" x2="19" y2="16"/>
          </svg>
          项目文件依赖
        </h3>
        <div className="fog-header-actions">
          {loading && (
            <span className="fog-loading-inline">
              <Loader size={13} className="fog-spin" /> AI 分析中...
            </span>
          )}
          <span className="fog-file-count">{displayFiles.length} 个文件{orphanFiles.length > 0 ? `（${orphanFiles.length} 无依赖）` : ''}</span>
          <span className="fog-legend">
            <span className="fog-legend-item"><span className="fog-legend-dot core"></span>核心</span>
            <span className="fog-legend-item"><span className="fog-legend-dot import"></span>引用</span>
            <span className="fog-legend-item"><span className="fog-legend-dot imported-by"></span>被引用</span>
          </span>
          <button className="fog-maximize-btn" onClick={() => { setIsMaximized(v => !v); setPan({ x: 0, y: 0 }); setZoom(1); }}>
            {isMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      <div
        className="fog-canvas"
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{ cursor: dragging ? 'grabbing' : 'grab' }}
      >
        <svg
          ref={svgRef}
          width={containerWidth}
          height={isMaximized ? '100%' : svgHeight}
          viewBox={`0 0 ${containerWidth} ${svgHeight}`}
          className="fog-svg"
        >
          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* 定义渐变和滤*/}
            <defs>
              <filter id="glow">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
              <filter id="glowStrong">
                <feGaussianBlur stdDeviation="6" result="blur" />
                <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
              <linearGradient id="edgeGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={svgHeight}>
                <stop offset="0%" stopColor="#667eea" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#667eea" stopOpacity="0.15" />
              </linearGradient>
              <linearGradient id="edgeGradHighlight" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={svgHeight}>
                <stop offset="0%" stopColor="#00d4ff" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#00d4ff" stopOpacity="0.4" />
              </linearGradient>
              <linearGradient id="edgeGradImport" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={svgHeight}>
                <stop offset="0%" stopColor="#4ec9b0" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#4ec9b0" stopOpacity="0.3" />
              </linearGradient>
              <linearGradient id="edgeGradImportedBy" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={svgHeight}>
                <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.3" />
              </linearGradient>
              {/* 流动粒子动画 */}
              <circle id="particle" r="2" fill="#00d4ff" filter="url(#glow)" />
            </defs>

            {/* 层级标签 */}
            {layers.map((layer, i) => {
              const firstNode = positions[layer[0]];
              if (!firstNode) return null;
              return (
                <text
                  key={`layer-${i}`}
                  x={14}
                  y={firstNode.y + firstNode.h / 2 + 4}
                  className="fog-layer-label"
                  fill="rgba(255,255,255,0.15)"
                  fontSize="11"
                >
                  L{layers.length - i}
                </text>
              );
            })}

            {/* 连线 */}
            {edges.map(({ from, to }) => {
              const p1 = positions[from];
              const p2 = positions[to];
              if (!p1 || !p2) return null;

              const key = `${from}->${to}`;
              const isHl = highlighted.edges.has(key);
              const isFromHovered = hoveredFile === from;
              const isToHovered = hoveredFile === to;
              const dimmed = hoveredFile && !isHl;

              // 连线路径
              const x1 = p1.cx, y1bot = p1.y + p1.h;
              const x2 = p2.cx, y2top = p2.y, y2bot = p2.y + p2.h;

              let path;
              if (Math.abs(p1.y - p2.y) < 10) {
                // 同层 弧线从底部绕
                const arcDrop = 50 + Math.abs(x2 - x1) * 0.15;
                path = `M ${x1} ${y1bot} C ${x1} ${y1bot + arcDrop}, ${x2} ${y2bot + arcDrop}, ${x2} ${y2bot}`;
              } else if (y2top <= y1bot) {
                // 反向 侧面
                const side = x1 < x2 ? -1 : 1;
                path = `M ${x1} ${p1.y} C ${x1 + side * 40} ${p1.y - 40}, ${x2 + side * 40} ${y2bot + 40}, ${x2} ${y2bot}`;
              } else {
                // 正常贝塞
                const midY = (y1bot + y2top) / 2;
                path = `M ${x1} ${y1bot} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2top}`;
              }

              let gradId = 'edgeGrad';
              if (isHl && isFromHovered) gradId = 'edgeGradImport';
              else if (isHl && isToHovered) gradId = 'edgeGradImportedBy';
              else if (isHl) gradId = 'edgeGradHighlight';

              return (
                <g key={key}>
                  <path
                    d={path}
                    fill="none"
                    stroke={`url(#${gradId})`}
                    strokeWidth={isHl ? 2.5 : 1}
                    opacity={dimmed ? 0.08 : 1}
                    className={isHl ? 'fog-edge-hl' : ''}
                  />
                  {/* 流动粒子 */}
                  {isHl && (
                    <circle r="3" fill={isFromHovered ? '#4ec9b0' : '#60a5fa'} filter="url(#glow)">
                      <animateMotion dur="1.5s" repeatCount="indefinite" path={path} />
                    </circle>
                  )}
                  {/* 箭头 */}
                  {!dimmed && (() => {
                    let ax, ay;
                    if (Math.abs(p1.y - p2.y) < 10) {
                      ax = x2; ay = y2bot;
                    } else if (y2top <= y1bot) {
                      ax = x2; ay = y2bot;
                    } else {
                      ax = x2; ay = y2top;
                    }
                    return (
                      <polygon
                        points={`${ax - 4},${ay - 4} ${ax},${ay} ${ax + 4},${ay - 4}`}
                        fill={isHl ? (isFromHovered ? '#4ec9b0' : '#60a5fa') : 'rgba(102,126,234,0.3)'}
                        opacity={isHl ? 1 : 0.5}
                      />
                    );
                  })()}
                </g>
              );
            })}

            {/* 节点 */}
            {displayFiles.map(file => {
              const pos = positions[file];
              if (!pos) return null;

              const isHovered = hoveredFile === file;
              const isHl = highlighted.nodes.has(file);
              const dimmed = hoveredFile && !isHl;
              const core = isCore(file);
              const fileName = file.split('/').pop().replace('.py', '');
              const depCount = (normalizedDeps[file] || []).length;
              const byCount = (revDeps[file] || []).length;

              let nodeClass = 'fog-node';
              if (isHovered) nodeClass += ' hovered';
              else if (isHl && hoveredFile && (normalizedDeps[hoveredFile] || []).includes(file)) nodeClass += ' is-import';
              else if (isHl && hoveredFile && (revDeps[hoveredFile] || []).includes(file)) nodeClass += ' is-imported-by';
              if (core) nodeClass += ' core';
              if (dimmed) nodeClass += ' dimmed';

              return (
                <g
                  key={file}
                  className={nodeClass}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  onMouseEnter={(e) => handleNodeHover(file, e)}
                  onMouseLeave={handleNodeLeave}
                  onClick={() => onFileClick?.(file)}
                  style={{ cursor: 'pointer' }}
                >
                  {/* 发光背景 */}
                  {(isHovered || core) && (
                    <rect
                      x={-3} y={-3}
                      width={pos.w + 6} height={pos.h + 6}
                      rx={12} ry={12}
                      fill="none"
                      stroke={isHovered ? '#00d4ff' : (core ? '#fbbf24' : '#667eea')}
                      strokeWidth={1.5}
                      opacity={0.4}
                      filter="url(#glowStrong)"
                    />
                  )}
                  {/* 节点背景 */}
                  <rect
                    width={pos.w} height={pos.h}
                    rx={10} ry={10}
                    className="fog-node-bg"
                  />
                  {/* 文件*/}
                  <text
                    x={pos.w / 2} y={pos.h / 2 - 2}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="fog-node-text"
                    fontSize="11"
                  >
                    {fileName.length > 14 ? fileName.slice(0, 13) + '…' : fileName}
                  </text>
                  {/* 依赖数量小标签 */}
                  {(depCount > 0 || byCount > 0) && (
                    <text
                      x={pos.w / 2} y={pos.h / 2 + 12}
                      textAnchor="middle"
                      className="fog-node-meta"
                      fontSize="9"
                    >
                      {depCount > 0 ? `{depCount}` : ''}{depCount > 0 && byCount > 0 ? ' ' : ''}{byCount > 0 ? `{byCount}` : ''}
                    </text>
                  )}
                  {/* 核心文件星标 */}
                  {core && (
                    <text x={pos.w - 14} y={12} fontSize="10" fill="#fbbf24">⭐</text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Tooltip */}
        {tooltip && (
          <div
            className="fog-tooltip"
            style={{
              left: tooltip.x,
              top: tooltip.y,
              transform: 'translate(-50%, -100%)',
            }}
          >
            <div className="fog-tooltip-filename">{tooltip.file.split('/').pop()}</div>
            <div className="fog-tooltip-path">{tooltip.file}</div>
            {descMap[tooltip.file] && (
              <div className="fog-tooltip-desc">{descMap[tooltip.file]}</div>
            )}
            <div className="fog-tooltip-deps">
              {(normalizedDeps[tooltip.file] || []).length > 0 && (
                <span className="fog-tooltip-dep-tag import">
                  引用 {(normalizedDeps[tooltip.file]).length} 个文件
                </span>
              )}
              {(revDeps[tooltip.file] || []).length > 0 && (
                <span className="fog-tooltip-dep-tag by">
                  {revDeps[tooltip.file].length} 个文件引用
                </span>
              )}
            </div>
            {isCore(tooltip.file) && <div className="fog-tooltip-core">核心文件</div>}
          </div>
        )}
      </div>

      {/* 孤立文件（无依赖关系）折叠面板 */}
      {orphanFiles.length > 0 && (
        <div className="fog-orphans">
          <div className="fog-orphans-header" onClick={() => setShowOrphans(v => !v)}>
            <span className="fog-orphans-toggle">
              {showOrphans ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            </span>
            <File size={12} />
            <span className="fog-orphans-title">无依赖文件</span>
            <span className="fog-orphans-count">{orphanFiles.length}</span>
          </div>
          {showOrphans && (
            <div className="fog-orphans-list">
              {orphanFiles.map(file => {
                const fileName = file.split('/').pop().replace('.py', '');
                const core = isCore(file);
                const desc = descMap[file];
                return (
                  <span
                    key={file}
                    className={`fog-orphan-tag ${core ? 'core' : ''}`}
                    title={desc ? `${file}\n${desc}` : file}
                    onClick={() => onFileClick?.(file)}
                  >
                    {core && <span className="fog-orphan-star">⭐</span>}
                    {fileName}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
