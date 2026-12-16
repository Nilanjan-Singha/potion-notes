import React, { useMemo, useState } from 'react';
import type {
  BucketListItem,
  CuratedPlaylist,
  CurationStore,
  LinkMetadata,
  MediaTrackerItem,
  MoodId,
  PersonalGoal,
  PotionSpace,
  WishlistItem,
  WorkspaceView,
} from '../types';
import type { PotionTask } from './TasksView';
import type { CalendarEvent } from './CalendarView';
import {
  CalendarIcon,
  CloseIcon,
  HeadphonesIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
} from './Icons';

interface CurationViewProps {
  space: PotionSpace;
  curation: CurationStore;
  trackerItems: MediaTrackerItem[];
  tasks: PotionTask[];
  events: CalendarEvent[];
  onChangeCuration: (next: CurationStore) => void;
  onToggleTask: (taskId: string) => void;
  onFetchMetadata: (url: string) => Promise<LinkMetadata>;
  onNavigateView: (view: WorkspaceView) => void;
  onOpenDailyNote: (dateIso: string) => void;
}

const MOODS: { id: MoodId; label: string; color: string }[] = [
  { id: 'radiant', label: 'Radiant', color: '#f59e0b' },
  { id: 'focused', label: 'Focused', color: '#3b82f6' },
  { id: 'calm', label: 'Calm', color: '#10b981' },
  { id: 'electric', label: 'Electric', color: '#a855f7' },
  { id: 'meh', label: 'Meh', color: '#94a3b8' },
  { id: 'drained', label: 'Drained', color: '#f43f5e' },
];

const MOOD_HEX: Record<MoodId, string> = {
  radiant: '#f59e0b',
  focused: '#3b82f6',
  calm: '#10b981',
  electric: '#a855f7',
  meh: '#94a3b8',
  drained: '#f43f5e',
};

const BUCKET_CATS: BucketListItem['category'][] = ['Travel', 'Skill', 'Creative', 'Wild', 'Life'];

