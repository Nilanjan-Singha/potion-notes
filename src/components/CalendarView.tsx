import React, { useMemo, useState } from 'react';
import type { PotionSpace } from '../types';
import { ChevronRightIcon, CloseIcon, PlusIcon } from './Icons';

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
}

interface CalendarViewProps {
  space: PotionSpace;
  events: CalendarEvent[];
  onChangeEvents: (next: CalendarEvent[]) => void;
  onOpenDailyNote: (dateIso: string) => void;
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

export const CalendarView: React.FC<CalendarViewProps> = ({
  space,
  events,
  onChangeEvents,
  onOpenDailyNote,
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
          {/* Quick Month & Year Dropdown Navigators */}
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

                  {dayEvents.map((ev) => {
                    const top = (ev.startHour - 7) * 54 + 2;
                    const height = Math.max(24, ev.durationHours * 54 - 4);
                    return (
                      <div
                        key={ev.id}
                        className={`potion-cal-event color-${ev.color}`}
                        style={{ top, height }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="potion-cal-event-head">
                          <span className="potion-cal-event-title">{ev.title}</span>
                          <button
                            type="button"
                            className="potion-cal-event-del"
                            title="Remove event"
                            onClick={() => deleteEvent(ev.id)}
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
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right Context Panel */}
      <aside className="potion-cal-right">
        <div className="potion-inspector-section">
          <h4>Today’s Schedule</h4>
          {todayEvents.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              No upcoming events today. Click any time slot on the grid to add one.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {todayEvents.map((ev) => (
                <div key={ev.id} className={`potion-cal-agenda-item color-${ev.color}`}>
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>{ev.title}</div>
                  <div style={{ fontSize: 11, opacity: 0.75 }}>
                    {formatHour(ev.startHour)} – {formatHour(ev.startHour + ev.durationHours)}
                  </div>
                </div>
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

      {/* New Event Modal (Properly Sized Inputs) */}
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
