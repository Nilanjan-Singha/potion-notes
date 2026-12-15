import React, { useMemo, useState } from 'react';
import type { KanbanCard, KanbanColumn, KanbanSceneData, NoteTab } from '../types';
import { createDefaultKanban } from '../utils/noteCodec';
import {
  CloseIcon,
  KanbanIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  TrashIcon,
} from './Icons';

interface KanbanCanvasProps {
  tab: NoteTab;
  isStarred: boolean;
  onChangeKanban: (next: KanbanSceneData) => void;
  onRenameKanban: (newTitle: string) => Promise<void>;
  onTogglePin: () => void;
  onToggleStar: () => void;
}

const COL_COLORS = [
  '#64748b',
  '#3b82f6',
  '#f59e0b',
  '#10b981',
  '#8b5cf6',
  '#f43f5e',
  '#06b6d4',
];

const WORKFLOW_PRESETS: { id: string; label: string; columns: Omit<KanbanColumn, 'id'>[] }[] = [
  {
    id: 'project',
    label: 'Project',
    columns: [
      { title: 'Backlog', color: '#64748b' },
      { title: 'In Progress', color: '#3b82f6' },
      { title: 'Review', color: '#f59e0b' },
      { title: 'Done', color: '#10b981' },
    ],
  },
  {
    id: 'syllabus',
    label: 'Syllabus',
    columns: [
      { title: 'To Study', color: '#64748b' },
      { title: 'Reading', color: '#3b82f6' },
      { title: 'Practicing', color: '#8b5cf6' },
      { title: 'Mastered', color: '#10b981' },
    ],
  },
  {
    id: 'research',
    label: 'Research',
    columns: [
      { title: 'Ideas', color: '#8b5cf6' },
      { title: 'Literature', color: '#06b6d4' },
      { title: 'Experiments', color: '#f59e0b' },
      { title: 'Written', color: '#10b981' },
    ],
  },
];

