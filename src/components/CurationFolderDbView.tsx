import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BucketListItem,
  CuratedHabit,
  CuratedPlace,
  CuratedPlaylist,
  CuratedQuote,
  CurationStore,
  CustomCurationFolder,
  FolderColumnType,
  FolderTableColumn,
  LinkMetadata,
  MoodId,
  PersonalGoal,
  PotionSpace,
  WishlistItem,
} from '../types';
import {
  CloseIcon,
  EditPencilIcon,
  GridIcon,
  HeadphonesIcon,
  ImageIcon,
  PlusIcon,
  SearchIcon,
  TableIcon,
  TrashIcon,
} from './Icons';
import {
  getAllSubscriptionBrands,
  getPopularSubscriptionBrands,
  resolveFallbackBrandLogo,
  searchBrandLogos,
  type BrandLogoResult,
} from '../utils/brandLogoLookup';

export type CurationFolderId =
  | 'mood'
  | 'playlists'
  | 'wishlist'
  | 'bucket'
  | 'goals'
  | 'quotes-places'
  | `custom:${string}`;

interface CurationFolderDbViewProps {
  space: PotionSpace;
  folderId: CurationFolderId;
  folderLabel: string;
  folderColor: string;
  curation: CurationStore;
  onChangeCuration: (next: CurationStore) => void;
  onFetchMetadata: (url: string) => Promise<LinkMetadata>;
  onOpenDailyNote: (dateIso: string) => void;
  onCustomizeFolder: () => void;
  onBack: () => void;
}

const MOODS: { id: MoodId; label: string; emoji: string; color: string }[] = [
  { id: 'radiant', label: 'Happy', emoji: '😊', color: '#f59e0b' },
  { id: 'electric', label: 'Energetic', emoji: '🤩', color: '#a855f7' },
  { id: 'calm', label: 'Calm', emoji: '😌', color: '#10b981' },
  { id: 'focused', label: 'Neutral', emoji: '🙂', color: '#3b82f6' },
  { id: 'meh', label: 'Sad', emoji: '😔', color: '#94a3b8' },
  { id: 'drained', label: 'Tired', emoji: '😴', color: '#f43f5e' },
];

const MOOD_EMOJI: Record<MoodId, string> = {
  radiant: '😊',
  electric: '🤩',
  calm: '😌',
  focused: '🙂',
  meh: '😔',
  drained: '😴',
};

const HABIT_EMOJIS = ['💧', '🏃', '📖', '🧘', '✍️', '💪', '🎸', '😴', '🥗', '🧠', '☀️', '🎨'];

const HABIT_COLORS: { label: string; hex: string }[] = [
  { label: 'Emerald', hex: '#10b981' },
  { label: 'Blue', hex: '#3b82f6' },
  { label: 'Violet', hex: '#a855f7' },
  { label: 'Amber', hex: '#f59e0b' },
  { label: 'Rose', hex: '#f43f5e' },
  { label: 'Cyan', hex: '#06b6d4' },
];

const HABIT_FREQS: { id: CuratedHabit['frequency']; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: '5x-week', label: '5x / week' },
  { id: '3x-week', label: '3x / week' },
];

