import { useEffect, useState } from 'react';
import { ArrowLeft, FlaskConical, ChevronDown, Loader2, AlertTriangle } from 'lucide-react';
import TemplatePicker from './TemplatePicker';
import { TEMPLATES, TEMPLATE_LIST, getTemplate } from './templates';
import { classifyLabProject } from '../../api';

const classifyMemoryCache = new Map();
const buildCacheKey = (fullName) => `lab_classify::${fullName}`;

function ProjectLoading({ repoName }) {
  return (
    <div className="lab-body">
      <div className="lab-loading-wrap">
        <div className="lab-loading-spinner"><Loader2 size={28} /></div>
        <div className="lab-loading-title">正在为 <strong>{repoName}</strong> 选实验</div>
        <div className="lab-loading-sub">
          AI 正在读这个项目的核心文件，判断最适合哪种动手实验……
        </div>
      </div>
    </div>
  );
}

function ProjectBanner({ repoName, template, classification, onChangeTemplate }) {
  const [showDropdown, setShowDropdown] = useState(false);
  return (
    <div className="lab-project-banner">
      <div className="lab-project-banner-main">
        <div className="lab-project-banner-icon">{template.icon}</div>
        <div className="lab-project-banner-text">
          <div className="lab-project-banner-head">
            为 <strong>{repoName}</strong> 匹配的实验 · 「{template.name}」
          </div>
          <div className="lab-project-banner-sub">
            {classification?.reason || template.tagline}
          </div>
        </div>
      </div>
      <div className="lab-project-banner-actions">
        <div className="lab-template-switcher">
          <button
            className="lab-icon-btn"
            onClick={() => setShowDropdown(v => !v)}
          >
            换一个实验 <ChevronDown size={13} />
          </button>
          {showDropdown && (
            <div className="lab-template-dropdown" onMouseLeave={() => setShowDropdown(false)}>
              {TEMPLATE_LIST.map(t => (
                <button
                  key={t.id}
                  className={`lab-template-dropdown-item ${t.id === template.id ? 'active' : ''}`}
                  onClick={() => {
                    onChangeTemplate(t.id);
                    setShowDropdown(false);
                  }}
                >
                  <span className="lab-template-dropdown-icon">{t.icon}</span>
                  <span className="lab-template-dropdown-name">{t.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ProjectErrorPanel({ error, onRetry, onFallback }) {
  return (
    <div className="lab-body">
      <div className="lab-error-wrap">
        <div className="lab-error-icon"><AlertTriangle size={28} /></div>
        <div className="lab-error-title">没法自动匹配实验</div>
        <div className="lab-error-sub">{error || '可能是网络波动或者这个项目暂时不在支持范围内。'}</div>
        <div className="lab-error-actions">
          <button className="lab-btn lab-btn-primary" onClick={onRetry}>重试</button>
          <button className="lab-btn lab-btn-ghost" onClick={onFallback}>直接用默认实验（MLP 分类）</button>
        </div>
      </div>
    </div>
  );
}

export default function LabMode({ onExit, repo, repoData, codeFiles }) {
  const hasProject = !!(repo && repoData);
  const [selectedId, setSelectedId] = useState(null);
  const [classification, setClassification] = useState(null);
  const [classifyLoading, setClassifyLoading] = useState(false);
  const [classifyError, setClassifyError] = useState(null);
  const [manuallyPicked, setManuallyPicked] = useState(false);
  const [classifyTick, setClassifyTick] = useState(0);

  // 有项目时自动分类选实验
  useEffect(() => {
    if (!hasProject || manuallyPicked) return;
    const fullName = repo.full_name || `${repo.owner?.login || repo.owner}/${repo.name}`;
    const cacheKey = buildCacheKey(fullName);

    if (classifyTick === 0 && classifyMemoryCache.has(cacheKey)) {
      const cached = classifyMemoryCache.get(cacheKey);
      setClassification(cached);
      setSelectedId(cached.templateId);
      setClassifyLoading(false);
      return;
    }

    let cancelled = false;
    setClassifyLoading(true);
    setClassifyError(null);
    (async () => {
      try {
        const allPaths = repoData?.allFiles || [];
        const fallbackPaths = (repoData?.coreContents || codeFiles || []).map(f => f.path).filter(Boolean);
        const fileList = (allPaths.length ? allPaths : fallbackPaths).map(p => ({ path: p }));

        const coreExcerpt = (repoData?.coreContents || [])
          .slice(0, 4)
          .map(f => `## ${f.path}\n${String(f.content || '').slice(0, 700)}`)
          .join('\n\n');

        const result = await classifyLabProject({
          repoName: repo.name || fullName,
          repoFullName: fullName,
          description: repo.description || '',
          readme: coreExcerpt,
          files: fileList,
          language: repo.language || '',
          availableTemplates: TEMPLATE_LIST.map(t => ({
            id: t.id, name: t.name, tagline: t.tagline, matchKeywords: t.matchKeywords,
          })),
        });
        if (cancelled) return;
        const id = TEMPLATES[result.templateId] ? result.templateId : 'mlp-classification';
        const final = { ...result, templateId: id };
        classifyMemoryCache.set(cacheKey, final);
        setClassification(final);
        setSelectedId(id);
      } catch (err) {
        if (cancelled) return;
        const msg = err?.message || '分析失败';
        if (/401|请先登录|未登录|token/i.test(msg)) {
          setClassification({ templateId: 'mlp-classification', reason: '未登录时直接进入默认实验' });
          setSelectedId('mlp-classification');
        } else {
          setClassifyError(msg);
        }
      } finally {
        if (!cancelled) setClassifyLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [hasProject, repo, repoData, codeFiles, manuallyPicked, classifyTick]);

  const template = selectedId ? getTemplate(selectedId) : null;
  const LabComponent = template?.component;

  const handlePickTemplate = (id) => {
    setSelectedId(id);
    setManuallyPicked(true);
  };

  // 项目模式：加载中
  if (hasProject && classifyLoading && !manuallyPicked) {
    return (
      <div className="lab-root">
        <header className="lab-topbar">
          <button className="lab-topbar-back" onClick={onExit}>
            <ArrowLeft size={15} /><span>返回项目</span>
          </button>
          <div className="lab-topbar-title">
            <FlaskConical size={16} /><span>代码实验室</span>
            <span className="lab-topbar-beta">Beta</span>
          </div>
        </header>
        <ProjectLoading repoName={repo.name || repo.full_name} />
      </div>
    );
  }

  // 项目模式：分类失败
  if (hasProject && classifyError && !selectedId) {
    return (
      <div className="lab-root">
        <header className="lab-topbar">
          <button className="lab-topbar-back" onClick={onExit}>
            <ArrowLeft size={15} /><span>返回项目</span>
          </button>
          <div className="lab-topbar-title">
            <FlaskConical size={16} /><span>代码实验室</span>
            <span className="lab-topbar-beta">Beta</span>
          </div>
        </header>
        <ProjectErrorPanel
          error={classifyError}
          onRetry={() => setClassifyTick(t => t + 1)}
          onFallback={() => handlePickTemplate('mlp-classification')}
        />
      </div>
    );
  }

  return (
    <div className="lab-root">
      <header className="lab-topbar">
        <button className="lab-topbar-back" onClick={onExit}>
          <ArrowLeft size={15} />
          <span>{hasProject ? '返回项目' : '返回'}</span>
        </button>
        <div className="lab-topbar-title">
          <FlaskConical size={16} /><span>代码实验室</span>
          <span className="lab-topbar-beta">Beta</span>
        </div>
        {template && !hasProject && (
          <button className="lab-topbar-change" onClick={() => setSelectedId(null)}>
            <ChevronDown size={13} /> 换一个实验
          </button>
        )}
      </header>

      {!template && !hasProject && (
        <TemplatePicker templates={TEMPLATE_LIST} onPick={handlePickTemplate} />
      )}

      {template && (
        <div className="lab-body">
          {hasProject && (
            <ProjectBanner
              repoName={repo.name || repo.full_name}
              template={template}
              classification={classification}
              onChangeTemplate={handlePickTemplate}
            />
          )}

          {!hasProject && (
            <section className="lab-intro">
              <div className="lab-intro-badge">{template.difficulty === 'easy' ? '入门实验' : template.difficulty === 'hard' ? '进阶实验' : '中级实验'}</div>
              <h1 className="lab-intro-title">{template.heroTitle || template.name}</h1>
              <p className="lab-intro-desc">{template.heroDesc || template.tagline}</p>
            </section>
          )}

          {LabComponent ? <LabComponent /> : null}
        </div>
      )}
    </div>
  );
}
