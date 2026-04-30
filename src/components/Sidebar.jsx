import React from 'react';
import { Folder, FolderOpen, Star, Check, ChevronRight, ChevronDown } from 'lucide-react';
import FileTree, { buildFileTree } from './FileTree';

export default function Sidebar({
  repoData,
  codeFiles,
  activeFileIndex,
  fileExplanations,
  collapsedSections,
  toggleSection,
  handleFileSwitch,
  expandedFolders,
  toggleFolder,
  handleFileClick,
  sidebarRef,
  width
}) {
  return (
    <div className="file-sidebar" ref={sidebarRef} style={{ width: `${width}px` }}>
      <div className="sidebar-section">
        <div className="sidebar-title" onClick={() => toggleSection('core')}>
          <span className="collapse-icon">{collapsedSections.core ? <ChevronRight size={12} /> : <ChevronDown size={12} />}</span>
          <Folder size={14} /> 核心文件 ({repoData?.coreFiles?.length || 0})
        </div>
        {!collapsedSections.core && codeFiles.filter(f => repoData?.coreFiles?.includes(f.path)).map((file) => (
          <div
            key={file.path}
            className={`file-item core ${codeFiles[activeFileIndex]?.path === file.path ? 'active' : ''}`}
            onClick={() => handleFileSwitch(codeFiles.findIndex(f => f.path === file.path))}
            title={file.path}
          >
            <span className="file-icon"><Star size={14} /></span>
            <span className="file-name">{file.path.split('/').pop()}</span>
            {fileExplanations[file.path] && <span className="file-explained"><Check size={12} /></span>}
          </div>
        ))}
      </div>
      
      {repoData?.allFiles && (
        <div className="sidebar-section">
          <div className="sidebar-title" onClick={() => toggleSection('all')}>
            <span className="collapse-icon">{collapsedSections.all ? <ChevronRight size={12} /> : <ChevronDown size={12} />}</span>
            <FolderOpen size={14} /> 所有文件 ({repoData.allFiles.length})
          </div>
          {!collapsedSections.all && (
            <div className="file-tree">
              <FileTree
                tree={buildFileTree(repoData.allFiles)}
                expandedFolders={expandedFolders}
                toggleFolder={toggleFolder}
                repoData={repoData}
                codeFiles={codeFiles}
                activeFileIndex={activeFileIndex}
                handleFileClick={handleFileClick}
                fileExplanations={fileExplanations}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
