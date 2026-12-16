import React, { useMemo, useRef, useState } from 'react';
import type {
  BucketListItem,
  CuratedPlace,
  CuratedPlaylist,
  CuratedQuote,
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
  CloseIcon,
  FileTextIcon,
  HeadphonesIcon,
  ImageIcon,
  PlusIcon,
  SearchIcon,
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

type CurationFolderId = 'mood' | 'playlists' | 'wishlist' | 'bucket' | 'goals' | 'quotes-places';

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

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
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

const MinimalFolderGlyph: React.FC<{ color: string }> = ({ color }) => (
  <svg
    className="potion-wf-folder-svg"
    viewBox="0 0 88 70"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M7 16C7 10.4772 11.4772 6 17 6H31.8C34.9 6 37.8 7.45 39.6 9.9L42.8 14.1C44.1 15.8 46.1 16.8 48.2 16.8H71C76.5228 16.8 81 21.2772 81 26.8V54C81 59.5228 76.5228 64 71 64H17C11.4772 64 7 59.5228 7 54V16Z"
      fill={`${color}18`}
      stroke={color}
      strokeWidth="4.2"
      strokeLinejoin="round"
    />
  </svg>
);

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

  const [openFolder, setOpenFolder] = useState<CurationFolderId | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMoreStrip, setShowMoreStrip] = useState(false);

  // Cover & Avatar popovers
  const [editingCover, setEditingCover] = useState(false);
  const [coverUrlDraft, setCoverUrlDraft] = useState('');
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [avatarUrlDraft, setAvatarUrlDraft] = useState('');

  // Folder item drafts
  const [plUrl, setPlUrl] = useState('');
  const [plTitle, setPlTitle] = useState('');
  const [plVibe, setPlVibe] = useState('');
  const [plBusy, setPlBusy] = useState(false);

  const [wishTitle, setWishTitle] = useState('');
  const [wishUrl, setWishUrl] = useState('');
  const [wishPrice, setWishPrice] = useState('');
  const [wishPriority, setWishPriority] = useState<WishlistItem['priority']>('want');
  const [wishBusy, setWishBusy] = useState(false);

  const [bucketTitle, setBucketTitle] = useState('');
  const [bucketCat, setBucketCat] = useState<BucketListItem['category']>('Travel');
  const [bucketYear, setBucketYear] = useState('');

  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');

  const [quoteText, setQuoteText] = useState('');
  const [quoteAuthor, setQuoteAuthor] = useState('');
  const [placeName, setPlaceName] = useState('');
  const [placeCity, setPlaceCity] = useState('');

  const coverFileRef = useRef<HTMLInputElement>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const updateProfile = (patch: Partial<CurationProfile>) => {
    onChangeCuration({
      ...curation,
      profile: {
        ...(curation.profile || {}),
        [space.id]: { ...profile, ...patch },
      },
    });
  };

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
  const quotes = useMemo(
    () => (curation.quotes || []).filter((q) => q.spaceId === space.id),
    [curation.quotes, space.id]
  );
  const places = useMemo(
    () => (curation.places || []).filter((p) => p.spaceId === space.id),
    [curation.places, space.id]
  );

  // Live-synced from existing Potion views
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
        .slice(0, 4),
    [tasks, space.id, todayIso]
  );

  const todayEventsCount = useMemo(
    () => events.filter((e) => e.spaceId === space.id && e.date === todayIso).length,
    [events, space.id, todayIso]
  );

  const moodStrip = useMemo(() => {
    return Array.from({ length: 28 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (27 - i));
      const iso = toLocalIso(d);
      return {
        iso,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        entry: curation.moods[`${space.id}::${iso}`],
      };
    });
  }, [curation.moods, space.id, todayIso]);

  // Unified search results for "What do you have in mind ?"
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: {
      id: string;
      label: string;
      sub: string;
      kind: 'doc' | 'media' | 'folder';
      run: () => void;
    }[] = [];

    for (const n of availableNotes) {
      if (n.name.toLowerCase().includes(q)) {
        results.push({
          id: `doc:${n.path}`,
          label: n.name,
          sub: 'Note / Canvas',
          kind: 'doc',
          run: () => {
            setSearchQuery('');
            onOpenNote(n.path);
          },
        });
      }
    }
    for (const m of trackerItems.filter((i) => i.spaceId === space.id)) {
      if (m.title.toLowerCase().includes(q)) {
        results.push({
          id: `media:${m.id}`,
          label: m.title,
          sub: `Tracker · ${m.category}`,
          kind: 'media',
          run: () => {
            setSearchQuery('');
            onNavigateView('tracker');
          },
        });
      }
    }
    for (const pl of playlists) {
      if (pl.title.toLowerCase().includes(q)) {
        results.push({
          id: `pl:${pl.id}`,
          label: pl.title,
          sub: 'Playlists',
          kind: 'folder',
          run: () => {
            setSearchQuery('');
            setOpenFolder('playlists');
          },
        });
      }
    }
    for (const w of wishlist) {
      if (w.title.toLowerCase().includes(q)) {
        results.push({
          id: `wish:${w.id}`,
          label: w.title,
          sub: 'Wishlist',
          kind: 'folder',
          run: () => {
            setSearchQuery('');
            setOpenFolder('wishlist');
          },
        });
      }
    }
    for (const b of bucketList) {
      if (b.title.toLowerCase().includes(q)) {
        results.push({
          id: `bkt:${b.id}`,
          label: b.title,
          sub: 'Bucket List',
          kind: 'folder',
          run: () => {
            setSearchQuery('');
            setOpenFolder('bucket');
          },
        });
      }
    }
    for (const g of goals) {
      if (g.title.toLowerCase().includes(q)) {
        results.push({
          id: `goal:${g.id}`,
          label: g.title,
          sub: `Goals · ${g.progress}%`,
          kind: 'folder',
          run: () => {
            setSearchQuery('');
            setOpenFolder('goals');
          },
        });
      }
    }
    return results.slice(0, 8);
  }, [
    searchQuery,
    availableNotes,
    trackerItems,
    space.id,
    playlists,
    wishlist,
    bucketList,
    goals,
    onOpenNote,
    onNavigateView,
  ]);

  const folders: { id: CurationFolderId; label: string; color: string; count: number }[] = [
    {
      id: 'mood',
      label: 'mood & vibe',
      color: '#52525b',
      count: Object.keys(curation.moods).filter((k) => k.startsWith(`${space.id}::`)).length,
    },
    {
      id: 'playlists',
      label: 'playlists',
      color: '#dc2626',
      count: playlists.length,
    },
    {
      id: 'wishlist',
      label: 'wishlist',
      color: '#2563eb',
      count: wishlist.filter((w) => !w.bought).length,
    },
    {
      id: 'bucket',
      label: 'bucket list',
      color: '#10b981',
      count: bucketList.length,
    },
    {
      id: 'goals',
      label: 'goals',
      color: '#7c3aed',
      count: goals.length,
    },
    {
      id: 'quotes-places',
      label: 'quotes & spots',
      color: '#d97706',
      count: quotes.length + places.length,
    },
  ];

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
  };

  const handleAddQuote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = quoteText.trim();
    if (!text) return;
    const item: CuratedQuote = {
      id: `qt-${Date.now()}`,
      spaceId: space.id,
      text,
      author: quoteAuthor.trim() || undefined,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, quotes: [item, ...(curation.quotes || [])] });
    setQuoteText('');
    setQuoteAuthor('');
  };

  const handleAddPlace = (e: React.FormEvent) => {
    e.preventDefault();
    const name = placeName.trim();
    if (!name) return;
    const item: CuratedPlace = {
      id: `plc-${Date.now()}`,
      spaceId: space.id,
      name,
      city: placeCity.trim() || undefined,
      visited: false,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, places: [item, ...(curation.places || [])] });
    setPlaceName('');
    setPlaceCity('');
  };

  const activeFolderMeta = folders.find((f) => f.id === openFolder) || null;
  const featuredEmbed = useMemo(
    () => (playlists[0]?.url ? toEmbedUrl(playlists[0].url) : null),
    [playlists]
  );

  return (
    <main className="potion-workspace potion-wf-shell">
      <div className="potion-wf-scroll">
        {/* 1. Full-Bleed Top Cover Banner */}
        <div
          className="potion-wf-cover"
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

        {/* 2. Centered Overlapping Circular Avatar + Name Pill */}
        <div className="potion-wf-hero">
          <div className="potion-wf-avatar-wrap">
            <button
              type="button"
              className="potion-wf-avatar"
              title="Click to change profile photo"
              onClick={() => {
                setAvatarUrlDraft(profile.avatarUrl || '');
                setEditingAvatar((v) => !v);
              }}
            >
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt="Avatar" />
              ) : (
                <span className="potion-wf-avatar-initial">
                  {(profile.title || space.name || 'P').trim().charAt(0).toUpperCase()}
                </span>
              )}
            </button>

            <input
              ref={avatarFileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const dataUrl = await fileToDataUrl(f);
                updateProfile({ avatarUrl: dataUrl });
                setEditingAvatar(false);
              }}
            />

            {editingAvatar && (
              <div className="potion-wf-avatar-pop" onClick={(e) => e.stopPropagation()}>
                <input
                  type="url"
                  className="potion-curate-inline-input"
                  placeholder="Paste avatar URL…"
                  value={avatarUrlDraft}
                  onChange={(e) => setAvatarUrlDraft(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="potion-cal-today-btn"
                    style={{ flex: 1 }}
                    onClick={() => avatarFileRef.current?.click()}
                  >
                    Upload
                  </button>
                  <button
                    type="button"
                    className="potion-tasks-new-btn"
                    style={{ height: 28 }}
                    onClick={() => {
                      updateProfile({ avatarUrl: avatarUrlDraft.trim() || undefined });
                      setEditingAvatar(false);
                    }}
                  >
                    Save
                  </button>
                </div>
              </div>
            )}
          </div>

          <input
            type="text"
            className="potion-wf-name-input"
            value={profile.title ?? `${space.name.toLowerCase()} space`}
            placeholder="your space name"
            onChange={(e) => updateProfile({ title: e.target.value })}
          />

          {/* 3. Centered Search / Capture Pill ("What do you have in mind ?") */}
          <div className="potion-wf-search-wrap">
            <div className="potion-wf-search-box">
              <input
                type="text"
                className="potion-wf-search-input"
                placeholder="What do you have in mind ?"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchResults.length > 0) {
                    searchResults[0].run();
                  } else if (e.key === 'Escape') {
                    setSearchQuery('');
                  }
                }}
              />
              {searchQuery ? (
                <button
                  type="button"
                  className="potion-icon-btn"
                  style={{ width: 22, height: 22 }}
                  onClick={() => setSearchQuery('')}
                >
                  <CloseIcon size={11} />
                </button>
              ) : (
                <SearchIcon size={17} />
              )}
            </div>

            {searchQuery.trim() && (
              <div className="potion-wf-search-results">
                {searchResults.length === 0 ? (
                  <div className="potion-wf-search-empty">
                    No matching notes, media, or curated items.
                  </div>
                ) : (
                  searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      className="potion-wf-search-item"
                      onClick={res.run}
                    >
                      {res.kind === 'media' ? (
                        <TrackerIcon size={13} />
                      ) : (
                        <FileTextIcon size={13} />
                      )}
                      <span className="potion-wf-search-label">{res.label}</span>
                      <span className="potion-wf-search-sub">{res.sub}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* 4. Main Centered Body: Quick Links Card + Colored Curation Folders */}
        <div className="potion-wf-stage">
          {!openFolder ? (
            <>
              <div className="potion-wf-main-row">
                {/* Left: Minimal Quick Links Card */}
                <aside className="potion-wf-quick-card">
                  <div className="potion-wf-quick-title">quick links</div>
                  <nav className="potion-wf-quick-list" aria-label="Quick links">
                    <button
                      type="button"
                      className="potion-wf-qbtn"
                      onClick={() => onOpenDailyNote(todayIso)}
                    >
                      <span className="potion-wf-qchev">&gt;</span>
                      <span>journal</span>
                    </button>
                    <button
                      type="button"
                      className="potion-wf-qbtn"
                      onClick={() => onNavigateView('tasks')}
                    >
                      <span className="potion-wf-qchev">&gt;</span>
                      <span>tasks</span>
                      {todayTasks.length > 0 && (
                        <span className="potion-wf-qcount">{todayTasks.length}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      className="potion-wf-qbtn"
                      onClick={() => onNavigateView('calendar')}
                    >
                      <span className="potion-wf-qchev">&gt;</span>
                      <span>calendar</span>
                      {todayEventsCount > 0 && (
                        <span className="potion-wf-qcount">{todayEventsCount}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      className="potion-wf-qbtn"
                      onClick={() => onNavigateView('tracker')}
                    >
                      <span className="potion-wf-qchev">&gt;</span>
                      <span>tracker</span>
                      {activeMedia.length > 0 && (
                        <span className="potion-wf-qcount">{activeMedia.length}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      className="potion-wf-qbtn"
                      onClick={() => onNavigateView('connections')}
                    >
                      <span className="potion-wf-qchev">&gt;</span>
                      <span>connections</span>
                    </button>
                    <button
                      type="button"
                      className="potion-wf-qbtn"
                      onClick={() => onNavigateView('all-docs')}
                    >
                      <span className="potion-wf-qchev">&gt;</span>
                      <span>all docs</span>
                    </button>
                  </nav>
                </aside>

                {/* Right: Color-Coded Curation Folders */}
                <section className="potion-wf-folders-grid" aria-label="Curation folders">
                  {folders.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      className="potion-wf-folder-tile"
                      onClick={() => setOpenFolder(folder.id)}
                    >
                      <div className="potion-wf-folder-icon-wrap">
                        <MinimalFolderGlyph color={folder.color} />
                        {folder.count > 0 && (
                          <span className="potion-wf-folder-badge">{folder.count}</span>
                        )}
                      </div>
                      <span className="potion-wf-folder-label">{folder.label}</span>
                    </button>
                  ))}
                </section>
              </div>

              {/* 5. Bottom Minimal "•••" Expand Toggle for Live Media & Today Strip */}
              <div className="potion-wf-dots-wrap">
                <button
                  type="button"
                  className={`potion-wf-dots-btn${showMoreStrip ? ' is-open' : ''}`}
                  title={showMoreStrip ? 'Hide live shelf' : 'Show Currently Into & Today'}
                  onClick={() => setShowMoreStrip((v) => !v)}
                >
                  •••
                </button>
              </div>

              {showMoreStrip && (
                <div className="potion-wf-more-panel">
                  <div className="potion-wf-more-col">
                    <div className="potion-wf-more-head">
                      <span>currently into</span>
                      <button
                        type="button"
                        className="potion-cal-seeall"
                        onClick={() => onNavigateView('tracker')}
                      >
                        Tracker
                      </button>
                    </div>
                    {activeMedia.length === 0 ? (
                      <div className="potion-curate-empty">
                        Mark items as In Progress in Tracker to show them here.
                      </div>
                    ) : (
                      <div className="potion-curate-media-strip">
                        {activeMedia.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            className="potion-curate-media-tile"
                            onClick={() => onNavigateView('tracker')}
                          >
                            <div className="potion-curate-media-poster">
                              {m.coverUrl ? (
                                <img src={m.coverUrl} alt={m.title} />
                              ) : (
                                <span>{m.title.slice(0, 2).toUpperCase()}</span>
                              )}
                            </div>
                            <div className="potion-curate-media-name">{m.title}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="potion-wf-more-col">
                    <div className="potion-wf-more-head">
                      <span>today&apos;s tasks</span>
                      <button
                        type="button"
                        className="potion-cal-seeall"
                        onClick={() => onNavigateView('tasks')}
                      >
                        See all
                      </button>
                    </div>
                    {todayTasks.length === 0 ? (
                      <div className="potion-curate-empty">All clear for today.</div>
                    ) : (
                      <div className="potion-curate-list">
                        {todayTasks.map((t) => (
                          <div key={t.id} className="potion-curate-check-row">
                            <button
                              type="button"
                              className="potion-cal-task-chk"
                              onClick={() => onToggleTask(t.id)}
                            />
                            <span className="potion-curate-row-title">{t.title}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* ── Opened Curation Folder View (clean inline panel with ← Back) ── */
            <div className="potion-wf-folder-panel">
              <div className="potion-wf-fp-head">
                <button
                  type="button"
                  className="potion-wf-fp-back"
                  onClick={() => setOpenFolder(null)}
                >
                  ← Back
                </button>
                <div className="potion-wf-fp-title">
                  <span
                    className="potion-curate-dot"
                    style={{ background: activeFolderMeta?.color || 'var(--accent)' }}
                  />
                  <span>{activeFolderMeta?.label}</span>
                </div>
              </div>

              {/* FOLDER: Mood & Vibe */}
              {openFolder === 'mood' && (
                <div className="potion-wf-fp-body">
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
                    placeholder="How are you feeling today? One-line memory…"
                    value={todayMood?.note || ''}
                    onChange={(e) => setMoodNoteForToday(e.target.value)}
                  />
                  <div className="potion-mood-pixels" title="Last 28 days — click to open Journal">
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
              )}

              {/* FOLDER: Playlists */}
              {openFolder === 'playlists' && (
                <div className="potion-wf-fp-body">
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
                        placeholder="Title (auto-filled from link)"
                        value={plTitle}
                        onChange={(e) => setPlTitle(e.target.value)}
                      />
                      <input
                        type="text"
                        className="potion-curate-inline-input"
                        placeholder="Vibe (Late Night, Gym…)"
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

                  {featuredEmbed && (
                    <iframe
                      src={featuredEmbed.src}
                      title="Featured Playlist"
                      className="potion-hp-embed-frame"
                      style={{
                        height: featuredEmbed.kind === 'spotify' ? 152 : 200,
                        borderRadius: 12,
                      }}
                      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                    />
                  )}

                  {playlists.length === 0 ? (
                    <div className="potion-curate-empty">No playlists saved yet.</div>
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
              )}

              {/* FOLDER: Wishlist */}
              {openFolder === 'wishlist' && (
                <div className="potion-wf-fp-body">
                  <form className="potion-curate-mini-form" onSubmit={(e) => void handleAddWish(e)}>
                    <input
                      type="url"
                      className="potion-curate-inline-input"
                      placeholder="Optional product URL (auto-fetches photo & title)…"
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
                        style={{ maxWidth: 90 }}
                        placeholder="Price"
                        value={wishPrice}
                        onChange={(e) => setWishPrice(e.target.value)}
                      />
                      <select
                        className="potion-curate-inline-input"
                        style={{ maxWidth: 96 }}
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

                  {wishlist.length === 0 ? (
                    <div className="potion-curate-empty">Your wishlist is empty.</div>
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

              {/* FOLDER: Bucket List */}
              {openFolder === 'bucket' && (
                <div className="potion-wf-fp-body">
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
                        style={{ maxWidth: 98 }}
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
                        style={{ maxWidth: 74 }}
                        placeholder="Year"
                        value={bucketYear}
                        onChange={(e) => setBucketYear(e.target.value)}
                      />
                      <button type="submit" className="potion-tasks-new-btn" style={{ height: 30 }}>
                        Add
                      </button>
                    </div>
                  </form>

                  {bucketList.length === 0 ? (
                    <div className="potion-curate-empty">No bucket list items yet.</div>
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

              {/* FOLDER: Goals */}
              {openFolder === 'goals' && (
                <div className="potion-wf-fp-body">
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
                        style={{ maxWidth: 110 }}
                        placeholder="Target"
                        value={goalTarget}
                        onChange={(e) => setGoalTarget(e.target.value)}
                      />
                      <button type="submit" className="potion-tasks-new-btn" style={{ height: 30 }}>
                        Add
                      </button>
                    </div>
                  </form>

                  {goals.length === 0 ? (
                    <div className="potion-curate-empty">No goals added yet.</div>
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

              {/* FOLDER: Quotes & Places */}
              {openFolder === 'quotes-places' && (
                <div className="potion-wf-fp-body">
                  <form className="potion-curate-mini-form" onSubmit={handleAddQuote}>
                    <div className="potion-curate-form-row">
                      <input
                        type="text"
                        className="potion-curate-inline-input"
                        placeholder="Save a favorite quote or line…"
                        value={quoteText}
                        onChange={(e) => setQuoteText(e.target.value)}
                      />
                      <input
                        type="text"
                        className="potion-curate-inline-input"
                        style={{ maxWidth: 130 }}
                        placeholder="Author / Source"
                        value={quoteAuthor}
                        onChange={(e) => setQuoteAuthor(e.target.value)}
                      />
                      <button type="submit" className="potion-tasks-new-btn" style={{ height: 30 }}>
                        <PlusIcon size={12} /> Quote
                      </button>
                    </div>
                  </form>

                  {quotes.length > 0 && (
                    <div className="potion-curate-list">
                      {quotes.map((q) => (
                        <div key={q.id} className="potion-curate-check-row">
                          <span
                            className="potion-curate-row-title"
                            style={{ fontFamily: 'var(--font-serif)', whiteSpace: 'normal' }}
                          >
                            &ldquo;{q.text}&rdquo;
                            {q.author ? ` — ${q.author}` : ''}
                          </span>
                          <button
                            type="button"
                            className="potion-task-del-btn"
                            onClick={() =>
                              onChangeCuration({
                                ...curation,
                                quotes: (curation.quotes || []).filter((item) => item.id !== q.id),
                              })
                            }
                          >
                            <TrashIcon size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <form className="potion-curate-mini-form" onSubmit={handleAddPlace}>
                    <div className="potion-curate-form-row">
                      <input
                        type="text"
                        className="potion-curate-inline-input"
                        placeholder="Add a café, spot, or place to visit…"
                        value={placeName}
                        onChange={(e) => setPlaceName(e.target.value)}
                      />
                      <input
                        type="text"
                        className="potion-curate-inline-input"
                        style={{ maxWidth: 130 }}
                        placeholder="City / Area"
                        value={placeCity}
                        onChange={(e) => setPlaceCity(e.target.value)}
                      />
                      <button type="submit" className="potion-tasks-new-btn" style={{ height: 30 }}>
                        <PlusIcon size={12} /> Spot
                      </button>
                    </div>
                  </form>

                  {places.length > 0 && (
                    <div className="potion-curate-list">
                      {places.map((p) => (
                        <div
                          key={p.id}
                          className={`potion-curate-check-row${p.visited ? ' is-done' : ''}`}
                        >
                          <button
                            type="button"
                            className={`potion-task-circle${p.visited ? ' is-checked' : ''}`}
                            style={{ width: 17, height: 17, flexBasis: 17 }}
                            onClick={() =>
                              onChangeCuration({
                                ...curation,
                                places: (curation.places || []).map((item) =>
                                  item.id === p.id ? { ...item, visited: !item.visited } : item
                                ),
                              })
                            }
                          >
                            {p.visited ? '✓' : ''}
                          </button>
                          <span className="potion-curate-row-title">{p.name}</span>
                          {p.city && <span className="potion-curate-meta">{p.city}</span>}
                          <button
                            type="button"
                            className="potion-task-del-btn"
                            onClick={() =>
                              onChangeCuration({
                                ...curation,
                                places: (curation.places || []).filter((item) => item.id !== p.id),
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
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