const KanbanCanvas: React.FC<KanbanCanvasProps> = ({
  tab,
  isStarred,
  onChangeKanban,
  onRenameKanban,
  onTogglePin,
  onToggleStar,
}) => {
  const board: KanbanSceneData = tab.kanbanData || createDefaultKanban();
  const [titleDraft, setTitleDraft] = useState(tab.name);
  const [query, setQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');

  // Inline quick-add card per column
  const [addingInCol, setAddingInCol] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');

  // Inline column rename & new column
  const [renamingColId, setRenamingColId] = useState<string | null>(null);
  const [colDraft, setColDraft] = useState('');
  const [addingCol, setAddingCol] = useState(false);
  const [newColName, setNewColName] = useState('');

  // Drag & drop
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [dropColId, setDropColId] = useState<string | null>(null);

  // Card detail modal
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [checkDraft, setCheckDraft] = useState('');

  const editingCard = useMemo(
    () => board.cards.find((c) => c.id === editingCardId) || null,
    [board.cards, editingCardId]
  );

  const visibleCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return board.cards.filter((c) => {
      if (priorityFilter !== 'all' && (c.priority || 'medium') !== priorityFilter) return false;
      if (q) {
        const hay = `${c.title} ${c.description || ''} ${(c.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [board.cards, query, priorityFilter]);

  const commitBoardTitle = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== tab.name) void onRenameKanban(clean);
    else setTitleDraft(tab.name);
  };

  const applyPreset = (presetId: string) => {
    const preset = WORKFLOW_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const nextCols: KanbanColumn[] = preset.columns.map((c, idx) => ({
      id: board.columns[idx]?.id || `col-${Date.now()}-${idx}`,
      title: c.title,
      color: c.color,
    }));
    const validIds = new Set(nextCols.map((c) => c.id));
    const fallbackColId = nextCols[0].id;
    const nextCards = board.cards.map((card) =>
      validIds.has(card.columnId) ? card : { ...card, columnId: fallbackColId }
    );
    onChangeKanban({ columns: nextCols, cards: nextCards });
  };

  const addColumn = () => {
    const name = newColName.trim();
    setAddingCol(false);
    setNewColName('');
    if (!name) return;
    const color = COL_COLORS[board.columns.length % COL_COLORS.length];
    onChangeKanban({
      ...board,
      columns: [...board.columns, { id: `col-${Date.now()}`, title: name, color }],
    });
  };

  const renameColumn = (colId: string) => {
    const clean = colDraft.trim();
    setRenamingColId(null);
    if (!clean) return;
    onChangeKanban({
      ...board,
      columns: board.columns.map((c) => (c.id === colId ? { ...c, title: clean } : c)),
    });
  };

  const cycleColumnColor = (colId: string) => {
    onChangeKanban({
      ...board,
      columns: board.columns.map((c) => {
        if (c.id !== colId) return c;
        const idx = COL_COLORS.indexOf(c.color);
        return { ...c, color: COL_COLORS[(idx + 1) % COL_COLORS.length] };
      }),
    });
  };

  const deleteColumn = (colId: string) => {
    if (board.columns.length <= 1) return;
    const remaining = board.columns.filter((c) => c.id !== colId);
    const fallback = remaining[0].id;
    onChangeKanban({
      columns: remaining,
      cards: board.cards.map((card) =>
        card.columnId === colId ? { ...card, columnId: fallback } : card
      ),
    });
  };

  const createQuickCard = (colId: string) => {
    const clean = quickTitle.trim();
    if (!clean) {
      setAddingInCol(null);
      return;
    }
    const nextCard: KanbanCard = {
      id: `kc-${Date.now()}`,
      columnId: colId,
      title: clean,
      priority: 'medium',
      tags: [],
      checklist: [],
      createdAt: Date.now(),
    };
    onChangeKanban({ ...board, cards: [...board.cards, nextCard] });
    setQuickTitle('');
    setAddingInCol(null);
  };

  const updateCard = (cardId: string, patch: Partial<KanbanCard>) => {
    onChangeKanban({
      ...board,
      cards: board.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
    });
  };

  const deleteCard = (cardId: string) => {
    onChangeKanban({
      ...board,
      cards: board.cards.filter((c) => c.id !== cardId),
    });
    if (editingCardId === cardId) setEditingCardId(null);
  };

  const moveCardToColumn = (cardId: string, targetColId: string) => {
    updateCard(cardId, { columnId: targetColId });
  };

  return (
    <main className="potion-workspace potion-kb-workspace">
      {/* Top Board Bar */}
      <div className="potion-note-bar potion-kb-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
          <KanbanIcon size={15} />
          <input
            type="text"
            className="potion-wb-title-input"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitBoardTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            aria-label="Kanban board title"
          />
        </div>

        <div className="potion-kb-controls">
          <div className="potion-home-search" style={{ width: 160, height: 28 }}>
            <SearchIcon size={12} />
            <input
              type="text"
              placeholder="Filter cards…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            className="potion-home-select"
            style={{ height: 28, fontSize: 11.5 }}
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as 'all' | 'high' | 'medium' | 'low')
            }
            aria-label="Filter by priority"
          >
            <option value="all">All Priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            className="potion-home-select"
            style={{ height: 28, fontSize: 11.5 }}
            value=""
            onChange={(e) => {
              if (e.target.value) applyPreset(e.target.value);
            }}
            aria-label="Apply workflow preset"
          >
            <option value="">Presets…</option>
            {WORKFLOW_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} Columns
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`potion-icon-btn${isStarred ? ' is-starred' : ''}`}
            title={isStarred ? 'Remove from Favourites' : 'Add to Favourites'}
            onClick={onToggleStar}
          >
            <StarIcon size={14} filled={isStarred} />
          </button>

          <button
            type="button"
            className={`potion-icon-btn${tab.pinned ? ' is-active' : ''}`}
            title={tab.pinned ? 'Unpin Tab' : 'Pin Tab'}
            onClick={onTogglePin}
          >
            <PinIcon size={13} />
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Board */}
      <div className="potion-kb-board-scroll">
        <div className="potion-kb-board">
          {board.columns.map((col) => {
            const colCards = visibleCards.filter((c) => c.columnId === col.id);
            return (
              <section
                key={col.id}
                className={`potion-kb-col${dropColId === col.id ? ' is-drop-target' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggingCardId) setDropColId(col.id);
                }}
                onDragLeave={() => {
                  if (dropColId === col.id) setDropColId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const cid = e.dataTransfer.getData('text/potion-kb-card') || draggingCardId;
                  setDraggingCardId(null);
                  setDropColId(null);
                  if (cid) moveCardToColumn(cid, col.id);
                }}
              >
                <div className="potion-kb-col-head">
                  <button
                    type="button"
                    className="potion-kb-col-dot"
                    style={{ background: col.color }}
                    title="Click to change column color"
                    onClick={() => cycleColumnColor(col.id)}
                  />
                  {renamingColId === col.id ? (
                    <input
                      type="text"
                      autoFocus
                      className="potion-kb-col-rename"
                      value={colDraft}
                      onChange={(e) => setColDraft(e.target.value)}
                      onBlur={() => renameColumn(col.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') renameColumn(col.id);
                        if (e.key === 'Escape') setRenamingColId(null);
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className="potion-kb-col-title"
                      title="Click to rename column"
                      onClick={() => {
                        setRenamingColId(col.id);
                        setColDraft(col.title);
                      }}
                    >
                      {col.title}
                    </button>
                  )}
                  <span className="potion-kb-col-count">{colCards.length}</span>
                  {board.columns.length > 1 && (
                    <button
                      type="button"
                      className="potion-kb-col-del"
                      title="Delete column"
                      onClick={() => deleteColumn(col.id)}
                    >
                      <CloseIcon size={11} />
                    </button>
                  )}
                </div>

                <div className="potion-kb-cards">
                  {colCards.map((card) => {
                    const totalCheck = card.checklist?.length || 0;
                    const doneCheck = card.checklist?.filter((i) => i.done).length || 0;
                    const pct = totalCheck ? Math.round((doneCheck / totalCheck) * 100) : 0;
                    return (
                      <div
                        key={card.id}
                        className="potion-kb-card"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/potion-kb-card', card.id);
                          e.dataTransfer.effectAllowed = 'move';
                          setDraggingCardId(card.id);
                        }}
                        onDragEnd={() => {
                          setDraggingCardId(null);
                          setDropColId(null);
                        }}
                        onClick={() => {
                          setEditingCardId(card.id);
                          setCheckDraft('');
                        }}
                      >
                        <div className="potion-kb-card-top">
                          <span className={`potion-kb-prio p-${card.priority || 'medium'}`}>
                            {card.priority || 'medium'}
                          </span>
                          {card.dueDate && (
                            <span className="potion-kb-due">{card.dueDate}</span>
                          )}
                        </div>

                        <div className="potion-kb-card-title">{card.title}</div>

                        {card.description && (
                          <div className="potion-kb-card-desc">{card.description}</div>
                        )}

                        {card.tags && card.tags.length > 0 && (
                          <div className="potion-kb-card-tags">
                            {card.tags.map((tg) => (
                              <span key={tg} className="potion-kb-tag">
                                #{tg}
                              </span>
                            ))}
                          </div>
                        )}

                        {totalCheck > 0 && (
                          <div className="potion-kb-check-row">
                            <div className="potion-kb-check-bar">
                              <div
                                className="potion-kb-check-fill"
                                style={{ width: `${pct}%`, background: col.color }}
                              />
                            </div>
                            <span>
                              {doneCheck}/{totalCheck}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {addingInCol === col.id ? (
                    <form
                      className="potion-kb-quick-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        createQuickCard(col.id);
                      }}
                    >
                      <input
                        type="text"
                        autoFocus
                        className="potion-modal-input"
                        style={{ height: 34, fontSize: 12.5 }}
                        placeholder="Card title…"
                        value={quickTitle}
                        onChange={(e) => setQuickTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setAddingInCol(null);
                            setQuickTitle('');
                          }
                        }}
                      />
                      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        <button
                          type="submit"
                          className="potion-btn-primary"
                          style={{ height: 28, fontSize: 12, padding: '0 10px' }}
                        >
                          Add
                        </button>
                        <button
                          type="button"
                          className="potion-btn-secondary"
                          style={{ height: 28, fontSize: 12, padding: '0 10px' }}
                          onClick={() => {
                            setAddingInCol(null);
                            setQuickTitle('');
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="potion-kb-add-card-btn"
                      onClick={() => {
                        setAddingInCol(col.id);
                        setQuickTitle('');
                      }}
                    >
                      <PlusIcon size={13} /> Add card
                    </button>
                  )}
                </div>
              </section>
            );
          })}

          {/* Add Custom Column */}
          <div className="potion-kb-add-col-wrap">
            {addingCol ? (
              <form
                className="potion-kb-col"
                onSubmit={(e) => {
                  e.preventDefault();
                  addColumn();
                }}
              >
                <input
                  type="text"
                  autoFocus
                  className="potion-modal-input"
                  style={{ height: 34, fontSize: 12.5 }}
                  placeholder="Column name…"
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setAddingCol(false);
                      setNewColName('');
                    }
                  }}
                />
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <button
                    type="submit"
                    className="potion-btn-primary"
                    style={{ height: 28, fontSize: 12, padding: '0 10px' }}
                  >
                    Add Column
                  </button>
                  <button
                    type="button"
                    className="potion-btn-secondary"
                    style={{ height: 28, fontSize: 12, padding: '0 10px' }}
                    onClick={() => {
                      setAddingCol(false);
                      setNewColName('');
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                className="potion-kb-add-col-btn"
                onClick={() => setAddingCol(true)}
              >
                <PlusIcon size={14} /> Add Column
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Card Detail & Checklist Modal */}
      {editingCard && (
        <div className="potion-modal-backdrop" onClick={() => setEditingCardId(null)}>
          <div
            className="potion-modal"
            style={{ maxWidth: 540 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="potion-modal-header">
              <span style={{ fontSize: 14.5, fontWeight: 700 }}>Edit Card</span>
              <button
                type="button"
                className="potion-icon-btn"
                onClick={() => setEditingCardId(null)}
              >
                <CloseIcon size={14} />
              </button>
            </div>

            <div
              className="potion-modal-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '68vh', overflowY: 'auto' }}
            >
              <div className="potion-field">
                <label className="potion-field-label">Title</label>
                <input
                  type="text"
                  className="potion-modal-input"
                  value={editingCard.title}
                  onChange={(e) => updateCard(editingCard.id, { title: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div className="potion-field">
                  <label className="potion-field-label">Column</label>
                  <select
                    className="potion-modal-select"
                    value={editingCard.columnId}
                    onChange={(e) => updateCard(editingCard.id, { columnId: e.target.value })}
                  >
                    {board.columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="potion-field">
                  <label className="potion-field-label">Priority</label>
                  <select
                    className="potion-modal-select"
                    value={editingCard.priority || 'medium'}
                    onChange={(e) =>
                      updateCard(editingCard.id, {
                        priority: e.target.value as 'low' | 'medium' | 'high',
                      })
                    }
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>

                <div className="potion-field">
                  <label className="potion-field-label">Due Date</label>
                  <input
                    type="date"
                    className="potion-modal-input"
                    value={editingCard.dueDate || ''}
                    onChange={(e) =>
                      updateCard(editingCard.id, { dueDate: e.target.value || undefined })
                    }
                  />
                </div>
              </div>

              <div className="potion-field">
                <label className="potion-field-label">Tags (comma separated)</label>
                <input
                  type="text"
                  className="potion-modal-input"
                  placeholder="chapter-1, research, exam…"
                  value={(editingCard.tags || []).join(', ')}
                  onChange={(e) =>
                    updateCard(editingCard.id, {
                      tags: e.target.value
                        .split(',')
                        .map((s) => s.trim().replace(/^#/, ''))
                        .filter(Boolean),
                    })
                  }
                />
              </div>

              <div className="potion-field">
                <label className="potion-field-label">Notes / Details</label>
                <textarea
                  className="potion-reader-note-input"
                  rows={3}
                  placeholder="Add syllabus topics, links, research notes…"
                  value={editingCard.description || ''}
                  onChange={(e) => updateCard(editingCard.id, { description: e.target.value })}
                />
              </div>

              {/* Sub-Checklist */}
              <div className="potion-field">
                <label className="potion-field-label">Checklist</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(editingCard.checklist || []).map((item) => (
                    <div
                      key={item.id}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}
                    >
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() =>
                          updateCard(editingCard.id, {
                            checklist: (editingCard.checklist || []).map((it) =>
                              it.id === item.id ? { ...it, done: !it.done } : it
                            ),
                          })
                        }
                      />
                      <span
                        style={{
                          flex: 1,
                          textDecoration: item.done ? 'line-through' : 'none',
                          color: item.done ? 'var(--text-muted)' : 'var(--text-primary)',
                        }}
                      >
                        {item.text}
                      </span>
                      <button
                        type="button"
                        className="potion-icon-btn"
                        style={{ width: 22, height: 22 }}
                        onClick={() =>
                          updateCard(editingCard.id, {
                            checklist: (editingCard.checklist || []).filter((it) => it.id !== item.id),
                          })
                        }
                      >
                        <CloseIcon size={10} />
                      </button>
                    </div>
                  ))}
                  <form
                    style={{ display: 'flex', gap: 6, marginTop: 2 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const t = checkDraft.trim();
                      if (!t) return;
                      updateCard(editingCard.id, {
                        checklist: [
                          ...(editingCard.checklist || []),
                          { id: `chk-${Date.now()}`, text: t, done: false },
                        ],
                      });
                      setCheckDraft('');
                    }}
                  >
                    <input
                      type="text"
                      className="potion-modal-input"
                      style={{ height: 32, fontSize: 12.5, flex: 1 }}
                      placeholder="+ Add checklist item…"
                      value={checkDraft}
                      onChange={(e) => setCheckDraft(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="potion-btn-secondary"
                      style={{ height: 32, fontSize: 12 }}
                    >
                      Add
                    </button>
                  </form>
                </div>
              </div>
            </div>

            <div className="potion-modal-footer">
              <button
                type="button"
                className="potion-btn-secondary"
                style={{ color: 'var(--danger)' }}
                onClick={() => deleteCard(editingCard.id)}
              >
                <TrashIcon size={13} /> Delete Card
              </button>
              <button
                type="button"
                className="potion-btn-primary"
                onClick={() => setEditingCardId(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default KanbanCanvas;
