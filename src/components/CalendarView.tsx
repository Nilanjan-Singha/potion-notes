import React, { useMemo, useState } from 'react';
import type { PotionSpace } from '../types';
import type { PotionTask } from './TasksView';
import type { PotionReminder } from './RemindersView';
import { BellIcon, CheckCircleIcon, ChevronRightIcon, CloseIcon, FileTextIcon, PlusIcon } from './Icons';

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
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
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
  if (h === 12) return '12 PM';
  if (h > 12) return `${h - 12} PM`;
  return `${h} AM`;
}

function parseTimeToHourFloat(timeStr: string): number | null {
  if (!timeStr || !timeStr.includes(':')) return null;
  const [hh, mm] = timeStr.split(':').map(Number);
  if (Number.isNaN(hh)) return null;
  return hh + (Number.isNaN(mm) ? 0 : mm / 60);
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  space,
  events,
  tasks,
  reminders,
  onChangeEvents,
  onOpenDailyNote,
  onOpenEventNote,
  onNavigateView,
}) => {
  const todayIso = toIsoDate(new Date());
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());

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

  const spaceEvents = useMemo(
    () => events.filter((ev) => ev.spaceId === space.id),
    [events, space.id]
  );

  const spaceTasksWithDue = useMemo(
    () => tasks.filter((t) => t.spaceId === space.id && Boolean(t.dueDate)),
    [tasks, space.id]
  );

  const spaceRemindersWithDate = useMemo(
    () => reminders.filter((r) => r.spaceId === space.id && Boolean(r.dueDate) && !r.done),
    [reminders, space.id]
  );

  const hasAnyAllDayThisWeek = useMemo(() => {
    const isos = new Set(weekDays.map((w) => w.iso));
    const hasTask = spaceTasksWithDue.some((t) => t.dueDate && isos.has(t.dueDate));
    const hasAllDayRem = spaceRemindersWithDate.some(
      (r) => isos.has(r.dueDate) && !r.dueTime
    );
    return hasTask || hasAllDayRem;
  }, [weekDays, spaceTasksWithDue, spaceRemindersWithDate]);

  const shiftWeek = (deltaWeeks: number) => {
    const next = new Date(anchorDate);
    next.setDate(next.getDate() + deltaWeeks * 7);
    setAnchorDate(next);
  };

  const setMonth = (monthIndex: number) => {
    const next = new Date(anchorDate);
    next.setDate(1);
    next.setMonth(monthIndex);
    setAnchorDate(next);
  };

  const setYear = (year: number) => {
    const next = new Date(anchorDate);
    next.setDate(1);
    next.setFullYear(year);
    setAnchorDate(next);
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

  const todayEvents = useMemo(
    () =>
      spaceEvents
        .filter((ev) => ev.date === todayIso)
        .sort((a, b) => a.startHour - b.startHour),
    [spaceEvents, todayIso]
  );

  const todayReminders = useMemo(
    () => spaceRemindersWithDate.filter((r) => r.dueDate === todayIso),
    [spaceRemindersWithDate, todayIso]
  );

  const todayTasks = useMemo(
    () => spaceTasksWithDue.filter((t) => t.dueDate === todayIso && t.column !== 'done'),
    [spaceTasksWithDue, todayIso]
  );

  const currentYear = anchorDate.getFullYear();
  const years = useMemo(
    () => Array.from({ length: 11 }, (_, i) => currentYear - 5 + i),
    [currentYear]
  );

  const now = new Date();
  const currentHourFloat = now.getHours() + now.getMinutes() / 60;
  const showNowLine = currentHourFloat >= 7 && currentHourFloat <= 23;
  const nowTopPx = (currentHourFloat - 7) * 54;

  return (
    <main className="potion-workspace potion-cal-workspace">
      {/* Main Weekly Time-Grid */}
      <section className="potion-cal-main">
        <div className="potion-cal-topbar">
          <div className="potion-cal-picker-group">
            <select
              className="potion-cal-select"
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
              className="potion-cal-select"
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

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="potion-btn-secondary"
              style={{ height: 28, fontSize: 12, padding: '0 10px' }}
              onClick={() => setAnchorDate(new Date())}
            >
              Today
            </button>
            <button
              type="button"
              className="potion-icon-btn"
              title="Previous Week"
              onClick={() => shiftWeek(-1)}
            >
              ‹
            </button>
            <button
              type="button"
              className="potion-icon-btn"
              title="Next Week"
              onClick={() => shiftWeek(1)}
            >
              ›
            </button>
          </div>
        </div>

        {/* Week Day Headers */}
        <div className="potion-cal-day-headers">
          <div className="potion-cal-gutter-head" />
          {weekDays.map((day) => {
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
        {hasAnyAllDayThisWeek && (
          <div className="potion-cal-allday-row">
            <div className="potion-cal-allday-label">All-day</div>
            {weekDays.map((day) => {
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
          <div className="potion-cal-grid-inner">
            <div className="potion-cal-gutter">
              {HOURS.map((h) => (
                <div key={h} className="potion-cal-hour-label">
                  {formatHour(h)}
                </div>
              ))}
            </div>

            {weekDays.map((day) => {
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

                  {/* Scheduled Calendar Events (Click to open linked meeting note!) */}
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
                          <span className="potion-cal-event-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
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
                          {formatHour(ev.startHour)} – {formatHour(ev.startHour + ev.durationHours)}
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

      {/* Right Context Panel (Unified Today's Events + Reminders + Tasks) */}
      <aside className="potion-cal-right">
        <div className="potion-inspector-section">
          <h4>Today’s Schedule</h4>
          {todayEvents.length === 0 && todayReminders.length === 0 && todayTasks.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              All clear today. Click any time slot to add an event, or click an event to open its
              meeting note.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {todayEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  className={`potion-cal-agenda-item color-${ev.color}`}
                  style={{ border: 'none', textAlign: 'left', cursor: 'pointer' }}
                  title="Open linked meeting note"
                  onClick={() => void onOpenEventNote(ev)}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>{ev.title}</div>
                  <div style={{ fontSize: 11, opacity: 0.75 }}>
                    {formatHour(ev.startHour)} – {formatHour(ev.startHour + ev.durationHours)} · Open note
                  </div>
                </button>
              ))}

              {todayReminders.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="potion-cal-agenda-item color-blue"
                  style={{ border: 'none', textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => onNavigateView('reminders')}
                >
                  <div style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <BellIcon size={11} /> {r.title}
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.75 }}>
                    Reminder{r.dueTime ? ` · ${r.dueTime}` : ''}
                  </div>
                </button>
              ))}

              {todayTasks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="potion-cal-agenda-item color-emerald"
                  style={{ border: 'none', textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => onNavigateView('tasks')}
                >
                  <div style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <CheckCircleIcon size={11} /> {t.title}
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.75 }}>Task due today</div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="potion-inspector-section">
          <h4>Quick Actions</h4>
          <button
            type="button"
            className="potion-btn-secondary"
            style={{ width: '100%', height: 32, fontSize: 12.5, justifyContent: 'space-between' }}
            onClick={() => setDraftSlot({ date: todayIso, hour: 10 })}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <PlusIcon size={13} /> New Event
            </span>
            <ChevronRightIcon size={12} />
          </button>
          <button
            type="button"
            className="potion-btn-secondary"
            style={{
              width: '100%',
              height: 32,
              fontSize: 12.5,
              justifyContent: 'space-between',
              marginTop: 6,
            }}
            onClick={() => onOpenDailyNote(todayIso)}
          >
            <span>Open Today’s Note</span>
            <ChevronRightIcon size={12} />
          </button>
        </div>
      </aside>

      {/* New Event Modal */}
      {draftSlot && (
        <div className="potion-modal-backdrop" onClick={() => setDraftSlot(null)}>
          <form
            className="potion-modal"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateEvent}
          >
            <div className="potion-modal-header">
              <div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>Schedule Event</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {draftSlot.date} · {formatHour(draftSlot.hour)}
                </div>
              </div>
              <button
                type="button"
                className="potion-icon-btn"
                onClick={() => setDraftSlot(null)}
              >
                <CloseIcon size={14} />
              </button>
            </div>
            <div className="potion-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                type="text"
                autoFocus
                className="potion-modal-input"
                placeholder="Event title…"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <select
                  className="potion-modal-select"
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <select
                  className="potion-modal-select"
                  value={draftDuration}
                  onChange={(e) => setDraftDuration(Number(e.target.value))}
                >
                  <option value={1}>1 hour</option>
                  <option value={2}>2 hours</option>
                  <option value={3}>3 hours</option>
                </select>
              </div>
            </div>
            <div className="potion-modal-footer" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="potion-btn-secondary"
                onClick={() => setDraftSlot(null)}
              >
                Cancel
              </button>
              <button type="submit" className="potion-btn-primary">
                Save Event
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};
