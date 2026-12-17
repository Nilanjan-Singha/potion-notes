import React, { useMemo, useState } from 'react';
import type { PotionSpace } from '../types';
import { BellIcon, CloseIcon, PlusIcon } from './Icons';

export type ReminderColor = 'rose' | 'amber' | 'blue' | 'emerald' | 'violet';

export interface PotionReminder {
  id: string;
  spaceId: string;
  title: string;
  dueDate: string; // YYYY-MM-DD or ''
  dueTime: string; // HH:MM or ''
  color: ReminderColor;
  done: boolean;
  createdAt: number;
}

interface RemindersViewProps {
  space: PotionSpace;
  reminders: PotionReminder[];
  onChangeReminders: (next: PotionReminder[]) => void;
}

const COLORS: { id: ReminderColor; label: string; hex: string }[] = [
  { id: 'rose', label: 'Urgent', hex: '#fb7185' },
  { id: 'amber', label: 'Work', hex: '#fbbf24' },
  { id: 'blue', label: 'Personal', hex: '#60a5fa' },
  { id: 'emerald', label: 'Health', hex: '#34d399' },
  { id: 'violet', label: 'Idea', hex: '#a78bfa' },
];

type FilterTab = 'all' | 'today' | 'upcoming' | 'completed';

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatDue(date: string, time: string, todayIso: string): { label: string; overdue: boolean } | null {
  if (!date && !time) return null;
  let dayPart = '';
  let overdue = false;
  if (date) {
    if (date === todayIso) {
      dayPart = 'Today';
    } else {
      const parsed = new Date(`${date}T00:00:00`);
      dayPart = parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      if (date < todayIso) overdue = true;
    }
  }
  const label = [dayPart, time].filter(Boolean).join(' · ');
  return { label, overdue };
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  space,
  reminders,
  onChangeReminders,
}) => {
  const todayIso = getTodayIso();
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(todayIso);
  const [dueTime, setDueTime] = useState('');
  const [color, setColor] = useState<ReminderColor>('blue');
  const [filter, setFilter] = useState<FilterTab>('all');
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editDueTime, setEditDueTime] = useState('');
  const [editColor, setEditColor] = useState<ReminderColor>('blue');

  const spaceReminders = useMemo(
    () => reminders.filter((r) => r.spaceId === space.id),
    [reminders, space.id]
  );

  const visible = useMemo(() => {
    const list = spaceReminders.filter((r) => {
      if (filter === 'completed') return r.done;
      if (r.done) return false;
      if (filter === 'today') return r.dueDate === todayIso;
      if (filter === 'upcoming') return Boolean(r.dueDate && r.dueDate > todayIso);
      return true;
    });

    return [...list].sort((a, b) => {
      const aKey = `${a.dueDate || '9999-99-99'} ${a.dueTime || '99:99'}`;
      const bKey = `${b.dueDate || '9999-99-99'} ${b.dueTime || '99:99'}`;
      if (aKey !== bKey) return aKey.localeCompare(bKey);
      return b.createdAt - a.createdAt;
    });
  }, [spaceReminders, filter, todayIso]);

  const completedCount = useMemo(
    () => spaceReminders.filter((r) => r.done).length,
    [spaceReminders]
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const item: PotionReminder = {
      id: `rem-${Date.now()}`,
      spaceId: space.id,
      title: clean,
      dueDate,
      dueTime,
      color,
      done: false,
      createdAt: Date.now(),
    };
    onChangeReminders([item, ...reminders]);
    setTitle('');
    setDueTime('');
    setComposerOpen(false);
  };

  const toggleDone = (id: string) => {
    onChangeReminders(
      reminders.map((r) => (r.id === id ? { ...r, done: !r.done } : r))
    );
  };

  const deleteReminder = (id: string) => {
    if (editingId === id) setEditingId(null);
    onChangeReminders(reminders.filter((r) => r.id !== id));
  };

  const startEdit = (rem: PotionReminder) => {
    setComposerOpen(false);
    setEditingId(rem.id);
    setEditTitle(rem.title);
    setEditDueDate(rem.dueDate);
    setEditDueTime(rem.dueTime);
    setEditColor(rem.color);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    const clean = editTitle.trim();
    if (!clean) return;
    onChangeReminders(
      reminders.map((r) =>
        r.id === editingId
          ? {
              ...r,
              title: clean,
              dueDate: editDueDate,
              dueTime: editDueTime,
              color: editColor,
            }
          : r
      )
    );
    setEditingId(null);
  };

  const clearCompleted = () => {
    onChangeReminders(reminders.filter((r) => !(r.spaceId === space.id && r.done)));
  };

  return (
    <main className="potion-workspace">
      <div className="potion-reminders-scroll">
        <div className="potion-reminders-inner">
          {/* Header + Filter Pills */}
          <div className="potion-reminders-header">
            <h1 className="potion-home-title">Reminders</h1>
            <div className="potion-reminders-filters">
              {(
                [
                  ['all', 'All'],
                  ['today', 'Today'],
                  ['upcoming', 'Upcoming'],
                  ['completed', `Completed${completedCount ? ` (${completedCount})` : ''}`],
                ] as [FilterTab, string][]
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
          </div>

          {/* Reminder List */}
          <div className="potion-rem-list">
            {visible.map((rem) => {
              if (editingId === rem.id) {
                return (
                  <form key={rem.id} className="potion-rem-composer is-editing" onSubmit={handleSaveEdit}>
                    <input
                      type="text"
                      autoFocus
                      className="potion-rem-input"
                      placeholder="Reminder title…"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') cancelEdit();
                      }}
                    />

                    <div className="potion-rem-composer-bottom">
                      <div className="potion-rem-controls-left">
                        <input
                          type="date"
                          className="potion-rem-chip-input"
                          value={editDueDate}
                          aria-label="Edit due date"
                          onChange={(e) => setEditDueDate(e.target.value)}
                        />
                        <input
                          type="time"
                          className="potion-rem-chip-input"
                          value={editDueTime}
                          aria-label="Edit due time"
                          onChange={(e) => setEditDueTime(e.target.value)}
                        />
                        <div className="potion-rem-colors" role="radiogroup" aria-label="Reminder color">
                          {COLORS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              className={`potion-rem-dot${editColor === c.id ? ' is-selected' : ''}`}
                              style={{ background: c.hex }}
                              title={c.label}
                              onClick={() => setEditColor(c.id)}
                            />
                          ))}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="potion-btn-secondary"
                          style={{ height: 32, padding: '0 12px', fontSize: 12 }}
                          onClick={cancelEdit}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="potion-btn-primary"
                          style={{ height: 32, padding: '0 14px', fontSize: 12 }}
                          disabled={!editTitle.trim()}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </form>
                );
              }

              const due = formatDue(rem.dueDate, rem.dueTime, todayIso);
              return (
                <div
                  key={rem.id}
                  className={`potion-rem-item color-${rem.color}${rem.done ? ' is-done' : ''}`}
                >
                  <button
                    type="button"
                    className={`potion-rem-check${rem.done ? ' is-checked' : ''}`}
                    aria-label={rem.done ? 'Mark incomplete' : 'Mark complete'}
                    onClick={() => toggleDone(rem.id)}
                  >
                    {rem.done && '✓'}
                  </button>

                  <div
                    className="potion-rem-body is-editable"
                    title="Click to edit reminder"
                    onClick={() => startEdit(rem)}
                  >
                    <div className="potion-rem-title">{rem.title}</div>
                    {due && (
                      <div className={`potion-rem-due${due.overdue && !rem.done ? ' is-overdue' : ''}`}>
                        {due.label}
                      </div>
                    )}
                  </div>

                  <div className="potion-rem-actions">
                    <button
                      type="button"
                      className="potion-rem-edit"
                      title="Edit reminder"
                      aria-label="Edit reminder"
                      onClick={() => startEdit(rem)}
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="potion-rem-del"
                      title="Delete reminder"
                      aria-label="Delete reminder"
                      onClick={() => deleteReminder(rem.id)}
                    >
                      <CloseIcon size={12} />
                    </button>
                  </div>
                </div>
              );
            })}

            {visible.length === 0 && !composerOpen && (
              <div className="potion-rem-empty">
                <BellIcon size={22} />
                <span>
                  {filter === 'completed'
                    ? 'No completed reminders yet.'
                    : 'All clear — click + to add a reminder.'}
                </span>
              </div>
            )}

            {/* Collapsible Composer OR Dotted + Card below all reminders */}
            {filter !== 'completed' &&
              (composerOpen ? (
                <form className="potion-rem-composer" onSubmit={handleAdd}>
                  <input
                    type="text"
                    autoFocus
                    className="potion-rem-input"
                    placeholder="Add a reminder and press Enter…"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setComposerOpen(false);
                    }}
                  />

                  <div className="potion-rem-composer-bottom">
                    <div className="potion-rem-controls-left">
                      <input
                        type="date"
                        className="potion-rem-chip-input"
                        value={dueDate}
                        aria-label="Due date"
                        onChange={(e) => setDueDate(e.target.value)}
                      />
                      <input
                        type="time"
                        className="potion-rem-chip-input"
                        value={dueTime}
                        aria-label="Due time"
                        onChange={(e) => setDueTime(e.target.value)}
                      />
                      <div className="potion-rem-colors" role="radiogroup" aria-label="Reminder color">
                        {COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            className={`potion-rem-dot${color === c.id ? ' is-selected' : ''}`}
                            style={{ background: c.hex }}
                            title={c.label}
                            onClick={() => setColor(c.id)}
                          />
                        ))}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="potion-btn-secondary"
                        style={{ height: 32, padding: '0 12px', fontSize: 12 }}
                        onClick={() => setComposerOpen(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="potion-btn-primary"
                        style={{ height: 32, padding: '0 14px', fontSize: 12.5 }}
                        disabled={!title.trim()}
                      >
                        <PlusIcon size={13} /> Add
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  className="potion-rem-dotted-add"
                  onClick={() => setComposerOpen(true)}
                >
                  <PlusIcon size={15} />
                  <span>Add reminder</span>
                </button>
              ))}

            {filter === 'completed' && completedCount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                <button
                  type="button"
                  className="potion-btn-secondary"
                  style={{ height: 30, fontSize: 12 }}
                  onClick={clearCompleted}
                >
                  Clear completed
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
};
