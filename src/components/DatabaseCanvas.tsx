import React, { useEffect, useMemo, useState } from 'react';
import type {
  DatabaseColumn,
  DatabaseFieldType,
  DatabaseRow,
  DatabaseSceneData,
  NoteTab,
  NoteViewMode,
} from '../types';
import {
  EditPencilIcon,
  FolderIcon,
  GridIcon,
  ImageIcon,
  MoreHorizontalIcon,
  PinIcon,
  PlusIcon,
  PreviewEyeIcon,
  SearchIcon,
  SlidersIcon,
  SortIcon,
  StarIcon,
  TableIcon,
  TrashIcon,
} from './Icons';

interface DatabaseCanvasProps {
  tab: NoteTab;
  isStarred: boolean;
  onChangeMode: (mode: NoteViewMode) => void;
  onChangeDatabase: (db: DatabaseSceneData) => void;
  onRenameDatabase: (newTitle: string) => Promise<void>;
  onTogglePin: () => void;
  onToggleStar: () => void;
}

const FIELD_TYPES: { id: DatabaseFieldType; badge: string; label: string }[] = [
  { id: 'text', badge: 'A≡', label: 'Text' },
  { id: 'select', badge: '◉', label: 'Tag / Select' },
  { id: 'number', badge: '#', label: 'Number' },
  { id: 'checkbox', badge: '☑', label: 'Checkbox' },
  { id: 'date', badge: '◷', label: 'Date' },
];

const SELECT_TONES = ['tone-0', 'tone-1', 'tone-2', 'tone-3', 'tone-4'];

function pillTone(val: string): string {
  let h = 0;
  for (let i = 0; i < val.length; i += 1) h = (h * 31 + val.charCodeAt(i)) | 0;
  return SELECT_TONES[Math.abs(h) % SELECT_TONES.length];
}

