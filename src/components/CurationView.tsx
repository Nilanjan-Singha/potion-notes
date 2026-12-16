import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BucketListItem,
  CuratedPlace,
  CuratedPlaylist,
  CuratedQuote,
  CurationProfile,
  CurationStore,
  CustomCurationFolder,
  LinkMetadata,
  MediaTrackerItem,
  MoodId,
  PastelFolderTone,
  PersonalGoal,
  PotionSpace,
  WishlistItem,
  WorkspaceView,
} from '../types';
import type { PotionTask } from './TasksView';
import type { PotionReminder } from './RemindersView';
import type { CalendarEvent } from './CalendarView';
import {
  BellIcon,
  CalendarIcon,
  CheckCircleIcon,
  CloseIcon,
  EditPencilIcon,
  GridIcon,
  HeadphonesIcon,
  ImageIcon,
  PlusIcon,
  TableIcon,
  TrackerIcon,
  TrashIcon,
} from './Icons';

interface CurationViewProps {
  space: PotionSpace;
  curation: CurationStore;
  trackerItems: MediaTrackerItem[];
  tasks: PotionTask[];
  reminders: PotionReminder[];
  events: CalendarEvent[];
  availableNotes: { path: string; name: string }[];
  onChangeCuration: (next: CurationStore) => void;
  onOpenNote: (path: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleReminder: (remId: string) => void;
  onFetchMetadata: (url: string) => Promise<LinkMetadata>;
  onNavigateView: (view: WorkspaceView) => void;
  onOpenDailyNote: (dateIso: string) => void;
}

type CurationFolderId =
  | 'mood'
  | 'playlists'
  | 'wishlist'
  | 'bucket'
  | 'goals'
  | 'quotes-places'
  | `custom:${string}`;

const PASTEL_TONES: { id: PastelFolderTone; label: string; hex: string }[] = [
  { id: 'blush', label: 'Blush', hex: '#f5b3c4' },
  { id: 'sage', label: 'Sage', hex: '#82ad9d' },
  { id: 'peach', label: 'Peach', hex: '#f8c486' },
  { id: 'butter', label: 'Butter', hex: '#f2d588' },
  { id: 'lavender', label: 'Lavender', hex: '#eeb2f5' },
  { id: 'sky', label: 'Sky', hex: '#b3e0f7' },
];

const REM_DOT_HEX: Record<string, string> = {
  amber: '#f59e0b',
  rose: '#f43f5e',
  sky: '#38bdf8',
  emerald: '#10b981',
  violet: '#a855f7',
};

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

const TuckedFolderCollage: React.FC<{
  id: CurationFolderId;
  images?: string[];
  accentColor: string;
}> = ({ id, images = [], accentColor }) => {
  const validImgs = images.filter(Boolean).slice(0, 3);

  // If user uploaded custom collage images for ANY folder, render them cleanly as tucked polaroids!
  if (validImgs.length > 0 && id !== 'playlists' && id !== 'wishlist') {
    return (
      <div className="potion-tuck-items" aria-hidden="true">
        {validImgs[1] && (
          <div className="potion-tuck-piece p-left is-polaroid">
            <img src={validImgs[1]} alt="" />
          </div>
        )}
        <div className="potion-tuck-piece p-center is-polaroid">
          <img src={validImgs[0]} alt="" />
        </div>
        {validImgs[2] && (
          <div className="potion-tuck-piece p-right is-polaroid">
            <img src={validImgs[2]} alt="" />
          </div>
        )}
      </div>
    );
  }

  if (id === 'playlists') {
    return (
      <div className="potion-tuck-items" aria-hidden="true">
        <div className="potion-tuck-piece p-left is-vinyl">
          <div className="potion-tuck-vinyl-disc">
            <span className="potion-tuck-vinyl-core" style={{ background: accentColor }} />
          </div>
        </div>
        <div className="potion-tuck-piece p-center is-polaroid">
          {validImgs[0] ? (
            <img src={validImgs[0]} alt="" />
          ) : (
            <div className="potion-tuck-mini-art" style={{ background: 'linear-gradient(135deg,#fda4af,#fb7185)' }}>
              <HeadphonesIcon size={18} />
            </div>
          )}
        </div>
        <div className="potion-tuck-piece p-right is-ticket">
          {validImgs[1] ? (
            <img src={validImgs[1]} alt="" />
          ) : (
            <div className="potion-tuck-lines">
              <span style={{ width: '72%' }} />
              <span style={{ width: '54%' }} />
              <span style={{ width: '82%' }} />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (id === 'wishlist') {
    return (
      <div className="potion-tuck-items" aria-hidden="true">
        <div className="potion-tuck-piece p-left is-polaroid">
          {validImgs[0] ? (
            <img src={validImgs[0]} alt="" />
          ) : (
            <div className="potion-tuck-mini-art" style={{ background: 'linear-gradient(135deg,#93c5fd,#60a5fa)' }}>
              ★
            </div>
          )}
        </div>
        <div className="potion-tuck-piece p-center is-polaroid">
          {validImgs[1] ? (
            <img src={validImgs[1]} alt="" />
          ) : (
            <div className="potion-tuck-tag-card">
              <span className="potion-tuck-tag-hole" />
              <span className="potion-tuck-tag-txt">WISH</span>
            </div>
          )}
        </div>
        <div className="potion-tuck-piece p-right is-ticket">
          {validImgs[2] ? (
            <img src={validImgs[2]} alt="" />
          ) : (
            <div className="potion-tuck-lines">
              <span style={{ width: '68%' }} />
              <span style={{ width: '48%' }} />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (id === 'mood') {
    return (
      <div className="potion-tuck-items" aria-hidden="true">
        <div className="potion-tuck-piece p-left is-swatch">
          <span style={{ background: '#f59e0b' }} />
          <span style={{ background: '#10b981' }} />
          <span style={{ background: '#a855f7' }} />
        </div>
        <div className="potion-tuck-piece p-center is-polaroid">
          <div className="potion-tuck-mini-art" style={{ background: 'linear-gradient(135deg,#fbcfe8,#f472b6)' }}>
            ☾
          </div>
        </div>
        <div className="potion-tuck-piece p-right is-ticket">
          <div className="potion-tuck-lines">
            <span style={{ width: '76%' }} />
            <span style={{ width: '58%' }} />
            <span style={{ width: '64%' }} />
          </div>
        </div>
      </div>
    );
  }

  if (id === 'bucket') {
    return (
      <div className="potion-tuck-items" aria-hidden="true">
        <div className="potion-tuck-piece p-left is-ticket">
          <div className="potion-tuck-stamp">✈</div>
        </div>
        <div className="potion-tuck-piece p-center is-polaroid">
          <div className="potion-tuck-mini-art" style={{ background: 'linear-gradient(135deg,#a7f3d0,#34d399)' }}>
            ✦
          </div>
        </div>
        <div className="potion-tuck-piece p-right is-ticket">
          <div className="potion-tuck-lines">
            <span style={{ width: '80%' }} />
            <span style={{ width: '55%' }} />
          </div>
        </div>
      </div>
    );
  }

  if (id === 'goals') {
    return (
      <div className="potion-tuck-items" aria-hidden="true">
        <div className="potion-tuck-piece p-left is-ticket">
          <div className="potion-tuck-lines">
            <span style={{ width: '70%' }} />
            <span style={{ width: '85%' }} />
          </div>
        </div>
        <div className="potion-tuck-piece p-center is-polaroid">
          <div className="potion-tuck-mini-art" style={{ background: 'linear-gradient(135deg,#e9d5ff,#c084fc)' }}>
            ◎
          </div>
        </div>
        <div className="potion-tuck-piece p-right is-ticket">
          <div className="potion-tuck-stamp">✓</div>
        </div>
      </div>
    );
  }

  return (
    <div className="potion-tuck-items" aria-hidden="true">
      <div className="potion-tuck-piece p-left is-ticket">
        <div className="potion-tuck-stamp">“ ”</div>
      </div>
      <div className="potion-tuck-piece p-center is-polaroid">
        <div className="potion-tuck-mini-art" style={{ background: 'linear-gradient(135deg,#fde68a,#f59e0b)' }}>
          ⌖
        </div>
      </div>
      <div className="potion-tuck-piece p-right is-ticket">
        <div className="potion-tuck-lines">
          <span style={{ width: '74%' }} />
          <span style={{ width: '50%' }} />
        </div>
      </div>
    </div>
  );
};

export const CurationView: React.FC<CurationViewProps> = ({
  space,
  curation,
  trackerItems,
  tasks,
  reminders,
  events,
  onChangeCuration,
  onToggleTask,
  onToggleReminder,
  onFetchMetadata,
  onNavigateView,
  onOpenDailyNote,
}) => {
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNowDate(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const today = nowDate;
  const todayIso = toLocalIso(today);
  const todayKey = `${space.id}::${todayIso}`;
  const todayMood = curation.moods[todayKey];
  const profile: CurationProfile = curation.profile?.[space.id] || {};

  const [openFolder, setOpenFolder] = useState<CurationFolderId | null>(null);
  const [folderLayout, setFolderLayout] = useState<'gallery' | 'table'>('gallery');

  // Folder Create / Customize Modal state
  const [folderModalMode, setFolderModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingFolderId, setEditingFolderId] = useState<CurationFolderId | null>(null);
  const [folderNameDraft, setFolderNameDraft] = useState('');
  const [folderToneDraft, setFolderToneDraft] = useState<PastelFolderTone>('sky');
  const [folderCustomColorDraft, setFolderCustomColorDraft] = useState('');
  const [folderImagesDraft, setFolderImagesDraft] = useState<string[]>([]);

  // Custom Folder item drafts
  const [customItemText, setCustomItemText] = useState('');
  const [customItemUrl, setCustomItemUrl] = useState('');
  const [customItemBusy, setCustomItemBusy] = useState(false);

  // Multi-song Spotify / Music Modal state
  const [songsModalOpen, setSongsModalOpen] = useState(false);
  const [activeSongIdx, setActiveSongIdx] = useState(0);
  const [songUrlDraft, setSongUrlDraft] = useState('');
  const [songTitleDraft, setSongTitleDraft] = useState('');
  const [songArtistDraft, setSongArtistDraft] = useState('');
  const [songBusy, setSongBusy] = useState(false);
  const [spotifyPlaying, setSpotifyPlaying] = useState(false);

  const folderImgInputRef = useRef<HTMLInputElement>(null);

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
  const customFolders = useMemo(
    () => (curation.customFolders || []).filter((f) => f.spaceId === space.id),
    [curation.customFolders, space.id]
  );

  // Live-synced from existing Potion views
  const watchlistMedia = useMemo(
    () =>
      trackerItems
        .filter((i) => i.spaceId === space.id && (i.status === 'in-progress' || i.status === 'planned'))
        .sort((a, b) => (a.status === 'in-progress' && b.status !== 'in-progress' ? -1 : 1))
        .slice(0, 4),
    [trackerItems, space.id]
  );

  const todayTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.spaceId === space.id && t.column !== 'done')
        .slice(0, 4),
    [tasks, space.id]
  );

  const activeReminders = useMemo(
    () =>
      reminders
        .filter((r) => r.spaceId === space.id && !r.done)
        .slice(0, 4),
    [reminders, space.id]
  );

  const upcomingEvents = useMemo(
    () =>
      events
        .filter((e) => e.spaceId === space.id && e.date >= todayIso)
        .sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.startHour - b.startHour))
        .slice(0, 4),
    [events, space.id, todayIso]
  );

  const safeSongIdx = playlists.length > 0 ? activeSongIdx % playlists.length : 0;
  const currentSong = playlists[safeSongIdx] || null;
  const dashboardSpotifyEmbed = useMemo(() => {
    const raw = currentSong?.url || profile.playlistEmbedUrl;
    return raw ? toEmbedUrl(raw) : null;
  }, [currentSong, profile.playlistEmbedUrl]);

  const handleAddSongToPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = songUrlDraft.trim();
    const rawTitle = songTitleDraft.trim();
    if (!rawUrl && !rawTitle) return;
    setSongBusy(true);
    let title = rawTitle;
    let artist = songArtistDraft.trim();
    let coverUrl: string | undefined;
    try {
      if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
        const meta = await onFetchMetadata(rawUrl);
        if (!title && meta.title) {
          title = meta.title.replace(/\s*[-–|]\s*(Spotify|YouTube).*$/i, '').trim();
        }
        if (!artist) artist = meta.author || meta.siteName || '';
        if (meta.image) coverUrl = meta.image;
      }
    } catch {
      // ignore
    } finally {
      setSongBusy(false);
    }
    const item: CuratedPlaylist = {
      id: `pl-${Date.now()}`,
      spaceId: space.id,
      title: title || rawUrl,
      url: rawUrl,
      coverUrl,
      vibe: artist || undefined,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, playlists: [item, ...curation.playlists] });
    setActiveSongIdx(0);
    setSongUrlDraft('');
    setSongTitleDraft('');
    setSongArtistDraft('');
  };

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

  const baseFolders: {
    id: CurationFolderId;
    label: string;
    tone: PastelFolderTone;
    color: string;
    count: number;
    images?: string[];
  }[] = [
    {
      id: 'mood',
      label: 'Mood & Vibe',
      tone: 'blush',
      color: '#f472b6',
      count: Object.keys(curation.moods).filter((k) => k.startsWith(`${space.id}::`)).length,
    },
    {
      id: 'playlists',
      label: 'Playlists',
      tone: 'sage',
      color: '#6b9b88',
      count: playlists.length,
      images: playlists.map((p) => p.coverUrl || '').filter(Boolean),
    },
    {
      id: 'wishlist',
      label: 'Wishlist',
      tone: 'peach',
      color: '#f59e0b',
      count: wishlist.filter((w) => !w.bought).length,
      images: wishlist.map((w) => w.imageUrl || '').filter(Boolean),
    },
    {
      id: 'bucket',
      label: 'Bucket List',
      tone: 'butter',
      color: '#eab308',
      count: bucketList.length,
    },
    {
      id: 'goals',
      label: 'Goals',
      tone: 'lavender',
      color: '#d946ef',
      count: goals.length,
    },
    {
      id: 'quotes-places',
      label: 'Quotes & Spots',
      tone: 'sky',
      color: '#38bdf8',
      count: quotes.length + places.length,
    },
    ...customFolders.map((cf) => ({
      id: `custom:${cf.id}` as CurationFolderId,
      label: cf.label,
      tone: cf.tone,
      color: cf.customColor || PASTEL_TONES.find((t) => t.id === cf.tone)?.hex || '#38bdf8',
      count: cf.items.length,
      images:
        cf.images && cf.images.length > 0
          ? cf.images
          : cf.items.map((it) => it.imageUrl || '').filter(Boolean),
    })),
  ];

  // Apply user customizations (name, color, uploaded images) to ALL folders!
  const folders = baseFolders.map((f) => {
    const ov = curation.folderOverrides?.[`${space.id}::${f.id}`];
    const cf = f.id.startsWith('custom:')
      ? customFolders.find((x) => `custom:${x.id}` === f.id)
      : null;
    const tone = ov?.tone || cf?.tone || f.tone;
    const customColor = ov?.customColor ?? cf?.customColor;
    const images =
      ov?.images && ov.images.length > 0
        ? ov.images
        : cf?.images && cf.images.length > 0
        ? cf.images
        : f.images;
    return {
      ...f,
      label: ov?.label || f.label,
      tone,
      customColor,
      color: customColor || PASTEL_TONES.find((t) => t.id === tone)?.hex || f.color,
      images,
    };
  });

  const openCreateFolderModal = () => {
    setFolderModalMode('create');
    setEditingFolderId(null);
    setFolderNameDraft('');
    setFolderToneDraft('sky');
    setFolderCustomColorDraft('');
    setFolderImagesDraft([]);
  };

  const openCustomizeFolderModal = (folder: (typeof folders)[number]) => {
    setFolderModalMode('edit');
    setEditingFolderId(folder.id);
    setFolderNameDraft(folder.label);
    setFolderToneDraft(folder.tone);
    setFolderCustomColorDraft(folder.customColor || '');
    setFolderImagesDraft(folder.images || []);
  };

  const handleSaveFolderModal = (e: React.FormEvent) => {
    e.preventDefault();
    const label = folderNameDraft.trim();
    if (!label) return;

    if (folderModalMode === 'create') {
      const created: CustomCurationFolder = {
        id: `cf-${Date.now()}`,
        spaceId: space.id,
        label,
        tone: folderToneDraft,
        customColor: folderCustomColorDraft || undefined,
        images: folderImagesDraft.length > 0 ? folderImagesDraft : undefined,
        items: [],
        createdAt: Date.now(),
      };
      onChangeCuration({
        ...curation,
        customFolders: [...(curation.customFolders || []), created],
      });
    } else if (folderModalMode === 'edit' && editingFolderId) {
      if (editingFolderId.startsWith('custom:')) {
        const cfId = editingFolderId.slice('custom:'.length);
        onChangeCuration({
          ...curation,
          customFolders: (curation.customFolders || []).map((f) =>
            f.id === cfId
              ? {
                  ...f,
                  label,
                  tone: folderToneDraft,
                  customColor: folderCustomColorDraft || undefined,
                  images: folderImagesDraft.length > 0 ? folderImagesDraft : undefined,
                }
              : f
          ),
        });
      } else {
        const key = `${space.id}::${editingFolderId}`;
        onChangeCuration({
          ...curation,
          folderOverrides: {
            ...(curation.folderOverrides || {}),
            [key]: {
              label,
              tone: folderToneDraft,
              customColor: folderCustomColorDraft || undefined,
              images: folderImagesDraft.length > 0 ? folderImagesDraft : undefined,
            },
          },
        });
      }
    }
    setFolderModalMode(null);
    setEditingFolderId(null);
  };

  const handleAddCustomItem = async (folderId: string, e: React.FormEvent) => {
    e.preventDefault();
    const rawText = customItemText.trim();
    const rawUrl = customItemUrl.trim();
    if (!rawText && !rawUrl) return;
    setCustomItemBusy(true);
    let text = rawText;
    let imageUrl: string | undefined;
    try {
      if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
        const meta = await onFetchMetadata(rawUrl);
        if (!text && meta.title) text = meta.title;
        if (meta.image) imageUrl = meta.image;
      }
    } catch {
      // ignore
    } finally {
      setCustomItemBusy(false);
    }
    onChangeCuration({
      ...curation,
      customFolders: (curation.customFolders || []).map((f) =>
        f.id === folderId
          ? {
              ...f,
              items: [
                {
                  id: `ci-${Date.now()}`,
                  text: text || rawUrl,
                  url: rawUrl || undefined,
                  imageUrl,
                  done: false,
                  createdAt: Date.now(),
                },
                ...f.items,
              ],
            }
          : f
      ),
    });
    setCustomItemText('');
    setCustomItemUrl('');
  };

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
            {todayMood && (
              <span
                className="potion-wf-avatar-mood"
                style={{ background: MOOD_HEX[todayMood.mood] }}
                title={`Feeling ${todayMood.mood} today`}
              />
            )}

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
            value={profile.title ?? `${space.name} Space`}
            placeholder="Your space name"
            onChange={(e) => updateProfile({ title: e.target.value })}
          />
          <div className="potion-wf-datetime">
            <span className="potion-wf-clock">
              {today.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </span>
            <span className="potion-wf-dt-sep">·</span>
            <span>
              {today.toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          </div>

          {/* Editable Personal Quote */}
          <div className="potion-wf-quote-bar">
            <input
              type="text"
              className="potion-wf-quote-input"
              value={profile.mantra ?? ''}
              placeholder="“Write a quote, mantra, or intention for today…”"
              onChange={(e) => updateProfile({ mantra: e.target.value })}
            />
          </div>
        </div>

        {/* 4. Main Centered Body: Live Tasks / Reminders / Watchlist + Pastel Folders */}
        <div className="potion-wf-stage">
          {!openFolder ? (
            <>
              {/* Live Synced Overview 2-Column Grid: Tasks · Reminders · Calendar Events · Watchlist + Spotify Player */}
              <div className="potion-wf-widgets-row">
                {/* 1. Tasks Card */}
                <section className="potion-wf-widget">
                  <div className="potion-wf-widget-head">
                    <span className="potion-wf-widget-title">
                      <CheckCircleIcon size={13} />
                      Tasks
                    </span>
                    <button
                      type="button"
                      className="potion-cal-seeall"
                      onClick={() => onNavigateView('tasks')}
                    >
                      All
                    </button>
                  </div>
                  {todayTasks.length === 0 ? (
                    <div className="potion-wf-widget-empty">No open tasks</div>
                  ) : (
                    <div className="potion-wf-widget-list">
                      {todayTasks.map((t) => (
                        <div key={t.id} className="potion-wf-wrow">
                          <button
                            type="button"
                            className="potion-cal-task-chk"
                            aria-label={`Complete ${t.title}`}
                            onClick={() => onToggleTask(t.id)}
                          />
                          <span className="potion-wf-wtext">{t.title}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 2. Reminders Card */}
                <section className="potion-wf-widget">
                  <div className="potion-wf-widget-head">
                    <span className="potion-wf-widget-title">
                      <BellIcon size={13} />
                      Reminders
                    </span>
                    <button
                      type="button"
                      className="potion-cal-seeall"
                      onClick={() => onNavigateView('reminders')}
                    >
                      All
                    </button>
                  </div>
                  {activeReminders.length === 0 ? (
                    <div className="potion-wf-widget-empty">No active reminders</div>
                  ) : (
                    <div className="potion-wf-widget-list">
                      {activeReminders.map((r) => (
                        <div key={r.id} className="potion-wf-wrow">
                          <button
                            type="button"
                            className="potion-cal-task-chk"
                            style={{
                              borderColor: REM_DOT_HEX[r.color] || 'var(--border-strong)',
                            }}
                            aria-label={`Done ${r.title}`}
                            onClick={() => onToggleReminder(r.id)}
                          />
                          <span className="potion-wf-wtext">{r.title}</span>
                          {r.dueTime && <span className="potion-wf-wmeta">{r.dueTime}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 3. Calendar Events Card */}
                <section className="potion-wf-widget">
                  <div className="potion-wf-widget-head">
                    <span className="potion-wf-widget-title">
                      <CalendarIcon size={13} />
                      Calendar Events
                    </span>
                    <button
                      type="button"
                      className="potion-cal-seeall"
                      onClick={() => onNavigateView('calendar')}
                    >
                      Calendar
                    </button>
                  </div>
                  {upcomingEvents.length === 0 ? (
                    <div className="potion-wf-widget-empty">No upcoming events</div>
                  ) : (
                    <div className="potion-wf-widget-list">
                      {upcomingEvents.map((ev) => {
                        const whole = Math.floor(ev.startHour);
                        const mins = Math.round((ev.startHour - whole) * 60);
                        const ampm = whole >= 12 ? 'PM' : 'AM';
                        const h12 = whole % 12 || 12;
                        const timeLabel = `${h12}:${String(mins).padStart(2, '0')} ${ampm}`;
                        const evColors: Record<string, string> = {
                          orange: '#f97316',
                          emerald: '#10b981',
                          blue: '#3b82f6',
                          violet: '#8b5cf6',
                        };
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            className="potion-wf-ev-row"
                            onClick={() => onNavigateView('calendar')}
                          >
                            <span
                              className="potion-wf-ev-bar"
                              style={{ background: evColors[ev.color] || '#3b82f6' }}
                            />
                            <span className="potion-wf-wtext">{ev.title}</span>
                            <span className="potion-wf-wmeta">
                              {ev.date === todayIso ? timeLabel : ev.date.slice(5)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* 4. Watchlist Card (Live from Media Tracker) */}
                <section className="potion-wf-widget">
                  <div className="potion-wf-widget-head">
                    <span className="potion-wf-widget-title">
                      <TrackerIcon size={13} />
                      Watchlist
                    </span>
                    <button
                      type="button"
                      className="potion-cal-seeall"
                      onClick={() => onNavigateView('tracker')}
                    >
                      Tracker
                    </button>
                  </div>
                  {watchlistMedia.length === 0 ? (
                    <div className="potion-wf-widget-empty">Add items in Tracker</div>
                  ) : (
                    <div className="potion-wf-watch-grid">
                      {watchlistMedia.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className="potion-wf-watch-tile"
                          title={m.title}
                          onClick={() => onNavigateView('tracker')}
                        >
                          <div className="potion-wf-watch-poster">
                            {m.coverUrl ? (
                              <img src={m.coverUrl} alt={m.title} />
                            ) : (
                              <span>{m.title.slice(0, 2).toUpperCase()}</span>
                            )}
                          </div>
                          <span className="potion-wf-watch-name">{m.title}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* 5. Taller Spotify Mini-Player Bar (opens multi-song modal) */}
                <section className="potion-wf-miniplayer-wrap">
                  <div
                    className={`potion-wf-miniplayer${spotifyPlaying ? ' is-playing' : ''}`}
                    onClick={() => setSongsModalOpen(true)}
                  >
                    <div className="potion-wf-mp-art">
                      {currentSong?.coverUrl || profile.playlistCover ? (
                        <img
                          src={currentSong?.coverUrl || profile.playlistCover}
                          alt={currentSong?.title || 'Cover'}
                        />
                      ) : (
                        <HeadphonesIcon size={22} />
                      )}
                    </div>

                    <div className="potion-wf-mp-info" title="Click to add or switch songs">
                      <div className="potion-wf-mp-title">
                        {currentSong?.title || profile.playlistTitle || 'Add songs or playlists'}
                      </div>
                      <div className="potion-wf-mp-artist">
                        {currentSong?.vibe ||
                          profile.playlistArtist ||
                          (playlists.length > 0
                            ? `${playlists.length} saved · Click to manage queue`
                            : 'Click to add Spotify or YouTube song links')}
                      </div>
                    </div>

                    {playlists.length > 1 && (
                      <div className="potion-wf-mp-skip">
                        <button
                          type="button"
                          className="potion-wf-mp-skipbtn"
                          title="Previous track"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveSongIdx((i) => (i - 1 + playlists.length) % playlists.length);
                          }}
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          className="potion-wf-mp-skipbtn"
                          title="Next track"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveSongIdx((i) => (i + 1) % playlists.length);
                          }}
                        >
                          ›
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      className="potion-wf-mp-playbtn"
                      aria-label={spotifyPlaying ? 'Pause' : 'Play'}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!dashboardSpotifyEmbed) {
                          setSongsModalOpen(true);
                        } else {
                          setSpotifyPlaying((v) => !v);
                        }
                      }}
                    >
                      {spotifyPlaying ? (
                        <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor">
                          <rect x="3" y="2" width="3.5" height="12" rx="1" />
                          <rect x="9.5" y="2" width="3.5" height="12" rx="1" />
                        </svg>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor">
                          <path d="M4 2.4a.8.8 0 0 1 1.22-.68l8.6 5.6a.8.8 0 0 1 0 1.36l-8.6 5.6A.8.8 0 0 1 4 13.6V2.4Z" />
                        </svg>
                      )}
                    </button>

                    {/* Razor-thin bottom progress line */}
                    <div className="potion-wf-mp-progress">
                      <div className="potion-wf-mp-progress-fill" />
                    </div>
                  </div>

                  {spotifyPlaying && dashboardSpotifyEmbed && (
                    <iframe
                      key={dashboardSpotifyEmbed.src}
                      src={dashboardSpotifyEmbed.src}
                      title="Spotify Player"
                      className="potion-wf-spotify-frame"
                      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                    />
                  )}
                </section>
              </div>

              {/* Folders Header + Subtle Create Folder "+" Icon (opens modal) */}
              <div className="potion-wf-folders-bar">
                <span className="potion-wf-folders-heading">Folders</span>
                <button
                  type="button"
                  className="potion-wf-add-folder-btn"
                  title="Create new folder"
                  aria-label="Create new folder"
                  onClick={openCreateFolderModal}
                >
                  <PlusIcon size={13} />
                </button>
              </div>

              <div className="potion-wf-main-row">
                {/* Compact Customizable Matte Pastel Tucked-Collage Folders */}
                <section className="potion-wf-folders-grid" aria-label="Curation folders">
                  {folders.map((folder) => {
                    const customStyle = folder.customColor
                      ? ({
                          '--tuck-front': folder.customColor,
                          '--tuck-back': folder.customColor,
                        } as React.CSSProperties)
                      : undefined;
                    return (
                      <div
                        key={folder.id}
                        className={`potion-tuck-folder tone-${folder.tone}`}
                        style={customStyle}
                        role="button"
                        tabIndex={0}
                        onClick={() => setOpenFolder(folder.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setOpenFolder(folder.id);
                          }
                        }}
                      >
                        <div className="potion-tuck-visual">
                          <div className="potion-tuck-back" />
                          <TuckedFolderCollage
                            id={folder.id}
                            images={folder.images}
                            accentColor={folder.color}
                          />
                          <div className="potion-tuck-pocket">
                            <button
                              type="button"
                              className="potion-tuck-edit-btn"
                              title={`Customize ${folder.label}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                openCustomizeFolderModal(folder);
                              }}
                            >
                              <EditPencilIcon size={11} />
                            </button>
                            {folder.count > 0 && (
                              <span className="potion-tuck-count">{folder.count}</span>
                            )}
                          </div>
                        </div>
                        <span className="potion-tuck-label">{folder.label}</span>
                      </div>
                    );
                  })}
                </section>
              </div>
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
                {openFolder !== 'mood' && (
                  <div className="potion-tasks-segmented" role="tablist" aria-label="Folder view">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={folderLayout === 'gallery'}
                      className={`potion-tasks-seg-btn${folderLayout === 'gallery' ? ' is-active' : ''}`}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 24, padding: '0 8px' }}
                      onClick={() => setFolderLayout('gallery')}
                    >
                      <GridIcon size={11} />
                      <span>Gallery</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={folderLayout === 'table'}
                      className={`potion-tasks-seg-btn${folderLayout === 'table' ? ' is-active' : ''}`}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 24, padding: '0 8px' }}
                      onClick={() => setFolderLayout('table')}
                    >
                      <TableIcon size={11} />
                      <span>Table</span>
                    </button>
                  </div>
                )}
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
                  ) : folderLayout === 'gallery' ? (
                    <div className="potion-cur-gal-grid">
                      {playlists.map((pl) => (
                        <div key={pl.id} className="potion-db-gcard">
                          <div className="potion-db-gcard-cover">
                            {pl.coverUrl ? (
                              <img src={pl.coverUrl} alt={pl.title} />
                            ) : (
                              <div className="potion-db-gcard-placeholder">
                                <HeadphonesIcon size={20} />
                              </div>
                            )}
                            <button
                              type="button"
                              className="potion-db-gcard-del"
                              onClick={() =>
                                onChangeCuration({
                                  ...curation,
                                  playlists: curation.playlists.filter((p) => p.id !== pl.id),
                                })
                              }
                            >
                              <TrashIcon size={11} />
                            </button>
                          </div>
                          <div className="potion-db-gcard-body">
                            <a
                              href={pl.url || undefined}
                              target="_blank"
                              rel="noreferrer"
                              className="potion-cur-gal-title"
                            >
                              {pl.title}
                            </a>
                            {pl.vibe && (
                              <span className="potion-db-select-pill tone-1">{pl.vibe}</span>
                            )}
                          </div>
                        </div>
                      ))}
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
                  ) : folderLayout === 'gallery' ? (
                    <div className="potion-cur-gal-grid">
                      {wishlist.map((w) => (
                        <div
                          key={w.id}
                          className={`potion-db-gcard${w.bought ? ' is-done' : ''}`}
                        >
                          <div className="potion-db-gcard-cover">
                            {w.imageUrl ? (
                              <img src={w.imageUrl} alt={w.title} />
                            ) : (
                              <div className="potion-db-gcard-placeholder">
                                <ImageIcon size={20} />
                              </div>
                            )}
                            <button
                              type="button"
                              className="potion-db-gcard-del"
                              onClick={() =>
                                onChangeCuration({
                                  ...curation,
                                  wishlist: curation.wishlist.filter((item) => item.id !== w.id),
                                })
                              }
                            >
                              <TrashIcon size={11} />
                            </button>
                          </div>
                          <div className="potion-db-gcard-body">
                            <a
                              href={w.url || undefined}
                              target="_blank"
                              rel="noreferrer"
                              className="potion-cur-gal-title"
                            >
                              {w.title}
                            </a>
                            <div className="potion-cur-gal-meta">
                              <span
                                className={`potion-db-select-pill ${
                                  w.priority === 'must'
                                    ? 'tone-3'
                                    : w.priority === 'want'
                                    ? 'tone-0'
                                    : 'tone-4'
                                }`}
                              >
                                {w.priority}
                              </span>
                              {w.price && <span className="potion-curate-meta">{w.price}</span>}
                              <button
                                type="button"
                                className={`potion-task-circle${w.bought ? ' is-checked' : ''}`}
                                style={{ width: 16, height: 16, flexBasis: 16, marginLeft: 'auto' }}
                                title={w.bought ? 'Bought' : 'Mark as bought'}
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
                            </div>
                          </div>
                        </div>
                      ))}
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
                  ) : folderLayout === 'gallery' ? (
                    <div className="potion-cur-gal-grid">
                      {bucketList.map((b) => (
                        <div
                          key={b.id}
                          className={`potion-db-gcard is-compact${b.done ? ' is-done' : ''}`}
                        >
                          <div className="potion-db-gcard-body" style={{ paddingTop: 12 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
                              <span className="potion-cur-gal-title" style={{ flex: 1 }}>
                                {b.title}
                              </span>
                            </div>
                            <div className="potion-cur-gal-meta">
                              <span className="potion-db-select-pill tone-2">{b.category}</span>
                              {b.targetYear && (
                                <span className="potion-curate-meta">{b.targetYear}</span>
                              )}
                              <button
                                type="button"
                                className="potion-task-del-btn"
                                style={{ marginLeft: 'auto', opacity: 0.7 }}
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
                          </div>
                        </div>
                      ))}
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
                  ) : folderLayout === 'gallery' ? (
                    <div className="potion-cur-gal-grid">
                      {goals.map((g) => {
                        const filled = Math.round(g.progress / 10);
                        return (
                          <div key={g.id} className="potion-db-gcard is-compact">
                            <div className="potion-db-gcard-body" style={{ paddingTop: 12 }}>
                              <div className="potion-cur-gal-title">{g.title}</div>
                              <div className="potion-curate-meta">
                                {g.progress}% complete{g.targetDate ? ` · ${g.targetDate}` : ''}
                              </div>
                              {/* Notion-style 10-square clickable progress meter */}
                              <div
                                className="potion-notion-squares"
                                title="Click any square to set progress"
                              >
                                {Array.from({ length: 10 }, (_, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    className={`potion-notion-sq${idx < filled ? ' is-filled' : ''}`}
                                    onClick={() =>
                                      onChangeCuration({
                                        ...curation,
                                        goals: curation.goals.map((item) =>
                                          item.id === g.id
                                            ? { ...item, progress: (idx + 1) * 10 }
                                            : item
                                        ),
                                      })
                                    }
                                  />
                                ))}
                              </div>
                              <div className="potion-cur-gal-meta">
                                <span className="potion-db-select-pill tone-1">
                                  {g.progress >= 100 ? 'Completed' : 'In Progress'}
                                </span>
                                <button
                                  type="button"
                                  className="potion-task-del-btn"
                                  style={{ marginLeft: 'auto', opacity: 0.7 }}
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
                          </div>
                        );
                      })}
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

              {/* FOLDER: Custom User Folder */}
              {openFolder.startsWith('custom:') && (() => {
                const cfId = openFolder.slice('custom:'.length);
                const cf = customFolders.find((f) => f.id === cfId);
                if (!cf) return null;
                return (
                  <div className="potion-wf-fp-body">
                    <form
                      className="potion-curate-mini-form"
                      onSubmit={(e) => void handleAddCustomItem(cf.id, e)}
                    >
                      <input
                        type="url"
                        className="potion-curate-inline-input"
                        placeholder="Optional link (auto-fetches cover & title)…"
                        value={customItemUrl}
                        onChange={(e) => setCustomItemUrl(e.target.value)}
                      />
                      <div className="potion-curate-form-row">
                        <input
                          type="text"
                          autoFocus
                          className="potion-curate-inline-input"
                          placeholder={`Add to ${cf.label}…`}
                          value={customItemText}
                          onChange={(e) => setCustomItemText(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="potion-tasks-new-btn"
                          style={{ height: 30 }}
                          disabled={customItemBusy}
                        >
                          {customItemBusy ? '…' : 'Add'}
                        </button>
                      </div>
                    </form>

                    {cf.items.length === 0 ? (
                      <div className="potion-curate-empty">This folder is empty.</div>
                    ) : folderLayout === 'gallery' ? (
                      <div className="potion-cur-gal-grid">
                        {cf.items.map((it) => (
                          <div
                            key={it.id}
                            className={`potion-db-gcard${it.done ? ' is-done' : ''}`}
                          >
                            <div className="potion-db-gcard-cover">
                              {it.imageUrl ? (
                                <img src={it.imageUrl} alt={it.text} />
                              ) : (
                                <div className="potion-db-gcard-placeholder">
                                  <ImageIcon size={20} />
                                </div>
                              )}
                              <button
                                type="button"
                                className="potion-db-gcard-del"
                                onClick={() =>
                                  onChangeCuration({
                                    ...curation,
                                    customFolders: (curation.customFolders || []).map((f) =>
                                      f.id === cf.id
                                        ? { ...f, items: f.items.filter((x) => x.id !== it.id) }
                                        : f
                                    ),
                                  })
                                }
                              >
                                <TrashIcon size={11} />
                              </button>
                            </div>
                            <div className="potion-db-gcard-body">
                              {it.url ? (
                                <a
                                  href={it.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="potion-cur-gal-title"
                                >
                                  {it.text}
                                </a>
                              ) : (
                                <span className="potion-cur-gal-title">{it.text}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="potion-curate-list">
                        {cf.items.map((it) => (
                          <div
                            key={it.id}
                            className={`potion-curate-media-row${it.done ? ' is-done' : ''}`}
                          >
                            <button
                              type="button"
                              className={`potion-task-circle${it.done ? ' is-checked' : ''}`}
                              style={{ width: 17, height: 17, flexBasis: 17 }}
                              onClick={() =>
                                onChangeCuration({
                                  ...curation,
                                  customFolders: (curation.customFolders || []).map((f) =>
                                    f.id === cf.id
                                      ? {
                                          ...f,
                                          items: f.items.map((x) =>
                                            x.id === it.id ? { ...x, done: !x.done } : x
                                          ),
                                        }
                                      : f
                                  ),
                                })
                              }
                            >
                              {it.done ? '✓' : ''}
                            </button>
                            {it.imageUrl && (
                              <div className="potion-curate-thumb">
                                <img src={it.imageUrl} alt={it.text} />
                              </div>
                            )}
                            {it.url ? (
                              <a
                                href={it.url}
                                target="_blank"
                                rel="noreferrer"
                                className="potion-curate-row-link"
                              >
                                <span className="potion-curate-row-title">{it.text}</span>
                              </a>
                            ) : (
                              <span className="potion-curate-row-title">{it.text}</span>
                            )}
                            <button
                              type="button"
                              className="potion-task-del-btn"
                              onClick={() =>
                                onChangeCuration({
                                  ...curation,
                                  customFolders: (curation.customFolders || []).map((f) =>
                                    f.id === cf.id
                                      ? { ...f, items: f.items.filter((x) => x.id !== it.id) }
                                      : f
                                  ),
                                })
                              }
                            >
                              <TrashIcon size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 6 }}>
                      <button
                        type="button"
                        className="potion-ev-cancel"
                        style={{ color: 'var(--danger)', height: 28, fontSize: 11.5 }}
                        onClick={() => {
                          onChangeCuration({
                            ...curation,
                            customFolders: (curation.customFolders || []).filter(
                              (f) => f.id !== cf.id
                            ),
                          });
                          setOpenFolder(null);
                        }}
                      >
                        Delete folder
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
      {/* Multi-Song Queue & Links Modal */}
      {songsModalOpen && (
        <div className="potion-modal-backdrop" onClick={() => setSongsModalOpen(false)}>
          <div className="potion-ev-modal" onClick={(e) => e.stopPropagation()}>
            <div className="potion-ev-form">
              <div className="potion-ev-head">
                <HeadphonesIcon size={16} />
                <span style={{ fontSize: 16, fontWeight: 650, flex: 1 }}>
                  Songs &amp; Playlists
                </span>
                <button
                  type="button"
                  className="potion-icon-btn"
                  onClick={() => setSongsModalOpen(false)}
                >
                  <CloseIcon size={12} />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleAddSongToPlayer(e)}
                style={{ display: 'flex', flexDirection: 'column', gap: 9 }}
              >
                <input
                  type="url"
                  autoFocus
                  className="potion-ev-input"
                  placeholder="Paste Spotify or YouTube song/playlist URL…"
                  value={songUrlDraft}
                  onChange={(e) => setSongUrlDraft(e.target.value)}
                />
                <div className="potion-ev-row-2">
                  <input
                    type="text"
                    className="potion-ev-input"
                    placeholder="Song title (auto-filled)"
                    value={songTitleDraft}
                    onChange={(e) => setSongTitleDraft(e.target.value)}
                  />
                  <input
                    type="text"
                    className="potion-ev-input"
                    placeholder="Artist (auto-filled)"
                    value={songArtistDraft}
                    onChange={(e) => setSongArtistDraft(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="potion-tasks-new-btn"
                  style={{ alignSelf: 'flex-end' }}
                  disabled={songBusy || (!songUrlDraft.trim() && !songTitleDraft.trim())}
                >
                  <PlusIcon size={12} />
                  <span>{songBusy ? 'Adding…' : 'Add Song'}</span>
                </button>
              </form>

              <div className="potion-wf-modal-songlist">
                {playlists.length === 0 ? (
                  <div className="potion-curate-empty">
                    No songs added yet. Paste links above to build your dashboard rotation.
                  </div>
                ) : (
                  playlists.map((pl, idx) => (
                    <div
                      key={pl.id}
                      className={`potion-curate-media-row${idx === safeSongIdx ? ' is-active-song' : ''}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        setActiveSongIdx(idx);
                        setSpotifyPlaying(true);
                      }}
                    >
                      <div className="potion-curate-thumb">
                        {pl.coverUrl ? (
                          <img src={pl.coverUrl} alt={pl.title} />
                        ) : (
                          <HeadphonesIcon size={13} />
                        )}
                      </div>
                      <div className="potion-curate-row-link">
                        <span className="potion-curate-row-title">{pl.title}</span>
                        {pl.vibe && <span className="potion-curate-meta">{pl.vibe}</span>}
                      </div>
                      <button
                        type="button"
                        className="potion-task-del-btn"
                        style={{ opacity: 0.7 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onChangeCuration({
                            ...curation,
                            playlists: curation.playlists.filter((p) => p.id !== pl.id),
                          });
                        }}
                      >
                        <TrashIcon size={12} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Customize Folder Modal */}
      {folderModalMode && (
        <div
          className="potion-modal-backdrop"
          onClick={() => {
            setFolderModalMode(null);
            setEditingFolderId(null);
          }}
        >
          <div className="potion-ev-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSaveFolderModal} className="potion-ev-form">
              <div className="potion-ev-head">
                <span
                  className="potion-ev-dot"
                  style={{
                    background:
                      folderCustomColorDraft ||
                      PASTEL_TONES.find((t) => t.id === folderToneDraft)?.hex ||
                      '#b3e0f7',
                  }}
                />
                <input
                  type="text"
                  autoFocus
                  required
                  className="potion-ev-title-input"
                  placeholder="Folder name…"
                  value={folderNameDraft}
                  onChange={(e) => setFolderNameDraft(e.target.value)}
                />
                <button
                  type="button"
                  className="potion-icon-btn"
                  onClick={() => {
                    setFolderModalMode(null);
                    setEditingFolderId(null);
                  }}
                >
                  <CloseIcon size={12} />
                </button>
              </div>

              {/* Pastel Presets + Custom Color Picker */}
              <div className="potion-ev-section">
                <span className="potion-ev-label">Folder color</span>
                <div className="potion-ev-cat-pills">
                  {PASTEL_TONES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`potion-ev-cat-pill${
                        !folderCustomColorDraft && folderToneDraft === t.id ? ' is-active' : ''
                      }`}
                      onClick={() => {
                        setFolderToneDraft(t.id);
                        setFolderCustomColorDraft('');
                      }}
                    >
                      <span className="potion-ev-cat-dot" style={{ background: t.hex }} />
                      <span>{t.label}</span>
                    </button>
                  ))}
                  <label className="potion-ev-cat-pill" style={{ cursor: 'pointer' }}>
                    <input
                      type="color"
                      value={folderCustomColorDraft || '#b3e0f7'}
                      onChange={(e) => setFolderCustomColorDraft(e.target.value)}
                      style={{
                        width: 14,
                        height: 14,
                        padding: 0,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                      }}
                    />
                    <span>Custom</span>
                  </label>
                </div>
              </div>

              {/* Upload Tucked Cover Images / Icons (up to 3) */}
              <div className="potion-ev-section">
                <div className="potion-ev-label-row">
                  <span className="potion-ev-label">Folder images / stickers (up to 3)</span>
                  <button
                    type="button"
                    className="potion-cal-seeall"
                    onClick={() => folderImgInputRef.current?.click()}
                  >
                    + Upload image
                  </button>
                  <input
                    ref={folderImgInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []).slice(0, 3);
                      if (!files.length) return;
                      const urls = await Promise.all(files.map((f) => fileToDataUrl(f)));
                      setFolderImagesDraft((prev) => [...prev, ...urls].slice(0, 3));
                      e.target.value = '';
                    }}
                  />
                </div>
                {folderImagesDraft.length === 0 ? (
                  <div className="potion-curate-empty" style={{ padding: '4px 0' }}>
                    Upload up to 3 photos or icons to peek out of the top of this folder.
                  </div>
                ) : (
                  <div className="potion-wf-img-thumbs">
                    {folderImagesDraft.map((src, idx) => (
                      <div key={`${idx}-${src.slice(0, 24)}`} className="potion-wf-img-thumb">
                        <img src={src} alt="" />
                        <button
                          type="button"
                          onClick={() =>
                            setFolderImagesDraft((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <CloseIcon size={9} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="potion-ev-footer">
                {folderModalMode === 'edit' && editingFolderId?.startsWith('custom:') && (
                  <button
                    type="button"
                    className="potion-ev-cancel"
                    style={{ marginRight: 'auto', color: 'var(--danger)' }}
                    onClick={() => {
                      const cfId = editingFolderId.slice('custom:'.length);
                      onChangeCuration({
                        ...curation,
                        customFolders: (curation.customFolders || []).filter(
                          (f) => f.id !== cfId
                        ),
                      });
                      setFolderModalMode(null);
                      setEditingFolderId(null);
                    }}
                  >
                    Delete
                  </button>
                )}
                <button
                  type="button"
                  className="potion-ev-cancel"
                  onClick={() => {
                    setFolderModalMode(null);
                    setEditingFolderId(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="potion-tasks-new-btn"
                  disabled={!folderNameDraft.trim()}
                >
                  {folderModalMode === 'create' ? 'Create Folder' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
