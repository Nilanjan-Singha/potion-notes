import React, { useEffect, useMemo, useState } from 'react';
import type { PotionSpace, VaultFolderNode, VaultNode } from '../types';
import { formatRelativeTime } from '../utils/noteCodec';
import { isPermanentJournalFolder } from '../utils/dailyJournal';
import { DocCardSnapshot } from './DocCardSnapshot';
import {
  BookOpenIcon,
  FileTextIcon,
  FolderIcon,
  GridIcon,
  KanbanIcon,
  ListViewIcon,
  MoodboardIcon,
  NewFolderIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  TableIcon,
  TrashIcon,
  WhiteboardIcon,
} from './Icons';

interface HomeViewProps {
  space: PotionSpace;
  tree: VaultNode[];
  bookmarks: string[];
  onReadPreview: (path: string) => Promise<string>;
  onOpenNote: (path: string) => void;
  onCreateNote: (folderPath?: string | null) => void;
  onCreateWhiteboard: (folderPath?: string | null) => void;
  onCreateDatabase: (folderPath?: string | null) => void;
  onCreateMoodboard: (folderPath?: string | null) => void;
  onCreateReader: (folderPath?: string | null) => void;
  onCreateKanban: (folderPath?: string | null) => void;
  onCreateFolder: (parentPath?: string | null) => void;
  onMoveEntry: (sourcePath: string, targetFolderPath: string | null) => Promise<void>;
  onDeleteEntry: (path: string) => void;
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

function detectKind(
  name: string,
  rawPreview?: string
): 'whiteboard' | 'database' | 'moodboard' | 'reader' | 'kanban' | 'note' {
  if (rawPreview?.includes('type: whiteboard') || /whiteboard|sketch/i.test(name)) {
    return 'whiteboard';
  }
  if (rawPreview?.includes('type: database') || /database|table/i.test(name)) {
    return 'database';
  }
  if (rawPreview?.includes('type: moodboard') || /moodboard/i.test(name)) {
    return 'moodboard';
  }
  if (rawPreview?.includes('type: reader') || /reader/i.test(name)) {
    return 'reader';
  }
  if (rawPreview?.includes('type: kanban') || /kanban/i.test(name)) {
    return 'kanban';
  }
  return 'note';
}

export const HomeView: React.FC<HomeViewProps> = React.memo(({
  space,
  tree,
  bookmarks,
  onReadPreview,
  onOpenNote,
  onCreateNote,
  onCreateWhiteboard,
  onCreateDatabase,
  onCreateMoodboard,
  onCreateReader,
  onCreateKanban,
  onCreateFolder,
  onMoveEntry,
  onDeleteEntry,
}) => {
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [filter, setFilter] = useState<FilterType>('all');
  const [sort, setSort] = useState<SortType>('recent');
  const [query, setQuery] = useState('');
  const [currentFolderPath, setCurrentFolderPath] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [draggingPath, setDraggingPath] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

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

    return [...filtered].sort((a, b) => {
      if (sort === 'az') {
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
      }
      if (sort === 'za') {
        return b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' });
      }
      const aTime = a.type === 'file' ? a.mtimeMs : 0;
      const bTime = b.type === 'file' ? b.mtimeMs : 0;
      if (aTime !== bTime) return bTime - aTime;
      return a.name.localeCompare(b.name);
    });
  }, [tree, currentFolder, filter, sort, query, bookmarks]);

