import React, { useMemo, useState } from 'react';
import type { PotionSpace } from '../types';
import { CalendarIcon, CloseIcon, PlusIcon, TrashIcon } from './Icons';

export type TaskColumnId = 'todo' | 'in-progress' | 'in-review' | 'done';
export type TaskCardTint = 'blue' | 'violet' | 'amber' | 'emerald' | 'rose' | 'cyan';

export interface TaskSubItem {
  id: string;
  text: string;
  done: boolean;
}

export interface PotionTask {
  id: string;
  spaceId: string;
  column: TaskColumnId;
  title: string;
  note?: string;
  dueDate?: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm (24h)
  category?: string; // e.g. "Organic Chemistry", "Personal"
  tags: string[];
  tint: TaskCardTint;
  progress: number; // 0..100
  subtasks: TaskSubItem[];
  createdAt: number;
}

interface TasksViewProps {
  space: PotionSpace;
  tasks: PotionTask[];
  onChangeTasks: (next: PotionTask[]) => void;
}

type TaskScope = 'day' | 'week' | 'tasks';
type BucketId = 'overdue' | 'today' | 'tomorrow' | 'next7' | 'later' | 'nodate';

const TINTS: { id: TaskCardTint; color: string; label: string }[] = [
  { id: 'blue', color: '#3b82f6', label: 'Blue' },
  { id: 'emerald', color: '#10b981', label: 'Green' },
  { id: 'amber', color: '#f59e0b', label: 'Amber' },
  { id: 'violet', color: '#8b5cf6', label: 'Purple' },
  { id: 'rose', color: '#f43f5e', label: 'Rose' },
  { id: 'cyan', color: '#06b6d4', label: 'Cyan' },
];

const TINT_HEX: Record<TaskCardTint, string> = {
  blue: '#3b82f6',
  emerald: '#10b981',
  amber: '#f59e0b',
  violet: '#8b5cf6',
  rose: '#f43f5e',
  cyan: '#06b6d4',
};

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const FULL_WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function getDueTimestamp(task: PotionTask): number | null {
  if (!task.dueDate) return null;
  const d = parseIsoDate(task.dueDate);
  if (!d) return null;
  if (task.dueTime) {
    const tm = /^(\d{1,2}):(\d{2})$/.exec(task.dueTime);
    if (tm) {
      d.setHours(Number(tm[1]), Number(tm[2]), 0, 0);
      return d.getTime();
    }
  }
  d.setHours(23, 59, 0, 0);
  return d.getTime();
}

