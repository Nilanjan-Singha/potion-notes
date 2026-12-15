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
  const [visibleCats, setVisibleCats] = useState<Record<string, boolean>>({
    work: true,
    focus: true,
    personal: true,
    meetings: true,
  });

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

  // Mini month calendar days
  const miniMonthDays = useMemo(() => {
    const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const start = new Date(first);
    start.setDate(first.getDate() - startOffset);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return {
        date: d,
        iso: toIsoDate(d),
        inMonth: d.getMonth() === anchorDate.getMonth(),
      };
    });
  }, [anchorDate]);

  const spaceEvents = useMemo(
    () =>
      events.filter(
        (ev) => ev.spaceId === space.id && visibleCats[ev.category] !== false
      ),
    [events, space.id, visibleCats]
  );

  const shiftWeek = (deltaWeeks: number) => {
    const next = new Date(anchorDate);
    next.setDate(next.getDate() + deltaWeeks * 7);
    setAnchorDate(next);
  };

  const shiftMonth = (deltaMonths: number) => {
    const next = new Date(anchorDate);
    next.setMonth(next.getMonth() + deltaMonths);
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

  const monthHeading = anchorDate.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const now = new Date();
  const currentHourFloat = now.getHours() + now.getMinutes() / 60;
  const showNowLine = currentHourFloat >= 7 && currentHourFloat <= 23;
  const nowTopPx = (currentHourFloat - 7) * 54;

  return (
    <main className="potion-workspace potion-cal-workspace">
      {/* Left Cron Mini-Calendar & Calendars Rail */}
      <aside className="potion-cal-left">
        <div className="potion-mini-cal-head">
          <span>
            {anchorDate.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
          </span>
          <div style={{ display: 'flex', gap: 2 }}>
            <button
              type="button"
              className="potion-icon-btn"
              style={{ width: 22, height: 22 }}
              onClick={() => shiftMonth(-1)}
            >
              ‹
            </button>
            <button
              type="button"
              className="potion-icon-btn"
              style={{ width: 22, height: 22 }}
              onClick={() => shiftMonth(1)}
            >
              ›
            </button>
          </div>
        </div>

        <div className="potion-mini-cal-grid">
          {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
            <span key={d} className="potion-mini-cal-dow">
              {d}
            </span>
          ))}
          {miniMonthDays.map((d) => {
            const isToday = d.iso === todayIso;
            const isSelectedWeek = weekDays.some((w) => w.iso === d.iso);
            return (
              <button
                key={d.iso}
                type="button"
                className={`potion-mini-cal-day${d.inMonth ? '' : ' is-out'}${
                  isToday ? ' is-today' : ''
                }${isSelectedWeek && !isToday ? ' is-week' : ''}`}
                onClick={() => setAnchorDate(d.date)}
              >
                {d.date.getDate()}
              </button>
            );
          })}
        </div>

        <div className="potion-sidebar-divider" style={{ margin: '14px 0' }} />

        <div className="potion-section-header" style={{ padding: '0 4px 6px' }}>
          <span>{space.name} Calendars</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {CATEGORIES.map((cat) => (
            <label key={cat.id} className="potion-cal-cat-row">
              <input
                type="checkbox"
                checked={visibleCats[cat.id] !== false}
                onChange={() =>
                  setVisibleCats((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))
                }
              />
              <span className="potion-folder-dot" style={{ background: cat.hex }} />
              <span>{cat.label}</span>
            </label>
          ))}
        </div>
      </aside>

      {/* Center Cron Weekly Time-Grid */}
      <section className="potion-cal-main">
        <div className="potion-cal-topbar">
          <h2 className="potion-cal-month-title">{monthHeading}</h2>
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
            {/* Time Gutter */}
            <div className="potion-cal-gutter">
              {HOURS.map((h) => (
                <div key={h} className="potion-cal-hour-label">
                  {formatHour(h)}
                </div>
              ))}
            </div>

            {/* 7 Day Columns */}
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

      {/* Right Cron Context Panel */}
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

      {/* New Event Modal */}
      {draftSlot && (
        <div className="potion-modal-backdrop" onClick={() => setDraftSlot(null)}>
          <form
            className="potion-modal"
            style={{ maxWidth: 400 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateEvent}
          >
            <div className="potion-modal-header">
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 700 }}>Schedule Event</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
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
                className="potion-settings-search"
                placeholder="Event title…"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <select
                  className="potion-home-select"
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
                  className="potion-home-select"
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
