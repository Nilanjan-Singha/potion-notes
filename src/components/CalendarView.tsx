import React, { useMemo, useState } from 'react';
import type { PotionSpace } from '../types';
import type { PotionTask, TaskCardTint } from './TasksView';
import type { PotionReminder } from './RemindersView';
import { BellIcon, CheckCircleIcon, CloseIcon, FileTextIcon, PlusIcon } from './Icons';

export type CalendarColor = 'orange' | 'emerald' | 'blue' | 'violet';

export interface CalendarEvent {
  id: string;
  spaceId: string;
  title: string;
  date: string; // YYYY-MM-DD
  startHour: number; // 7..22
  durationHours: number; // 1..4
  color: CalendarColor;
  category: string;
  linkedNotePath?: string;
}

interface CalendarViewProps {
  space: PotionSpace;
  events: CalendarEvent[];
  tasks: PotionTask[];
  reminders: PotionReminder[];
  onChangeEvents: (next: CalendarEvent[]) => void;
  onToggleTask?: (taskId: string) => void;
  onOpenDailyNote: (dateIso: string) => void;
  onOpenEventNote: (event: CalendarEvent) => Promise<void>;
  onNavigateView: (view: 'tasks' | 'reminders') => void;
}

const CATEGORIES: { id: string; label: string; color: CalendarColor; hex: string }[] = [
  { id: 'work', label: 'Work', color: 'orange', hex: '#f97316' },
  { id: 'focus', label: 'Deep Focus', color: 'emerald', hex: '#10b981' },
  { id: 'personal', label: 'Personal', color: 'blue', hex: '#3b82f6' },
  { id: 'meetings', label: 'Meetings', color: 'violet', hex: '#8b5cf6' },
];

const COLOR_HEX: Record<CalendarColor, string> = {
  orange: '#f97316',
  emerald: '#10b981',
  blue: '#3b82f6',
  violet: '#8b5cf6',
};

