import React, { useMemo, useRef, useState } from 'react';
import type {
  BucketListItem,
  CuratedPlaylist,
  CurationGalleryCard,
  CurationProfile,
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
  BookOpenIcon,
  CalendarIcon,
  CheckCircleIcon,
  CloseIcon,
  HeadphonesIcon,
  ImageIcon,
  NetworkGraphIcon,
  PlusIcon,
  TrackerIcon,
  TrashIcon,
} from './Icons';

interface CurationViewProps {
  space: PotionSpace;
  curation: CurationStore;
  trackerItems: MediaTrackerItem[];
  tasks: PotionTask[];
  events: CalendarEvent[];
  availableNotes: { path: string; name: string }[];
  onChangeCuration: (next: CurationStore) => void;
  onOpenNote: (path: string) => void;
  onToggleTask: (taskId: string) => void;
  onFetchMetadata: (url: string) => Promise<LinkMetadata>;
  onNavigateView: (view: WorkspaceView) => void;
  onOpenDailyNote: (dateIso: string) => void;
}

type CenterTab = 'gallery' | 'wishlist' | 'bucket' | 'goals';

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
const MINI_HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];

function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatHourShort(h: number): string {
  if (h === 12) return '12PM';
  if (h > 12) return `${h - 12}PM`;
  return `${h}AM`;
}

