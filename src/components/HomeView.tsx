import React, { useMemo, useState } from 'react';
import type { PotionSpace, VaultFolderNode, VaultNode } from '../types';
import { formatRelativeTime } from '../utils/noteCodec';
import {
  FileTextIcon,
  FolderIcon,
  GridIcon,
  ListViewIcon,
  NewFolderIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  TableIcon,
  WhiteboardIcon,
} from './Icons';

interface HomeViewProps {
  space: PotionSpace;
  tree: VaultNode[];
  bookmarks: string[];
  onOpenNote: (path: string) => void;
  onCreateNote: (folderPath?: string | null) => void;
  onCreateWhiteboard: (folderPath?: string | null) => void;
  onCreateDatabase: (folderPath?: string | null) => void;
  onCreateFolder: (parentPath?: string | null) => void;
}

type FilterType = 'all' | 'files' | 'folders' | 'favourites';
type SortType = 'recent' | 'az' | 'za';

function findFolderByPath(nodes: VaultNode[], targetPath: string): VaultFolderNode | null {
  for (const n of nodes) {
    if (n.type === 'folder') {
      if (n.path === targetPath) return n;
      const deep = findFolderByPath(n.children, targetPath);
      if (deep) return deep;
    }
  }
  return null;
}

function detectKind(name: string): 'whiteboard' | 'database' | 'note' {
  if (/whiteboard|board|sketch/i.test(name)) return 'whiteboard';
  if (/database|table|tracker/i.test(name)) return 'database';
  return 'note';
}