function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatHourShort(h: number): string {
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  const ampm = whole >= 12 ? 'PM' : 'AM';
  const h12 = whole % 12 || 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${ampm}`;
}

export const CurationView: React.FC<CurationViewProps> = ({
  space,
  curation,
  trackerItems,
  tasks,
  events,
  onChangeCuration,
  onToggleTask,
  onFetchMetadata,
  onNavigateView,
  onOpenDailyNote,
}) => {
  const todayIso = toLocalIso(new Date());
  const todayKey = `${space.id}::${todayIso}`;
  const todayMood = curation.moods[todayKey];

  // Inline add toggles & drafts
  const [addingPlaylist, setAddingPlaylist] = useState(false);
  const [plUrl, setPlUrl] = useState('');
  const [plTitle, setPlTitle] = useState('');
  const [plVibe, setPlVibe] = useState('');
  const [plBusy, setPlBusy] = useState(false);

  const [addingWish, setAddingWish] = useState(false);
  const [wishTitle, setWishTitle] = useState('');
  const [wishUrl, setWishUrl] = useState('');
  const [wishPrice, setWishPrice] = useState('');
  const [wishPriority, setWishPriority] = useState<WishlistItem['priority']>('want');
  const [wishBusy, setWishBusy] = useState(false);

  const [addingBucket, setAddingBucket] = useState(false);
  const [bucketTitle, setBucketTitle] = useState('');
  const [bucketCat, setBucketCat] = useState<BucketListItem['category']>('Travel');
  const [bucketYear, setBucketYear] = useState('');

  const [addingGoal, setAddingGoal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');

  // Live-synced data from already-built Potion views
  const activeMedia = useMemo(
    () =>
      trackerItems
        .filter((i) => i.spaceId === space.id && i.status === 'in-progress')
        .slice(0, 6),
    [trackerItems, space.id]
  );

  const todayTasks = useMemo(
    () =>
      tasks
        .filter(
          (t) =>
            t.spaceId === space.id &&
            t.column !== 'done' &&
            (!t.dueDate || t.dueDate <= todayIso)
        )
        .slice(0, 5),
    [tasks, space.id, todayIso]
  );

  const nextEvent = useMemo(() => {
    const now = new Date();
    const curHour = now.getHours() + now.getMinutes() / 60;
    const upcomingToday = events
      .filter((e) => e.spaceId === space.id && e.date === todayIso && e.startHour + e.durationHours > curHour)
      .sort((a, b) => a.startHour - b.startHour)[0];
    if (upcomingToday) return upcomingToday;
    return events
      .filter((e) => e.spaceId === space.id && e.date > todayIso)
      .sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.startHour - b.startHour))[0] || null;
  }, [events, space.id, todayIso]);

  // Space-scoped curation lists
  const playlists = useMemo(
    () => curation.playlists.filter((p) => p.spaceId === space.id),
    [curation.playlists, space.id]
  );
  const wishlist = useMemo(
    () => curation.wishlist.filter((w) => w.spaceId === space.id),
    [curation.wishlist, space.id]
  );
  const bucketList = useMemo(
    () => curation.bucketList.filter((b) => b.spaceId === space.id),
    [curation.bucketList, space.id]
  );
  const goals = useMemo(
    () => curation.goals.filter((g) => g.spaceId === space.id),
    [curation.goals, space.id]
  );

  // Last 28 days for Mood Pixels strip
  const moodStrip = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 28 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (27 - i));
      const iso = toLocalIso(d);
      const entry = curation.moods[`${space.id}::${iso}`];
      return {
        iso,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        entry,
      };
    });
  }, [curation.moods, space.id]);

  // Handlers
  const setMoodForToday = (mood: MoodId) => {
    onChangeCuration({
      ...curation,
      moods: {
        ...curation.moods,
        [todayKey]: { dateIso: todayIso, mood, note: todayMood?.note || '' },
      },
    });
  };

  const setMoodNoteForToday = (note: string) => {
    onChangeCuration({
      ...curation,
      moods: {
        ...curation.moods,
        [todayKey]: { dateIso: todayIso, mood: todayMood?.mood || 'calm', note },
      },
    });
  };

  const handleAddPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = plUrl.trim();
    const rawTitle = plTitle.trim();
    if (!rawUrl && !rawTitle) return;

    setPlBusy(true);
    let title = rawTitle;
    let coverUrl: string | undefined;
    try {
      if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
        const meta = await onFetchMetadata(rawUrl);
        if (!title && meta.title) title = meta.title;
        if (meta.image) coverUrl = meta.image;
      }
    } catch {
      // fallback to manual title
    } finally {
      setPlBusy(false);
    }

    const item: CuratedPlaylist = {
      id: `pl-${Date.now()}`,
      spaceId: space.id,
      title: title || rawUrl,
      url: rawUrl,
      coverUrl,
      vibe: plVibe.trim() || undefined,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, playlists: [item, ...curation.playlists] });
    setPlUrl('');
    setPlTitle('');
    setPlVibe('');
    setAddingPlaylist(false);
  };

  const handleAddWish = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = wishUrl.trim();
    const rawTitle = wishTitle.trim();
    if (!rawTitle && !rawUrl) return;

    setWishBusy(true);
    let title = rawTitle;
    let imageUrl: string | undefined;
    try {
      if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
        const meta = await onFetchMetadata(rawUrl);
        if (!title && meta.title) title = meta.title;
        if (meta.image) imageUrl = meta.image;
      }
    } catch {
      // ignore
    } finally {
      setWishBusy(false);
    }

    const item: WishlistItem = {
      id: `wish-${Date.now()}`,
      spaceId: space.id,
      title: title || rawUrl,
      url: rawUrl || undefined,
      imageUrl,
      price: wishPrice.trim() || undefined,
      priority: wishPriority,
      bought: false,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, wishlist: [item, ...curation.wishlist] });
    setWishTitle('');
    setWishUrl('');
    setWishPrice('');
    setWishPriority('want');
    setAddingWish(false);
  };

  const handleAddBucket = (e: React.FormEvent) => {
    e.preventDefault();
    const title = bucketTitle.trim();
    if (!title) return;
    const item: BucketListItem = {
      id: `bkt-${Date.now()}`,
      spaceId: space.id,
      title,
      category: bucketCat,
      targetYear: bucketYear.trim() || undefined,
      done: false,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, bucketList: [item, ...curation.bucketList] });
    setBucketTitle('');
    setBucketYear('');
    setAddingBucket(false);
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const title = goalTitle.trim();
    if (!title) return;
    const item: PersonalGoal = {
      id: `goal-${Date.now()}`,
      spaceId: space.id,
      title,
      progress: 0,
      targetDate: goalTarget.trim() || undefined,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, goals: [item, ...curation.goals] });
    setGoalTitle('');
    setGoalTarget('');
    setAddingGoal(false);
  };

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <main className="potion-workspace potion-curate-shell">
      {/* Minimal Top Bar */}
      <header className="potion-tasks-topbar">
        <div className="potion-tasks-title-group">
          <h1 className="potion-tasks-heading">Curation</h1>
          <span className="potion-tasks-open-count">{todayFormatted}</span>
        </div>

        <div className="potion-tasks-controls">
          <button
            type="button"
            className="potion-cal-today-btn"
            onClick={() => onOpenDailyNote(todayIso)}
          >
            Today&apos;s Journal
          </button>
        </div>
      </header>

      {/* Scrollable Bento Dashboard */}
      <div className="potion-curate-scroll">
        <div className="potion-curate-bento">
          {/* 1. Daily Mood & Vibe Log */}
          <section className="potion-curate-card span-6">
            <div className="potion-curate-card-head">
              <div className="potion-curate-card-title">
                <SparklesIcon size={14} />
                <span>Mood &amp; Vibe</span>
              </div>
              {todayMood && (
                <span className="potion-curate-pill">
                  <span
                    className="potion-curate-dot"
                    style={{ background: MOOD_HEX[todayMood.mood] }}
                  />
                  {MOODS.find((m) => m.id === todayMood.mood)?.label}
                </span>
              )}
            </div>

            <div className="potion-mood-row">
              {MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`potion-mood-chip${todayMood?.mood === m.id ? ' is-active' : ''}`}
                  onClick={() => setMoodForToday(m.id)}
                >
                  <span className="potion-curate-dot" style={{ background: m.color }} />
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            <input
              type="text"
              className="potion-curate-inline-input"
              placeholder="One-line vibe or highlight of today…"
              value={todayMood?.note || ''}
              onChange={(e) => setMoodNoteForToday(e.target.value)}
            />

            <div className="potion-mood-pixels" title="Last 28 days — click any day to open its Journal">
              {moodStrip.map((day) => (
                <button
                  key={day.iso}
                  type="button"
                  className={`potion-mood-px${day.iso === todayIso ? ' is-today' : ''}`}
                  style={
                    day.entry
                      ? { background: MOOD_HEX[day.entry.mood], borderColor: 'transparent' }
                      : undefined
                  }
                  title={`${day.label}${day.entry ? ` · ${day.entry.mood}` : ''}`}
                  onClick={() => onOpenDailyNote(day.iso)}
                />
              ))}
            </div>
          </section>

          {/* 2. Live Pulse from Tasks & Calendar */}
          <section className="potion-curate-card span-6">
            <div className="potion-curate-card-head">
              <div className="potion-curate-card-title">
                <CalendarIcon size={14} />
                <span>Today&apos;s Pulse</span>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="potion-cal-seeall"
                  onClick={() => onNavigateView('calendar')}
                >
                  Calendar
                </button>
                <button
                  type="button"
                  className="potion-cal-seeall"
                  onClick={() => onNavigateView('tasks')}
                >
                  Tasks
                </button>
              </div>
            </div>

            {nextEvent && (
              <button
                type="button"
                className="potion-curate-next-ev"
                onClick={() => onNavigateView('calendar')}
              >
                <span className="potion-curate-ev-tag">
                  {nextEvent.date === todayIso ? 'NEXT TODAY' : nextEvent.date}
                </span>
                <span className="potion-curate-ev-name">{nextEvent.title}</span>
                <span className="potion-curate-ev-time">{formatHourShort(nextEvent.startHour)}</span>
              </button>
            )}

            {todayTasks.length === 0 ? (
              <div className="potion-curate-empty">
                No open tasks due today.
              </div>
            ) : (
              <div className="potion-curate-list">
                {todayTasks.map((t) => (
                  <div key={t.id} className="potion-curate-check-row">
                    <button
                      type="button"
                      className="potion-cal-task-chk"
                      aria-label={`Complete ${t.title}`}
                      onClick={() => onToggleTask(t.id)}
                    />
                    <span className="potion-curate-row-title">{t.title}</span>
                    {t.category && <span className="potion-curate-meta">{t.category}</span>}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. Currently Into (Live from Media Tracker) */}
          <section className="potion-curate-card span-12">
            <div className="potion-curate-card-head">
              <div className="potion-curate-card-title">
                <span>Currently Into</span>
                <span className="potion-curate-count">{activeMedia.length}</span>
              </div>
              <button
                type="button"
                className="potion-cal-seeall"
                onClick={() => onNavigateView('tracker')}
              >
                Open Tracker
              </button>
            </div>

            {activeMedia.length === 0 ? (
              <div className="potion-curate-empty">
                Nothing in progress yet — mark a movie, book, game, or anime as{' '}
                <strong>In Progress</strong> in Tracker to showcase it here.
              </div>
            ) : (
              <div className="potion-curate-media-strip">
                {activeMedia.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="potion-curate-media-tile"
                    onClick={() => onNavigateView('tracker')}
                  >
                    <div className="potion-curate-media-poster">
                      {item.coverUrl ? (
                        <img src={item.coverUrl} alt={item.title} />
                      ) : (
                        <span>{item.title.slice(0, 2).toUpperCase()}</span>
                      )}
                    </div>
                    <div className="potion-curate-media-name">{item.title}</div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 4. Playlists & Heavy Rotation */}
          <section className="potion-curate-card span-6">
            <div className="potion-curate-card-head">
              <div className="potion-curate-card-title">
                <HeadphonesIcon size={14} />
                <span>Playlists</span>
                <span className="potion-curate-count">{playlists.length}</span>
              </div>
              <button
                type="button"
                className="potion-icon-btn"
                title="Add playlist"
                onClick={() => setAddingPlaylist((v) => !v)}
              >
                {addingPlaylist ? <CloseIcon size={11} /> : <PlusIcon size={13} />}
              </button>
            </div>

            {addingPlaylist && (
              <form className="potion-curate-mini-form" onSubmit={(e) => void handleAddPlaylist(e)}>
                <input
                  type="url"
                  className="potion-curate-inline-input"
                  placeholder="Paste Spotify, YouTube, or Apple Music URL…"
                  value={plUrl}
                  onChange={(e) => setPlUrl(e.target.value)}
                />
                <div className="potion-curate-form-row">
                  <input
                    type="text"
                    className="potion-curate-inline-input"
                    placeholder="Name (auto-filled from link)"
                    value={plTitle}
                    onChange={(e) => setPlTitle(e.target.value)}
                  />
                  <input
                    type="text"
                    className="potion-curate-inline-input"
                    placeholder="Vibe (e.g. Late Night)"
                    value={plVibe}
                    onChange={(e) => setPlVibe(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="potion-tasks-new-btn"
                    style={{ height: 30 }}
                    disabled={plBusy}
                  >
                    {plBusy ? '…' : 'Add'}
                  </button>
                </div>
              </form>
            )}

            {playlists.length === 0 ? (
              <div className="potion-curate-empty">
                Save your go-to playlists, albums, or mixes with cover art.
              </div>
            ) : (
              <div className="potion-curate-list">
                {playlists.map((pl) => (
                  <div key={pl.id} className="potion-curate-media-row">
                    <div className="potion-curate-thumb">
                      {pl.coverUrl ? (
                        <img src={pl.coverUrl} alt={pl.title} />
                      ) : (
                        <HeadphonesIcon size={13} />
                      )}
                    </div>
                    <a
                      href={pl.url || undefined}
                      target="_blank"
                      rel="noreferrer"
                      className="potion-curate-row-link"
                    >
                      <span className="potion-curate-row-title">{pl.title}</span>
                      {pl.vibe && <span className="potion-curate-meta">{pl.vibe}</span>}
                    </a>
                    <button
                      type="button"
                      className="potion-task-del-btn"
                      onClick={() =>
                        onChangeCuration({
                          ...curation,
                          playlists: curation.playlists.filter((p) => p.id !== pl.id),
                        })
                      }
                    >
                      <TrashIcon size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5. Personal Goals */}
          <section className="potion-curate-card span-6">
            <div className="potion-curate-card-head">
              <div className="potion-curate-card-title">
                <span>Goals</span>
                <span className="potion-curate-count">{goals.length}</span>
              </div>
              <button
                type="button"
                className="potion-icon-btn"
                title="Add goal"
                onClick={() => setAddingGoal((v) => !v)}
              >
                {addingGoal ? <CloseIcon size={11} /> : <PlusIcon size={13} />}
              </button>
            </div>

            {addingGoal && (
              <form className="potion-curate-mini-form" onSubmit={handleAddGoal}>
                <div className="potion-curate-form-row">
                  <input
                    type="text"
                    autoFocus
                    className="potion-curate-inline-input"
                    placeholder="e.g. Run a 10K, Ship Potion v2…"
                    value={goalTitle}
                    onChange={(e) => setGoalTitle(e.target.value)}
                  />
                  <input
                    type="text"
                    className="potion-curate-inline-input"
                    style={{ maxWidth: 110 }}
                    placeholder="Target (Q2)"
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(e.target.value)}
                  />
                  <button type="submit" className="potion-tasks-new-btn" style={{ height: 30 }}>
                    Add
                  </button>
                </div>
              </form>
            )}

            {goals.length === 0 ? (
              <div className="potion-curate-empty">
                Track personal goals and bump progress as you move closer.
              </div>
            ) : (
              <div className="potion-curate-list">
                {goals.map((g) => (
                  <div key={g.id} className="potion-goal-row">
                    <div className="potion-goal-top">
                      <span className="potion-curate-row-title">{g.title}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {g.targetDate && <span className="potion-curate-meta">{g.targetDate}</span>}
                        <span className="potion-goal-pct">{g.progress}%</span>
                        <button
                          type="button"
                          className="potion-task-del-btn"
                          onClick={() =>
                            onChangeCuration({
                              ...curation,
                              goals: curation.goals.filter((item) => item.id !== g.id),
                            })
                          }
                        >
                          <TrashIcon size={12} />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={g.progress}
                      className="potion-amb-slider"
                      onChange={(e) =>
                        onChangeCuration({
                          ...curation,
                          goals: curation.goals.map((item) =>
                            item.id === g.id ? { ...item, progress: Number(e.target.value) } : item
                          ),
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 6. Wishlist */}
          <section className="potion-curate-card span-6">
            <div className="potion-curate-card-head">
              <div className="potion-curate-card-title">
                <span>Wishlist</span>
                <span className="potion-curate-count">
                  {wishlist.filter((w) => !w.bought).length}
                </span>
              </div>
              <button
                type="button"
                className="potion-icon-btn"
                title="Add wishlist item"
                onClick={() => setAddingWish((v) => !v)}
              >
                {addingWish ? <CloseIcon size={11} /> : <PlusIcon size={13} />}
              </button>
            </div>

            {addingWish && (
              <form className="potion-curate-mini-form" onSubmit={(e) => void handleAddWish(e)}>
                <input
                  type="url"
                  className="potion-curate-inline-input"
                  placeholder="Optional product URL (auto-fetches image & title)…"
                  value={wishUrl}
                  onChange={(e) => setWishUrl(e.target.value)}
                />
                <div className="potion-curate-form-row">
                  <input
                    type="text"
                    className="potion-curate-inline-input"
                    placeholder="Item name"
                    value={wishTitle}
                    onChange={(e) => setWishTitle(e.target.value)}
                  />
                  <input
                    type="text"
                    className="potion-curate-inline-input"
                    style={{ maxWidth: 92 }}
                    placeholder="Price"
                    value={wishPrice}
                    onChange={(e) => setWishPrice(e.target.value)}
                  />
                  <select
                    className="potion-curate-inline-input"
                    style={{ maxWidth: 96 }}
                    value={wishPriority}
                    onChange={(e) => setWishPriority(e.target.value as WishlistItem['priority'])}
                  >
                    <option value="must">Must</option>
                    <option value="want">Want</option>
                    <option value="someday">Someday</option>
                  </select>
                  <button
                    type="submit"
                    className="potion-tasks-new-btn"
                    style={{ height: 30 }}
                    disabled={wishBusy}
                  >
                    {wishBusy ? '…' : 'Add'}
                  </button>
                </div>
              </form>
            )}

            {wishlist.length === 0 ? (
              <div className="potion-curate-empty">
                Save gear, books, clothes, or things you&apos;re eyeing.
              </div>
            ) : (
              <div className="potion-curate-list">
                {wishlist.map((w) => (
                  <div
                    key={w.id}
                    className={`potion-curate-media-row${w.bought ? ' is-done' : ''}`}
                  >
                    <button
                      type="button"
                      className={`potion-task-circle${w.bought ? ' is-checked' : ''}`}
                      style={{ width: 17, height: 17, flexBasis: 17 }}
                      aria-label={`Mark ${w.title} bought`}
                      onClick={() =>
                        onChangeCuration({
                          ...curation,
                          wishlist: curation.wishlist.map((item) =>
                            item.id === w.id ? { ...item, bought: !item.bought } : item
                          ),
                        })
                      }
                    >
                      {w.bought ? '✓' : ''}
                    </button>
                    {w.imageUrl && (
                      <div className="potion-curate-thumb">
                        <img src={w.imageUrl} alt={w.title} />
                      </div>
                    )}
                    <a
                      href={w.url || undefined}
                      target="_blank"
                      rel="noreferrer"
                      className="potion-curate-row-link"
                    >
                      <span className="potion-curate-row-title">{w.title}</span>
                      <span className="potion-curate-meta">
                        {w.priority.toUpperCase()}
                        {w.price ? ` · ${w.price}` : ''}
                      </span>
                    </a>
                    <button
                      type="button"
                      className="potion-task-del-btn"
                      onClick={() =>
                        onChangeCuration({
                          ...curation,
                          wishlist: curation.wishlist.filter((item) => item.id !== w.id),
                        })
                      }
                    >
                      <TrashIcon size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 7. Bucket List */}
          <section className="potion-curate-card span-6">
            <div className="potion-curate-card-head">
              <div className="potion-curate-card-title">
                <span>Bucket List</span>
                <span className="potion-curate-count">
                  {bucketList.filter((b) => b.done).length}/{bucketList.length}
                </span>
              </div>
              <button
                type="button"
                className="potion-icon-btn"
                title="Add bucket list item"
                onClick={() => setAddingBucket((v) => !v)}
              >
                {addingBucket ? <CloseIcon size={11} /> : <PlusIcon size={13} />}
              </button>
            </div>

            {addingBucket && (
              <form className="potion-curate-mini-form" onSubmit={handleAddBucket}>
                <div className="potion-curate-form-row">
                  <input
                    type="text"
                    autoFocus
                    className="potion-curate-inline-input"
                    placeholder="e.g. See Northern Lights, Learn Japanese…"
                    value={bucketTitle}
                    onChange={(e) => setBucketTitle(e.target.value)}
                  />
                  <select
                    className="potion-curate-inline-input"
                    style={{ maxWidth: 96 }}
                    value={bucketCat}
                    onChange={(e) => setBucketCat(e.target.value as BucketListItem['category'])}
                  >
                    {BUCKET_CATS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className="potion-curate-inline-input"
                    style={{ maxWidth: 72 }}
                    placeholder="Year"
                    value={bucketYear}
                    onChange={(e) => setBucketYear(e.target.value)}
                  />
                  <button type="submit" className="potion-tasks-new-btn" style={{ height: 30 }}>
                    Add
                  </button>
                </div>
              </form>
            )}

            {bucketList.length === 0 ? (
              <div className="potion-curate-empty">
                Collect places to visit, skills to learn, and life milestones.
              </div>
            ) : (
              <div className="potion-curate-list">
                {bucketList.map((b) => (
                  <div
                    key={b.id}
                    className={`potion-curate-check-row${b.done ? ' is-done' : ''}`}
                  >
                    <button
                      type="button"
                      className={`potion-task-circle${b.done ? ' is-checked' : ''}`}
                      style={{ width: 17, height: 17, flexBasis: 17 }}
                      aria-label={`Complete ${b.title}`}
                      onClick={() =>
                        onChangeCuration({
                          ...curation,
                          bucketList: curation.bucketList.map((item) =>
                            item.id === b.id ? { ...item, done: !item.done } : item
                          ),
                        })
                      }
                    >
                      {b.done ? '✓' : ''}
                    </button>
                    <span className="potion-curate-row-title">{b.title}</span>
                    <span className="potion-task-meta-tag">{b.category}</span>
                    {b.targetYear && <span className="potion-curate-meta">{b.targetYear}</span>}
                    <button
                      type="button"
                      className="potion-task-del-btn"
                      onClick={() =>
                        onChangeCuration({
                          ...curation,
                          bucketList: curation.bucketList.filter((item) => item.id !== b.id),
                        })
                      }
                    >
                      <TrashIcon size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};