function toEmbedUrl(raw?: string): { src: string; kind: 'spotify' | 'youtube' } | null {
  if (!raw?.trim()) return null;
  const u = raw.trim();
  const spot = /open\.spotify\.com\/(playlist|album|track|artist)\/([a-zA-Z0-9]+)/.exec(u);
  if (spot) {
    return {
      src: `https://open.spotify.com/embed/${spot[1]}/${spot[2]}?utm_source=generator&theme=0`,
      kind: 'spotify',
    };
  }
  const ytList = /[?&]list=([a-zA-Z0-9_-]+)/.exec(u);
  if (ytList) {
    return {
      src: `https://www.youtube.com/embed/videoseries?list=${ytList[1]}`,
      kind: 'youtube',
    };
  }
  const ytVid = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{6,})/.exec(u);
  if (ytVid) {
    return {
      src: `https://www.youtube.com/embed/${ytVid[1]}`,
      kind: 'youtube',
    };
  }
  return null;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export const CurationView: React.FC<CurationViewProps> = ({
  space,
  curation,
  trackerItems,
  tasks,
  events,
  availableNotes,
  onChangeCuration,
  onOpenNote,
  onToggleTask,
  onFetchMetadata,
  onNavigateView,
  onOpenDailyNote,
}) => {
  const today = new Date();
  const todayIso = toLocalIso(today);
  const todayKey = `${space.id}::${todayIso}`;
  const todayMood = curation.moods[todayKey];
  const profile: CurationProfile = curation.profile?.[space.id] || {};

  const [centerTab, setCenterTab] = useState<CenterTab>('gallery');

  // Inline editors / popovers
  const [editingCover, setEditingCover] = useState(false);
  const [coverUrlDraft, setCoverUrlDraft] = useState('');
  const [editingEmbed, setEditingEmbed] = useState(false);
  const [embedUrlDraft, setEmbedUrlDraft] = useState(profile.playlistEmbedUrl || '');
  const [editingSidePhoto, setEditingSidePhoto] = useState(false);
  const [sidePhotoDraft, setSidePhotoDraft] = useState('');

  // New Gallery Card modal
  const [addingCard, setAddingCard] = useState(false);
  const [cardTitle, setCardTitle] = useState('');
  const [cardImg, setCardImg] = useState('');
  const [cardLinkedPath, setCardLinkedPath] = useState('');
  const [cardUrl, setCardUrl] = useState('');

  // Inline Curation List Add Forms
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

  const coverFileRef = useRef<HTMLInputElement>(null);
  const sidePhotoFileRef = useRef<HTMLInputElement>(null);
  const cardImgFileRef = useRef<HTMLInputElement>(null);

  const updateProfile = (patch: Partial<CurationProfile>) => {
    onChangeCuration({
      ...curation,
      profile: {
        ...(curation.profile || {}),
        [space.id]: { ...profile, ...patch },
      },
    });
  };

  // Live-synced items from already-made Potion views
  const activeMedia = useMemo(
    () =>
      trackerItems
        .filter((i) => i.spaceId === space.id && i.status === 'in-progress')
        .slice(0, 4),
    [trackerItems, space.id]
  );

  const todayEvents = useMemo(
    () =>
      events
        .filter((e) => e.spaceId === space.id && e.date === todayIso)
        .sort((a, b) => a.startHour - b.startHour),
    [events, space.id, todayIso]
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
        .slice(0, 4),
    [tasks, space.id, todayIso]
  );

  const galleryCards = useMemo(
    () => (curation.galleryCards || []).filter((c) => c.spaceId === space.id),
    [curation.galleryCards, space.id]
  );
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

  const moodStrip = useMemo(() => {
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (13 - i));
      const iso = toLocalIso(d);
      return {
        iso,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        entry: curation.moods[`${space.id}::${iso}`],
      };
    });
  }, [curation.moods, space.id, todayIso]);

  const embedInfo = useMemo(() => toEmbedUrl(profile.playlistEmbedUrl), [profile.playlistEmbedUrl]);

  const setMoodForToday = (mood: MoodId) => {
    onChangeCuration({
      ...curation,
      moods: {
        ...curation.moods,
        [todayKey]: { dateIso: todayIso, mood, note: todayMood?.note || '' },
      },
    });
  };

  const handleAddGalleryCard = (e: React.FormEvent) => {
    e.preventDefault();
    const title = cardTitle.trim();
    if (!title) return;
    const nextCard: CurationGalleryCard = {
      id: `gc-${Date.now()}`,
      spaceId: space.id,
      title,
      imageUrl: cardImg.trim() || undefined,
      linkedPath: cardLinkedPath || undefined,
      url: cardUrl.trim() || undefined,
      createdAt: Date.now(),
    };
    onChangeCuration({
      ...curation,
      galleryCards: [...(curation.galleryCards || []), nextCard],
    });
    setCardTitle('');
    setCardImg('');
    setCardLinkedPath('');
    setCardUrl('');
    setAddingCard(false);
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
      // ignore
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

  const nowHourFloat = today.getHours() + today.getMinutes() / 60;
  const showMiniNow = nowHourFloat >= 7 && nowHourFloat <= 19;
  const miniNowTop = (nowHourFloat - 7) * 34;
  const nowLabel = today.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const monthYearLabel = today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const weekdayShort = today.toLocaleDateString('en-US', { weekday: 'short' });

  return (
    <main className="potion-workspace potion-hp-shell">
      <div className="potion-hp-scroll">
        {/* 1. Full-Bleed Editorial Cover Banner */}
        <div
          className={`potion-hp-cover${profile.coverUrl ? ' has-img' : ''}`}
          style={
            profile.coverUrl
              ? { backgroundImage: `url("${profile.coverUrl}")` }
              : undefined
          }
        >
          <div className="potion-hp-cover-actions">
            <button
              type="button"
              className="potion-hp-cover-btn"
              onClick={() => {
                setCoverUrlDraft(profile.coverUrl || '');
                setEditingCover((v) => !v);
              }}
            >
              <ImageIcon size={12} />
              <span>Change cover</span>
            </button>
            <input
              ref={coverFileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const dataUrl = await fileToDataUrl(f);
                updateProfile({ coverUrl: dataUrl });
                setEditingCover(false);
              }}
            />
          </div>

          {editingCover && (
            <div className="potion-hp-cover-popover" onClick={(e) => e.stopPropagation()}>
              <input
                type="url"
                className="potion-curate-inline-input"
                placeholder="Paste cover image URL…"
                value={coverUrlDraft}
                onChange={(e) => setCoverUrlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    updateProfile({ coverUrl: coverUrlDraft.trim() || undefined });
                    setEditingCover(false);
                  }
                }}
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="potion-cal-today-btn"
                  style={{ flex: 1 }}
                  onClick={() => coverFileRef.current?.click()}
                >
                  Upload image
                </button>
                <button
                  type="button"
                  className="potion-tasks-new-btn"
                  style={{ height: 28 }}
                  onClick={() => {
                    updateProfile({ coverUrl: coverUrlDraft.trim() || undefined });
                    setEditingCover(false);
                  }}
                >
                  Save
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 2. Centered Editorial Homepage Body */}
        <div className="potion-hp-body">
          {/* Editable Serif Page Title */}
          <input
            type="text"
            className="potion-hp-title"
            value={profile.title ?? 'my personal dashboard'}
            placeholder="my personal dashboard"
            onChange={(e) => updateProfile({ title: e.target.value })}
          />

          {/* Mantra / Intention Callout Strip */}
          <div className="potion-hp-callout">
            <span className="potion-hp-callout-bar" />
            <input
              type="text"
              className="potion-hp-callout-input"
              value={profile.mantra ?? ''}
              placeholder="Write a personal mantra, intention, or quote…"
              onChange={(e) => updateProfile({ mantra: e.target.value })}
            />
          </div>

          {/* 3. Three-Column Editorial Homepage Layout */}
          <div className="potion-hp-cols">
            {/* ── LEFT COLUMN: Soundtrack Player, Quick Links, Quote & Mood ── */}
            <aside className="potion-hp-left">
              {/* Embedded Spotify / YouTube Player Card */}
              <div className="potion-hp-player-card">
                {embedInfo ? (
                  <iframe
                    src={embedInfo.src}
                    title="Personal Soundtrack"
                    className="potion-hp-embed-frame"
                    style={{ height: embedInfo.kind === 'spotify' ? 232 : 176 }}
                    allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                    loading="lazy"
                  />
                ) : (
                  <div className="potion-hp-player-empty">
                    <HeadphonesIcon size={20} />
                    <div className="potion-hp-player-empty-title">Your Soundtrack</div>
                    <div className="potion-hp-player-empty-sub">
                      Embed a Spotify or YouTube playlist
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className="potion-hp-player-set"
                  onClick={() => {
                    setEmbedUrlDraft(profile.playlistEmbedUrl || '');
                    setEditingEmbed((v) => !v);
                  }}
                >
                  {embedInfo ? 'Change playlist' : '+ Set Spotify / YouTube'}
                </button>

                {editingEmbed && (
                  <div className="potion-hp-inline-pop">
                    <input
                      type="url"
                      autoFocus
                      className="potion-curate-inline-input"
                      placeholder="https://open.spotify.com/playlist/..."
                      value={embedUrlDraft}
                      onChange={(e) => setEmbedUrlDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          updateProfile({ playlistEmbedUrl: embedUrlDraft.trim() || undefined });
                          setEditingEmbed(false);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="potion-tasks-new-btn"
                      style={{ height: 28, alignSelf: 'flex-end' }}
                      onClick={() => {
                        updateProfile({ playlistEmbedUrl: embedUrlDraft.trim() || undefined });
                        setEditingEmbed(false);
                      }}
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>

              {/* Minimal Editorial Quick Links */}
              <nav className="potion-hp-quicklinks" aria-label="Quick links">
                <button
                  type="button"
                  className="potion-hp-qlink"
                  onClick={() => onOpenDailyNote(todayIso)}
                >
                  <BookOpenIcon size={13} />
                  <span>journal</span>
                </button>
                <button
                  type="button"
                  className="potion-hp-qlink"
                  onClick={() => onNavigateView('tasks')}
                >
                  <CheckCircleIcon size={13} />
                  <span>tasks</span>
                </button>
                <button
                  type="button"
                  className="potion-hp-qlink"
                  onClick={() => onNavigateView('tracker')}
                >
                  <TrackerIcon size={13} />
                  <span>media shelf</span>
                </button>
                <button
                  type="button"
                  className="potion-hp-qlink"
                  onClick={() => onNavigateView('connections')}
                >
                  <NetworkGraphIcon size={13} />
                  <span>connections</span>
                </button>
              </nav>

              {/* Editorial Serif Blockquote */}
              <div className="potion-hp-quote">
                <textarea
                  rows={4}
                  className="potion-hp-quote-input"
                  placeholder="Add a favorite quote, poem, or note to yourself…"
                  value={profile.quote ?? ''}
                  onChange={(e) => updateProfile({ quote: e.target.value })}
                />
              </div>

              {/* Compact Daily Mood Dots + 14-day Pixel Strip */}
              <div className="potion-hp-mood-box">
                <div className="potion-hp-mood-head">
                  <span>mood today</span>
                  {todayMood && (
                    <span style={{ color: MOOD_HEX[todayMood.mood], fontWeight: 600 }}>
                      {todayMood.mood}
                    </span>
                  )}
                </div>
                <div className="potion-hp-mood-dots">
                  {MOODS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      title={m.label}
                      className={`potion-hp-mood-dot${todayMood?.mood === m.id ? ' is-active' : ''}`}
                      style={{ background: m.color }}
                      onClick={() => setMoodForToday(m.id)}
                    />
                  ))}
                </div>
                <div className="potion-hp-mood-strip" title="Last 14 days — click to open Journal">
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
              </div>
            </aside>

            {/* ── CENTER COLUMN: Creative World 2×2 Photo Gallery + Curation Lists ── */}
            <section className="potion-hp-center">
              <div className="potion-hp-center-head">
                <input
                  type="text"
                  className="potion-hp-section-title"
                  value={profile.sectionTitle ?? 'my creative world'}
                  onChange={(e) => updateProfile({ sectionTitle: e.target.value })}
                />

                <div className="potion-hp-center-controls">
                  <div className="potion-tasks-segmented">
                    {(
                      [
                        ['gallery', 'World'],
                        ['wishlist', 'Wishlist'],
                        ['bucket', 'Bucket'],
                        ['goals', 'Goals'],
                      ] as [CenterTab, string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`potion-tasks-seg-btn${centerTab === id ? ' is-active' : ''}`}
                        onClick={() => setCenterTab(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="potion-tasks-new-btn"
                    style={{ height: 28, padding: '0 11px', fontSize: 12 }}
                    onClick={() => {
                      if (centerTab === 'gallery') setAddingCard(true);
                      else if (centerTab === 'wishlist') setAddingWish((v) => !v);
                      else if (centerTab === 'bucket') setAddingBucket((v) => !v);
                      else setAddingGoal((v) => !v);
                    }}
                  >
                    <PlusIcon size={12} />
                    <span>New</span>
                  </button>
                </div>
              </div>

              {/* TAB 1: Aesthetic 2×2 Photo Gallery + Live Media + Saved Playlists */}
              {centerTab === 'gallery' && (
                <>
                  <div className="potion-hp-gallery">
                    {/* User's custom pinned gallery cards */}
                    {galleryCards.map((card) => (
                      <div
                        key={card.id}
                        className="potion-hp-gcard"
                        onClick={() => {
                          if (card.linkedPath) onOpenNote(card.linkedPath);
                          else if (card.url) window.open(card.url, '_blank', 'noopener,noreferrer');
                        }}
                      >
                        <div className="potion-hp-gcard-img">
                          {card.imageUrl ? (
                            <img src={card.imageUrl} alt={card.title} />
                          ) : (
                            <ImageIcon size={20} />
                          )}
                          <button
                            type="button"
                            className="potion-hp-gcard-del"
                            title="Remove card"
                            onClick={(e) => {
                              e.stopPropagation();
                              onChangeCuration({
                                ...curation,
                                galleryCards: (curation.galleryCards || []).filter(
                                  (c) => c.id !== card.id
                                ),
                              });
                            }}
                          >
                            <CloseIcon size={10} />
                          </button>
                        </div>
                        <div className="potion-hp-gcard-cap">{card.title}</div>
                      </div>
                    ))}

                    {/* Live-fetched In Progress items from Media Tracker */}
                    {activeMedia.map((m) => (
                      <div
                        key={`live-${m.id}`}
                        className="potion-hp-gcard"
                        onClick={() => onNavigateView('tracker')}
                      >
                        <div className="potion-hp-gcard-img">
                          {m.coverUrl ? (
                            <img src={m.coverUrl} alt={m.title} />
                          ) : (
                            <TrackerIcon size={20} />
                          )}
                          <span className="potion-hp-gcard-badge">currently</span>
                        </div>
                        <div className="potion-hp-gcard-cap">{m.title}</div>
                      </div>
                    ))}
                  </div>

                  {/* Full-width subtle "+ New page / card" button (matching screenshot) */}
                  <button
                    type="button"
                    className="potion-hp-add-card-bar"
                    onClick={() => setAddingCard(true)}
                  >
                    <PlusIcon size={12} />
                    <span>New card</span>
                  </button>

                  {/* Bottom Horizontal Playlists Strip */}
                  <div className="potion-hp-playlists-strip">
                    <div className="potion-hp-strip-head">
                      <span>saved playlists</span>
                      <button
                        type="button"
                        className="potion-cal-seeall"
                        onClick={() => setAddingPlaylist((v) => !v)}
                      >
                        {addingPlaylist ? 'Close' : '+ Add'}
                      </button>
                    </div>

                    {addingPlaylist && (
                      <form
                        className="potion-curate-mini-form"
                        onSubmit={(e) => void handleAddPlaylist(e)}
                      >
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
                            placeholder="Title (auto-filled)"
                            value={plTitle}
                            onChange={(e) => setPlTitle(e.target.value)}
                          />
                          <input
                            type="text"
                            className="potion-curate-inline-input"
                            placeholder="Vibe"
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
                        Save your favorite playlists and mixes here.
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
                  </div>
                </>
              )}

              {/* TAB 2: Wishlist */}
              {centerTab === 'wishlist' && (
                <div className="potion-hp-list-panel">
                  {addingWish && (
                    <form
                      className="potion-curate-mini-form"
                      onSubmit={(e) => void handleAddWish(e)}
                    >
                      <input
                        type="url"
                        className="potion-curate-inline-input"
                        placeholder="Product URL (auto-fetches image & title)…"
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
                          style={{ maxWidth: 88 }}
                          placeholder="Price"
                          value={wishPrice}
                          onChange={(e) => setWishPrice(e.target.value)}
                        />
                        <select
                          className="potion-curate-inline-input"
                          style={{ maxWidth: 94 }}
                          value={wishPriority}
                          onChange={(e) =>
                            setWishPriority(e.target.value as WishlistItem['priority'])
                          }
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
                      Your wishlist is empty. Click <strong>+ New</strong> to save an item or link.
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
                </div>
              )}

              {/* TAB 3: Bucket List */}
              {centerTab === 'bucket' && (
                <div className="potion-hp-list-panel">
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
                          onChange={(e) =>
                            setBucketCat(e.target.value as BucketListItem['category'])
                          }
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
                      No bucket list items yet. Click <strong>+ New</strong> to add a dream or milestone.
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
                </div>
              )}

              {/* TAB 4: Goals */}
              {centerTab === 'goals' && (
                <div className="potion-hp-list-panel">
                  {addingGoal && (
                    <form className="potion-curate-mini-form" onSubmit={handleAddGoal}>
                      <div className="potion-curate-form-row">
                        <input
                          type="text"
                          autoFocus
                          className="potion-curate-inline-input"
                          placeholder="e.g. Run a 10K, Read 24 books…"
                          value={goalTitle}
                          onChange={(e) => setGoalTitle(e.target.value)}
                        />
                        <input
                          type="text"
                          className="potion-curate-inline-input"
                          style={{ maxWidth: 100 }}
                          placeholder="Target"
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
                      No goals yet. Click <strong>+ New</strong> to set a goal and track progress.
                    </div>
                  ) : (
                    <div className="potion-curate-list">
                      {goals.map((g) => (
                        <div key={g.id} className="potion-goal-row">
                          <div className="potion-goal-top">
                            <span className="potion-curate-row-title">{g.title}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              {g.targetDate && (
                                <span className="potion-curate-meta">{g.targetDate}</span>
                              )}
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
                                  item.id === g.id
                                    ? { ...item, progress: Number(e.target.value) }
                                    : item
                                ),
                              })
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* ── RIGHT COLUMN: Live Mini Day Timeline + Aesthetic Photo Frame ── */}
            <aside className="potion-hp-right">
              {/* Live Mini Day Schedule Widget */}
              <div className="potion-hp-mini-cal">
                <div className="potion-hp-mcal-head">
                  <button
                    type="button"
                    className="potion-hp-mcal-month"
                    onClick={() => onNavigateView('calendar')}
                  >
                    {monthYearLabel}
                  </button>
                  <button
                    type="button"
                    className="potion-icon-btn"
                    title="Open full Calendar"
                    onClick={() => onNavigateView('calendar')}
                  >
                    <CalendarIcon size={13} />
                  </button>
                </div>

                <div className="potion-hp-mcal-dayrow">
                  <span>{weekdayShort}</span>
                  <span className="potion-hp-mcal-daypill">{today.getDate()}</span>
                </div>

                {/* All-day synced today tasks */}
                {todayTasks.length > 0 && (
                  <div className="potion-hp-mcal-allday">
                    {todayTasks.map((t) => (
                      <div key={t.id} className="potion-hp-mcal-task">
                        <button
                          type="button"
                          className="potion-cal-task-chk"
                          style={{ width: 13, height: 13, flexBasis: 13, marginTop: 1 }}
                          onClick={() => onToggleTask(t.id)}
                        />
                        <span>{t.title}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Compact Hourly Timeline (7 AM – 6 PM) */}
                <div
                  className="potion-hp-mcal-timeline"
                  onClick={() => onNavigateView('calendar')}
                  title="Click to open full Calendar"
                >
                  {MINI_HOURS.map((h) => (
                    <div key={h} className="potion-hp-mcal-slot">
                      <span className="potion-hp-mcal-hour">{formatHourShort(h)}</span>
                      <span className="potion-hp-mcal-line" />
                    </div>
                  ))}

                  {showMiniNow && (
                    <div className="potion-hp-mcal-now" style={{ top: miniNowTop }}>
                      <span className="potion-hp-mcal-now-pill">{nowLabel}</span>
                      <span className="potion-hp-mcal-now-line" />
                    </div>
                  )}

                  {todayEvents.map((ev) => {
                    const top = Math.max(0, (ev.startHour - 7) * 34 + 1);
                    const height = Math.max(22, ev.durationHours * 34 - 3);
                    return (
                      <div
                        key={ev.id}
                        className={`potion-hp-mcal-ev color-${ev.color}`}
                        style={{ top, height }}
                      >
                        <div className="potion-hp-mcal-ev-title">{ev.title}</div>
                        <div className="potion-hp-mcal-ev-time">
                          {formatHourShort(ev.startHour)} –{' '}
                          {formatHourShort(ev.startHour + ev.durationHours)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Aesthetic Personal Photo Pin Frame */}
              <div className="potion-hp-photo-frame">
                {profile.sidePhotoUrl ? (
                  <img src={profile.sidePhotoUrl} alt="Personal pin" />
                ) : (
                  <div className="potion-hp-photo-empty">
                    <ImageIcon size={20} />
                    <span>Pin a personal photo</span>
                  </div>
                )}

                <button
                  type="button"
                  className="potion-hp-photo-btn"
                  onClick={() => {
                    setSidePhotoDraft(profile.sidePhotoUrl || '');
                    setEditingSidePhoto((v) => !v);
                  }}
                >
                  {profile.sidePhotoUrl ? 'Change' : '+ Add photo'}
                </button>

                <input
                  ref={sidePhotoFileRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const dataUrl = await fileToDataUrl(f);
                    updateProfile({ sidePhotoUrl: dataUrl });
                    setEditingSidePhoto(false);
                  }}
                />

                {editingSidePhoto && (
                  <div className="potion-hp-photo-pop" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="url"
                      className="potion-curate-inline-input"
                      placeholder="Paste photo URL…"
                      value={sidePhotoDraft}
                      onChange={(e) => setSidePhotoDraft(e.target.value)}
                    />
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="potion-cal-today-btn"
                        style={{ flex: 1 }}
                        onClick={() => sidePhotoFileRef.current?.click()}
                      >
                        Upload
                      </button>
                      <button
                        type="button"
                        className="potion-tasks-new-btn"
                        style={{ height: 28 }}
                        onClick={() => {
                          updateProfile({ sidePhotoUrl: sidePhotoDraft.trim() || undefined });
                          setEditingSidePhoto(false);
                        }}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
      </div>

      {/* Add Gallery Card Modal */}
      {addingCard && (
        <div className="potion-modal-backdrop" onClick={() => setAddingCard(false)}>
          <div className="potion-ev-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleAddGalleryCard} className="potion-ev-form">
              <div className="potion-ev-head">
                <input
                  type="text"
                  autoFocus
                  required
                  className="potion-ev-title-input"
                  placeholder="Card title (e.g. inspo, scripts, dreaming)…"
                  value={cardTitle}
                  onChange={(e) => setCardTitle(e.target.value)}
                />
                <button
                  type="button"
                  className="potion-icon-btn"
                  onClick={() => setAddingCard(false)}
                >
                  <CloseIcon size={12} />
                </button>
              </div>

              <label className="potion-ev-field">
                <span className="potion-ev-label">Cover image (URL or upload)</span>
                <div style={{ display: 'flex', gap: 7 }}>
                  <input
                    type="url"
                    className="potion-ev-input"
                    placeholder="https://..."
                    value={cardImg}
                    onChange={(e) => setCardImg(e.target.value)}
                  />
                  <button
                    type="button"
                    className="potion-cal-today-btn"
                    style={{ height: 36, flexShrink: 0 }}
                    onClick={() => cardImgFileRef.current?.click()}
                  >
                    Upload
                  </button>
                  <input
                    ref={cardImgFileRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const dataUrl = await fileToDataUrl(f);
                      setCardImg(dataUrl);
                    }}
                  />
                </div>
              </label>

              <label className="potion-ev-field">
                <span className="potion-ev-label">Link to an existing Potion doc (optional)</span>
                <select
                  className="potion-ev-input"
                  value={cardLinkedPath}
                  onChange={(e) => setCardLinkedPath(e.target.value)}
                >
                  <option value="">None</option>
                  {availableNotes.map((n) => (
                    <option key={n.path} value={n.path}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="potion-ev-field">
                <span className="potion-ev-label">Or external link (optional)</span>
                <input
                  type="url"
                  className="potion-ev-input"
                  placeholder="https://..."
                  value={cardUrl}
                  onChange={(e) => setCardUrl(e.target.value)}
                />
              </label>

              <div className="potion-ev-footer">
                <button
                  type="button"
                  className="potion-ev-cancel"
                  onClick={() => setAddingCard(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="potion-tasks-new-btn"
                  disabled={!cardTitle.trim()}
                >
                  Add Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