export const HomeView: React.FC<HomeViewProps> = ({
  space,
  tree,
  bookmarks,
  onOpenNote,
  onCreateNote,
  onCreateWhiteboard,
  onCreateDatabase,
  onCreateFolder,
}) => {
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [filter, setFilter] = useState<FilterType>('all');
  const [sort, setSort] = useState<SortType>('recent');
  const [query, setQuery] = useState('');
  const [currentFolderPath, setCurrentFolderPath] = useState<string | null>(null);

  const currentFolder = useMemo(
    () => (currentFolderPath ? findFolderByPath(tree, currentFolderPath) : null),
    [tree, currentFolderPath]
  );

  const activeItems = useMemo(() => {
    const source = currentFolder ? currentFolder.children : tree;
    const q = query.trim().toLowerCase();

    const filtered = source.filter((node) => {
      if (filter === 'files' && node.type !== 'file') return false;
      if (filter === 'folders' && node.type !== 'folder') return false;
      if (filter === 'favourites' && !bookmarks.includes(node.path)) return false;
      if (q && !node.name.toLowerCase().includes(q)) return false;
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sort === 'az') {
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
      }
      if (sort === 'za') {
        return b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' });
      }
      // recent: folders first or by mtime
      const aTime = a.type === 'file' ? a.mtimeMs : 0;
      const bTime = b.type === 'file' ? b.mtimeMs : 0;
      if (aTime !== bTime) return bTime - aTime;
      return a.name.localeCompare(b.name);
    });

    return sorted;
  }, [tree, currentFolder, filter, sort, query, bookmarks]);

  const targetFolder = currentFolder?.path || null;

  return (
    <main className="potion-workspace">
      <div className="potion-home-scroll">
        <div className="potion-home-inner">
          {/* Header & Controls */}
          <div className="potion-home-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                className="potion-folder-dot"
                style={{ width: 10, height: 10, background: space.color }}
              />
              <h1 className="potion-home-title">
                {currentFolder ? (
                  <>
                    <button
                      type="button"
                      className="potion-home-crumb-btn"
                      onClick={() => setCurrentFolderPath(null)}
                    >
                      {space.name}
                    </button>
                    <span className="potion-breadcrumb-sep"> / </span>
                    <span>{currentFolder.name}</span>
                  </>
                ) : (
                  space.name
                )}
              </h1>
            </div>

            <div className="potion-home-actions">
              <div className="potion-home-search">
                <SearchIcon size={13} />
                <input
                  type="text"
                  placeholder="Filter..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <select
                className="potion-home-select"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortType)}
                aria-label="Sort documents"
              >
                <option value="recent">Recent</option>
                <option value="az">Name A–Z</option>
                <option value="za">Name Z–A</option>
              </select>

              <div className="potion-segmented">
                <button
                  type="button"
                  className={layout === 'grid' ? 'is-active' : ''}
                  title="Grid View"
                  onClick={() => setLayout('grid')}
                >
                  <GridIcon size={14} />
                </button>
                <button
                  type="button"
                  className={layout === 'list' ? 'is-active' : ''}
                  title="List View"
                  onClick={() => setLayout('list')}
                >
                  <ListViewIcon size={14} />
                </button>
              </div>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="potion-home-filters">
            {(
              [
                ['all', 'All'],
                ['files', 'Documents'],
                ['folders', 'Folders'],
                ['favourites', 'Favourites'],
              ] as [FilterType, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`potion-filter-pill${filter === id ? ' is-active' : ''}`}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Clean Blank State OR Grid/List of Cards */}
          {activeItems.length === 0 ? (
            <div className="potion-home-empty">
              <div className="potion-home-empty-title">
                {query.trim() ? 'No matching items' : 'Start fresh in ' + (currentFolder?.name || space.name)}
              </div>
              <p className="potion-home-empty-desc">
                {query.trim()
                  ? 'Try another search keyword or clear your filter.'
                  : 'Create a note, visual whiteboard, structured database table, or folder.'}
              </p>
              {!query.trim() && (
                <div className="potion-quick-create-grid">
                  <button
                    type="button"
                    className="potion-quick-card"
                    onClick={() => onCreateNote(targetFolder)}
                  >
                    <PlusIcon size={17} />
                    <span>New Document</span>
                  </button>
                  <button
                    type="button"
                    className="potion-quick-card"
                    onClick={() => onCreateWhiteboard(targetFolder)}
                  >
                    <WhiteboardIcon size={17} />
                    <span>Whiteboard</span>
                  </button>
                  <button
                    type="button"
                    className="potion-quick-card"
                    onClick={() => onCreateDatabase(targetFolder)}
                  >
                    <TableIcon size={17} />
                    <span>Database Table</span>
                  </button>
                  <button
                    type="button"
                    className="potion-quick-card"
                    onClick={() => onCreateFolder(targetFolder)}
                  >
                    <NewFolderIcon size={17} />
                    <span>New Folder</span>
                  </button>
                </div>
              )}
            </div>
          ) : layout === 'grid' ? (
            <div className="potion-doc-grid">
              {activeItems.map((node) => {
                if (node.type === 'folder') {
                  return (
                    <button
                      key={node.path}
                      type="button"
                      className="potion-doc-card is-folder"
                      onClick={() => setCurrentFolderPath(node.path)}
                    >
                      <div className="potion-doc-card-head">
                        <FolderIcon size={18} />
                        <span className="potion-doc-card-badge">Folder</span>
                      </div>
                      <div className="potion-doc-card-title">{node.name}</div>
                      <div className="potion-doc-card-meta">
                        {node.children.length} {node.children.length === 1 ? 'item' : 'items'}
                      </div>
                    </button>
                  );
                }

                const kind = detectKind(node.name);
                const starred = bookmarks.includes(node.path);
                return (
                  <button
                    key={node.path}
                    type="button"
                    className="potion-doc-card"
                    onClick={() => onOpenNote(node.path)}
                  >
                    <div className="potion-doc-card-head">
                      {kind === 'whiteboard' ? (
                        <WhiteboardIcon size={17} />
                      ) : kind === 'database' ? (
                        <TableIcon size={17} />
                      ) : (
                        <FileTextIcon size={17} />
                      )}
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {starred && <StarIcon size={13} filled />}
                        <span className="potion-doc-card-badge">
                          {kind === 'whiteboard' ? 'Board' : kind === 'database' ? 'Database' : 'Note'}
                        </span>
                      </span>
                    </div>
                    <div className="potion-doc-card-title">{node.name}</div>
                    <div className="potion-doc-card-meta">
                      Updated {formatRelativeTime(node.mtimeMs)}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="potion-doc-list">
              {activeItems.map((node) => {
                if (node.type === 'folder') {
                  return (
                    <button
                      key={node.path}
                      type="button"
                      className="potion-doc-list-row"
                      onClick={() => setCurrentFolderPath(node.path)}
                    >
                      <FolderIcon size={15} />
                      <span className="potion-doc-list-title">{node.name}</span>
                      <span className="potion-doc-list-meta">
                        {node.children.length} items
                      </span>
                    </button>
                  );
                }
                const kind = detectKind(node.name);
                return (
                  <button
                    key={node.path}
                    type="button"
                    className="potion-doc-list-row"
                    onClick={() => onOpenNote(node.path)}
                  >
                    {kind === 'whiteboard' ? (
                      <WhiteboardIcon size={15} />
                    ) : kind === 'database' ? (
                      <TableIcon size={15} />
                    ) : (
                      <FileTextIcon size={15} />
                    )}
                    <span className="potion-doc-list-title">{node.name}</span>
                    <span className="potion-doc-list-meta">
                      {formatRelativeTime(node.mtimeMs)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