  // Lazily fetch content previews for visible file cards (keyed by path + mtimeMs so edits refresh live)
  useEffect(() => {
    let cancelled = false;
    const filesToLoad = activeItems
      .filter((n) => n.type === 'file' && !(`${n.path}::${n.mtimeMs}` in previews))
      .slice(0, 24);
    if (filesToLoad.length === 0) return;

    (async () => {
      const updates: Record<string, string> = {};
      for (const node of filesToLoad) {
        if (cancelled || node.type !== 'file') return;
        const cacheKey = `${node.path}::${node.mtimeMs}`;
        try {
          updates[cacheKey] = await onReadPreview(node.path);
        } catch {
          updates[cacheKey] = '';
        }
      }
      if (!cancelled && Object.keys(updates).length > 0) {
        setPreviews((prev) => ({ ...prev, ...updates }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeItems, onReadPreview, previews]);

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
                      className={`potion-home-crumb-btn${dropTarget === '__ROOT__' ? ' is-drop-target' : ''}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (draggingPath) setDropTarget('__ROOT__');
                      }}
                      onDragLeave={() => {
                        if (dropTarget === '__ROOT__') setDropTarget(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const src = e.dataTransfer.getData('text/potion-path') || draggingPath;
                        setDraggingPath(null);
                        setDropTarget(null);
                        if (src) void onMoveEntry(src, null);
                      }}
                      onClick={() => setCurrentFolderPath(null)}
                    >
                      All Docs
                    </button>
                    <span className="potion-breadcrumb-sep"> / </span>
                    <span>{currentFolder.name}</span>
                  </>
                ) : (
                  'All Docs'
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

          {/* Clean Blank State OR Craft Doc Cards + Sculpted Blue Folders */}
          {activeItems.length === 0 ? (
            <div className="potion-home-empty">
              <div className="potion-home-empty-title">
                {query.trim()
                  ? 'No matching items'
                  : 'Start fresh in ' + (currentFolder?.name || space.name)}
              </div>
              <p className="potion-home-empty-desc">
                {query.trim()
                  ? 'Try another search keyword or clear your filter.'
                  : 'Create a note, full-canvas whiteboard, database table, or folder.'}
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
                    onClick={() => onCreateMoodboard(targetFolder)}
                  >
                    <MoodboardIcon size={17} />
                    <span>Moodboard</span>
                  </button>
                  <button
                    type="button"
                    className="potion-quick-card"
                    onClick={() => onCreateReader(targetFolder)}
                  >
                    <BookOpenIcon size={17} />
                    <span>PDF / Reader</span>
                  </button>
                  <button
                    type="button"
                    className="potion-quick-card"
                    onClick={() => onCreateKanban(targetFolder)}
                  >
                    <KanbanIcon size={17} />
                    <span>Kanban Board</span>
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
            <div className="potion-craft-grid">
              {activeItems.map((node) => {
                if (node.type === 'folder') {
                  const firstChild = node.children.find((c) => c.type === 'file');
                  const isJournal = isPermanentJournalFolder(node.name, node.relPath, space.folderName);
                  return (
                    <div
                      key={node.path}
                      role="button"
                      tabIndex={0}
                      className={`potion-blue-folder${dropTarget === node.path ? ' is-drop-target' : ''}`}
                      draggable={!isJournal}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/potion-path', node.path);
                        e.dataTransfer.effectAllowed = 'move';
                        setDraggingPath(node.path);
                      }}
                      onDragEnd={() => {
                        setDraggingPath(null);
                        setDropTarget(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (draggingPath && draggingPath !== node.path) {
                          setDropTarget(node.path);
                        }
                      }}
                      onDragLeave={() => {
                        if (dropTarget === node.path) setDropTarget(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const src = e.dataTransfer.getData('text/potion-path') || draggingPath;
                        setDraggingPath(null);
                        setDropTarget(null);
                        if (src && src !== node.path) {
                          void onMoveEntry(src, node.path);
                        }
                      }}
                      onClick={() => setCurrentFolderPath(node.path)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setCurrentFolderPath(node.path);
                        }
                      }}
                    >
                      {!isJournal && (
                        <button
                          type="button"
                          className="potion-card-del-btn"
                          title="Move folder to Deleted"
                          aria-label={`Delete ${node.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteEntry(node.path);
                          }}
                        >
                          <TrashIcon size={13} />
                        </button>
                      )}
                      <div className="potion-blue-folder-back" />
                      <div className="potion-blue-folder-sheet">
                        <span>{firstChild ? firstChild.name : isJournal ? 'Daily Notes' : 'Empty folder'}</span>
                      </div>
                      <div className="potion-blue-folder-pocket">
                        <div className="potion-blue-folder-name">{node.name}</div>
                        <div className="potion-blue-folder-count">
                          {isJournal
                            ? `${node.children.length} ${node.children.length === 1 ? 'entry' : 'entries'} · Permanent`
                            : `${node.children.length} ${node.children.length === 1 ? 'item' : 'items'}`}
                        </div>
                      </div>
                    </div>
                  );
                }

                const raw = previews[`${node.path}::${node.mtimeMs}`] || '';
                const kind = detectKind(node.name, raw);
                const starred = bookmarks.includes(node.path);

                return (
                  <div
                    key={node.path}
                    role="button"
                    tabIndex={0}
                    className="potion-craft-card"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/potion-path', node.path);
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggingPath(node.path);
                    }}
                    onDragEnd={() => {
                      setDraggingPath(null);
                      setDropTarget(null);
                    }}
                    onClick={() => onOpenNote(node.path)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenNote(node.path);
                      }
                    }}
                  >
                    <button
                      type="button"
                      className="potion-card-del-btn"
                      title="Move to Deleted"
                      aria-label={`Delete ${node.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteEntry(node.path);
                      }}
                    >
                      <TrashIcon size={13} />
                    </button>
                    <div className="potion-craft-card-top">
                      <div className="potion-craft-card-title-row">
                        <span className="potion-craft-card-title">{node.name}</span>
                        {starred && (
                          <span className="potion-craft-star">
                            <StarIcon size={13} filled />
                          </span>
                        )}
                      </div>
                      <div className="potion-craft-card-meta">
                        {kind === 'whiteboard' ? (
                          <WhiteboardIcon size={11} />
                        ) : kind === 'database' ? (
                          <TableIcon size={11} />
                        ) : kind === 'moodboard' ? (
                          <MoodboardIcon size={11} />
                        ) : kind === 'reader' ? (
                          <BookOpenIcon size={11} />
                        ) : kind === 'kanban' ? (
                          <KanbanIcon size={11} />
                        ) : (
                          <FileTextIcon size={11} />
                        )}
                        <span>
                          {currentFolder?.name || space.name} · Updated{' '}
                          {formatRelativeTime(node.mtimeMs)}
                        </span>
                      </div>
                    </div>

                    <div className={`potion-craft-preview is-${kind}`}>
                      <DocCardSnapshot raw={raw} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="potion-doc-list">
              {activeItems.map((node) => {
                if (node.type === 'folder') {
                  const isJournal = isPermanentJournalFolder(node.name, node.relPath, space.folderName);
                  return (
                    <div
                      key={node.path}
                      role="button"
                      tabIndex={0}
                      className="potion-doc-list-row"
                      onClick={() => setCurrentFolderPath(node.path)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setCurrentFolderPath(node.path);
                        }
                      }}
                    >
                      <FolderIcon size={15} />
                      <span className="potion-doc-list-title">{node.name}</span>
                      <span className="potion-doc-list-meta">
                        {isJournal ? `${node.children.length} entries · Permanent` : `${node.children.length} items`}
                      </span>
                      {!isJournal && (
                        <button
                          type="button"
                          className="potion-list-del-btn"
                          title="Move folder to Deleted"
                          aria-label={`Delete ${node.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteEntry(node.path);
                          }}
                        >
                          <TrashIcon size={13} />
                        </button>
                      )}
                    </div>
                  );
                }
                const kind = detectKind(node.name, previews[`${node.path}::${node.mtimeMs}`]);
                return (
                  <div
                    key={node.path}
                    role="button"
                    tabIndex={0}
                    className="potion-doc-list-row"
                    onClick={() => onOpenNote(node.path)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenNote(node.path);
                      }
                    }}
                  >
                    {kind === 'whiteboard' ? (
                      <WhiteboardIcon size={15} />
                    ) : kind === 'database' ? (
                      <TableIcon size={15} />
                    ) : kind === 'moodboard' ? (
                      <MoodboardIcon size={15} />
                    ) : kind === 'reader' ? (
                      <BookOpenIcon size={15} />
                    ) : kind === 'kanban' ? (
                      <KanbanIcon size={15} />
                    ) : (
                      <FileTextIcon size={15} />
                    )}
                    <span className="potion-doc-list-title">{node.name}</span>
                    <span className="potion-doc-list-meta">
                      {formatRelativeTime(node.mtimeMs)}
                    </span>
                    <button
                      type="button"
                      className="potion-list-del-btn"
                      title="Move to Deleted"
                      aria-label={`Delete ${node.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteEntry(node.path);
                      }}
                    >
                      <TrashIcon size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
});
