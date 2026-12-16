import React, { useMemo, useState } from 'react';
import type { PotionSpace } from '../types';
import type { PotionTask } from './TasksView';
import type { PotionReminder } from './RemindersView';
import { BellIcon, CloseIcon, FileTextIcon, PlusIcon } from './Icons';

export type CalendarColor = 'orange' | 'emerald' | 'blue' | 'violet';

export interface CalendarEvent {
  id: string;
  spaceId: string;
  title: string;
  date: string; // YYYY-MM-DD
  startHour: number; // 7..22 (supports .5 increments)
  durationHours: number; // 0.5..4
  color: CalendarColor;
  category: string;
  location?: string;
  notes?: string;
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

const DURATION_OPTIONS = [
  { value: 0.5, label: '30m' },
  { value: 1, label: '1h' },
  { value: 1.5, label: '1.5h' },
  { value: 2, label: '2h' },
  { value: 3, label: '3h' },
  { value: 4, label: '4h' },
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
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  const mm = String(mins).padStart(2, '0');
  const ampm = whole >= 12 ? 'PM' : 'AM';
  const h12 = whole % 12 || 12;
  return `${h12}:${mm} ${ampm}`;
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
  reminders,
  onChangeEvents,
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
  const [draftLocation, setDraftLocation] = useState('');
  const [draftNotes, setDraftNotes] = useState('');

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

  const spaceRemindersWithDate = useMemo(
    () => reminders.filter((r) => r.spaceId === space.id && Boolean(r.dueDate) && !r.done),
    [reminders, space.id]
  );

  const busyDates = useMemo(() => {
    const s = new Set<string>();
    for (const ev of spaceEvents) s.add(ev.date);
    for (const r of spaceRemindersWithDate) s.add(r.dueDate);
    return s;
  }, [spaceEvents, spaceRemindersWithDate]);

  const hasAnyAllDay = useMemo(() => {
    const isos = new Set(visibleDays.map((w) => w.iso));
    return spaceRemindersWithDate.some((r) => isos.has(r.dueDate) && !r.dueTime);
  }, [visibleDays, spaceRemindersWithDate]);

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

  const openNewEventModal = (date: string, hour: number) => {
    setDraftSlot({ date, hour });
    setDraftTitle('');
    setDraftDuration(1);
    setDraftLocation('');
    setDraftNotes('');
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
      location: draftLocation.trim() || undefined,
      notes: draftNotes.trim() || undefined,
    };
    onChangeEvents([...events, newEv]);
    setDraftTitle('');
    setDraftDuration(1);
    setDraftLocation('');
    setDraftNotes('');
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
            onClick={() => openNewEventModal(selectedIso, 10)}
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

          {/* All-Day Synced Untimed Reminders Row */}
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
                const dayAllDayRems = spaceRemindersWithDate.filter(
                  (r) => r.dueDate === day.iso && !r.dueTime
                );
                return (
                  <div key={day.iso} className="potion-cal-allday-cell">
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
                        onClick={() => openNewEventModal(day.iso, h)}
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
                            {ev.location ? ` · ${ev.location}` : ''}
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
                  {upNext.event.location ||
                    CATEGORIES.find((c) => c.id === upNext.event.category)?.label ||
                    'Event'}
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
                        {ev.location ? ` · ${ev.location}` : ''}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Upgraded Create Event Modal */}
      {draftSlot && (
        <div className="potion-modal-backdrop" onClick={() => setDraftSlot(null)}>
          <div className="potion-ev-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleCreateEvent} className="potion-ev-form">
              {/* Top Title Row with live category color dot */}
              <div className="potion-ev-head">
                <span
                  className="potion-ev-dot"
                  style={{
                    background:
                      CATEGORIES.find((c) => c.id === draftCategory)?.hex || '#f97316',
                  }}
                />
                <input
                  type="text"
                  autoFocus
                  required
                  className="potion-ev-title-input"
                  placeholder="Event title…"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                />
                <button
                  type="button"
                  className="potion-icon-btn"
                  aria-label="Close"
                  onClick={() => setDraftSlot(null)}
                >
                  <CloseIcon size={12} />
                </button>
              </div>

              {/* Calendar / Category Pills */}
              <div className="potion-ev-section">
                <span className="potion-ev-label">Calendar</span>
                <div className="potion-ev-cat-pills">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`potion-ev-cat-pill${draftCategory === c.id ? ' is-active' : ''}`}
                      onClick={() => setDraftCategory(c.id)}
                    >
                      <span className="potion-ev-cat-dot" style={{ background: c.hex }} />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Date & Start Time */}
              <div className="potion-ev-row-2">
                <label className="potion-ev-field">
                  <span className="potion-ev-label">Date</span>
                  <input
                    type="date"
                    className="potion-ev-input"
                    value={draftSlot.date}
                    onChange={(e) =>
                      setDraftSlot((prev) => (prev ? { ...prev, date: e.target.value } : prev))
                    }
                  />
                </label>

                <label className="potion-ev-field">
                  <span className="potion-ev-label">Start time</span>
                  <select
                    className="potion-ev-input"
                    value={draftSlot.hour}
                    onChange={(e) =>
                      setDraftSlot((prev) =>
                        prev ? { ...prev, hour: Number(e.target.value) } : prev
                      )
                    }
                  >
                    {HOURS.flatMap((h) => [h, h + 0.5]).map((h) => (
                      <option key={h} value={h}>
                        {formatHourFull(h)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Duration Pills */}
              <div className="potion-ev-section">
                <div className="potion-ev-label-row">
                  <span className="potion-ev-label">Duration</span>
                  <span className="potion-ev-range-preview">
                    {formatHourFull(draftSlot.hour)} – {formatHourFull(draftSlot.hour + draftDuration)}
                  </span>
                </div>
                <div className="potion-ev-dur-pills">
                  {DURATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`potion-ev-dur-pill${draftDuration === opt.value ? ' is-active' : ''}`}
                      onClick={() => setDraftDuration(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Location & Notes */}
              <label className="potion-ev-field">
                <span className="potion-ev-label">Location or room (optional)</span>
                <input
                  type="text"
                  className="potion-ev-input"
                  placeholder="e.g. Room C4, Lab 2.14, Zoom"
                  value={draftLocation}
                  onChange={(e) => setDraftLocation(e.target.value)}
                />
              </label>

              <label className="potion-ev-field">
                <span className="potion-ev-label">Notes (optional)</span>
                <textarea
                  rows={2}
                  className="potion-ev-textarea"
                  placeholder="Agenda, links, or reminders…"
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                />
              </label>

              {/* Footer Actions */}
              <div className="potion-ev-footer">
                <button
                  type="button"
                  className="potion-ev-cancel"
                  onClick={() => setDraftSlot(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="potion-tasks-new-btn"
                  disabled={!draftTitle.trim()}
                >
                  Create Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