function formatTime12h(hhmm?: string): string {
  if (!hhmm) return '';
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm;
  let h = Number(m[1]);
  const min = m[2];
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${min} ${ampm}`;
}

function parseNaturalTaskInput(raw: string): {
  title: string;
  dueDate?: string;
  dueTime?: string;
  category?: string;
} {
  let text = raw.trim();
  if (!text) return { title: '' };

  let dueDate: string | undefined;
  let dueTime: string | undefined;
  let category: string | undefined;

  // Extract #Category or @Category
  const catMatch = /(?:^|\s)[#@]([A-Za-z0-9_-]{2,28})(?=\s|$)/.exec(text);
  if (catMatch) {
    category = catMatch[1].replace(/[-_]+/g, ' ');
    text = text.replace(catMatch[0], ' ').trim();
  }

  // Extract time like "5pm", "5:30 pm", "9am", "14:00"
  const timeMatch = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(text) || /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(text);
  if (timeMatch) {
    let h = Number(timeMatch[1]);
    const min = Number(timeMatch[2] || '0');
    const mer = timeMatch[3]?.toLowerCase();
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      dueTime = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      text = text.replace(timeMatch[0], ' ').trim();
    }
  }

  const now = new Date();
  const today0 = startOfDay(now);

  // Relative day keywords
  if (/\byesterday\b/i.test(text)) {
    const d = new Date(today0);
    d.setDate(d.getDate() - 1);
    dueDate = toLocalIso(d);
    text = text.replace(/\byesterday\b/i, ' ').trim();
  } else if (/\btoday\b/i.test(text)) {
    dueDate = toLocalIso(today0);
    text = text.replace(/\btoday\b/i, ' ').trim();
  } else if (/\b(?:tomorrow|tmrw|tmr)\b/i.test(text)) {
    const d = new Date(today0);
    d.setDate(d.getDate() + 1);
    dueDate = toLocalIso(d);
    text = text.replace(/\b(?:tomorrow|tmrw|tmr)\b/i, ' ').trim();
  } else if (/\bnext week\b/i.test(text)) {
    const d = new Date(today0);
    d.setDate(d.getDate() + 7);
    dueDate = toLocalIso(d);
    text = text.replace(/\bnext week\b/i, ' ').trim();
  } else {
    // Weekday name: "friday", "fri", "next monday"
    const wdRegex = /\b(?:next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|wed|thu|fri|sat)\b/i;
    const wdMatch = wdRegex.exec(text);
    if (wdMatch) {
      const token = wdMatch[1].toLowerCase();
      let targetIdx = FULL_WEEKDAYS.indexOf(token);
      if (targetIdx < 0) targetIdx = WEEKDAYS.indexOf(token);
      if (targetIdx >= 0) {
        const curIdx = today0.getDay();
        let diff = (targetIdx - curIdx + 7) % 7;
        if (diff === 0) diff = 7;
        const d = new Date(today0);
        d.setDate(d.getDate() + diff);
        dueDate = toLocalIso(d);
        text = text.replace(wdMatch[0], ' ').trim();
      }
    } else {
      // Explicit "17 Dec" or "Dec 17"
      const m1 = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.exec(text);
      const m2 = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/i.exec(text);
      if (m1) {
        const day = Number(m1[1]);
        const mon = MONTHS.indexOf(m1[2].toLowerCase().slice(0, 3));
        if (mon >= 0 && day >= 1 && day <= 31) {
          const d = new Date(today0.getFullYear(), mon, day);
          if (d < today0) d.setFullYear(d.getFullYear() + 1);
          dueDate = toLocalIso(d);
          text = text.replace(m1[0], ' ').trim();
        }
      } else if (m2) {
        const mon = MONTHS.indexOf(m2[1].toLowerCase().slice(0, 3));
        const day = Number(m2[2]);
        if (mon >= 0 && day >= 1 && day <= 31) {
          const d = new Date(today0.getFullYear(), mon, day);
          if (d < today0) d.setFullYear(d.getFullYear() + 1);
          dueDate = toLocalIso(d);
          text = text.replace(m2[0], ' ').trim();
        }
      }
    }
  }

  // If user typed a time without a date (e.g. "Submit report 5pm"), default to today
  if (dueTime && !dueDate) {
    dueDate = toLocalIso(today0);
  }

  // Clean dangling prepositions at end ("on", "at", "by")
  const cleanedTitle = text
    .replace(/\s+/g, ' ')
    .replace(/\s+(?:on|at|by)$/i, '')
    .trim();

  return {
    title: cleanedTitle || raw.trim(),
    dueDate,
    dueTime,
    category,
  };
}

function classifyBucket(task: PotionTask, now: Date): BucketId {
  if (!task.dueDate) return 'nodate';
  const dueDay = parseIsoDate(task.dueDate);
  if (!dueDay) return 'nodate';

  const today0 = startOfDay(now);
  const diffDays = Math.round((dueDay.getTime() - today0.getTime()) / 86_400_000);

  if (diffDays < 0) return 'overdue';
  if (diffDays === 0) {
    if (task.dueTime) {
      const ts = getDueTimestamp(task);
      if (ts !== null && ts < now.getTime()) return 'overdue';
    }
    return 'today';
  }
  if (diffDays === 1) return 'tomorrow';
  if (diffDays <= 7) return 'next7';
  return 'later';
}

function formatDueBadge(task: PotionTask, bucket: BucketId, now: Date): string {
  if (!task.dueDate) return '';
  const dueDay = parseIsoDate(task.dueDate);
  if (!dueDay) return '';

  const today0 = startOfDay(now);
  const diffDays = Math.round((dueDay.getTime() - today0.getTime()) / 86_400_000);
  const dueTs = getDueTimestamp(task);

  if (bucket === 'overdue') {
    if (diffDays === -1) return 'yesterday';
    if (diffDays === 0 && dueTs !== null) {
      const minsAgo = Math.max(1, Math.round((now.getTime() - dueTs) / 60_000));
      if (minsAgo < 60) return `${minsAgo}m ago`;
      return `${Math.round(minsAgo / 60)}h ago`;
    }
    return `${Math.abs(diffDays)}d ago`;
  }

  if (bucket === 'today') {
    if (task.dueTime && dueTs !== null) {
      const diffMins = Math.max(1, Math.round((dueTs - now.getTime()) / 60_000));
      const h = Math.floor(diffMins / 60);
      const m = diffMins % 60;
      if (h > 0 && m > 0) return `${h}h ${m}m`;
      if (h > 0) return `${h}h`;
      return `${m}m`;
    }
    return 'Today';
  }

  if (bucket === 'tomorrow') {
    if (dueTs !== null) {
      const diffHrs = Math.max(1, Math.round((dueTs - now.getTime()) / 3_600_000));
      const d = Math.floor(diffHrs / 24);
      const h = diffHrs % 24;
      if (d >= 1 && h > 0) return `${d}d ${h}h`;
      if (d >= 1) return `${d}d`;
      return `${h}h`;
    }
    return '1d';
  }

  if (bucket === 'next7') {
    const weekday = dueDay.toLocaleDateString('en-US', { weekday: 'short' });
    if (dueTs !== null) {
      const diffHrs = Math.max(1, Math.round((dueTs - now.getTime()) / 3_600_000));
      const d = Math.floor(diffHrs / 24);
      const h = diffHrs % 24;
      if (d >= 1 && h > 0) return `${weekday} · ${d}d ${h}h`;
      return `${weekday} · ${Math.max(1, d)}d`;
    }
    return `${weekday} · ${diffDays}d`;
  }

  // Later
  const wd = dueDay.toLocaleDateString('en-US', { weekday: 'short' });
  const dayNum = dueDay.getDate();
  const mon = dueDay.toLocaleDateString('en-US', { month: 'short' });
  return `${wd} ${dayNum} ${mon}`;
}

const SECTION_META: { id: BucketId; label: string; isOverdue?: boolean }[] = [
  { id: 'overdue', label: 'Overdue', isOverdue: true },
  { id: 'today', label: 'Today' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: 'next7', label: 'Next 7 days' },
  { id: 'later', label: 'Later' },
  { id: 'nodate', label: 'No date' },
];

export const TasksView: React.FC<TasksViewProps> = ({ space, tasks, onChangeTasks }) => {
  const [scope, setScope] = useState<TaskScope>('tasks');
  const [showCompleted, setShowCompleted] = useState(false);
  const [quickInput, setQuickInput] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftDueDate, setDraftDueDate] = useState('');
  const [draftDueTime, setDraftDueTime] = useState('');
  const [draftTags, setDraftTags] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [draftTint, setDraftTint] = useState<TaskCardTint>('blue');

  const now = new Date();

  const spaceTasks = useMemo(
    () => tasks.filter((t) => t.spaceId === space.id),
    [tasks, space.id]
  );

  const openTasks = useMemo(
    () => spaceTasks.filter((t) => t.column !== 'done'),
    [spaceTasks]
  );

  const completedTasks = useMemo(
    () => spaceTasks.filter((t) => t.column === 'done').sort((a, b) => b.createdAt - a.createdAt),
    [spaceTasks]
  );

  const grouped = useMemo(() => {
    const map: Record<BucketId, PotionTask[]> = {
      overdue: [],
      today: [],
      tomorrow: [],
      next7: [],
      later: [],
      nodate: [],
    };
    const currentNow = new Date();
    for (const t of openTasks) {
      const bucket = classifyBucket(t, currentNow);
      map[bucket].push(t);
    }
    for (const key of Object.keys(map) as BucketId[]) {
      map[key].sort((a, b) => {
        const ta = getDueTimestamp(a);
        const tb = getDueTimestamp(b);
        if (ta !== null && tb !== null && ta !== tb) return ta - tb;
        return a.createdAt - b.createdAt;
      });
    }
    return map;
  }, [openTasks]);

  const visibleSections = useMemo(() => {
    if (scope === 'day') return SECTION_META.filter((s) => s.id === 'overdue' || s.id === 'today');
    if (scope === 'week') {
      return SECTION_META.filter(
        (s) => s.id === 'overdue' || s.id === 'today' || s.id === 'tomorrow' || s.id === 'next7'
      );
    }
    return SECTION_META;
  }, [scope]);

  const livePreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    const parsed = parseNaturalTaskInput(quickInput);
    if (!parsed.dueDate && !parsed.dueTime && !parsed.category) return null;
    const parts: string[] = [];
    if (parsed.category) parts.push(parsed.category);
    if (parsed.dueDate) {
      const d = parseIsoDate(parsed.dueDate);
      if (d) {
        parts.push(
          d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
        );
      }
    }
    if (parsed.dueTime) parts.push(formatTime12h(parsed.dueTime));
    return parts.join(' · ');
  }, [quickInput]);

  const openCreateModal = () => {
    setEditingTaskId(null);
    setDraftTitle('');
    setDraftCategory(space.name || '');
    setDraftDueDate(scope === 'day' ? toLocalIso(new Date()) : '');
    setDraftDueTime('');
    setDraftTags('');
    setDraftNote('');
    setDraftTint('blue');
    setModalOpen(true);
  };

  const openEditModal = (task: PotionTask) => {
    setEditingTaskId(task.id);
    setDraftTitle(task.title);
    setDraftCategory(task.category || '');
    setDraftDueDate(task.dueDate || '');
    setDraftDueTime(task.dueTime || '');
    setDraftTags(task.tags.join(', '));
    setDraftNote(task.note || '');
    setDraftTint(task.tint);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingTaskId(null);
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    const parsed = parseNaturalTaskInput(quickInput);
    if (!parsed.title) return;

    const newTask: PotionTask = {
      id: `task-${Date.now()}`,
      spaceId: space.id,
      column: 'todo',
      title: parsed.title,
      dueDate: parsed.dueDate || (scope === 'day' ? toLocalIso(new Date()) : undefined),
      dueTime: parsed.dueTime,
      category: parsed.category,
      tags: [],
      tint: 'blue',
      progress: 0,
      subtasks: [],
      createdAt: Date.now(),
    };
    onChangeTasks([newTask, ...tasks]);
    setQuickInput('');
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    if (!title) return;

    const parsedTags = draftTags
      .split(',')
      .map((s) => s.trim().replace(/^#/, ''))
      .filter(Boolean);

    if (editingTaskId) {
      onChangeTasks(
        tasks.map((t) =>
          t.id === editingTaskId
            ? {
                ...t,
                title,
                category: draftCategory.trim() || undefined,
                dueDate: draftDueDate || undefined,
                dueTime: draftDueTime || undefined,
                tags: parsedTags,
                note: draftNote.trim() || undefined,
                tint: draftTint,
              }
            : t
        )
      );
    } else {
      const newTask: PotionTask = {
        id: `task-${Date.now()}`,
        spaceId: space.id,
        column: 'todo',
        title,
        category: draftCategory.trim() || undefined,
        dueDate: draftDueDate || undefined,
        dueTime: draftDueTime || undefined,
        tags: parsedTags,
        note: draftNote.trim() || undefined,
        tint: draftTint,
        progress: 0,
        subtasks: [],
        createdAt: Date.now(),
      };
      onChangeTasks([newTask, ...tasks]);
    }
    closeModal();
  };

  const toggleTaskDone = (taskId: string) => {
    onChangeTasks(
      tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              column: t.column === 'done' ? 'todo' : 'done',
              progress: t.column === 'done' ? 0 : 100,
            }
          : t
      )
    );
  };

  const deleteTask = (taskId: string) => {
    onChangeTasks(tasks.filter((t) => t.id !== taskId));
  };

  const hasAnyVisibleOpen = visibleSections.some((s) => grouped[s.id].length > 0);

  return (
    <main className="potion-workspace potion-tasks-shell">
      {/* Top Minimal Header Bar */}
      <header className="potion-tasks-topbar">
        <div className="potion-tasks-title-group">
          <h1 className="potion-tasks-heading">Tasks</h1>
          <span className="potion-tasks-open-count">{openTasks.length} open</span>
        </div>

        <div className="potion-tasks-controls">
          <button
            type="button"
            className={`potion-icon-btn${showCompleted ? ' is-active' : ''}`}
            title={showCompleted ? 'Hide completed tasks' : `Show completed (${completedTasks.length})`}
            onClick={() => setShowCompleted((v) => !v)}
          >
            <CalendarIcon size={15} />
          </button>

          <div className="potion-tasks-segmented" role="tablist" aria-label="Task time range">
            {(['day', 'week', 'tasks'] as TaskScope[]).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={scope === id}
                className={`potion-tasks-seg-btn${scope === id ? ' is-active' : ''}`}
                onClick={() => setScope(id)}
              >
                {id === 'day' ? 'Day' : id === 'week' ? 'Week' : 'Tasks'}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="potion-tasks-new-btn"
            onClick={openCreateModal}
          >
            <PlusIcon size={13} />
            <span>New task</span>
          </button>
        </div>
      </header>

      {/* Centered Clean Chronological Task Stream */}
      <div className="potion-tasks-scroll">
        <div className="potion-tasks-container">
          {/* Quick-Add Natural Language Bar */}
          <form className="potion-tasks-quickadd" onSubmit={handleQuickAdd}>
            <span className="potion-tasks-quickadd-icon" aria-hidden="true">
              <PlusIcon size={12} />
            </span>
            <input
              type="text"
              className="potion-tasks-quickadd-input"
              placeholder='Add a task, like "Essay friday 5pm"'
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
            />
            {livePreview && <span className="potion-tasks-quickadd-chip">{livePreview}</span>}
          </form>

          {/* Grouped Sections */}
          {!hasAnyVisibleOpen && (!showCompleted || completedTasks.length === 0) ? (
            <div className="potion-tasks-empty">
              <p className="potion-tasks-empty-title">No open tasks</p>
              <p className="potion-tasks-empty-sub">
                Type above like <strong>&ldquo;Essay friday 5pm&rdquo;</strong> or click <strong>+ New task</strong>.
              </p>
            </div>
          ) : (
            <div className="potion-tasks-sections">
              {visibleSections.map((sec) => {
                const list = grouped[sec.id];
                if (list.length === 0) return null;
                return (
                  <section key={sec.id} className="potion-tasks-section">
                    <div className={`potion-tasks-section-head${sec.isOverdue ? ' is-overdue' : ''}`}>
                      <span>{sec.label}</span>
                      <span className="potion-tasks-section-count">{list.length}</span>
                    </div>

                    <div className="potion-tasks-list">
                      {list.map((task) => {
                        const badge = formatDueBadge(task, sec.id, now);
                        const hasMeta =
                          Boolean(task.category) ||
                          Boolean(task.dueTime) ||
                          task.tags.length > 0;
                        return (
                          <div
                            key={task.id}
                            className="potion-task-row"
                            onClick={() => openEditModal(task)}
                          >
                            <button
                              type="button"
                              className={`potion-task-circle${sec.isOverdue ? ' is-overdue' : ''}`}
                              aria-label={`Mark "${task.title}" complete`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleTaskDone(task.id);
                              }}
                            />

                            <div className="potion-task-main">
                              <div className="potion-task-row-title">{task.title}</div>
                              {hasMeta && (
                                <div className="potion-task-row-meta">
                                  {task.tags.map((tg) => (
                                    <span key={tg} className="potion-task-meta-tag">
                                      {tg}
                                    </span>
                                  ))}
                                  {task.category && (
                                    <span className="potion-task-meta-cat">
                                      <span
                                        className="potion-task-meta-dot"
                                        style={{ background: TINT_HEX[task.tint] }}
                                      />
                                      {task.category}
                                    </span>
                                  )}
                                  {task.dueTime && (
                                    <span className="potion-task-meta-time">
                                      {formatTime12h(task.dueTime)}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="potion-task-row-right">
                              {badge && (
                                <span
                                  className={`potion-task-due-pill${
                                    sec.isOverdue ? ' is-overdue' : ''
                                  }`}
                                >
                                  {badge}
                                </span>
                              )}
                              <button
                                type="button"
                                className="potion-task-del-btn"
                                title="Delete task"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteTask(task.id);
                                }}
                              >
                                <TrashIcon size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              {/* Completed Section (when toggled on) */}
              {showCompleted && completedTasks.length > 0 && (
                <section className="potion-tasks-section is-completed-sec">
                  <div className="potion-tasks-section-head">
                    <span>Completed</span>
                    <span className="potion-tasks-section-count">{completedTasks.length}</span>
                  </div>
                  <div className="potion-tasks-list">
                    {completedTasks.map((task) => (
                      <div
                        key={task.id}
                        className="potion-task-row is-done"
                        onClick={() => openEditModal(task)}
                      >
                        <button
                          type="button"
                          className="potion-task-circle is-checked"
                          aria-label={`Mark "${task.title}" incomplete`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleTaskDone(task.id);
                          }}
                        >
                          ✓
                        </button>
                        <div className="potion-task-main">
                          <div className="potion-task-row-title">{task.title}</div>
                          {task.category && (
                            <div className="potion-task-row-meta">
                              <span className="potion-task-meta-cat">
                                <span
                                  className="potion-task-meta-dot"
                                  style={{ background: TINT_HEX[task.tint] }}
                                />
                                {task.category}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="potion-task-row-right">
                          <button
                            type="button"
                            className="potion-task-del-btn"
                            title="Delete task"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteTask(task.id);
                            }}
                          >
                            <TrashIcon size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Upgraded Create / Edit Task Modal */}
      {modalOpen && (
        <div className="potion-modal-backdrop" onClick={closeModal}>
          <div className="potion-ev-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSaveModal} className="potion-ev-form">
              {/* Top Title Row with live dot color */}
              <div className="potion-ev-head">
                <span
                  className="potion-ev-dot"
                  style={{ background: TINT_HEX[draftTint] }}
                />
                <input
                  type="text"
                  autoFocus
                  required
                  className="potion-ev-title-input"
                  placeholder="Task title…"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                />
                <button
                  type="button"
                  className="potion-icon-btn"
                  aria-label="Close"
                  onClick={closeModal}
                >
                  <CloseIcon size={12} />
                </button>
              </div>

              {/* Quick Due Date Presets */}
              <div className="potion-ev-section">
                <span className="potion-ev-label">Schedule</span>
                <div className="potion-ev-cat-pills">
                  {[
                    { label: 'Today', offset: 0 },
                    { label: 'Tomorrow', offset: 1 },
                    { label: 'Next week', offset: 7 },
                    { label: 'No date', offset: null },
                  ].map((preset) => {
                    const targetIso =
                      preset.offset === null
                        ? ''
                        : (() => {
                            const d = new Date();
                            d.setDate(d.getDate() + preset.offset);
                            return toLocalIso(d);
                          })();
                    const isActive = draftDueDate === targetIso;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        className={`potion-ev-cat-pill${isActive ? ' is-active' : ''}`}
                        onClick={() => {
                          setDraftDueDate(targetIso);
                          if (preset.offset === null) setDraftDueTime('');
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Date & Time */}
              <div className="potion-ev-row-2">
                <label className="potion-ev-field">
                  <span className="potion-ev-label">Due date</span>
                  <input
                    type="date"
                    className="potion-ev-input"
                    value={draftDueDate}
                    onChange={(e) => setDraftDueDate(e.target.value)}
                  />
                </label>
                <label className="potion-ev-field">
                  <span className="potion-ev-label">Time (optional)</span>
                  <input
                    type="time"
                    className="potion-ev-input"
                    value={draftDueTime}
                    onChange={(e) => setDraftDueTime(e.target.value)}
                  />
                </label>
              </div>

              {/* Project/Course & Tags */}
              <div className="potion-ev-row-2">
                <label className="potion-ev-field">
                  <span className="potion-ev-label">Project / Course</span>
                  <input
                    type="text"
                    className="potion-ev-input"
                    placeholder="e.g. Organic Chemistry"
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value)}
                  />
                </label>
                <label className="potion-ev-field">
                  <span className="potion-ev-label">Badges / Tags</span>
                  <input
                    type="text"
                    className="potion-ev-input"
                    placeholder="Exam, Urgent"
                    value={draftTags}
                    onChange={(e) => setDraftTags(e.target.value)}
                  />
                </label>
              </div>

              {/* Color Swatches */}
              <div className="potion-ev-section">
                <span className="potion-ev-label">Color</span>
                <div className="potion-ev-cat-pills">
                  {TINTS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`potion-ev-cat-pill${draftTint === c.id ? ' is-active' : ''}`}
                      onClick={() => setDraftTint(c.id)}
                    >
                      <span className="potion-ev-cat-dot" style={{ background: c.color }} />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <label className="potion-ev-field">
                <span className="potion-ev-label">Notes (optional)</span>
                <textarea
                  rows={2}
                  className="potion-ev-textarea"
                  placeholder="Details, links, or checklist notes…"
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                />
              </label>

              {/* Footer Actions */}
              <div className="potion-ev-footer">
                {editingTaskId && (
                  <button
                    type="button"
                    className="potion-ev-cancel"
                    style={{ marginRight: 'auto', color: 'var(--danger)' }}
                    onClick={() => {
                      deleteTask(editingTaskId);
                      closeModal();
                    }}
                  >
                    Delete
                  </button>
                )}
                <button type="button" className="potion-ev-cancel" onClick={closeModal}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="potion-tasks-new-btn"
                  disabled={!draftTitle.trim()}
                >
                  {editingTaskId ? 'Save Changes' : 'Add Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
