import React, { useMemo, useRef, useState } from 'react';
import type {
  BucketListItem,
  CuratedPlace,
  CuratedPlaylist,
  CuratedQuote,
  CurationStore,
  CustomCurationFolder,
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
  const ytVid =
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{6,})/.exec(u);
  if (ytVid) {
    return {
      src: `https://www.youtube.com/embed/${ytVid[1]}`,
      kind: 'youtube',
    };
  }
  return null;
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
  const [busy, setBusy] = useState(false);

  // Unified modal form fields
  const [titleDraft, setTitleDraft] = useState('');
  const [urlDraft, setUrlDraft] = useState('');
  const [imgDraft, setImgDraft] = useState('');
  const [subDraft, setSubDraft] = useState(''); // vibe / author / city / targetDate
  const [priceDraft, setPriceDraft] = useState('');
  const [priorityDraft, setPriorityDraft] = useState<WishlistItem['priority']>('want');
  const [catDraft, setCatDraft] = useState<BucketListItem['category']>('Travel');
  const [qpKind, setQpKind] = useState<'place' | 'quote'>('place');

  const modalImgRef = useRef<HTMLInputElement>(null);

  const today = new Date();
  const todayIso = toLocalIso(today);
  const todayKey = `${space.id}::${todayIso}`;
  const todayMood = curation.moods[todayKey];
  const qNorm = query.trim().toLowerCase();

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

  const featuredEmbed = useMemo(
    () => (playlists[0]?.url ? toEmbedUrl(playlists[0].url) : null),
    [playlists]
  );

  const openAddModal = () => {
    setTitleDraft('');
    setUrlDraft('');
    setImgDraft('');
    setSubDraft('');
    setPriceDraft('');
    setPriorityDraft('want');
    setCatDraft('Travel');
    setAddModalOpen(true);
  };

  const handleSaveNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawTitle = titleDraft.trim();
    const rawUrl = urlDraft.trim();
    if (!rawTitle && !rawUrl) return;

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
                    imageUrl: resolvedImg,
                    done: false,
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
      : Object.keys(curation.moods).filter((k) => k.startsWith(`${space.id}::`)).length;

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

      {/* ── MOOD & VIBE VIEW ── */}
      {folderId === 'mood' && (
        <div className="potion-cdb-mood-card">
          <div className="potion-mood-row">
            {MOODS.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`potion-mood-chip${todayMood?.mood === m.id ? ' is-active' : ''}`}
                onClick={() =>
                  onChangeCuration({
                    ...curation,
                    moods: {
                      ...curation.moods,
                      [todayKey]: { dateIso: todayIso, mood: m.id, note: todayMood?.note || '' },
                    },
                  })
                }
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
            onChange={(e) =>
              onChangeCuration({
                ...curation,
                moods: {
                  ...curation.moods,
                  [todayKey]: {
                    dateIso: todayIso,
                    mood: todayMood?.mood || 'calm',
                    note: e.target.value,
                  },
                },
              })
            }
          />
          <div className="potion-mood-pixels" title="Last 28 days — click any day to open Journal">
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

      {/* ── PLAYLISTS GALLERY / TABLE DB ── */}
      {folderId === 'playlists' && (
        <>
          {featuredEmbed && (
            <iframe
              src={featuredEmbed.src}
              title="Featured Playlist"
              className="potion-hp-embed-frame"
              style={{ height: featuredEmbed.kind === 'spotify' ? 152 : 200, borderRadius: 12 }}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            />
          )}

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

      {/* ── CUSTOM USER FOLDER GALLERY / TABLE DB ── */}
      {customFolder &&
        (layout === 'gallery' ? (
          <div className="potion-cdb-gallery">
            {customItems.map((it) => (
              <div key={it.id} className={`potion-db-gcard${it.done ? ' is-done' : ''}`}>
                <div className="potion-db-gcard-cover">
                  {it.imageUrl ? (
                    <img src={it.imageUrl} alt={it.text} />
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
          <div className="potion-cdb-table-wrap">
            <table className="potion-cdb-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }} />
                  <th>Title</th>
                  <th>Link</th>
                  <th style={{ width: 42 }} />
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
                          onChangeCuration({
                            ...curation,
                            customFolders: (curation.customFolders || []).map((f) =>
                              f.id === customFolder.id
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
                    </td>
                    <td className="is-strong">{it.text}</td>
                    <td>
                      {it.url ? (
                        <a href={it.url} target="_blank" rel="noreferrer" className="potion-cdb-link">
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
                            customFolders: (curation.customFolders || []).map((f) =>
                              f.id === customFolder.id
                                ? { ...f, items: f.items.filter((x) => x.id !== it.id) }
                                : f
                            ),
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

      {/* Clean Add Item Modal (keeps the Gallery DB page 100% clutter-free!) */}
      {addModalOpen && (
        <div className="potion-modal-backdrop" onClick={() => setAddModalOpen(false)}>
          <div className="potion-ev-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={(e) => void handleSaveNewItem(e)} className="potion-ev-form">
              <div className="potion-ev-head">
                <span className="potion-ev-dot" style={{ background: folderColor }} />
                <input
                  type="text"
                  autoFocus
                  className="potion-ev-title-input"
                  placeholder={
                    folderId === 'quotes-places' && qpKind === 'quote'
                      ? 'Paste or type quote…'
                      : `New ${folderLabel.toLowerCase()} item…`
                  }
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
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

              {(folderId === 'playlists' || folderId === 'wishlist' || customFolder) && (
                <label className="potion-ev-field">
                  <span className="potion-ev-label">Link (auto-fetches cover &amp; title)</span>
                  <input
                    type="url"
                    className="potion-ev-input"
                    placeholder="https://..."
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                  />
                </label>
              )}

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

              {!(folderId === 'quotes-places' && qpKind === 'quote') && (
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
    </div>
  );
};
