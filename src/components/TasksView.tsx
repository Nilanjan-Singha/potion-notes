import React, { useMemo, useState } from 'react';
import type { PotionSpace } from '../types';
import { CloseIcon, PlusIcon } from './Icons';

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

const COLUMNS: { id: TaskColumnId; label: string }[] = [
  { id: 'todo', label: 'Todo list' },
  { id: 'in-progress', label: 'In Progress' },
  { id: 'in-review', label: 'In Review' },
  { id: 'done', label: 'Done' },
];

const TINTS: TaskCardTint[] = ['blue', 'violet', 'amber', 'emerald', 'rose', 'cyan'];

export const TasksView: React.FC<TasksViewProps> = ({ space, tasks, onChangeTasks }) => {
  const [filterTag, setFilterTag] = useState('');
  const [creatingCol, setCreatingCol] = useState<TaskColumnId | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [draftDueDate, setDraftDueDate] = useState('');
  const [draftTags, setDraftTags] = useState('');
  const [draftTint, setDraftTint] = useState<TaskCardTint>('blue');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  const spaceTasks = useMemo(
    () =>
      tasks.filter((t) => {
        if (t.spaceId !== space.id) return false;
        if (filterTag && !t.tags.includes(filterTag)) return false;
        return true;
      }),
    [tasks, space.id, filterTag]
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    tasks
      .filter((t) => t.spaceId === space.id)
      .forEach((t) => t.tags.forEach((tag) => set.add(tag)));
    return Array.from(set);
  }, [tasks, space.id]);

  const now = new Date();
  const monthLabel = now.toLocaleDateString(undefined, { month: 'long' });
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    if (!title || !creatingCol) return;

    const parsedTags = draftTags
      .split(',')
      .map((s) => s.trim().replace(/^#/, ''))
      .filter(Boolean);

    const newTask: PotionTask = {
      id: `task-${Date.now()}`,
      spaceId: space.id,
      column: creatingCol,
      title,
      note: draftNote.trim() || undefined,
      dueDate: draftDueDate || undefined,
      tags: parsedTags,
      tint: draftTint,
      progress: creatingCol === 'done' ? 100 : 0,
      subtasks: [],
      createdAt: Date.now(),
    };

    onChangeTasks([newTask, ...tasks]);
    setDraftTitle('');
    setDraftNote('');
    setDraftDueDate('');
    setDraftTags('');
    setCreatingCol(null);
  };

  const moveTask = (taskId: string, targetCol: TaskColumnId) => {
    onChangeTasks(
      tasks.map((t) =>
        t.id === taskId
          ? { ...t, column: targetCol, progress: targetCol === 'done' ? 100 : t.progress }
          : t
      )
    );
  };

  const deleteTask = (taskId: string) => {
    onChangeTasks(tasks.filter((t) => t.id !== taskId));
  };

  const setTaskProgress = (taskId: string, progress: number) => {
    onChangeTasks(tasks.map((t) => (t.id === taskId ? { ...t, progress } : t)));
  };

  const toggleSubtask = (taskId: string, subId: string) => {
    onChangeTasks(
      tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextSubs = t.subtasks.map((s) => (s.id === subId ? { ...s, done: !s.done } : s));
        const doneCount = nextSubs.filter((s) => s.done).length;
        const progress = nextSubs.length ? Math.round((doneCount / nextSubs.length) * 100) : t.progress;
        return { ...t, subtasks: nextSubs, progress };
      })
    );
  };

  const addSubtask = (taskId: string) => {
    const text = (subtaskDrafts[taskId] || '').trim();
    if (!text) return;
    onChangeTasks(
      tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextSubs = [...t.subtasks, { id: `sub-${Date.now()}`, text, done: false }];
        const doneCount = nextSubs.filter((s) => s.done).length;
        return {
          ...t,
          subtasks: nextSubs,
          progress: Math.round((doneCount / nextSubs.length) * 100),
        };
      })
    );
    setSubtaskDrafts((prev) => ({ ...prev, [taskId]: '' }));
  };

  return (
    <main className="potion-workspace">
      <div className="potion-tasks-wrap">
        {/* 4-Column Kanban Grid (click any column box or + to add a task) */}
        <div className="potion-kanban-grid">
          {COLUMNS.map((col) => {
            const colTasks = spaceTasks.filter((t) => t.column === col.id);
            return (
              <div
                key={col.id}
                className="potion-kanban-col"
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedId) {
                    moveTask(draggedId, col.id);
                    setDraggedId(null);
                  }
                }}
              >
                <div className="potion-kanban-col-head">
                  <div className="potion-kanban-col-title">
                    <span>▸ {col.label}</span>
                    <span className="potion-count-badge">{colTasks.length}</span>
                  </div>
                  <button
                    type="button"
                    className="potion-icon-btn"
                    title={`Add to ${col.label}`}
                    onClick={() => setCreatingCol(col.id)}
                  >
                    <PlusIcon size={14} />
                  </button>
                </div>

                <div className="potion-kanban-cards">
                  {colTasks.length === 0 ? (
                    <button
                      type="button"
                      className="potion-kanban-empty-btn"
                      onClick={() => setCreatingCol(col.id)}
                    >
                      + Click to add task
                    </button>
                  ) : (
                    <>
                      {colTasks.map((task) => {
                        const filledDots = Math.round(task.progress / 10);
                        return (
                          <div
                            key={task.id}
                            draggable
                            onDragStart={() => setDraggedId(task.id)}
                            onDragEnd={() => setDraggedId(null)}
                            className={`potion-task-card tint-${task.tint}`}
                          >
                            <div className="potion-task-card-top">
                              <div className="potion-task-tags">
                                {task.tags.map((tag) => (
                                  <span key={tag} className="potion-task-tag">
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                              <button
                                type="button"
                                className="potion-task-del"
                                title="Delete task"
                                onClick={() => deleteTask(task.id)}
                              >
                                <CloseIcon size={11} />
                              </button>
                            </div>

                            <div className="potion-task-title">{task.title}</div>
                            {task.note && <div className="potion-task-note">{task.note}</div>}
                            {task.dueDate && (
                              <div className="potion-task-due-chip">Due {task.dueDate}</div>
                            )}

                            {task.subtasks.length > 0 && (
                              <div className="potion-task-subtasks">
                                {task.subtasks.map((s) => (
                                  <label key={s.id} className="potion-task-subitem">
                                    <input
                                      type="checkbox"
                                      checked={s.done}
                                      onChange={() => toggleSubtask(task.id, s.id)}
                                    />
                                    <span className={s.done ? 'is-done' : ''}>{s.text}</span>
                                  </label>
                                ))}
                              </div>
                            )}

                            <input
                              type="text"
                              className="potion-task-sub-input"
                              placeholder="+ Add checklist item…"
                              value={subtaskDrafts[task.id] || ''}
                              onChange={(e) =>
                                setSubtaskDrafts((p) => ({ ...p, [task.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') addSubtask(task.id);
                              }}
                            />

                            <div className="potion-task-progress-head">
                              <span>Progress</span>
                              <span>{task.progress}%</span>
                            </div>
                            <div className="potion-task-dots" aria-label={`Progress ${task.progress}%`}>
                              {Array.from({ length: 10 }, (_, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  className={`potion-task-dot${idx < filledDots ? ' is-filled' : ''}`}
                                  title={`Set ${(idx + 1) * 10}%`}
                                  onClick={() => setTaskProgress(task.id, (idx + 1) * 10)}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        className="potion-kanban-empty-btn"
                        style={{ padding: '10px 12px' }}
                        onClick={() => setCreatingCol(col.id)}
                      >
                        + Add task
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create Task Glass Modal (Properly Sized Textboxes) */}
      {creatingCol && (
        <div className="potion-modal-backdrop" onClick={() => setCreatingCol(null)}>
          <form
            className="potion-modal"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateTask}
          >
            <div className="potion-modal-header">
              <div style={{ fontSize: 15, fontWeight: 700 }}>New Task</div>
              <button
                type="button"
                className="potion-icon-btn"
                onClick={() => setCreatingCol(null)}
              >
                <CloseIcon size={14} />
              </button>
            </div>
            <div className="potion-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                type="text"
                autoFocus
                className="potion-modal-input"
                placeholder="Task title…"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
              />
              <input
                type="text"
                className="potion-modal-input"
                placeholder="Short note (optional)…"
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
              />
              <input
                type="text"
                className="potion-modal-input"
                placeholder="Tags (comma-separated, e.g. design, client)…"
                value={draftTags}
                onChange={(e) => setDraftTags(e.target.value)}
              />
              <input
                type="date"
                className="potion-modal-input"
                aria-label="Due date (optional)"
                value={draftDueDate}
                onChange={(e) => setDraftDueDate(e.target.value)}
              />
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                  Card color
                </div>
                <div style={{ display: 'flex', gap: 9 }}>
                  {TINTS.map((tint) => (
                    <button
                      key={tint}
                      type="button"
                      className={`potion-tint-swatch tint-${tint}${draftTint === tint ? ' is-selected' : ''}`}
                      onClick={() => setDraftTint(tint)}
                      title={tint}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="potion-modal-footer" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="potion-btn-secondary"
                onClick={() => setCreatingCol(null)}
              >
                Cancel
              </button>
              <button type="submit" className="potion-btn-primary">
                Create task
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};