const TINT_HEX: Record<TaskCardTint, string> = {
  blue: '#3b82f6',
  emerald: '#10b981',
  amber: '#f59e0b',
  violet: '#8b5cf6',
  rose: '#f43f5e',
  cyan: '#06b6d4',
};

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const HOURS = Array.from({ length: 16 }, (_, i) => i + 7); // 7 AM .. 10 PM
const DAY_NAMES = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const MINI_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function getMondayOfWeek(anchor: Date): Date {
  const d = new Date(anchor);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function formatHour(h: number): string {
  if (h === 12) return 'Noon';
  if (h > 12) return `${h - 12} PM`;
  return `${h} AM`;
}

function formatHourFull(h: number): string {
  if (h === 12) return '12:00 PM';
  if (h > 12) return `${h - 12}:00 PM`;
  return `${h}:00 AM`;
}

function formatTime12h(hhmm?: string): string {
  if (!hhmm) return '';
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm;
  let h = Number(m[1]);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m[2]} ${ampm}`;
}

function parseTimeToHourFloat(timeStr: string): number | null {
  if (!timeStr || !timeStr.includes(':')) return null;
  const [hh, mm] = timeStr.split(':').map(Number);
  if (Number.isNaN(hh)) return null;
  return hh + (Number.isNaN(mm) ? 0 : mm / 60);
}

function formatCompactTaskDue(task: PotionTask, now: Date): { label: string; overdue: boolean } | null {
  if (!task.dueDate) return null;
  const due = parseIsoDate(task.dueDate);
  if (!due) return null;
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((due.getTime() - today0.getTime()) / 86_400_000);
  if (diffDays < 0) {
    return { label: diffDays === -1 ? 'yesterday' : `${Math.abs(diffDays)}d ago`, overdue: true };
  }
  if (diffDays === 0) return { label: 'Today', overdue: false };
  if (diffDays === 1) {
    const end = new Date(due);
    if (task.dueTime) {
      const [hh, mm] = task.dueTime.split(':').map(Number);
      end.setHours(hh || 9, mm || 0, 0, 0);
    } else {
      end.setHours(12, 0, 0, 0);
    }
    const hrs = Math.max(1, Math.round((end.getTime() - now.getTime()) / 3_600_000));
    const d = Math.floor(hrs / 24);
    const h = hrs % 24;
    return { label: d >= 1 && h > 0 ? `${d}d ${h}h` : `${Math.max(1, d)}d`, overdue: false };
  }
  if (diffDays <= 7) {
    const wd = due.toLocaleDateString('en-US', { weekday: 'short' });
    return { label: `${wd} · ${diffDays}d`, overdue: false };
  }
  const mon = due.toLocaleDateString('en-US', { month: 'short' });
  return { label: `${due.getDate()} ${mon}`, overdue: false };
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  space,
  events,
  tasks,
  reminders,
  onChangeEvents,
  onToggleTask,
  onOpenDailyNote,
  onOpenEventNote,
  onNavigateView,
}) => {
  const todayIso = toIsoDate(new Date());
  const [calMode, setCalMode] = useState<'week' | 'day'>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [miniMonthDate, setMiniMonthDate] = useState<Date>(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );

  const [draftSlot, setDraftSlot] = useState<{ date: string; hour: number } | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDuration, setDraftDuration] = useState(1);
  const [draftCategory, setDraftCategory] = useState('work');

  const monday = useMemo(() => getMondayOfWeek(anchorDate), [anchorDate]);
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        return { date: d, iso: toIsoDate(d), dayNum: d.getDate(), label: DAY_NAMES[i] };
      }),
    [monday]
  );

  const visibleDays = useMemo(() => {
    if (calMode === 'week') return weekDays;
    const d = new Date(anchorDate);
    const dayIdx = (d.getDay() + 6) % 7;
    return [{ date: d, iso: toIsoDate(d), dayNum: d.getDate(), label: DAY_NAMES[dayIdx] }];
  }, [calMode, weekDays, anchorDate]);

  const spaceEvents = useMemo(
    () => events.filter((ev) => ev.spaceId === space.id),
    [events, space.id]
  );

  const spaceOpenTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.spaceId === space.id && t.column !== 'done')
        .sort((a, b) => {
          if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
            return a.dueDate.localeCompare(b.dueDate);
          }
          if (a.dueDate && !b.dueDate) return -1;
          if (!a.dueDate && b.dueDate) return 1;
          return a.createdAt - b.createdAt;
        }),
    [tasks, space.id]
  );

  const spaceTasksWithDue = useMemo(
    () => tasks.filter((t) => t.spaceId === space.id && Boolean(t.dueDate)),
    [tasks, space.id]
  );

  const spaceRemindersWithDate = useMemo(
    () => reminders.filter((r) => r.spaceId === space.id && Boolean(r.dueDate) && !r.done),
    [reminders, space.id]
  );

  const busyDates = useMemo(() => {
    const s = new Set<string>();
    for (const ev of spaceEvents) s.add(ev.date);
    for (const t of spaceTasksWithDue) if (t.dueDate && t.column !== 'done') s.add(t.dueDate);
    for (const r of spaceRemindersWithDate) s.add(r.dueDate);
    return s;
  }, [spaceEvents, spaceTasksWithDue, spaceRemindersWithDate]);

  const hasAnyAllDay = useMemo(() => {
    const isos = new Set(visibleDays.map((w) => w.iso));
    const hasTask = spaceTasksWithDue.some((t) => t.dueDate && isos.has(t.dueDate));
    const hasAllDayRem = spaceRemindersWithDate.some(
      (r) => isos.has(r.dueDate) && !r.dueTime
    );
    return hasTask || hasAllDayRem;
  }, [visibleDays, spaceTasksWithDue, spaceRemindersWithDate]);

  // Mini month calendar cells (42 cells = 6 weeks starting Monday)
  const miniCells = useMemo(() => {
    const first = new Date(miniMonthDate.getFullYear(), miniMonthDate.getMonth(), 1);
    const startOffset = (first.getDay() + 6) % 7; // Mon=0..Sun=6
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - startOffset);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return {
        date: d,
        iso: toIsoDate(d),
        dayNum: d.getDate(),
        inMonth: d.getMonth() === miniMonthDate.getMonth(),
      };
    });
  }, [miniMonthDate]);

  const shiftRange = (delta: number) => {
    const next = new Date(anchorDate);
    next.setDate(next.getDate() + delta * (calMode === 'day' ? 1 : 7));
    setAnchorDate(next);
    setMiniMonthDate(new Date(next.getFullYear(), next.getMonth(), 1));
  };

  const setMonth = (monthIndex: number) => {
    const next = new Date(anchorDate);
    next.setDate(1);
    next.setMonth(monthIndex);
    setAnchorDate(next);
    setMiniMonthDate(new Date(next.getFullYear(), next.getMonth(), 1));
  };

  const setYear = (year: number) => {
    const next = new Date(anchorDate);
    next.setDate(1);
    next.setFullYear(year);
    setAnchorDate(next);
    setMiniMonthDate(new Date(next.getFullYear(), next.getMonth(), 1));
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    if (!title || !draftSlot) return;
    const cat = CATEGORIES.find((c) => c.id === draftCategory) || CATEGORIES[0];
    const newEv: CalendarEvent = {
      id: `ev-${Date.now()}`,
      spaceId: space.id,
      title,
      date: draftSlot.date,
      startHour: draftSlot.hour,
      durationHours: draftDuration,
      color: cat.color,
      category: cat.id,
    };
    onChangeEvents([...events, newEv]);
    setDraftTitle('');
    setDraftDuration(1);
    setDraftSlot(null);
  };

  const deleteEvent = (id: string) => {
    onChangeEvents(events.filter((ev) => ev.id !== id));
  };

  const now = new Date();
  const currentHourFloat = now.getHours() + now.getMinutes() / 60;
  const showNowLine = currentHourFloat >= 7 && currentHourFloat <= 23;
  const nowTopPx = (currentHourFloat - 7) * 54;

  const todayEvents = useMemo(
    () =>
      spaceEvents
        .filter((ev) => ev.date === todayIso)
        .sort((a, b) => a.startHour - b.startHour),
    [spaceEvents, todayIso]
  );

  const upNext = useMemo(() => {
    const upcomingToday = todayEvents.find((ev) => ev.startHour + ev.durationHours > currentHourFloat);
    if (upcomingToday) {
      const diffMins = Math.round((upcomingToday.startHour - currentHourFloat) * 60);
      const badge =
        diffMins <= 0
          ? 'NOW'
          : diffMins < 60
          ? `IN ${diffMins} MIN`
          : `IN ${Math.floor(diffMins / 60)}H ${diffMins % 60 > 0 ? `${diffMins % 60}M` : ''}`.trim();
      return { event: upcomingToday, badge };
    }
    const future = spaceEvents
      .filter((ev) => ev.date > todayIso)
      .sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.startHour - b.startHour))[0];
    if (future) {
      const d = parseIsoDate(future.date);
      const label = d
        ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()
        : future.date;
      return { event: future, badge: label };
    }
    return null;
  }, [todayEvents, spaceEvents, todayIso, currentHourFloat]);

  const currentYear = anchorDate.getFullYear();
  const years = useMemo(
    () => Array.from({ length: 11 }, (_, i) => currentYear - 5 + i),
    [currentYear]
  );
  const selectedIso = toIsoDate(anchorDate);

  return (
    <main className="potion-workspace potion-cal-shell">
      {/* Full-Width Calendar Topbar */}
      <header className="potion-cal-header">
        <div className="potion-cal-header-title">
          <select
            className="potion-cal-title-select is-month"
            value={anchorDate.getMonth()}
            aria-label="Select month"
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>

          <select
            className="potion-cal-title-select is-year"
            value={currentYear}
            aria-label="Select year"
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div className="potion-cal-header-controls">
          <div className="potion-tasks-segmented" role="tablist" aria-label="Schedule view">
            <button
              type="button"
              role="tab"
              aria-selected={calMode === 'day'}
              className={`potion-tasks-seg-btn${calMode === 'day' ? ' is-active' : ''}`}
              onClick={() => setCalMode('day')}
            >
              Day
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={calMode === 'week'}
              className={`potion-tasks-seg-btn${calMode === 'week' ? ' is-active' : ''}`}
              onClick={() => setCalMode('week')}
            >
              Week
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="potion-tasks-seg-btn"
              onClick={() => onNavigateView('tasks')}
            >
              Tasks
            </button>
          </div>

          <div className="potion-cal-nav-group">
            <button
              type="button"
              className="potion-cal-nav-arrow"
              title={calMode === 'day' ? 'Previous Day' : 'Previous Week'}
              onClick={() => shiftRange(-1)}
            >
              ‹
            </button>
            <button
              type="button"
              className="potion-cal-today-btn"
              onClick={() => {
                const t = new Date();
                setAnchorDate(t);
                setMiniMonthDate(new Date(t.getFullYear(), t.getMonth(), 1));
              }}
            >
              Today
            </button>
            <button
              type="button"
              className="potion-cal-nav-arrow"
              title={calMode === 'day' ? 'Next Day' : 'Next Week'}
              onClick={() => shiftRange(1)}
            >
              ›
            </button>
          </div>

          <button
            type="button"
            className="potion-tasks-new-btn"
            onClick={() => setDraftSlot({ date: selectedIso, hour: 10 })}
          >
            <PlusIcon size={13} />
            <span>New</span>
          </button>
        </div>
      </header>

      {/* Main Split Body: Schedule Grid + Right Sidebar */}
      <div className="potion-cal-body">
        <section className="potion-cal-main">
          {/* Week / Day Headers */}
          <div
            className="potion-cal-day-headers"
            style={
              calMode === 'day'
                ? { gridTemplateColumns: '60px 1fr' }
                : undefined
            }
          >
            <div className="potion-cal-gutter-head" />
            {visibleDays.map((day) => {
              const isToday = day.iso === todayIso;
              return (
                <button
                  key={day.iso}
                  type="button"
                  className={`potion-cal-day-head${isToday ? ' is-today' : ''}`}
                  title={`Open Daily Note for ${day.iso}`}
                  onClick={() => onOpenDailyNote(day.iso)}
                >
                  <span>{day.label}</span>
                  <span className={`potion-cal-day-num${isToday ? ' is-today' : ''}`}>
                    {day.dayNum}
                  </span>
                </button>
              );
            })}
          </div>

          {/* All-Day Synced Tasks & Untimed Reminders Row */}
          {hasAnyAllDay && (
            <div
              className="potion-cal-allday-row"
              style={
                calMode === 'day'
                  ? { gridTemplateColumns: '60px 1fr' }
                  : undefined
              }
            >
              <div className="potion-cal-allday-label">all-day</div>
              {visibleDays.map((day) => {
                const dayTasks = spaceTasksWithDue.filter((t) => t.dueDate === day.iso);
                const dayAllDayRems = spaceRemindersWithDate.filter(
                  (r) => r.dueDate === day.iso && !r.dueTime
                );
                return (
                  <div key={day.iso} className="potion-cal-allday-cell">
                    {dayTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`potion-cal-sync-chip is-task${t.column === 'done' ? ' is-done' : ''}`}
                        title={`Task: ${t.title} (click to open Tasks)`}
                        onClick={() => onNavigateView('tasks')}
                      >
                        <CheckCircleIcon size={11} />
                        <span>{t.title}</span>
                      </button>
                    ))}
                    {dayAllDayRems.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className={`potion-cal-sync-chip is-rem color-${r.color}`}
                        title={`Reminder: ${r.title} (click to open Reminders)`}
                        onClick={() => onNavigateView('reminders')}
                      >
                        <BellIcon size={11} />
                        <span>{r.title}</span>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}

          {/* Scrollable Hourly Grid */}
          <div className="potion-cal-grid-scroll">
            <div
              className="potion-cal-grid-inner"
              style={
                calMode === 'day'
                  ? { gridTemplateColumns: '60px 1fr' }
                  : undefined
              }
            >
              <div className="potion-cal-gutter">
                {HOURS.map((h) => (
                  <div key={h} className="potion-cal-hour-label">
                    {formatHour(h)}
                  </div>
                ))}
              </div>

              {visibleDays.map((day) => {
                const dayEvents = spaceEvents.filter((ev) => ev.date === day.iso);
                const dayTimedRems = spaceRemindersWithDate.filter(
                  (r) => r.dueDate === day.iso && Boolean(r.dueTime)
                );
                const isToday = day.iso === todayIso;
                return (
                  <div key={day.iso} className="potion-cal-col">
                    {HOURS.map((h) => (
                      <div
                        key={h}
                        className="potion-cal-slot"
                        onClick={() => {
                          setDraftSlot({ date: day.iso, hour: h });
                          setDraftTitle('');
                        }}
                      />
                    ))}

                    {isToday && showNowLine && (
                      <div className="potion-cal-now-line" style={{ top: nowTopPx }} />
                    )}

                    {/* Scheduled Calendar Events */}
                    {dayEvents.map((ev) => {
                      const top = (ev.startHour - 7) * 54 + 2;
                      const height = Math.max(24, ev.durationHours * 54 - 4);
                      return (
                        <div
                          key={ev.id}
                          className={`potion-cal-event color-${ev.color}`}
                          style={{ top, height, cursor: 'pointer' }}
                          title="Click to open linked meeting note"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onOpenEventNote(ev);
                          }}
                        >
                          <div className="potion-cal-event-head">
                            <span
                              className="potion-cal-event-title"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              <FileTextIcon size={10} />
                              {ev.title}
                            </span>
                            <button
                              type="button"
                              className="potion-cal-event-del"
                              title="Remove event"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteEvent(ev.id);
                              }}
                            >
                              ×
                            </button>
                          </div>
                          <span className="potion-cal-event-time">
                            {formatHourFull(ev.startHour)}
                          </span>
                        </div>
                      );
                    })}

                    {/* Synced Timed Reminders */}
                    {dayTimedRems.map((rem) => {
                      const hFloat = parseTimeToHourFloat(rem.dueTime);
                      if (hFloat === null || hFloat < 7 || hFloat > 23) return null;
                      const top = (hFloat - 7) * 54 + 2;
                      return (
                        <button
                          key={rem.id}
                          type="button"
                          className={`potion-cal-rem-block color-${rem.color}`}
                          style={{ top }}
                          title={`Reminder at ${rem.dueTime}: ${rem.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigateView('reminders');
                          }}
                        >
                          <BellIcon size={10} />
                          <span className="potion-cal-event-title">{rem.title}</span>
                          <span style={{ fontSize: 10, opacity: 0.75 }}>{rem.dueTime}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right-Hand Sidebar (Mini Calendar + Up Next + Today + Tasks) */}
        <aside className="potion-cal-right-panel">
          {/* 1. Mini Month Calendar */}
          <div className="potion-cal-mini-box">
            <div className="potion-cal-mini-head">
              <span className="potion-cal-mini-title">
                {MONTHS[miniMonthDate.getMonth()]} {miniMonthDate.getFullYear()}
              </span>
              <div className="potion-cal-mini-nav">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() =>
                    setMiniMonthDate(
                      new Date(miniMonthDate.getFullYear(), miniMonthDate.getMonth() - 1, 1)
                    )
                  }
                >
                  ‹
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() =>
                    setMiniMonthDate(
                      new Date(miniMonthDate.getFullYear(), miniMonthDate.getMonth() + 1, 1)
                    )
                  }
                >
                  ›
                </button>
              </div>
            </div>

            <div className="potion-cal-mini-grid">
              {MINI_HEADERS.map((h, i) => (
                <div key={`${h}-${i}`} className="potion-cal-mini-wd">
                  {h}
                </div>
              ))}
              {miniCells.map((cell) => {
                const isToday = cell.iso === todayIso;
                const isSelected = cell.iso === selectedIso;
                const hasItems = busyDates.has(cell.iso);
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    className={`potion-cal-mini-day${!cell.inMonth ? ' is-out' : ''}${
                      isToday ? ' is-today' : isSelected ? ' is-selected' : ''
                    }`}
                    onClick={() => {
                      setAnchorDate(cell.date);
                      if (!cell.inMonth) {
                        setMiniMonthDate(
                          new Date(cell.date.getFullYear(), cell.date.getMonth(), 1)
                        );
                      }
                    }}
                  >
                    <span>{cell.dayNum}</span>
                    {hasItems && <span className="potion-cal-mini-dot" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Up Next Card */}
          <div className="potion-cal-side-sec">
            <div className="potion-cal-side-head">
              <span>Up Next</span>
            </div>
            {upNext ? (
              <button
                type="button"
                className={`potion-cal-upnext-card color-${upNext.event.color}`}
                onClick={() => void onOpenEventNote(upNext.event)}
                title="Open linked meeting note"
              >
                <div className="potion-cal-upnext-badge">{upNext.badge}</div>
                <div className="potion-cal-upnext-title">{upNext.event.title}</div>
                <div className="potion-cal-upnext-meta">
                  {formatHourFull(upNext.event.startHour)} ·{' '}
                  {CATEGORIES.find((c) => c.id === upNext.event.category)?.label || 'Event'}
                </div>
              </button>
            ) : (
              <div className="potion-cal-side-empty">No upcoming events</div>
            )}
          </div>

          {/* 3. Today List */}
          <div className="potion-cal-side-sec">
            <div className="potion-cal-side-head">
              <span>Today</span>
            </div>
            {todayEvents.length === 0 ? (
              <div className="potion-cal-side-empty">Clear schedule today</div>
            ) : (
              <div className="potion-cal-today-list">
                {todayEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    className="potion-cal-today-item"
                    onClick={() => void onOpenEventNote(ev)}
                  >
                    <span
                      className="potion-cal-today-bar"
                      style={{ background: COLOR_HEX[ev.color] }}
                    />
                    <div className="potion-cal-today-info">
                      <div className="potion-cal-today-title">{ev.title}</div>
                      <div className="potion-cal-today-time">
                        {formatHourFull(ev.startHour)} – {formatHourFull(ev.startHour + ev.durationHours)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 4. Synced Tasks List */}
          <div className="potion-cal-side-sec">
            <div className="potion-cal-side-head">
              <span>Tasks</span>
              <button
                type="button"
                className="potion-cal-seeall"
                onClick={() => onNavigateView('tasks')}
              >
                See all
              </button>
            </div>
            {spaceOpenTasks.length === 0 ? (
              <div className="potion-cal-side-empty">No open tasks</div>
            ) : (
              <div className="potion-cal-tasks-list">
                {spaceOpenTasks.slice(0, 6).map((t) => {
                  const due = formatCompactTaskDue(t, now);
                  return (
                    <div key={t.id} className="potion-cal-task-item">
                      <button
                        type="button"
                        className={`potion-cal-task-chk${due?.overdue ? ' is-overdue' : ''}`}
                        aria-label={`Complete "${t.title}"`}
                        onClick={() => {
                          if (onToggleTask) onToggleTask(t.id);
                          else onNavigateView('tasks');
                        }}
                      />
                      <button
                        type="button"
                        className="potion-cal-task-body"
                        onClick={() => onNavigateView('tasks')}
                      >
                        <div className="potion-cal-task-title">{t.title}</div>
                        {(t.category || t.dueTime) && (
                          <div className="potion-cal-task-sub">
                            {t.category && (
                              <span className="potion-cal-task-cat">
                                <span
                                  className="potion-cal-task-dot"
                                  style={{ background: TINT_HEX[t.tint] }}
                                />
                                {t.category}
                              </span>
                            )}
                            {t.dueTime && <span>{formatTime12h(t.dueTime)}</span>}
                          </div>
                        )}
                      </button>
                      {due && (
                        <span className={`potion-cal-task-pill${due.overdue ? ' is-overdue' : ''}`}>
                          {due.label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Create Event Modal */}
      {draftSlot && (
        <div className="potion-modal-backdrop" onClick={() => setDraftSlot(null)}>
          <div className="potion-cal-modal" onClick={(e) => e.stopPropagation()}>
            <div className="potion-cal-modal-header">
              <h3>New Event</h3>
              <button
                type="button"
                className="potion-icon-btn"
                onClick={() => setDraftSlot(null)}
              >
                <CloseIcon size={12} />
              </button>
            </div>
            <form onSubmit={handleCreateEvent} className="potion-cal-form">
              <label className="potion-field">
                <span>Title</span>
                <input
                  type="text"
                  autoFocus
                  required
                  placeholder="e.g. Calculus Lecture"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                />
              </label>

              <div className="potion-field-row">
                <label className="potion-field">
                  <span>Date</span>
                  <input
                    type="date"
                    value={draftSlot.date}
                    onChange={(e) =>
                      setDraftSlot((prev) => (prev ? { ...prev, date: e.target.value } : prev))
                    }
                  />
                </label>

                <label className="potion-field">
                  <span>Start Time</span>
                  <select
                    value={draftSlot.hour}
                    onChange={(e) =>
                      setDraftSlot((prev) =>
                        prev ? { ...prev, hour: Number(e.target.value) } : prev
                      )
                    }
                  >
                    {HOURS.map((h) => (
                      <option key={h} value={h}>
                        {formatHourFull(h)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="potion-field-row">
                <label className="potion-field">
                  <span>Duration</span>
                  <select
                    value={draftDuration}
                    onChange={(e) => setDraftDuration(Number(e.target.value))}
                  >
                    <option value={1}>1 hour</option>
                    <option value={2}>2 hours</option>
                    <option value={3}>3 hours</option>
                    <option value={4}>4 hours</option>
                  </select>
                </label>

                <label className="potion-field">
                  <span>Calendar</span>
                  <select
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value)}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="potion-cal-modal-actions">
                <button
                  type="button"
                  className="potion-btn"
                  onClick={() => setDraftSlot(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="potion-btn potion-btn-primary">
                  Save Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