function computeHabitStreak(completedDates: string[], todayIso: string): number {
  const set = new Set(completedDates);
  const d = new Date(`${todayIso}T12:00:00`);
  if (!set.has(todayIso)) {
    d.setDate(d.getDate() - 1);
  }
  let streak = 0;
  while (set.has(toLocalIso(d))) {
    streak += 1;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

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

function isMusicOrPlaylistUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return false;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    const path = u.pathname.toLowerCase();
    if (
      host === 'open.spotify.com' ||
      host === 'play.spotify.com' ||
      host === 'spotify.link' ||
      host === 'music.youtube.com' ||
      host === 'soundcloud.com' ||
      host === 'on.soundcloud.com' ||
      host === 'music.apple.com' ||
      host === 'tidal.com' ||
      host === 'listen.tidal.com' ||
      host === 'deezer.com' ||
      host.endsWith('.bandcamp.com') ||
      host === 'bandcamp.com' ||
      host.startsWith('music.amazon.')
    ) {
      return true;
    }
    if (
      (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') &&
      (path.includes('/playlist') || u.searchParams.has('list'))
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isAllowedInPlaylistsUrl(rawUrl: string): boolean {
  if (isMusicOrPlaylistUrl(rawUrl)) return true;
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    return host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be';
  } catch {
    return false;
  }
}

export const CurationFolderDbView: React.FC<CurationFolderDbViewProps> = ({
  space,
  folderId,
  folderLabel,
  folderColor,
  curation,
  onChangeCuration,
  onFetchMetadata,
  onOpenDailyNote,
  onCustomizeFolder,
  onBack,
}) => {
  const [layout, setLayout] = useState<'gallery' | 'table'>('gallery');
  const [query, setQuery] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [modalError, setModalError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pasteStatus, setPasteStatus] = useState<string | null>(null);
  const curationRef = useRef(curation);
  curationRef.current = curation;

  // Unified modal form fields
  const [titleDraft, setTitleDraft] = useState('');
  const [urlDraft, setUrlDraft] = useState('');
  const [imgDraft, setImgDraft] = useState('');
  const [subDraft, setSubDraft] = useState(''); // vibe / author / city / targetDate
  const [priceDraft, setPriceDraft] = useState('');
  const [priorityDraft, setPriorityDraft] = useState<WishlistItem['priority']>('want');
  const [catDraft, setCatDraft] = useState<BucketListItem['category']>('Travel');
  const [qpKind, setQpKind] = useState<'place' | 'quote'>('place');
  const [customFieldsDraft, setCustomFieldsDraft] = useState<Record<string, string | boolean>>({});
  const [brandLogoHits, setBrandLogoHits] = useState<BrandLogoResult[]>(() =>
    getPopularSubscriptionBrands()
  );
  const [brandBrowserOpen, setBrandBrowserOpen] = useState(false);
  const [brandBrowserQuery, setBrandBrowserQuery] = useState('');
  const [brandBrowserList, setBrandBrowserList] = useState<BrandLogoResult[]>(() =>
    getAllSubscriptionBrands()
  );

  const modalImgRef = useRef<HTMLInputElement>(null);

  // Instant Ctrl+V link capture inside the Playlists folder (Spotify, YouTube, or any URL)
  useEffect(() => {
    if (folderId !== 'playlists' || addModalOpen) return;

    let clearTimer: number | null = null;
    const setTransientStatus = (msg: string, ms = 2600) => {
      setPasteStatus(msg);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
      if (ms > 0) {
        clearTimer = window.setTimeout(() => setPasteStatus(null), ms);
      }
    };

    const detectPlatformVibe = (url: string): string => {
      const lower = url.toLowerCase();
      if (lower.includes('spotify.com')) return 'Spotify';
      if (lower.includes('music.youtube.com')) return 'YouTube Music';
      if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
      if (lower.includes('soundcloud.com')) return 'SoundCloud';
      if (lower.includes('music.apple.com')) return 'Apple Music';
      try {
        return new URL(url).hostname.replace(/^www\./, '');
      } catch {
        return 'Link';
      }
    };

    const extractYouTubeThumb = (url: string): string | undefined => {
      const m = url.match(
        /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
      );
      return m ? `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` : undefined;
    };

    const onPaste = async (e: ClipboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.isContentEditable)
      ) {
        return;
      }

      const rawText = e.clipboardData?.getData('text')?.trim() || '';
      const urlMatch = rawText.match(/https?:\/\/[^\s"'<>]+/i);
      if (!urlMatch) return;

      const pastedUrl = urlMatch[0].replace(/[),.;]+$/, '');
      if (!isAllowedInPlaylistsUrl(pastedUrl)) {
        setTransientStatus('Only Spotify, YouTube, SoundCloud, or music links can be pasted here.');
        return;
      }
      e.preventDefault();

      const platform = detectPlatformVibe(pastedUrl);
      setTransientStatus(`Fetching ${platform} link…`, 0);

      let resolvedTitle = '';
      let resolvedImg: string | undefined = extractYouTubeThumb(pastedUrl);
      let resolvedVibe = platform;

      try {
        const meta = await onFetchMetadata(pastedUrl);
        if (meta.title) resolvedTitle = meta.title.trim();
        if (meta.image) resolvedImg = meta.image;
        if (meta.author) resolvedVibe = meta.author;
        else if (meta.siteName) resolvedVibe = meta.siteName;
      } catch {
        // Fallback cleanly to URL + YouTube thumbnail if offline
      }

      const finalTitle = resolvedTitle || `${platform} Track`;
      const newItem: CuratedPlaylist = {
        id: `pl-${Date.now()}`,
        spaceId: space.id,
        title: finalTitle,
        url: pastedUrl,
        coverUrl: resolvedImg,
        vibe: resolvedVibe,
        createdAt: Date.now(),
      };
      const latest = curationRef.current;
      onChangeCuration({ ...latest, playlists: [newItem, ...latest.playlists] });
      setTransientStatus(`Added "${finalTitle}"`);
    };

    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('paste', onPaste);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, [folderId, addModalOpen, space.id, onFetchMetadata, onChangeCuration]);

  const today = new Date();
  const todayIso = toLocalIso(today);
  const [moodBadge, setMoodBadge] = useState<{
    iso: string;
    label: string;
    x: number;
    y: number;
  } | null>(null);
  const qNorm = query.trim().toLowerCase();

  // Habit modal state
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [habitName, setHabitName] = useState('');
  const [habitEmoji, setHabitEmoji] = useState('💧');
  const [habitColor, setHabitColor] = useState('#10b981');
  const [habitFreq, setHabitFreq] = useState<CuratedHabit['frequency']>('daily');

  const habits = useMemo(
    () => (curation.habits || []).filter((h) => h.spaceId === space.id),
    [curation.habits, space.id]
  );

  // Filtered space lists
  const playlists = useMemo(
    () =>
      curation.playlists.filter(
        (p) =>
          p.spaceId === space.id &&
          (!qNorm ||
            p.title.toLowerCase().includes(qNorm) ||
            (p.vibe || '').toLowerCase().includes(qNorm))
      ),
    [curation.playlists, space.id, qNorm]
  );

  const wishlist = useMemo(
    () =>
      curation.wishlist.filter(
        (w) =>
          w.spaceId === space.id &&
          (!qNorm ||
            w.title.toLowerCase().includes(qNorm) ||
            w.priority.toLowerCase().includes(qNorm))
      ),
    [curation.wishlist, space.id, qNorm]
  );

  const bucketList = useMemo(
    () =>
      curation.bucketList.filter(
        (b) =>
          b.spaceId === space.id &&
          (!qNorm ||
            b.title.toLowerCase().includes(qNorm) ||
            b.category.toLowerCase().includes(qNorm))
      ),
    [curation.bucketList, space.id, qNorm]
  );

  const goals = useMemo(
    () =>
      curation.goals.filter(
        (g) =>
          g.spaceId === space.id &&
          (!qNorm ||
            g.title.toLowerCase().includes(qNorm) ||
            (g.targetDate || '').toLowerCase().includes(qNorm))
      ),
    [curation.goals, space.id, qNorm]
  );

  const quotes = useMemo(
    () =>
      (curation.quotes || []).filter(
        (q) =>
          q.spaceId === space.id &&
          (!qNorm ||
            q.text.toLowerCase().includes(qNorm) ||
            (q.author || '').toLowerCase().includes(qNorm))
      ),
    [curation.quotes, space.id, qNorm]
  );

  const places = useMemo(
    () =>
      (curation.places || []).filter(
        (p) =>
          p.spaceId === space.id &&
          (!qNorm ||
            p.name.toLowerCase().includes(qNorm) ||
            (p.city || '').toLowerCase().includes(qNorm))
      ),
    [curation.places, space.id, qNorm]
  );

  const customFolder: CustomCurationFolder | null = useMemo(() => {
    if (!folderId.startsWith('custom:')) return null;
    const cfId = folderId.slice('custom:'.length);
    return (curation.customFolders || []).find((f) => f.id === cfId) || null;
  }, [folderId, curation.customFolders]);

  const customItems = useMemo(() => {
    if (!customFolder) return [];
    return customFolder.items.filter(
      (it) => !qNorm || it.text.toLowerCase().includes(qNorm)
    );
  }, [customFolder, qNorm]);

  // Helper to build Mon-Sun column-ordered pure-square heatmaps with month ticks (WHOOP style)
  const buildHeatmapGrid = (numWeeks: number) => {
    const end = new Date(`${todayIso}T12:00:00`);
    const dow = end.getDay(); // 0 Sun .. 6 Sat
    const daysUntilSun = dow === 0 ? 0 : 7 - dow;
    const gridEnd = new Date(end);
    gridEnd.setDate(end.getDate() + daysUntilSun);
    const total = numWeeks * 7;
    const days: {
      iso: string;
      isFuture: boolean;
      label: string;
      monthShort: string;
      dayOfMonth: number;
    }[] = [];
    for (let i = 0; i < total; i++) {
      const d = new Date(gridEnd);
      d.setDate(gridEnd.getDate() - (total - 1 - i));
      const iso = toLocalIso(d);
      days.push({
        iso,
        isFuture: iso > todayIso,
        label: d.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }),
        monthShort: d.toLocaleDateString('en-US', { month: 'short' }),
        dayOfMonth: d.getDate(),
      });
    }
    // Compute month labels per week column (skip if too close to previous label)
    const monthLabels: string[] = Array(numWeeks).fill('');
    let prevMonth = '';
    let lastLabeledCol = -4;
    for (let w = 0; w < numWeeks; w++) {
      const colStart = days[w * 7];
      let labelMonth = colStart.monthShort;
      for (let r = 0; r < 7; r++) {
        if (days[w * 7 + r].dayOfMonth === 1) {
          labelMonth = days[w * 7 + r].monthShort;
          break;
        }
      }
      if (labelMonth !== prevMonth) {
        if (w - lastLabeledCol >= 3) {
          monthLabels[w] = labelMonth;
          lastLabeledCol = w;
        }
        prevMonth = labelMonth;
      }
    }
    return { days, monthLabels };
  };

  // 28-week pure-square heatmaps (same 24×24 square size for both Mood and Habits)
  const moodHeatmap = useMemo(() => buildHeatmapGrid(28), [todayIso]);
  const habitHeatmap = useMemo(() => buildHeatmapGrid(28), [todayIso]);

  const openNewHabitModal = () => {
    setEditingHabitId(null);
    setHabitName('');
    setHabitEmoji('💧');
    setHabitColor('#10b981');
    setHabitFreq('daily');
    setHabitModalOpen(true);
  };

  const openEditHabitModal = (h: CuratedHabit) => {
    setEditingHabitId(h.id);
    setHabitName(h.name);
    setHabitEmoji(h.emoji || '✨');
    setHabitColor(h.color || '#10b981');
    setHabitFreq(h.frequency || 'daily');
    setHabitModalOpen(true);
  };

  const handleSaveHabit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = habitName.trim();
    if (!trimmed) return;
    const all = curation.habits || [];
    if (editingHabitId) {
      onChangeCuration({
        ...curation,
        habits: all.map((h) =>
          h.id === editingHabitId
            ? {
                ...h,
                name: trimmed,
                emoji: habitEmoji.trim() || '✨',
                color: habitColor,
                frequency: habitFreq,
              }
            : h
        ),
      });
    } else {
      const item: CuratedHabit = {
        id: `hab-${Date.now()}`,
        spaceId: space.id,
        name: trimmed,
        emoji: habitEmoji.trim() || '✨',
        color: habitColor,
        frequency: habitFreq,
        completedDates: [],
        createdAt: Date.now(),
      };
      onChangeCuration({ ...curation, habits: [...all, item] });
    }
    setHabitModalOpen(false);
  };

  const handleDeleteHabit = (id: string) => {
    onChangeCuration({
      ...curation,
      habits: (curation.habits || []).filter((h) => h.id !== id),
    });
    setHabitModalOpen(false);
  };

  const toggleHabitDate = (habitId: string, dateIso: string) => {
    if (dateIso > todayIso) return;
    onChangeCuration({
      ...curation,
      habits: (curation.habits || []).map((h) => {
        if (h.id !== habitId) return h;
        const exists = h.completedDates.includes(dateIso);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((d) => d !== dateIso)
            : [...h.completedDates, dateIso],
        };
      }),
    });
  };

  const openAddModal = () => {
    setTitleDraft('');
    setUrlDraft('');
    setImgDraft('');
    setSubDraft('');
    setPriceDraft('');
    setPriorityDraft('want');
    setCatDraft('Travel');
    setCustomFieldsDraft({});
    setModalError('');
    setAddModalOpen(true);
  };

  const handleSaveNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawTitle = titleDraft.trim();
    const customCols: FolderTableColumn[] = customFolder
      ? customFolder.columns ?? [
          { id: 'link', name: 'Link', type: 'url' },
          { id: 'notes', name: 'Notes', type: 'text' },
        ]
      : [];
    const customUrlCol = customCols.find((c) => c.type === 'url');
    const customUrlVal = customUrlCol ? String(customFieldsDraft[customUrlCol.id] || '').trim() : '';
    const rawUrl = customFolder ? customUrlVal : urlDraft.trim();
    if (!rawTitle && !rawUrl) return;

    const isSubFolder = Boolean(customFolder && /sub/i.test(customFolder.label));
    const isMusicFolder =
      folderId === 'playlists' || /play|music|song|audio|vinyl/i.test(folderLabel);

    if (!isMusicFolder && !isSubFolder && rawUrl && isMusicOrPlaylistUrl(rawUrl)) {
      setModalError('Song & playlist links belong in the Playlists folder.');
      return;
    }
    if (folderId === 'playlists' && rawUrl && !isAllowedInPlaylistsUrl(rawUrl)) {
      setModalError('Please enter a Spotify, YouTube, SoundCloud, Apple Music, or music link.');
      return;
    }
    setModalError('');

    setBusy(true);
    let resolvedTitle = rawTitle;
    let resolvedImg = imgDraft.trim() || undefined;
    let resolvedSub = subDraft.trim() || undefined;

    try {
      if (rawUrl && /^https?:\/\//i.test(rawUrl) && (!resolvedTitle || !resolvedImg)) {
        const meta = await onFetchMetadata(rawUrl);
        if (!resolvedTitle && meta.title) {
          resolvedTitle = meta.title.replace(/\s*[-–|]\s*(Spotify|YouTube).*$/i, '').trim();
        }
        if (!resolvedImg && meta.image) resolvedImg = meta.image;
        if (!resolvedSub && meta.author) resolvedSub = meta.author;
      }
    } catch {
      // ignore metadata error
    } finally {
      setBusy(false);
    }

    const finalTitle = resolvedTitle || rawUrl;

    if (folderId === 'playlists') {
      const item: CuratedPlaylist = {
        id: `pl-${Date.now()}`,
        spaceId: space.id,
        title: finalTitle,
        url: rawUrl,
        coverUrl: resolvedImg,
        vibe: resolvedSub,
        createdAt: Date.now(),
      };
      onChangeCuration({ ...curation, playlists: [item, ...curation.playlists] });
    } else if (folderId === 'wishlist') {
      const item: WishlistItem = {
        id: `wish-${Date.now()}`,
        spaceId: space.id,
        title: finalTitle,
        url: rawUrl || undefined,
        imageUrl: resolvedImg,
        price: priceDraft.trim() || undefined,
        priority: priorityDraft,
        bought: false,
        createdAt: Date.now(),
      };
      onChangeCuration({ ...curation, wishlist: [item, ...curation.wishlist] });
    } else if (folderId === 'bucket') {
      const item: BucketListItem = {
        id: `bkt-${Date.now()}`,
        spaceId: space.id,
        title: finalTitle,
        category: catDraft,
        targetYear: resolvedSub,
        imageUrl: resolvedImg,
        done: false,
        createdAt: Date.now(),
      };
      onChangeCuration({ ...curation, bucketList: [item, ...curation.bucketList] });
    } else if (folderId === 'goals') {
      const item: PersonalGoal = {
        id: `goal-${Date.now()}`,
        spaceId: space.id,
        title: finalTitle,
        progress: 0,
        targetDate: resolvedSub,
        imageUrl: resolvedImg,
        createdAt: Date.now(),
      };
      onChangeCuration({ ...curation, goals: [item, ...curation.goals] });
    } else if (folderId === 'quotes-places') {
      if (qpKind === 'quote') {
        const item: CuratedQuote = {
          id: `qt-${Date.now()}`,
          spaceId: space.id,
          text: finalTitle,
          author: resolvedSub,
          createdAt: Date.now(),
        };
        onChangeCuration({ ...curation, quotes: [item, ...(curation.quotes || [])] });
      } else {
        const item: CuratedPlace = {
          id: `plc-${Date.now()}`,
          spaceId: space.id,
          name: finalTitle,
          city: resolvedSub,
          imageUrl: resolvedImg,
          visited: false,
          createdAt: Date.now(),
        };
        onChangeCuration({ ...curation, places: [item, ...(curation.places || [])] });
      }
    } else if (customFolder) {
      const finalLogo =
        resolvedImg ||
        (isSubFolder ? resolveFallbackBrandLogo(finalTitle, rawUrl) : undefined);
      onChangeCuration({
        ...curation,
        customFolders: (curation.customFolders || []).map((f) =>
          f.id === customFolder.id
            ? {
                ...f,
                items: [
                  {
                    id: `ci-${Date.now()}`,
                    text: finalTitle,
                    url: rawUrl || undefined,
                    imageUrl: finalLogo,
                    done: false,
                    fields: { ...customFieldsDraft },
                    createdAt: Date.now(),
                  },
                  ...f.items,
                ],
              }
            : f
        ),
      });
    }

    setAddModalOpen(false);
  };

  const totalCount =
    folderId === 'playlists'
      ? playlists.length
      : folderId === 'wishlist'
      ? wishlist.length
      : folderId === 'bucket'
      ? bucketList.length
      : folderId === 'goals'
      ? goals.length
      : folderId === 'quotes-places'
      ? places.length + quotes.length
      : customFolder
      ? customItems.length
      : Object.keys(curation.moods).filter((k) => k.startsWith(`${space.id}::`)).length +
        habits.length;

  const uploadCoverFor = async (
    file: File | undefined,
    apply: (dataUrl: string) => void
  ) => {
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    apply(dataUrl);
  };

  return (
    <div className="potion-cdb-page">
      {/* Top Centered Navigation & Editorial Title */}
      <div className="potion-cdb-nav">
        <button type="button" className="potion-wf-fp-back" onClick={onBack}>
          ← Dashboard
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="potion-icon-btn"
            title="Customize folder name, color & cover images"
            onClick={onCustomizeFolder}
          >
            <EditPencilIcon size={13} />
          </button>
          {customFolder && (
            <button
              type="button"
              className="potion-icon-btn"
              title="Delete custom folder"
              style={{ color: 'var(--danger)' }}
              onClick={() => {
                onChangeCuration({
                  ...curation,
                  customFolders: (curation.customFolders || []).filter(
                    (f) => f.id !== customFolder.id
                  ),
                });
                onBack();
              }}
            >
              <TrashIcon size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="potion-cdb-title-row">
        <span className="potion-cdb-dot" style={{ background: folderColor }} />
        <h1 className="potion-cdb-title">{folderLabel}</h1>
        <span className="potion-cdb-count">{totalCount}</span>
      </div>

      {/* Notion-Style Centered Database Toolbar */}
      {folderId !== 'mood' && (
        <div className="potion-cdb-toolbar">
          <div className="potion-cdb-search">
            <SearchIcon size={13} />
            <input
              type="text"
              placeholder={`Search ${folderLabel.toLowerCase()}…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="potion-cdb-toolbar-right">
            <div className="potion-tasks-segmented" role="tablist" aria-label="Database layout">
              <button
                type="button"
                role="tab"
                aria-selected={layout === 'gallery'}
                className={`potion-tasks-seg-btn${layout === 'gallery' ? ' is-active' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 26, padding: '0 10px' }}
                onClick={() => setLayout('gallery')}
              >
                <GridIcon size={12} />
                <span>Gallery</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={layout === 'table'}
                className={`potion-tasks-seg-btn${layout === 'table' ? ' is-active' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 26, padding: '0 10px' }}
                onClick={() => setLayout('table')}
              >
                <TableIcon size={12} />
                <span>Table</span>
              </button>
            </div>

            <button
              type="button"
              className="potion-tasks-new-btn"
              style={{ height: 30, padding: '0 12px' }}
              onClick={openAddModal}
            >
              <PlusIcon size={12} />
              <span>New</span>
            </button>
          </div>
        </div>
      )}

      {/* Subtle Paste-to-Add Bar for Playlists */}
      {folderId === 'playlists' && (
        <div
          style={{
            fontSize: 11.5,
            color: pasteStatus ? 'var(--accent)' : 'var(--text-muted)',
            margin: '-4px 0 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span>
            {pasteStatus ||
              'Press Ctrl+V anywhere here to instantly add a Spotify, YouTube, or music link'}
          </span>
        </div>
      )}

      {/* ── MOOD & HABITS HEATMAP TRACKER VIEW ── */}
      {folderId === 'mood' && (
        <div className="potion-mh-stack">
          {/* 1. Pure-Square Emoji Mood Heatmap (no top picker — click any square for floating emoji badge) */}
          <section className="potion-cdb-mood-card">
            <div className="potion-mh-head">
              <div>
                <h2 className="potion-mh-title">Mood Tracker</h2>
                <p className="potion-mh-sub">Click any date square to stamp an emoji</p>
              </div>
              <button
                type="button"
                className="potion-cal-today-btn"
                style={{ height: 26, fontSize: 11.5 }}
                onClick={() => onOpenDailyNote(todayIso)}
              >
                Today’s Journal ↗
              </button>
            </div>

            <div className="potion-hm-scroll">
              <div className="potion-hm-frame is-mood">
                <div className="potion-hm-weekdays is-mood" aria-hidden="true">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>
                <div className="potion-hm-col-area">
                  <div className="potion-mood-sq-grid" role="grid" aria-label="Emoji mood heatmap">
                    {moodHeatmap.days.map((day) => {
                      const entry = curation.moods[`${space.id}::${day.iso}`];
                      const emoji = entry ? MOOD_EMOJI[entry.mood] : '';
                      const isToday = day.iso === todayIso;
                      const isOpen = moodBadge?.iso === day.iso;
                      return (
                        <button
                          key={day.iso}
                          type="button"
                          disabled={day.isFuture}
                          className={`potion-mood-sq${isToday ? ' is-today' : ''}${
                            isOpen ? ' is-selected' : ''
                          }${day.isFuture ? ' is-future' : ''}${emoji ? ' has-emoji' : ''}`}
                          title={`${day.label}${
                            entry ? ` · ${MOOD_EMOJI[entry.mood]} ${entry.mood}` : ' · Click to log mood'
                          }`}
                          onClick={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const badgeW = 264;
                            const cx = rect.left + rect.width / 2;
                            const clampedX = Math.max(
                              badgeW / 2 + 12,
                              Math.min(window.innerWidth - badgeW / 2 - 12, cx)
                            );
                            const above = rect.top > 110;
                            setMoodBadge({
                              iso: day.iso,
                              label: day.label,
                              x: clampedX,
                              y: above ? rect.top - 8 : rect.bottom + 8,
                            });
                          }}
                        >
                          {emoji}
                        </button>
                      );
                    })}
                  </div>
                  <div className="potion-hm-months is-mood" aria-hidden="true">
                    {moodHeatmap.monthLabels.map((m, idx) => (
                      <span key={idx}>{m}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Floating Emoji Badge Popover anchored to clicked date square */}
          {moodBadge && (
            <>
              <div
                className="potion-mood-badge-backdrop"
                onClick={() => setMoodBadge(null)}
              />
              <div
                className="potion-mood-badge-popover"
                role="dialog"
                aria-label={`Pick mood for ${moodBadge.label}`}
                style={{
                  left: moodBadge.x,
                  top: moodBadge.y,
                  transform:
                    moodBadge.y > 100
                      ? 'translate(-50%, -100%)'
                      : 'translate(-50%, 0)',
                }}
              >
                <div className="potion-mood-badge-top">
                  <span className="potion-mood-badge-date">{moodBadge.label}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className="potion-mood-badge-link"
                      onClick={() => {
                        const iso = moodBadge.iso;
                        setMoodBadge(null);
                        onOpenDailyNote(iso);
                      }}
                    >
                      Journal ↗
                    </button>
                    {curation.moods[`${space.id}::${moodBadge.iso}`] && (
                      <button
                        type="button"
                        className="potion-mood-badge-link"
                        style={{ color: 'var(--danger)' }}
                        onClick={() => {
                          const nextMoods = { ...curation.moods };
                          delete nextMoods[`${space.id}::${moodBadge.iso}`];
                          onChangeCuration({ ...curation, moods: nextMoods });
                          setMoodBadge(null);
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="potion-mood-badge-emojis">
                  {MOODS.map((m) => {
                    const current = curation.moods[`${space.id}::${moodBadge.iso}`]?.mood;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        data-label={m.label}
                        aria-label={m.label}
                        className={`potion-mood-badge-btn${current === m.id ? ' is-active' : ''}`}
                        onClick={() => {
                          const key = `${space.id}::${moodBadge.iso}`;
                          onChangeCuration({
                            ...curation,
                            moods: {
                              ...curation.moods,
                              [key]: {
                                dateIso: moodBadge.iso,
                                mood: m.id,
                                note: curation.moods[key]?.note || '',
                              },
                            },
                          });
                          setMoodBadge(null);
                        }}
                      >
                        {m.emoji}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* 2. Customizable Habit Tracker Heatmaps (52-week pure rounded squares) */}
          <section className="potion-habits-section">
            <div className="potion-mh-head">
              <div>
                <h2 className="potion-mh-title">Habit Trackers</h2>
                <p className="potion-mh-sub">
                  Click any square to toggle completion
                </p>
              </div>
              <button
                type="button"
                className="potion-tasks-new-btn"
                style={{ height: 30, padding: '0 12px' }}
                onClick={openNewHabitModal}
              >
                <PlusIcon size={12} />
                <span>New Habit</span>
              </button>
            </div>

            {habits.length === 0 ? (
              <div className="potion-cdb-empty">
                <p>No habits tracked yet.</p>
                <button type="button" className="potion-tasks-new-btn" onClick={openNewHabitModal}>
                  <PlusIcon size={12} />
                  <span>Create your first habit</span>
                </button>
              </div>
            ) : (
              <div className="potion-habit-list">
                {habits.map((h) => {
                  const doneSet = new Set(h.completedDates);
                  const doneToday = doneSet.has(todayIso);
                  const streak = computeHabitStreak(h.completedDates, todayIso);
                  return (
                    <div
                      key={h.id}
                      className="potion-habit-card"
                      style={{
                        background: `color-mix(in srgb, ${h.color} 9%, var(--bg-sidebar))`,
                        borderColor: `color-mix(in srgb, ${h.color} 26%, var(--border-subtle))`,
                      }}
                    >
                      <div className="potion-habit-card-top">
                        <div className="potion-habit-id">
                          <span
                            className="potion-habit-emoji-badge"
                            style={{ background: `${h.color}20`, borderColor: `${h.color}44` }}
                          >
                            {h.emoji}
                          </span>
                          <div>
                            <div className="potion-habit-name">{h.name}</div>
                            <div className="potion-habit-meta">
                              <span>
                                {h.frequency === 'daily'
                                  ? 'Daily'
                                  : h.frequency === '5x-week'
                                  ? '5x / week'
                                  : '3x / week'}
                              </span>
                              <span>·</span>
                              <span>{h.completedDates.length} logged</span>
                              {streak > 0 && (
                                <>
                                  <span>·</span>
                                  <span style={{ color: h.color, fontWeight: 600 }}>
                                    🔥 {streak}d streak
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="potion-habit-actions">
                          <button
                            type="button"
                            className={`potion-habit-today-btn${doneToday ? ' is-done' : ''}`}
                            style={
                              doneToday
                                ? {
                                    background: h.color,
                                    borderColor: h.color,
                                    color: '#ffffff',
                                  }
                                : undefined
                            }
                            onClick={() => toggleHabitDate(h.id, todayIso)}
                          >
                            {doneToday ? '✓ Done today' : 'Check in'}
                          </button>
                          <button
                            type="button"
                            className="potion-icon-btn"
                            title="Edit habit"
                            onClick={() => openEditHabitModal(h)}
                          >
                            <EditPencilIcon size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="potion-hm-scroll">
                        <div className="potion-hm-frame is-habit">
                          <div className="potion-hm-weekdays is-habit" aria-hidden="true">
                            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                              <span key={d}>{d}</span>
                            ))}
                          </div>
                          <div className="potion-hm-col-area">
                            <div
                              className="potion-habit-sq-grid"
                              role="grid"
                              aria-label={`${h.name} heatmap`}
                            >
                              {habitHeatmap.days.map((day) => {
                                const completed = doneSet.has(day.iso);
                                const isToday = day.iso === todayIso;
                                return (
                                  <button
                                    key={day.iso}
                                    type="button"
                                    disabled={day.isFuture}
                                    className={`potion-habit-sq${completed ? ' is-done' : ''}${
                                      isToday ? ' is-today' : ''
                                    }${day.isFuture ? ' is-future' : ''}`}
                                    style={
                                      completed
                                        ? { background: h.color, borderColor: 'transparent' }
                                        : undefined
                                    }
                                    title={`${day.label}${
                                      completed ? ' · Completed' : ' · Click to mark done'
                                    }`}
                                    onClick={() => toggleHabitDate(h.id, day.iso)}
                                  />
                                );
                              })}
                            </div>
                            <div className="potion-hm-months is-habit" aria-hidden="true">
                              {habitHeatmap.monthLabels.map((m, idx) => (
                                <span key={idx}>{m}</span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ── PLAYLISTS GALLERY / TABLE DB ── */}
      {folderId === 'playlists' && (
        <>

          {layout === 'gallery' ? (
            <div className="potion-cdb-gallery">
              {playlists.map((pl) => (
                <div key={pl.id} className="potion-db-gcard">
                  <div className="potion-db-gcard-cover">
                    {pl.coverUrl ? (
                      <img src={pl.coverUrl} alt={pl.title} />
                    ) : (
                      <div className="potion-db-gcard-placeholder">
                        <HeadphonesIcon size={22} />
                      </div>
                    )}
                    <label className="potion-db-gcard-cover-btn">
                      <ImageIcon size={11} />
                      <span>Cover</span>
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={(e) =>
                          void uploadCoverFor(e.target.files?.[0], (url) =>
                            onChangeCuration({
                              ...curation,
                              playlists: curation.playlists.map((p) =>
                                p.id === pl.id ? { ...p, coverUrl: url } : p
                              ),
                            })
                          )
                        }
                      />
                    </label>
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
                    {pl.vibe && <span className="potion-db-select-pill tone-1">{pl.vibe}</span>}
                  </div>
                </div>
              ))}
              <button type="button" className="potion-db-gcard-add" onClick={openAddModal}>
                <PlusIcon size={16} />
                <span>Add playlist</span>
              </button>
            </div>
          ) : (
            <div className="potion-cdb-table-wrap">
              <table className="potion-cdb-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Artist / Vibe</th>
                    <th>Link</th>
                    <th style={{ width: 42 }} />
                  </tr>
                </thead>
                <tbody>
                  {playlists.map((pl) => (
                    <tr key={pl.id}>
                      <td className="is-strong">{pl.title}</td>
                      <td>
                        {pl.vibe ? (
                          <span className="potion-db-select-pill tone-1">{pl.vibe}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        {pl.url ? (
                          <a href={pl.url} target="_blank" rel="noreferrer" className="potion-cdb-link">
                            Open ↗
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="potion-task-del-btn"
                          style={{ opacity: 0.7 }}
                          onClick={() =>
                            onChangeCuration({
                              ...curation,
                              playlists: curation.playlists.filter((p) => p.id !== pl.id),
                            })
                          }
                        >
                          <TrashIcon size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* ── WISHLIST GALLERY / TABLE DB ── */}
      {folderId === 'wishlist' &&
        (layout === 'gallery' ? (
          <div className="potion-cdb-gallery">
            {wishlist.map((w) => (
              <div key={w.id} className={`potion-db-gcard${w.bought ? ' is-done' : ''}`}>
                <div className="potion-db-gcard-cover">
                  {w.imageUrl ? (
                    <img src={w.imageUrl} alt={w.title} />
                  ) : (
                    <div className="potion-db-gcard-placeholder">
                      <ImageIcon size={22} />
                    </div>
                  )}
                  <label className="potion-db-gcard-cover-btn">
                    <ImageIcon size={11} />
                    <span>Cover</span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) =>
                        void uploadCoverFor(e.target.files?.[0], (url) =>
                          onChangeCuration({
                            ...curation,
                            wishlist: curation.wishlist.map((item) =>
                              item.id === w.id ? { ...item, imageUrl: url } : item
                            ),
                          })
                        )
                      }
                    />
                  </label>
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
            <button type="button" className="potion-db-gcard-add" onClick={openAddModal}>
              <PlusIcon size={16} />
              <span>Add item</span>
            </button>
          </div>
        ) : (
          <div className="potion-cdb-table-wrap">
            <table className="potion-cdb-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }} />
                  <th>Item</th>
                  <th>Priority</th>
                  <th>Price</th>
                  <th>Link</th>
                  <th style={{ width: 42 }} />
                </tr>
              </thead>
              <tbody>
                {wishlist.map((w) => (
                  <tr key={w.id} className={w.bought ? 'is-done' : ''}>
                    <td>
                      <button
                        type="button"
                        className={`potion-task-circle${w.bought ? ' is-checked' : ''}`}
                        style={{ width: 16, height: 16 }}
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
                    </td>
                    <td className="is-strong">{w.title}</td>
                    <td>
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
                    </td>
                    <td>{w.price || '—'}</td>
                    <td>
                      {w.url ? (
                        <a href={w.url} target="_blank" rel="noreferrer" className="potion-cdb-link">
                          Open ↗
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="potion-task-del-btn"
                        style={{ opacity: 0.7 }}
                        onClick={() =>
                          onChangeCuration({
                            ...curation,
                            wishlist: curation.wishlist.filter((item) => item.id !== w.id),
                          })
                        }
                      >
                        <TrashIcon size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {/* ── BUCKET LIST GALLERY / TABLE DB ── */}
      {folderId === 'bucket' &&
        (layout === 'gallery' ? (
          <div className="potion-cdb-gallery">
            {bucketList.map((b) => (
              <div key={b.id} className={`potion-db-gcard${b.done ? ' is-done' : ''}`}>
                <div className="potion-db-gcard-cover">
                  {b.imageUrl ? (
                    <img src={b.imageUrl} alt={b.title} />
                  ) : (
                    <div className="potion-db-gcard-placeholder">
                      <ImageIcon size={22} />
                    </div>
                  )}
                  <label className="potion-db-gcard-cover-btn">
                    <ImageIcon size={11} />
                    <span>Cover</span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) =>
                        void uploadCoverFor(e.target.files?.[0], (url) =>
                          onChangeCuration({
                            ...curation,
                            bucketList: curation.bucketList.map((item) =>
                              item.id === b.id ? { ...item, imageUrl: url } : item
                            ),
                          })
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="potion-db-gcard-del"
                    onClick={() =>
                      onChangeCuration({
                        ...curation,
                        bucketList: curation.bucketList.filter((item) => item.id !== b.id),
                      })
                    }
                  >
                    <TrashIcon size={11} />
                  </button>
                </div>
                <div className="potion-db-gcard-body">
                  <span className="potion-cur-gal-title">{b.title}</span>
                  <div className="potion-cur-gal-meta">
                    <span className="potion-db-select-pill tone-2">{b.category}</span>
                    {b.targetYear && <span className="potion-curate-meta">{b.targetYear}</span>}
                    <button
                      type="button"
                      className={`potion-task-circle${b.done ? ' is-checked' : ''}`}
                      style={{ width: 16, height: 16, flexBasis: 16, marginLeft: 'auto' }}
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
                  </div>
                </div>
              </div>
            ))}
            <button type="button" className="potion-db-gcard-add" onClick={openAddModal}>
              <PlusIcon size={16} />
              <span>Add dream</span>
            </button>
          </div>
        ) : (
          <div className="potion-cdb-table-wrap">
            <table className="potion-cdb-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }} />
                  <th>Experience</th>
                  <th>Category</th>
                  <th>Target Year</th>
                  <th style={{ width: 42 }} />
                </tr>
              </thead>
              <tbody>
                {bucketList.map((b) => (
                  <tr key={b.id} className={b.done ? 'is-done' : ''}>
                    <td>
                      <button
                        type="button"
                        className={`potion-task-circle${b.done ? ' is-checked' : ''}`}
                        style={{ width: 16, height: 16 }}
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
                    </td>
                    <td className="is-strong">{b.title}</td>
                    <td>
                      <span className="potion-db-select-pill tone-2">{b.category}</span>
                    </td>
                    <td>{b.targetYear || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="potion-task-del-btn"
                        style={{ opacity: 0.7 }}
                        onClick={() =>
                          onChangeCuration({
                            ...curation,
                            bucketList: curation.bucketList.filter((item) => item.id !== b.id),
                          })
                        }
                      >
                        <TrashIcon size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {/* ── GOALS GALLERY / TABLE DB (with Notion 10-square progress bar!) ── */}
      {folderId === 'goals' &&
        (layout === 'gallery' ? (
          <div className="potion-cdb-gallery">
            {goals.map((g) => {
              const filled = Math.round(g.progress / 10);
              return (
                <div key={g.id} className="potion-db-gcard">
                  <div className="potion-db-gcard-cover">
                    {g.imageUrl ? (
                      <img src={g.imageUrl} alt={g.title} />
                    ) : (
                      <div className="potion-db-gcard-placeholder">
                        <ImageIcon size={22} />
                      </div>
                    )}
                    <label className="potion-db-gcard-cover-btn">
                      <ImageIcon size={11} />
                      <span>Cover</span>
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={(e) =>
                          void uploadCoverFor(e.target.files?.[0], (url) =>
                            onChangeCuration({
                              ...curation,
                              goals: curation.goals.map((item) =>
                                item.id === g.id ? { ...item, imageUrl: url } : item
                              ),
                            })
                          )
                        }
                      />
                    </label>
                    <button
                      type="button"
                      className="potion-db-gcard-del"
                      onClick={() =>
                        onChangeCuration({
                          ...curation,
                          goals: curation.goals.filter((item) => item.id !== g.id),
                        })
                      }
                    >
                      <TrashIcon size={11} />
                    </button>
                  </div>
                  <div className="potion-db-gcard-body">
                    <span className="potion-cur-gal-title">{g.title}</span>
                    <div className="potion-curate-meta">
                      {g.progress}%{g.targetDate ? ` · ${g.targetDate}` : ''}
                    </div>
                    <div className="potion-notion-squares" title="Click square to update progress">
                      {Array.from({ length: 10 }, (_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className={`potion-notion-sq${idx < filled ? ' is-filled' : ''}`}
                          onClick={() =>
                            onChangeCuration({
                              ...curation,
                              goals: curation.goals.map((item) =>
                                item.id === g.id ? { ...item, progress: (idx + 1) * 10 } : item
                              ),
                            })
                          }
                        />
                      ))}
                    </div>
                    <span className="potion-db-select-pill tone-1">
                      {g.progress >= 100 ? 'Completed' : 'In Progress'}
                    </span>
                  </div>
                </div>
              );
            })}
            <button type="button" className="potion-db-gcard-add" onClick={openAddModal}>
              <PlusIcon size={16} />
              <span>Add goal</span>
            </button>
          </div>
        ) : (
          <div className="potion-cdb-table-wrap">
            <table className="potion-cdb-table">
              <thead>
                <tr>
                  <th>Goal</th>
                  <th>Progress</th>
                  <th>Target</th>
                  <th style={{ width: 42 }} />
                </tr>
              </thead>
              <tbody>
                {goals.map((g) => {
                  const filled = Math.round(g.progress / 10);
                  return (
                    <tr key={g.id}>
                      <td className="is-strong">{g.title}</td>
                      <td>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <div className="potion-notion-squares">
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
                          <span className="potion-curate-meta">{g.progress}%</span>
                        </div>
                      </td>
                      <td>{g.targetDate || '—'}</td>
                      <td>
                        <button
                          type="button"
                          className="potion-task-del-btn"
                          style={{ opacity: 0.7 }}
                          onClick={() =>
                            onChangeCuration({
                              ...curation,
                              goals: curation.goals.filter((item) => item.id !== g.id),
                            })
                          }
                        >
                          <TrashIcon size={12} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}

      {/* ── QUOTES & SPOTS GALLERY / TABLE DB ── */}
      {folderId === 'quotes-places' &&
        (layout === 'gallery' ? (
          <div className="potion-cdb-gallery">
            {places.map((p) => (
              <div key={p.id} className={`potion-db-gcard${p.visited ? ' is-done' : ''}`}>
                <div className="potion-db-gcard-cover">
                  {p.imageUrl ? (
                    <img src={p.imageUrl} alt={p.name} />
                  ) : (
                    <div className="potion-db-gcard-placeholder">
                      <ImageIcon size={22} />
                    </div>
                  )}
                  <label className="potion-db-gcard-cover-btn">
                    <ImageIcon size={11} />
                    <span>Cover</span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) =>
                        void uploadCoverFor(e.target.files?.[0], (url) =>
                          onChangeCuration({
                            ...curation,
                            places: (curation.places || []).map((item) =>
                              item.id === p.id ? { ...item, imageUrl: url } : item
                            ),
                          })
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="potion-db-gcard-del"
                    onClick={() =>
                      onChangeCuration({
                        ...curation,
                        places: (curation.places || []).filter((item) => item.id !== p.id),
                      })
                    }
                  >
                    <TrashIcon size={11} />
                  </button>
                </div>
                <div className="potion-db-gcard-body">
                  <span className="potion-cur-gal-title">{p.name}</span>
                  <div className="potion-cur-gal-meta">
                    <span className="potion-db-select-pill tone-0">{p.city || 'Spot'}</span>
                    <button
                      type="button"
                      className={`potion-task-circle${p.visited ? ' is-checked' : ''}`}
                      style={{ width: 16, height: 16, flexBasis: 16, marginLeft: 'auto' }}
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
                  </div>
                </div>
              </div>
            ))}
            {quotes.map((q) => (
              <div key={q.id} className="potion-db-gcard">
                <div className="potion-db-gcard-body" style={{ padding: 14, flex: 1 }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontStyle: 'italic',
                      fontSize: 13.5,
                      lineHeight: 1.5,
                      color: 'var(--text-primary)',
                      flex: 1,
                    }}
                  >
                    &ldquo;{q.text}&rdquo;
                  </div>
                  <div className="potion-cur-gal-meta" style={{ marginTop: 8 }}>
                    <span className="potion-db-select-pill tone-4">{q.author || 'Quote'}</span>
                    <button
                      type="button"
                      className="potion-task-del-btn"
                      style={{ marginLeft: 'auto', opacity: 0.7 }}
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
                </div>
              </div>
            ))}
            <button type="button" className="potion-db-gcard-add" onClick={openAddModal}>
              <PlusIcon size={16} />
              <span>Add quote or spot</span>
            </button>
          </div>
        ) : (
          <div className="potion-cdb-table-wrap">
            <table className="potion-cdb-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Quote / Spot</th>
                  <th>Author / City</th>
                  <th style={{ width: 42 }} />
                </tr>
              </thead>
              <tbody>
                {places.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="potion-db-select-pill tone-0">Spot</span>
                    </td>
                    <td className="is-strong">{p.name}</td>
                    <td>{p.city || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="potion-task-del-btn"
                        style={{ opacity: 0.7 }}
                        onClick={() =>
                          onChangeCuration({
                            ...curation,
                            places: (curation.places || []).filter((item) => item.id !== p.id),
                          })
                        }
                      >
                        <TrashIcon size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
                {quotes.map((q) => (
                  <tr key={q.id}>
                    <td>
                      <span className="potion-db-select-pill tone-4">Quote</span>
                    </td>
                    <td className="is-strong">&ldquo;{q.text}&rdquo;</td>
                    <td>{q.author || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="potion-task-del-btn"
                        style={{ opacity: 0.7 }}
                        onClick={() =>
                          onChangeCuration({
                            ...curation,
                            quotes: (curation.quotes || []).filter((item) => item.id !== q.id),
                          })
                        }
                      >
                        <TrashIcon size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {/* ── CUSTOM USER FOLDER GALLERY / EDITABLE DATABASE TABLE ── */}
      {customFolder &&
        (layout === 'gallery' ? (
          <div className="potion-cdb-gallery">
            {customItems.map((it) => (
              <div key={it.id} className={`potion-db-gcard${it.done ? ' is-done' : ''}`}>
                <div className="potion-db-gcard-cover">
                  {it.imageUrl ? (
                    /sub/i.test(customFolder.label) ? (
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: 'var(--bg-surface)',
                          padding: 18,
                        }}
                      >
                        <img
                          src={it.imageUrl}
                          alt={it.text}
                          style={{ width: 56, height: 56, objectFit: 'contain' }}
                        />
                      </div>
                    ) : (
                      <img src={it.imageUrl} alt={it.text} />
                    )
                  ) : (
                    <div className="potion-db-gcard-placeholder">
                      <ImageIcon size={22} />
                    </div>
                  )}
                  <label className="potion-db-gcard-cover-btn">
                    <ImageIcon size={11} />
                    <span>Cover</span>
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) =>
                        void uploadCoverFor(e.target.files?.[0], (url) =>
                          onChangeCuration({
                            ...curation,
                            customFolders: (curation.customFolders || []).map((f) =>
                              f.id === customFolder.id
                                ? {
                                    ...f,
                                    items: f.items.map((x) =>
                                      x.id === it.id ? { ...x, imageUrl: url } : x
                                    ),
                                  }
                                : f
                            ),
                          })
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="potion-db-gcard-del"
                    onClick={() =>
                      onChangeCuration({
                        ...curation,
                        customFolders: (curation.customFolders || []).map((f) =>
                          f.id === customFolder.id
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
            <button type="button" className="potion-db-gcard-add" onClick={openAddModal}>
              <PlusIcon size={16} />
              <span>Add item</span>
            </button>
          </div>
        ) : (
          (() => {
            const cols: FolderTableColumn[] = customFolder.columns ?? [
              { id: 'link', name: 'Link', type: 'url' },
              { id: 'notes', name: 'Notes', type: 'text' },
            ];
            const updateFolder = (
              fn: (f: CustomCurationFolder) => CustomCurationFolder
            ) => {
              onChangeCuration({
                ...curation,
                customFolders: (curation.customFolders || []).map((f) =>
                  f.id === customFolder.id ? fn(f) : f
                ),
              });
            };
            const addColumn = () => {
              const newCol: FolderTableColumn = {
                id: `col_${Date.now()}`,
                name: `Column ${cols.length + 1}`,
                type: 'text',
              };
              updateFolder((f) => ({ ...f, columns: [...cols, newCol] }));
            };
            const updateColumn = (colId: string, patch: Partial<FolderTableColumn>) => {
              updateFolder((f) => ({
                ...f,
                columns: cols.map((c) => (c.id === colId ? { ...c, ...patch } : c)),
              }));
            };
            const removeColumn = (colId: string) => {
              updateFolder((f) => ({
                ...f,
                columns: cols.filter((c) => c.id !== colId),
              }));
            };
            const updateItemCell = (itemId: string, colId: string, val: string | boolean) => {
              updateFolder((f) => ({
                ...f,
                items: f.items.map((x) => {
                  if (x.id !== itemId) return x;
                  if (colId === 'link' && typeof val === 'string') {
                    return { ...x, url: val, fields: { ...(x.fields || {}), [colId]: val } };
                  }
                  return { ...x, fields: { ...(x.fields || {}), [colId]: val } };
                }),
              }));
            };
            const addInlineRow = () => {
              updateFolder((f) => ({
                ...f,
                items: [
                  ...f.items,
                  {
                    id: `ci-${Date.now()}`,
                    text: 'Untitled',
                    fields: {},
                    createdAt: Date.now(),
                  },
                ],
              }));
            };

            return (
              <div className="potion-cdb-table-wrap">
                <table className="potion-cdb-table is-editable">
                  <thead>
                    <tr>
                      <th style={{ width: 34 }} />
                      <th style={{ minWidth: 180 }}>
                        <input
                          type="text"
                          className="potion-cdb-th-input"
                          value={customFolder.titleColumnLabel ?? 'Title'}
                          aria-label="Primary column name"
                          onChange={(e) =>
                            updateFolder((f) => ({ ...f, titleColumnLabel: e.target.value }))
                          }
                        />
                      </th>
                      {cols.map((col) => (
                        <th key={col.id} style={{ minWidth: col.type === 'checkbox' ? 92 : 145 }}>
                          <div className="potion-cdb-th-cell">
                            <input
                              type="text"
                              className="potion-cdb-th-input"
                              value={col.name}
                              aria-label="Column name"
                              onChange={(e) => updateColumn(col.id, { name: e.target.value })}
                            />
                            <select
                              className="potion-cdb-th-type"
                              value={col.type}
                              title="Column type"
                              aria-label="Column type"
                              onChange={(e) =>
                                updateColumn(col.id, { type: e.target.value as FolderColumnType })
                              }
                            >
                              <option value="text">Text</option>
                              <option value="number">Num</option>
                              <option value="date">Date</option>
                              <option value="url">Link</option>
                              <option value="checkbox">Check</option>
                            </select>
                            <button
                              type="button"
                              className="potion-cdb-th-del"
                              title="Delete column"
                              aria-label={`Delete ${col.name} column`}
                              onClick={() => removeColumn(col.id)}
                            >
                              ×
                            </button>
                          </div>
                        </th>
                      ))}
                      <th style={{ width: 92 }}>
                        <button
                          type="button"
                          className="potion-cdb-add-col-btn"
                          onClick={addColumn}
                          title="Add column"
                        >
                          <PlusIcon size={11} /> Col
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {customItems.map((it) => (
                      <tr key={it.id} className={it.done ? 'is-done' : ''}>
                        <td>
                          <button
                            type="button"
                            className={`potion-task-circle${it.done ? ' is-checked' : ''}`}
                            style={{ width: 16, height: 16 }}
                            onClick={() =>
                              updateFolder((f) => ({
                                ...f,
                                items: f.items.map((x) =>
                                  x.id === it.id ? { ...x, done: !x.done } : x
                                ),
                              }))
                            }
                          >
                            {it.done ? '✓' : ''}
                          </button>
                        </td>
                        <td>
                          <input
                            type="text"
                            className="potion-cdb-cell-input is-strong"
                            value={it.text}
                            placeholder="Untitled…"
                            onChange={(e) =>
                              updateFolder((f) => ({
                                ...f,
                                items: f.items.map((x) =>
                                  x.id === it.id ? { ...x, text: e.target.value } : x
                                ),
                              }))
                            }
                          />
                        </td>
                        {cols.map((col) => {
                          const rawVal =
                            col.id === 'link'
                              ? it.fields?.[col.id] ?? it.url ?? ''
                              : it.fields?.[col.id] ?? '';
                          if (col.type === 'checkbox') {
                            const checked = Boolean(rawVal);
                            return (
                              <td key={col.id}>
                                <button
                                  type="button"
                                  className={`potion-task-circle${checked ? ' is-checked' : ''}`}
                                  style={{ width: 16, height: 16 }}
                                  onClick={() => updateItemCell(it.id, col.id, !checked)}
                                >
                                  {checked ? '✓' : ''}
                                </button>
                              </td>
                            );
                          }
                          if (col.type === 'url') {
                            const strVal = String(rawVal || '');
                            return (
                              <td key={col.id}>
                                <div className="potion-cdb-url-cell">
                                  <input
                                    type="text"
                                    className="potion-cdb-cell-input"
                                    value={strVal}
                                    placeholder="https://…"
                                    onChange={(e) => updateItemCell(it.id, col.id, e.target.value)}
                                  />
                                  {strVal && /^https?:\/\//i.test(strVal) && (
                                    <a
                                      href={strVal}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="potion-cdb-link"
                                      title="Open link"
                                    >
                                      ↗
                                    </a>
                                  )}
                                </div>
                              </td>
                            );
                          }
                          return (
                            <td key={col.id}>
                              <input
                                type={col.type === 'number' ? 'number' : col.type === 'date' ? 'date' : 'text'}
                                className="potion-cdb-cell-input"
                                value={String(rawVal || '')}
                                placeholder="—"
                                onChange={(e) => updateItemCell(it.id, col.id, e.target.value)}
                              />
                            </td>
                          );
                        })}
                        <td>
                          <button
                            type="button"
                            className="potion-task-del-btn"
                            style={{ opacity: 0.7 }}
                            title="Delete row"
                            onClick={() =>
                              updateFolder((f) => ({
                                ...f,
                                items: f.items.filter((x) => x.id !== it.id),
                              }))
                            }
                          >
                            <TrashIcon size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button type="button" className="potion-cdb-add-row-btn" onClick={addInlineRow}>
                  <PlusIcon size={12} /> New row
                </button>
              </div>
            );
          })()
        ))}

      {/* Clean Add Item Modal (keeps the Gallery DB page 100% clutter-free!) */}
      {addModalOpen && (
        <div className="potion-modal-backdrop" onClick={() => setAddModalOpen(false)}>
          <div className="potion-ev-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={(e) => void handleSaveNewItem(e)} className="potion-ev-form">
              <div className="potion-ev-head">
                {customFolder && /sub/i.test(customFolder.label) && imgDraft ? (
                  <img
                    src={imgDraft}
                    alt=""
                    style={{
                      width: 22,
                      height: 22,
                      objectFit: 'contain',
                      borderRadius: 5,
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <span className="potion-ev-dot" style={{ background: folderColor }} />
                )}
                <input
                  type="text"
                  autoFocus
                  className="potion-ev-title-input"
                  placeholder={
                    folderId === 'quotes-places' && qpKind === 'quote'
                      ? 'Paste or type quote…'
                      : customFolder?.titleColumnLabel
                      ? `${customFolder.titleColumnLabel}…`
                      : `New ${folderLabel.toLowerCase()} item…`
                  }
                  value={titleDraft}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setTitleDraft(nextVal);
                    if (customFolder && /sub/i.test(customFolder.label)) {
                      void searchBrandLogos(nextVal).then(setBrandLogoHits);
                    }
                  }}
                />
                <button
                  type="button"
                  className="potion-icon-btn"
                  onClick={() => setAddModalOpen(false)}
                >
                  <CloseIcon size={12} />
                </button>
              </div>

              {folderId === 'quotes-places' && (
                <div className="potion-ev-cat-pills">
                  <button
                    type="button"
                    className={`potion-ev-cat-pill${qpKind === 'place' ? ' is-active' : ''}`}
                    onClick={() => setQpKind('place')}
                  >
                    Place / Spot
                  </button>
                  <button
                    type="button"
                    className={`potion-ev-cat-pill${qpKind === 'quote' ? ' is-active' : ''}`}
                    onClick={() => setQpKind('quote')}
                  >
                    Quote
                  </button>
                </div>
              )}

              {(folderId === 'playlists' || folderId === 'wishlist') && (
                <label className="potion-ev-field">
                  <span className="potion-ev-label">
                    {folderId === 'playlists'
                      ? 'Spotify / YouTube / Music link'
                      : 'Link (auto-fetches cover & title)'}
                  </span>
                  <input
                    type="url"
                    className="potion-ev-input"
                    placeholder="https://..."
                    value={urlDraft}
                    onChange={(e) => {
                      setUrlDraft(e.target.value);
                      if (modalError) setModalError('');
                    }}
                  />
                  {modalError && (
                    <span style={{ fontSize: 11.5, color: 'var(--danger)', marginTop: 4 }}>
                      {modalError}
                    </span>
                  )}
                </label>
              )}

              {/* Hybrid Brand Logo Picker for Subscriptions (Iconify + 128px Domain Fallback) */}
              {customFolder && /sub/i.test(customFolder.label) && (
                <div className="potion-ev-section">
                  <span className="potion-ev-label">Select service logo</span>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 6,
                      maxHeight: 112,
                      overflowY: 'auto',
                    }}
                  >
                    {brandLogoHits.map((b) => {
                      const active = imgDraft === b.logoUrl;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          className={`potion-ev-cat-pill${active ? ' is-active' : ''}`}
                          onClick={() => {
                            setImgDraft(b.logoUrl);
                            if (!titleDraft.trim() || b.name.toLowerCase().includes(titleDraft.trim().toLowerCase())) {
                              setTitleDraft(b.name);
                            }
                            if (b.domain && !customFieldsDraft.link) {
                              setCustomFieldsDraft((prev) => ({
                                ...prev,
                                link: `https://${b.domain}`,
                              }));
                            }
                          }}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        >
                          <img
                            src={b.logoUrl}
                            alt=""
                            style={{ width: 15, height: 15, objectFit: 'contain', flexShrink: 0 }}
                          />
                          <span>{b.name}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      className="potion-ev-cat-pill"
                      onClick={() => {
                        setBrandBrowserQuery('');
                        setBrandBrowserList(getAllSubscriptionBrands());
                        setBrandBrowserOpen(true);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        borderStyle: 'dashed',
                      }}
                    >
                      <span>More…</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Dynamic Fields Driven by Custom Folder / Tracker Columns */}
              {customFolder &&
                (() => {
                  const cols: FolderTableColumn[] = customFolder.columns ?? [
                    { id: 'link', name: 'Link', type: 'url' },
                    { id: 'notes', name: 'Notes', type: 'text' },
                  ];
                  return (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                        gap: 10,
                      }}
                    >
                      {cols.map((col) => {
                        const val = customFieldsDraft[col.id];
                        const isFullWidth = col.type === 'url' || /note|desc|takeaway|weak/i.test(col.name);
                        if (col.type === 'checkbox') {
                          const checked = Boolean(val);
                          return (
                            <label
                              key={col.id}
                              style={{
                                gridColumn: 'span 2',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                fontSize: 12.5,
                                color: 'var(--text-secondary)',
                                cursor: 'pointer',
                                padding: '4px 2px',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setCustomFieldsDraft((prev) => ({
                                    ...prev,
                                    [col.id]: e.target.checked,
                                  }))
                                }
                              />
                              <span>{col.name}</span>
                            </label>
                          );
                        }
                        return (
                          <label
                            key={col.id}
                            className="potion-ev-field"
                            style={{ gridColumn: isFullWidth ? 'span 2' : 'span 1' }}
                          >
                            <span className="potion-ev-label">{col.name}</span>
                            <input
                              type={
                                col.type === 'number'
                                  ? 'number'
                                  : col.type === 'date'
                                  ? 'date'
                                  : col.type === 'url'
                                  ? 'url'
                                  : 'text'
                              }
                              className="potion-ev-input"
                              placeholder={
                                col.type === 'url'
                                  ? 'https://...'
                                  : col.type === 'number'
                                  ? '0'
                                  : `${col.name}…`
                              }
                              value={String(val ?? '')}
                              onChange={(e) => {
                                setCustomFieldsDraft((prev) => ({
                                  ...prev,
                                  [col.id]: e.target.value,
                                }));
                                if (modalError) setModalError('');
                              }}
                            />
                          </label>
                        );
                      })}
                      {modalError && (
                        <span
                          style={{
                            gridColumn: 'span 2',
                            fontSize: 11.5,
                            color: 'var(--danger)',
                          }}
                        >
                          {modalError}
                        </span>
                      )}
                    </div>
                  );
                })()}

              {folderId === 'wishlist' && (
                <div className="potion-ev-row-2">
                  <label className="potion-ev-field">
                    <span className="potion-ev-label">Price</span>
                    <input
                      type="text"
                      className="potion-ev-input"
                      placeholder="$120"
                      value={priceDraft}
                      onChange={(e) => setPriceDraft(e.target.value)}
                    />
                  </label>
                  <label className="potion-ev-field">
                    <span className="potion-ev-label">Priority</span>
                    <select
                      className="potion-ev-input"
                      value={priorityDraft}
                      onChange={(e) =>
                        setPriorityDraft(e.target.value as WishlistItem['priority'])
                      }
                    >
                      <option value="must">Must</option>
                      <option value="want">Want</option>
                      <option value="someday">Someday</option>
                    </select>
                  </label>
                </div>
              )}

              {folderId === 'bucket' && (
                <div className="potion-ev-row-2">
                  <label className="potion-ev-field">
                    <span className="potion-ev-label">Category</span>
                    <select
                      className="potion-ev-input"
                      value={catDraft}
                      onChange={(e) =>
                        setCatDraft(e.target.value as BucketListItem['category'])
                      }
                    >
                      {BUCKET_CATS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="potion-ev-field">
                    <span className="potion-ev-label">Target year</span>
                    <input
                      type="text"
                      className="potion-ev-input"
                      placeholder="2027"
                      value={subDraft}
                      onChange={(e) => setSubDraft(e.target.value)}
                    />
                  </label>
                </div>
              )}

              {(folderId === 'playlists' ||
                folderId === 'goals' ||
                folderId === 'quotes-places') && (
                <label className="potion-ev-field">
                  <span className="potion-ev-label">
                    {folderId === 'playlists'
                      ? 'Artist / Vibe'
                      : folderId === 'goals'
                      ? 'Target date'
                      : qpKind === 'quote'
                      ? 'Author / Source'
                      : 'City / Area'}
                  </span>
                  <input
                    type="text"
                    className="potion-ev-input"
                    placeholder={
                      folderId === 'playlists'
                        ? 'Late Night, Clairo…'
                        : folderId === 'goals'
                        ? 'Q2 2026'
                        : qpKind === 'quote'
                        ? 'Book or person'
                        : 'Tokyo, Paris…'
                    }
                    value={subDraft}
                    onChange={(e) => setSubDraft(e.target.value)}
                  />
                </label>
              )}

              {!(folderId === 'quotes-places' && qpKind === 'quote') &&
                !(customFolder && /sub/i.test(customFolder.label)) && (
                <label className="potion-ev-field">
                  <span className="potion-ev-label">Cover image (optional)</span>
                  <div style={{ display: 'flex', gap: 7 }}>
                    <input
                      type="url"
                      className="potion-ev-input"
                      placeholder="Paste image URL or upload…"
                      value={imgDraft}
                      onChange={(e) => setImgDraft(e.target.value)}
                    />
                    <button
                      type="button"
                      className="potion-cal-today-btn"
                      style={{ height: 36, flexShrink: 0 }}
                      onClick={() => modalImgRef.current?.click()}
                    >
                      Upload
                    </button>
                    <input
                      ref={modalImgRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) =>
                        void uploadCoverFor(e.target.files?.[0], (url) => setImgDraft(url))
                      }
                    />
                  </div>
                </label>
              )}

              <div className="potion-ev-footer">
                <button
                  type="button"
                  className="potion-ev-cancel"
                  onClick={() => setAddModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="potion-tasks-new-btn"
                  disabled={busy || (!titleDraft.trim() && !urlDraft.trim())}
                >
                  {busy ? 'Saving…' : 'Add'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* All Subscription Services & Brand Logos Modal */}
      {brandBrowserOpen && (
        <div
          className="potion-modal-backdrop"
          style={{ zIndex: 1150 }}
          onClick={() => setBrandBrowserOpen(false)}
        >
          <div
            className="potion-ev-modal"
            style={{
              maxWidth: 620,
              width: '92vw',
              maxHeight: '80vh',
              display: 'flex',
              flexDirection: 'column',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="potion-ev-head"
              style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)' }}
            >
              <SearchIcon size={14} />
              <input
                type="text"
                autoFocus
                className="potion-ev-title-input"
                placeholder="Search all services (Netflix, Antigravity, Gemini, Swiggy…)"
                value={brandBrowserQuery}
                onChange={(e) => {
                  const q = e.target.value;
                  setBrandBrowserQuery(q);
                  if (!q.trim()) {
                    setBrandBrowserList(getAllSubscriptionBrands());
                  } else {
                    void searchBrandLogos(q).then(setBrandBrowserList);
                  }
                }}
              />
              <button
                type="button"
                className="potion-icon-btn"
                onClick={() => setBrandBrowserOpen(false)}
              >
                <CloseIcon size={12} />
              </button>
            </div>

            <div
              style={{
                overflowY: 'auto',
                padding: 14,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
                gap: 8,
              }}
            >
              {brandBrowserList.map((b) => {
                const active = imgDraft === b.logoUrl;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setImgDraft(b.logoUrl);
                      setTitleDraft(b.name);
                      if (b.domain) {
                        setCustomFieldsDraft((prev) => ({
                          ...prev,
                          link: `https://${b.domain}`,
                        }));
                      }
                      setBrandBrowserOpen(false);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      padding: '9px 11px',
                      borderRadius: 10,
                      border: `1px solid ${active ? 'var(--accent)' : 'var(--border-subtle)'}`,
                      background: active
                        ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-surface))'
                        : 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                      fontSize: 12.5,
                      fontWeight: 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <img
                      src={b.logoUrl}
                      alt=""
                      style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0 }}
                    />
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {b.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── CREATE / EDIT HABIT MODAL (Dashboard modal design) ── */}
      {habitModalOpen && (
        <div
          className="potion-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHabitModalOpen(false);
          }}
        >
          <div className="potion-ev-modal" role="dialog" aria-label={editingHabitId ? 'Edit habit' : 'New habit'}>
            <form className="potion-ev-form" onSubmit={handleSaveHabit}>
              <div className="potion-ev-head">
                <span className="potion-ev-head-dot" style={{ background: habitColor }} />
                <input
                  type="text"
                  className="potion-ev-title-input"
                  placeholder="Habit name (e.g. Read 20 mins, Hydrate)…"
                  value={habitName}
                  onChange={(e) => setHabitName(e.target.value)}
                  autoFocus
                />
                <button
                  type="button"
                  className="potion-icon-btn"
                  onClick={() => setHabitModalOpen(false)}
                  aria-label="Close"
                >
                  <CloseIcon size={14} />
                </button>
              </div>

              <div className="potion-ev-field">
                <span className="potion-ev-label">Icon</span>
                <div className="potion-ev-cat-pills" style={{ gap: 5 }}>
                  {HABIT_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      className={`potion-ev-cat-pill${habitEmoji === em ? ' is-active' : ''}`}
                      style={{ padding: '4px 9px', fontSize: 15 }}
                      onClick={() => setHabitEmoji(em)}
                    >
                      {em}
                    </button>
                  ))}
                  <input
                    type="text"
                    className="potion-ev-input"
                    style={{ width: 54, height: 30, textAlign: 'center', padding: '0 6px' }}
                    maxLength={4}
                    value={habitEmoji}
                    onChange={(e) => setHabitEmoji(e.target.value)}
                    title="Custom emoji"
                  />
                </div>
              </div>

              <div className="potion-ev-field">
                <span className="potion-ev-label">Heatmap color</span>
                <div className="potion-ev-cat-pills" style={{ alignItems: 'center' }}>
                  {HABIT_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      className={`potion-ev-cat-pill${habitColor.toLowerCase() === c.hex ? ' is-active' : ''}`}
                      onClick={() => setHabitColor(c.hex)}
                    >
                      <span className="potion-ev-cat-dot" style={{ background: c.hex }} />
                      <span>{c.label}</span>
                    </button>
                  ))}
                  <label
                    className="potion-ev-cat-pill"
                    style={{ cursor: 'pointer', gap: 5 }}
                    title="Pick custom color"
                  >
                    <input
                      type="color"
                      value={habitColor}
                      onChange={(e) => setHabitColor(e.target.value)}
                      style={{ width: 16, height: 16, border: 'none', padding: 0, background: 'transparent', cursor: 'pointer' }}
                    />
                    <span>Custom</span>
                  </label>
                </div>
              </div>

              <div className="potion-ev-field">
                <span className="potion-ev-label">Target frequency</span>
                <div className="potion-ev-cat-pills">
                  {HABIT_FREQS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`potion-ev-cat-pill${habitFreq === f.id ? ' is-active' : ''}`}
                      onClick={() => setHabitFreq(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="potion-ev-footer" style={{ justifyContent: editingHabitId ? 'space-between' : 'flex-end' }}>
                {editingHabitId && (
                  <button
                    type="button"
                    className="potion-ev-cancel"
                    style={{ color: 'var(--danger)' }}
                    onClick={() => handleDeleteHabit(editingHabitId)}
                  >
                    Delete
                  </button>
                )}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="potion-ev-cancel"
                    onClick={() => setHabitModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="potion-tasks-new-btn"
                    disabled={!habitName.trim()}
                  >
                    {editingHabitId ? 'Save Changes' : 'Create Habit'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* All Subscription Services & Brand Logos Modal */}
      {brandBrowserOpen && (
        <div
          className="potion-modal-backdrop"
          style={{ zIndex: 1150 }}
          onClick={() => setBrandBrowserOpen(false)}
        >
          <div
            className="potion-ev-modal"
            style={{
              maxWidth: 620,
              width: '92vw',
              maxHeight: '80vh',
              display: 'flex',
              flexDirection: 'column',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="potion-ev-head"
              style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)' }}
            >
              <SearchIcon size={14} />
              <input
                type="text"
                autoFocus
                className="potion-ev-title-input"
                placeholder="Search all services (Netflix, Antigravity, Gemini, Swiggy…)"
                value={brandBrowserQuery}
                onChange={(e) => {
                  const q = e.target.value;
                  setBrandBrowserQuery(q);
                  if (!q.trim()) {
                    setBrandBrowserList(getAllSubscriptionBrands());
                  } else {
                    void searchBrandLogos(q).then(setBrandBrowserList);
                  }
                }}
              />
              <button
                type="button"
                className="potion-icon-btn"
                onClick={() => setBrandBrowserOpen(false)}
              >
                <CloseIcon size={12} />
              </button>
            </div>

            <div
              style={{
                overflowY: 'auto',
                padding: 14,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
                gap: 8,
              }}
            >
              {brandBrowserList.map((b) => {
                const active = imgDraft === b.logoUrl;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setImgDraft(b.logoUrl);
                      setTitleDraft(b.name);
                      if (b.domain) {
                        setCustomFieldsDraft((prev) => ({
                          ...prev,
                          link: `https://${b.domain}`,
                        }));
                      }
                      setBrandBrowserOpen(false);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      padding: '9px 11px',
                      borderRadius: 10,
                      border: `1px solid ${active ? 'var(--accent)' : 'var(--border-subtle)'}`,
                      background: active
                        ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-surface))'
                        : 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                      fontSize: 12.5,
                      fontWeight: 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <img
                      src={b.logoUrl}
                      alt=""
                      style={{ width: 20, height: 20, objectFit: 'contain', flexShrink: 0 }}
                    />
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {b.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