export const DatabaseCanvas: React.FC<DatabaseCanvasProps> = ({
  tab,
  isStarred,
  onChangeMode,
  onChangeDatabase,
  onRenameDatabase,
  onTogglePin,
  onToggleStar,
}) => {
  const db: DatabaseSceneData = tab.databaseData || {
    columns: [],
    rows: [],
    rowHeight: 'medium',
    striped: false,
  };

  const [titleDraft, setTitleDraft] = useState(tab.name);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [undoStack, setUndoStack] = useState<DatabaseSceneData[]>([]);
  const [redoStack, setRedoStack] = useState<DatabaseSceneData[]>([]);

  const [activePopover, setActivePopover] = useState<
    'fields' | 'filter' | 'sort' | 'group' | 'more' | null
  >(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterColId, setFilterColId] = useState<string>('');
  const [filterValue, setFilterValue] = useState('');
  const [sortColId, setSortColId] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [groupColId, setGroupColId] = useState<string>('');
  const [editingSelectCell, setEditingSelectCell] = useState<string | null>(null);
  const viewMode: 'table' | 'gallery' = db.viewMode === 'gallery' ? 'gallery' : 'table';

  const updateRowCover = (rowId: string, cover?: string) => {
    commitDb({
      ...db,
      rows: db.rows.map((r) => (r.id === rowId ? { ...r, cover } : r)),
    });
  };

  useEffect(() => {
    setTitleDraft(tab.name);
    setSelectedRows(new Set());
    setUndoStack([]);
    setRedoStack([]);
    setActivePopover(null);
  }, [tab.path, tab.name]);

  const readOnly = tab.mode === 'preview';

  const commitDb = (next: DatabaseSceneData) => {
    setUndoStack((prev) => [...prev.slice(-24), db]);
    setRedoStack([]);
    onChangeDatabase(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, db]);
    onChangeDatabase(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, db]);
    onChangeDatabase(next);
  };

  const addRecord = () => {
    const newRow: DatabaseRow = {
      id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      cells: {},
    };
    commitDb({ ...db, rows: [...db.rows, newRow] });
  };

  const deleteSelectedRows = () => {
    if (selectedRows.size === 0) return;
    commitDb({ ...db, rows: db.rows.filter((r) => !selectedRows.has(r.id)) });
    setSelectedRows(new Set());
  };

  const addColumn = () => {
    const idx = db.columns.length + 1;
    const newCol: DatabaseColumn = {
      id: `c-${Date.now()}`,
      name: `Text ${idx}`,
      type: 'text',
    };
    commitDb({ ...db, columns: [...db.columns, newCol] });
  };

  const updateColumn = (colId: string, patch: Partial<DatabaseColumn>) => {
    commitDb({
      ...db,
      columns: db.columns.map((c) => (c.id === colId ? { ...c, ...patch } : c)),
    });
  };

  const deleteColumn = (colId: string) => {
    if (db.columns.length <= 1) return;
    commitDb({
      ...db,
      columns: db.columns.filter((c) => c.id !== colId),
    });
  };

  const updateCell = (rowId: string, colId: string, value: string | boolean) => {
    const nextRows = db.rows.map((r) =>
      r.id === rowId ? { ...r, cells: { ...r.cells, [colId]: value } } : r
    );
    onChangeDatabase({ ...db, rows: nextRows });
  };

  const cycleRowHeight = () => {
    const order: ('compact' | 'medium' | 'tall')[] = ['compact', 'medium', 'tall'];
    const current = db.rowHeight || 'medium';
    const next = order[(order.indexOf(current) + 1) % order.length];
    commitDb({ ...db, rowHeight: next });
  };

  const toggleStriped = () => {
    commitDb({ ...db, striped: !db.striped });
  };

  const exportCsv = () => {
    const cols = db.columns.filter((c) => !c.hidden);
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      cols.map((c) => esc(c.name)).join(','),
      ...db.rows.map((r) => cols.map((c) => esc(r.cells[c.id])).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tab.name}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setActivePopover(null);
  };

  const visibleColumns = useMemo(() => db.columns.filter((c) => !c.hidden), [db.columns]);

  const processedRows = useMemo(() => {
    let rows = [...db.rows];

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      rows = rows.filter((r) =>
        Object.values(r.cells).some((v) => String(v ?? '').toLowerCase().includes(q))
      );
    }

    if (filterColId && filterValue.trim()) {
      const fv = filterValue.trim().toLowerCase();
      rows = rows.filter((r) =>
        String(r.cells[filterColId] ?? '').toLowerCase().includes(fv)
      );
    }

    if (sortColId) {
      const col = db.columns.find((c) => c.id === sortColId);
      rows.sort((a, b) => {
        const av = a.cells[sortColId] ?? '';
        const bv = b.cells[sortColId] ?? '';
        if (col?.type === 'number') {
          const diff = (Number(av) || 0) - (Number(bv) || 0);
          return sortDir === 'asc' ? diff : -diff;
        }
        const cmp = String(av).localeCompare(String(bv), undefined, {
          numeric: true,
          sensitivity: 'base',
        });
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }

    return rows;
  }, [db.rows, db.columns, searchQuery, filterColId, filterValue, sortColId, sortDir]);

  const groupedRows = useMemo(() => {
    if (!groupColId) return [{ key: '', rows: processedRows }];
    const map = new Map<string, DatabaseRow[]>();
    for (const r of processedRows) {
      const val = String(r.cells[groupColId] ?? '').trim() || 'Uncategorized';
      const arr = map.get(val) || [];
      arr.push(r);
      map.set(val, arr);
    }
    return Array.from(map.entries()).map(([key, rows]) => ({ key, rows }));
  }, [processedRows, groupColId]);

  const segments = tab.relPath.replace(/\.(md|markdown|txt)$/i, '').split('/').filter(Boolean);
  const folderSegments = segments.slice(0, -1);

  const commitTitle = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== tab.name) void onRenameDatabase(clean);
    else setTitleDraft(tab.name);
  };

  const allSelected =
    processedRows.length > 0 && processedRows.every((r) => selectedRows.has(r.id));

  const toggleAllRows = () => {
    if (allSelected) setSelectedRows(new Set());
    else setSelectedRows(new Set(processedRows.map((r) => r.id)));
  };

  const toggleRowSelect = (rowId: string) => {
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  };

  return (
    <main
      className="potion-workspace potion-db-workspace"
      onClick={() => activePopover && setActivePopover(null)}
    >
      {/* Slim Breadcrumb Header */}
      <div className="potion-note-bar potion-whiteboard-bar">
        <div className="potion-breadcrumb" title={tab.relPath}>
          {folderSegments.map((seg, i) => (
            <React.Fragment key={`${seg}-${i}`}>
              <FolderIcon size={12} />
              <span>{seg}</span>
              <span className="potion-breadcrumb-sep">/</span>
            </React.Fragment>
          ))}
          <TableIcon size={13} />
          <input
            type="text"
            className="potion-wb-title-inline"
            value={titleDraft}
            aria-label="Database title"
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </div>

        <div className="potion-note-controls">
          <div className="potion-mode-switch" role="group" aria-label="Database mode">
            <button
              type="button"
              className={`potion-mode-btn${tab.mode === 'edit' ? ' is-active' : ''}`}
              title="Edit Table (Ctrl+E)"
              onClick={() => onChangeMode('edit')}
            >
              <EditPencilIcon size={13} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              className={`potion-mode-btn${tab.mode === 'preview' ? ' is-active' : ''}`}
              title="Read-Only Preview (Ctrl+E)"
              onClick={() => onChangeMode('preview')}
            >
              <PreviewEyeIcon size={13} />
              <span>Preview</span>
            </button>
          </div>

          <button
            type="button"
            className={`potion-icon-btn${isStarred ? ' is-starred' : ''}`}
            title={isStarred ? 'Remove from Favourites' : 'Add to Favourites'}
            onClick={onToggleStar}
          >
            <StarIcon size={15} filled={isStarred} />
          </button>

          <button
            type="button"
            className={`potion-icon-btn${tab.pinned ? ' is-active' : ''}`}
            title={tab.pinned ? 'Unpin Tab' : 'Pin Tab'}
            onClick={onTogglePin}
          >
            <PinIcon size={14} />
          </button>
        </div>
      </div>

      {/* Full-Width Database Toolbar (Matches Reference Screenshot + Potion Flair) */}
      <div className="potion-db-toolbar" onClick={(e) => e.stopPropagation()}>
        <div className="potion-db-toolbar-left">
          {!readOnly && (
            <button type="button" className="potion-db-action-btn is-primary" onClick={addRecord}>
              <PlusIcon size={13} />
              <span>Add record</span>
            </button>
          )}
          {selectedRows.size > 0 && !readOnly && (
            <button
              type="button"
              className="potion-db-action-btn is-danger"
              onClick={deleteSelectedRows}
            >
              <TrashIcon size={13} />
              <span>Delete ({selectedRows.size})</span>
            </button>
          )}
          <span className="potion-db-count">
            {processedRows.length} {processedRows.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        <div className="potion-db-toolbar-right">
          {!readOnly && (
            <>
              <button
                type="button"
                className="potion-db-action-btn"
                disabled={undoStack.length === 0}
                title="Undo"
                onClick={handleUndo}
              >
                ↶
              </button>
              <button
                type="button"
                className="potion-db-action-btn"
                disabled={redoStack.length === 0}
                title="Redo"
                onClick={handleRedo}
              >
                ↷
              </button>
              <span className="potion-db-vsep" />
            </>
          )}

          <div className="potion-tasks-segmented" role="tablist" aria-label="Database layout">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'table'}
              className={`potion-tasks-seg-btn${viewMode === 'table' ? ' is-active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 24, padding: '0 9px' }}
              onClick={() => commitDb({ ...db, viewMode: 'table' })}
            >
              <TableIcon size={12} />
              <span>Table</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'gallery'}
              className={`potion-tasks-seg-btn${viewMode === 'gallery' ? ' is-active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 24, padding: '0 9px' }}
              onClick={() => commitDb({ ...db, viewMode: 'gallery' })}
            >
              <GridIcon size={12} />
              <span>Gallery</span>
            </button>
          </div>

          <button
            type="button"
            className={`potion-db-action-btn${activePopover === 'fields' ? ' is-active' : ''}`}
            onClick={() => setActivePopover((p) => (p === 'fields' ? null : 'fields'))}
          >
            <SlidersIcon size={13} />
            <span>Fields</span>
          </button>

          <button
            type="button"
            className={`potion-db-action-btn${filterValue || activePopover === 'filter' ? ' is-active' : ''}`}
            onClick={() => setActivePopover((p) => (p === 'filter' ? null : 'filter'))}
          >
            <span>Filter</span>
          </button>

          <button
            type="button"
            className={`potion-db-action-btn${groupColId || activePopover === 'group' ? ' is-active' : ''}`}
            onClick={() => setActivePopover((p) => (p === 'group' ? null : 'group'))}
          >
            <span>Group</span>
          </button>

          <button
            type="button"
            className={`potion-db-action-btn${sortColId || activePopover === 'sort' ? ' is-active' : ''}`}
            onClick={() => setActivePopover((p) => (p === 'sort' ? null : 'sort'))}
          >
            <SortIcon size={13} />
            <span>Sort</span>
          </button>

          <button
            type="button"
            className="potion-db-action-btn"
            title={`Row height: ${db.rowHeight || 'medium'}`}
            onClick={cycleRowHeight}
          >
            <span>Row height</span>
          </button>

          <button
            type="button"
            className={`potion-db-action-btn${db.striped ? ' is-active' : ''}`}
            title="Toggle alternating glass row tint"
            onClick={toggleStriped}
          >
            <span>Color</span>
          </button>

          {searchOpen ? (
            <div className="potion-db-search-inline">
              <SearchIcon size={12} />
              <input
                type="text"
                autoFocus
                placeholder="Search table..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchQuery('');
                    setSearchOpen(false);
                  }
                }}
              />
            </div>
          ) : (
            <button
              type="button"
              className="potion-db-action-btn"
              title="Search records"
              onClick={() => setSearchOpen(true)}
            >
              <SearchIcon size={13} />
            </button>
          )}

          <button
            type="button"
            className="potion-db-action-btn"
            title="More options"
            onClick={() => setActivePopover((p) => (p === 'more' ? null : 'more'))}
          >
            <MoreHorizontalIcon size={14} />
          </button>

          {/* Popovers */}
          {activePopover === 'fields' && (
            <div className="potion-db-popover">
              <div className="potion-db-popover-title">Fields</div>
              {db.columns.map((col) => (
                <div key={col.id} className="potion-db-field-row">
                  <input
                    type="checkbox"
                    checked={!col.hidden}
                    onChange={() => updateColumn(col.id, { hidden: !col.hidden })}
                  />
                  <span style={{ flex: 1, fontSize: 12.5 }}>{col.name}</span>
                  <select
                    className="potion-db-mini-select"
                    value={col.type}
                    onChange={(e) =>
                      updateColumn(col.id, { type: e.target.value as DatabaseFieldType })
                    }
                  >
                    {FIELD_TYPES.map((ft) => (
                      <option key={ft.id} value={ft.id}>
                        {ft.label}
                      </option>
                    ))}
                  </select>
                  {db.columns.length > 1 && (
                    <button
                      type="button"
                      className="potion-icon-btn"
                      style={{ width: 22, height: 22 }}
                      title="Delete field"
                      onClick={() => deleteColumn(col.id)}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className="potion-btn-secondary"
                style={{ width: '100%', height: 29, fontSize: 12, marginTop: 6 }}
                onClick={addColumn}
              >
                <PlusIcon size={12} /> Add field
              </button>
            </div>
          )}

          {activePopover === 'filter' && (
            <div className="potion-db-popover">
              <div className="potion-db-popover-title">Filter records</div>
              <select
                className="potion-db-mini-select"
                style={{ width: '100%', marginBottom: 6 }}
                value={filterColId}
                onChange={(e) => setFilterColId(e.target.value)}
              >
                <option value="">Choose column…</option>
                {db.columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                className="potion-settings-search"
                style={{ width: '100%', minWidth: 0, height: 30 }}
                placeholder="Contains value…"
                value={filterValue}
                onChange={(e) => setFilterValue(e.target.value)}
              />
              {filterValue && (
                <button
                  type="button"
                  className="potion-btn-secondary"
                  style={{ width: '100%', height: 28, fontSize: 12, marginTop: 6 }}
                  onClick={() => {
                    setFilterColId('');
                    setFilterValue('');
                  }}
                >
                  Clear filter
                </button>
              )}
            </div>
          )}

          {activePopover === 'group' && (
            <div className="potion-db-popover">
              <div className="potion-db-popover-title">Group by field</div>
              <select
                className="potion-db-mini-select"
                style={{ width: '100%' }}
                value={groupColId}
                onChange={(e) => setGroupColId(e.target.value)}
              >
                <option value="">None</option>
                {db.columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activePopover === 'sort' && (
            <div className="potion-db-popover">
              <div className="potion-db-popover-title">Sort records</div>
              <select
                className="potion-db-mini-select"
                style={{ width: '100%', marginBottom: 6 }}
                value={sortColId}
                onChange={(e) => setSortColId(e.target.value)}
              >
                <option value="">Default order</option>
                {db.columns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {sortColId && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={sortDir === 'asc' ? 'potion-btn-primary' : 'potion-btn-secondary'}
                    style={{ flex: 1, height: 28, fontSize: 12 }}
                    onClick={() => setSortDir('asc')}
                  >
                    A → Z
                  </button>
                  <button
                    type="button"
                    className={sortDir === 'desc' ? 'potion-btn-primary' : 'potion-btn-secondary'}
                    style={{ flex: 1, height: 28, fontSize: 12 }}
                    onClick={() => setSortDir('desc')}
                  >
                    Z → A
                  </button>
                </div>
              )}
            </div>
          )}

          {activePopover === 'more' && (
            <div className="potion-db-popover" style={{ width: 170 }}>
              <button type="button" className="potion-menu-item" onClick={exportCsv}>
                Export as CSV
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Table View OR Notion-Style Gallery Card View */}
      {viewMode === 'gallery' ? (
        <div className="potion-db-gallery-scroll">
          {groupedRows.map(({ key: groupLabel, rows }) => (
            <div key={groupLabel || '__all__'} className="potion-db-gallery-group">
              {groupColId && (
                <div className="potion-db-gallery-group-head">
                  <span>{groupLabel || 'Empty'}</span>
                  <span className="potion-db-count">{rows.length}</span>
                </div>
              )}
              <div className="potion-db-gallery-grid">
                {rows.map((row) => {
                  const titleCol = visibleColumns[0];
                  const restCols = visibleColumns.slice(1);
                  const titleVal = titleCol ? String(row.cells[titleCol.id] ?? '') : '';
                  return (
                    <div key={row.id} className="potion-db-gcard">
                      <div className="potion-db-gcard-cover">
                        {row.cover ? (
                          <img src={row.cover} alt={titleVal || 'Cover'} />
                        ) : (
                          <div className="potion-db-gcard-placeholder">
                            <ImageIcon size={20} />
                          </div>
                        )}
                        {!readOnly && (
                          <label className="potion-db-gcard-cover-btn" title="Upload cover image">
                            <ImageIcon size={11} />
                            <span>{row.cover ? 'Change' : 'Cover'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              style={{ display: 'none' }}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = () => {
                                  updateRowCover(row.id, String(reader.result || ''));
                                };
                                reader.readAsDataURL(file);
                              }}
                            />
                          </label>
                        )}
                        {!readOnly && (
                          <button
                            type="button"
                            className="potion-db-gcard-del"
                            title="Delete record"
                            onClick={() =>
                              commitDb({
                                ...db,
                                rows: db.rows.filter((r) => r.id !== row.id),
                              })
                            }
                          >
                            <TrashIcon size={11} />
                          </button>
                        )}
                      </div>

                      <div className="potion-db-gcard-body">
                        {titleCol && (
                          <input
                            type="text"
                            className="potion-db-gcard-title"
                            value={titleVal}
                            placeholder="Untitled"
                            readOnly={readOnly}
                            onChange={(e) => updateCell(row.id, titleCol.id, e.target.value)}
                          />
                        )}

                        <div className="potion-db-gcard-props">
                          {restCols.map((col) => {
                            const rawVal = row.cells[col.id];
                            if (col.type === 'checkbox') {
                              return (
                                <label key={col.id} className="potion-db-gcard-prop is-check">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(rawVal)}
                                    disabled={readOnly}
                                    onChange={(e) => updateCell(row.id, col.id, e.target.checked)}
                                  />
                                  <span>{col.name}</span>
                                </label>
                              );
                            }
                            if (col.type === 'select') {
                              const str = String(rawVal ?? '').trim();
                              if (!str) return null;
                              return (
                                <span
                                  key={col.id}
                                  className={`potion-db-select-pill ${pillTone(str)}`}
                                >
                                  {str}
                                </span>
                              );
                            }
                            const str = String(rawVal ?? '').trim();
                            if (!str) return null;
                            return (
                              <div key={col.id} className="potion-db-gcard-prop">
                                <span className="potion-db-gcard-prop-k">{col.name}</span>
                                <span className="potion-db-gcard-prop-v">{str}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {!readOnly && (
                  <button
                    type="button"
                    className="potion-db-gcard-add"
                    onClick={addRecord}
                  >
                    <PlusIcon size={16} />
                    <span>New card</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
      /* Edge-to-Edge Full-Canvas Spreadsheet Grid */
      <div className={`potion-db-grid-scroll row-${db.rowHeight || 'medium'}${db.striped ? ' is-striped' : ''}`}>
        <table className="potion-db-table">
          <thead>
            <tr>
              <th className="potion-db-index-col">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAllRows}
                  aria-label="Select all records"
                />
              </th>
              {visibleColumns.map((col) => {
                const ft = FIELD_TYPES.find((f) => f.id === col.type) || FIELD_TYPES[0];
                return (
                  <th key={col.id} className="potion-db-col-header">
                    <div className="potion-db-col-header-inner">
                      <button
                        type="button"
                        className="potion-db-type-badge"
                        title={`Field type: ${ft.label} (click to cycle)`}
                        disabled={readOnly}
                        onClick={() => {
                          const nextType =
                            FIELD_TYPES[
                              (FIELD_TYPES.findIndex((f) => f.id === col.type) + 1) %
                                FIELD_TYPES.length
                            ].id;
                          updateColumn(col.id, { type: nextType });
                        }}
                      >
                        {ft.badge}
                      </button>
                      <input
                        type="text"
                        className="potion-db-col-name-input"
                        value={col.name}
                        readOnly={readOnly}
                        onChange={(e) => updateColumn(col.id, { name: e.target.value })}
                      />
                    </div>
                  </th>
                );
              })}
              {!readOnly && (
                <th className="potion-db-add-col-th">
                  <button
                    type="button"
                    className="potion-db-add-col-btn"
                    title="Add field"
                    onClick={addColumn}
                  >
                    <PlusIcon size={14} />
                  </button>
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {groupedRows.map((group) => (
              <React.Fragment key={group.key || 'all'}>
                {group.key && (
                  <tr className="potion-db-group-row">
                    <td colSpan={visibleColumns.length + (readOnly ? 1 : 2)}>
                      <span className="potion-tag-pill tone-1">{group.key}</span>
                      <span style={{ marginLeft: 8, fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {group.rows.length}
                      </span>
                    </td>
                  </tr>
                )}

                {group.rows.map((row, rIdx) => {
                  const isSel = selectedRows.has(row.id);
                  return (
                    <tr key={row.id} className={isSel ? 'is-selected' : ''}>
                      <td className="potion-db-index-col">
                        <span className="potion-db-row-num">{rIdx + 1}</span>
                        <input
                          type="checkbox"
                          className="potion-db-row-check"
                          checked={isSel}
                          onChange={() => toggleRowSelect(row.id)}
                          aria-label={`Select row ${rIdx + 1}`}
                        />
                      </td>

                      {visibleColumns.map((col) => {
                        const rawVal = row.cells[col.id];
                        const cellKey = `${row.id}::${col.id}`;

                        return (
                          <td key={col.id} className="potion-db-cell">
                            {col.type === 'checkbox' ? (
                              <div className="potion-db-checkbox-wrap">
                                <input
                                  type="checkbox"
                                  checked={Boolean(rawVal)}
                                  disabled={readOnly}
                                  onChange={(e) => updateCell(row.id, col.id, e.target.checked)}
                                />
                              </div>
                            ) : col.type === 'select' ? (
                              editingSelectCell === cellKey && !readOnly ? (
                                <input
                                  type="text"
                                  autoFocus
                                  className="potion-db-cell-input"
                                  value={String(rawVal ?? '')}
                                  placeholder="Type tag..."
                                  onChange={(e) => updateCell(row.id, col.id, e.target.value)}
                                  onBlur={() => setEditingSelectCell(null)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === 'Escape') {
                                      setEditingSelectCell(null);
                                    }
                                  }}
                                />
                              ) : (
                                <div
                                  className="potion-db-select-cell"
                                  onClick={() => !readOnly && setEditingSelectCell(cellKey)}
                                >
                                  {String(rawVal ?? '').trim() ? (
                                    <span
                                      className={`potion-tag-pill ${pillTone(String(rawVal))}`}
                                    >
                                      {String(rawVal)}
                                    </span>
                                  ) : (
                                    <span className="potion-db-cell-placeholder" />
                                  )}
                                </div>
                              )
                            ) : (
                              <input
                                type={
                                  col.type === 'number'
                                    ? 'number'
                                    : col.type === 'date'
                                    ? 'date'
                                    : 'text'
                                }
                                className="potion-db-cell-input"
                                value={String(rawVal ?? '')}
                                readOnly={readOnly}
                                onChange={(e) => updateCell(row.id, col.id, e.target.value)}
                              />
                            )}
                          </td>
                        );
                      })}

                      {!readOnly && <td className="potion-db-filler-cell" />}
                    </tr>
                  );
                })}
              </React.Fragment>
            ))}

            {!readOnly && (
              <tr className="potion-db-add-row-tr" onClick={addRecord}>
                <td className="potion-db-index-col">
                  <PlusIcon size={13} />
                </td>
                <td colSpan={visibleColumns.length + 1} className="potion-db-add-row-label">
                  Add record
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}
    </main>
  );
};

export default DatabaseCanvas;
