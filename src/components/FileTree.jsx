import React from 'react';
import { Folder, FolderOpen, File, Star, Check, ChevronRight, ChevronDown } from 'lucide-react';

// 将文件列表转换为树形结构
export const buildFileTree = (files) => {
  const tree = {};
  files.forEach(filePath => {
    const parts = filePath.split('/');
    let current = tree;
    parts.forEach((part, idx) => {
      if (!current[part]) {
        current[part] = idx === parts.length - 1 ? null : {};
      }
      if (idx < parts.length - 1) {
        current = current[part];
      }
    });
  });
  return tree;
};

export default function FileTree({ 
  tree, 
  parentPath = '', 
  depth = 0,
  expandedFolders,
  toggleFolder,
  repoData,
  codeFiles,
  activeFileIndex,
  handleFileClick,
  fileExplanations
}) {
  const entries = Object.entries(tree).sort(([a, aVal], [b, bVal]) => {
    const aIsFolder = aVal !== null;
    const bIsFolder = bVal !== null;
    if (aIsFolder && !bIsFolder) return -1;
    if (!aIsFolder && bIsFolder) return 1;
    return a.localeCompare(b);
  });

  return entries.map(([name, children]) => {
    const fullPath = parentPath ? `${parentPath}/${name}` : name;
    const isFolder = children !== null;
    const isExpanded = expandedFolders[fullPath];
    const isCore = repoData?.coreFiles?.includes(fullPath);
    const isActive = codeFiles[activeFileIndex]?.path === fullPath;

    if (isFolder) {
      return (
        <div key={fullPath}>
          <div
            className="file-item folder"
            style={{ paddingLeft: `${12 + depth * 12}px` }}
            onClick={() => toggleFolder(fullPath)}
          >
            <span className="file-icon">{isExpanded ? <FolderOpen size={14} /> : <Folder size={14} />}</span>
            <span className="file-name">{name}</span>
          </div>
          {isExpanded && (
            <div className="folder-children">
              <FileTree
                tree={children}
                parentPath={fullPath}
                depth={depth + 1}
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
      );
    }

    return (
      <div
        key={fullPath}
        className={`file-item ${isActive ? 'active' : ''} ${isCore ? 'core' : ''}`}
        style={{ paddingLeft: `${12 + depth * 12}px` }}
        onClick={() => handleFileClick(fullPath)}
        title={fullPath}
      >
        <span className="file-icon">{isCore ? <Star size={14} /> : <File size={14} />}</span>
        <span className="file-name">{name}</span>
      </div>
    );
  });
}
