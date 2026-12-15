import React, { useMemo, useRef, useState } from 'react';
import type {
  MediaApiKeys,
  MediaCategory,
  MediaSearchResult,
  MediaStatus,
  MediaTrackerItem,
  PotionSpace,
} from '../types';
import {
  CloseIcon,
  ImageIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  StarIcon,
  TrackerIcon,
  TrashIcon,
} from './Icons';

interface TrackerViewProps {
  space: PotionSpace;
  items: MediaTrackerItem[];
  apiKeys?: MediaApiKeys;
  onChangeItems: (next: MediaTrackerItem[]) => void;
  onSearchMedia: (params: {
    category: MediaCategory;
    query: string;
    apiKeys?: MediaApiKeys;
  }) => Promise<MediaSearchResult[]>;
  onOpenApiSettings: () => void;
}

const CATEGORIES: { id: 'all' | MediaCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'movies-tv', label: 'Movies & TV' },
  { id: 'books', label: 'Books' },
  { id: 'games', label: 'Games' },
  { id: 'anime', label: 'Anime' },
];

const STATUSES: { id: 'all' | MediaStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in-progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
  { id: 'planned', label: 'Plan to' },
  { id: 'dropped', label: 'Dropped' },
];

const DEFAULT_UNIT: Record<MediaCategory, string> = {
  'movies-tv': 'eps',
  books: 'pages',
  games: 'hrs',
  anime: 'eps',
};

function statusLabel(cat: MediaCategory, status: MediaStatus): string {
  if (status === 'in-progress') {
    if (cat === 'books') return 'Reading';
    if (cat === 'games') return 'Playing';
    return 'Watching';
  }
  if (status === 'completed') return 'Completed';
  if (status === 'dropped') return 'Dropped';
  return 'Planned';
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const TrackerView: React.FC<TrackerViewProps> = ({
  space,
  items,
  apiKeys,
  onChangeItems,
  onSearchMedia,
  onOpenApiSettings,
}) => {
  const [catFilter, setCatFilter] = useState<'all' | MediaCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MediaStatus>('all');
  const [query, setQuery] = useState('');

  // Add / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<'search' | 'manual'>('search');

  // Search state
  const [searchCat, setSearchCat] = useState<MediaCategory>('anime');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchResults, setSearchResults] = useState<MediaSearchResult[]>([]);

  // Form state (Manual & Edit)
  const [formCategory, setFormCategory] = useState<MediaCategory>('anime');
  const [formStatus, setFormStatus] = useState<MediaStatus>('in-progress');
  const [formTitle, setFormTitle] = useState('');
  const [formSubtitle, setFormSubtitle] = useState('');
  const [formYear, setFormYear] = useState('');
  const [formCover, setFormCover] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formRating, setFormRating] = useState(0);
  const [formProgress, setFormProgress] = useState(0);
  const [formTotal, setFormTotal] = useState(12);
  const [formUnit, setFormUnit] = useState('eps');

  const coverInputRef = useRef<HTMLInputElement>(null);

  const spaceItems = useMemo(
    () => items.filter((i) => i.spaceId === space.id),
    [items, space.id]
  );

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return spaceItems
      .filter((item) => {
        if (catFilter !== 'all' && item.category !== catFilter) return false;
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (
          q &&
          !item.title.toLowerCase().includes(q) &&
          !(item.subtitle || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [spaceItems, catFilter, statusFilter, query]);

  const openAddModal = () => {
    const defaultCat: MediaCategory = catFilter === 'all' ? 'anime' : catFilter;
    setEditingId(null);
    setModalTab('search');
    setSearchCat(defaultCat);
    setSearchTerm('');
    setSearchError('');
    setSearchResults([]);
    setFormCategory(defaultCat);
    setFormStatus('in-progress');
    setFormTitle('');
    setFormSubtitle('');
    setFormYear('');
    setFormCover('');
    setFormDesc('');
    setFormNotes('');
    setFormRating(0);
    setFormProgress(0);
    setFormTotal(defaultCat === 'books' ? 300 : defaultCat === 'games' ? 20 : 12);
    setFormUnit(DEFAULT_UNIT[defaultCat]);
    setModalOpen(true);
  };

  const openEditModal = (item: MediaTrackerItem) => {
    setEditingId(item.id);
    setModalTab('manual');
    setFormCategory(item.category);
    setFormStatus(item.status);
    setFormTitle(item.title);
    setFormSubtitle(item.subtitle || '');
    setFormYear(item.year || '');
    setFormCover(item.coverUrl || '');
    setFormDesc(item.description || '');
    setFormNotes(item.notes || '');
    setFormRating(item.rating || 0);
    setFormProgress(item.progress || 0);
    setFormTotal(item.totalUnits || 0);
    setFormUnit(item.unitLabel || DEFAULT_UNIT[item.category]);
    setModalOpen(true);
  };

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    setSearchLoading(true);
    setSearchError('');
    try {
      const results = await onSearchMedia({
        category: searchCat,
        query: searchTerm.trim(),
        apiKeys,
      });
      setSearchResults(results);
      if (results.length === 0) setSearchError('No matches found. Try Manual entry instead.');
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed');
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const pickSearchResult = (res: MediaSearchResult) => {
    setFormCategory(res.category);
    setFormTitle(res.title);
    setFormSubtitle(res.subtitle);
    setFormYear(res.year);
    setFormCover(res.coverUrl);
    setFormDesc(res.description);
    setFormTotal(res.totalUnits || 1);
    setFormUnit(res.unitLabel || DEFAULT_UNIT[res.category]);
    setFormRating(res.ratingHint ? Math.round(res.ratingHint) : 0);
    setFormProgress(0);
    setFormStatus('planned');
    setModalTab('manual');
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) return;
    const now = Date.now();

    if (editingId) {
      onChangeItems(
        items.map((item) =>
          item.id === editingId
            ? {
                ...item,
                category: formCategory,
                status: formStatus,
                title: cleanTitle,
                subtitle: formSubtitle.trim() || undefined,
                year: formYear.trim() || undefined,
                coverUrl: formCover.trim() || undefined,
                description: formDesc.trim() || undefined,
                notes: formNotes.trim() || undefined,
                rating: formRating,
                progress: formProgress,
                totalUnits: formTotal,
                unitLabel: formUnit.trim() || DEFAULT_UNIT[formCategory],
                updatedAt: now,
              }
            : item
        )
      );
    } else {
      const created: MediaTrackerItem = {
        id: `tr-${now}`,
        spaceId: space.id,
        category: formCategory,
        status: formStatus,
        title: cleanTitle,
        subtitle: formSubtitle.trim() || undefined,
        year: formYear.trim() || undefined,
        coverUrl: formCover.trim() || undefined,
        description: formDesc.trim() || undefined,
        notes: formNotes.trim() || undefined,
        rating: formRating,
        progress: formProgress,
        totalUnits: formTotal,
        unitLabel: formUnit.trim() || DEFAULT_UNIT[formCategory],
        createdAt: now,
        updatedAt: now,
      };
      onChangeItems([created, ...items]);
    }
    setModalOpen(false);
  };

  const incrementProgress = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onChangeItems(
      items.map((item) => {
        if (item.id !== id) return item;
        const nextProg = item.totalUnits > 0 ? Math.min(item.totalUnits, item.progress + 1) : item.progress + 1;
        const nextStatus: MediaStatus =
          item.totalUnits > 0 && nextProg >= item.totalUnits ? 'completed' : 'in-progress';
        return { ...item, progress: nextProg, status: nextStatus, updatedAt: Date.now() };
      })
    );
  };

  const deleteItem = (id: string) => {
    onChangeItems(items.filter((i) => i.id !== id));
    setModalOpen(false);
  };

  return (
    <main className="potion-workspace">
      <div className="potion-home-scroll">
        <div className="potion-home-inner" style={{ maxWidth: 1120 }}>
          {/* Header */}
          <div className="potion-home-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <TrackerIcon size={20} />
              <h1 className="potion-home-title">Tracker</h1>
            </div>

            <div className="potion-home-actions">
              <div className="potion-home-search">
                <SearchIcon size={13} />
                <input
                  type="text"
                  placeholder="Filter shelf..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <button
                type="button"
                className="potion-btn-secondary"
                style={{ height: 32, fontSize: 12, padding: '0 10px' }}
                title="Configure TMDB, RAWG, Google Books API keys"
                onClick={onOpenApiSettings}
              >
                <SettingsIcon size={13} /> APIs
              </button>

              <button
                type="button"
                className="potion-btn-primary"
                style={{ height: 32, fontSize: 12.5, padding: '0 13px' }}
                onClick={openAddModal}
              >
                <PlusIcon size={13} /> Add Entry
              </button>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="potion-tracker-bars">
            <div className="potion-segmented">
              {CATEGORIES.map((c) => {
                const count =
                  c.id === 'all'
                    ? spaceItems.length
                    : spaceItems.filter((i) => i.category === c.id).length;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={catFilter === c.id ? 'is-active' : ''}
                    onClick={() => setCatFilter(c.id)}
                  >
                    {c.label}
                    {count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {STATUSES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={`potion-filter-pill${statusFilter === s.id ? ' is-active' : ''}`}
                  onClick={() => setStatusFilter(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Empty State OR Poster Shelf */}
          {visibleItems.length === 0 ? (
            <div className="potion-home-empty">
              <TrackerIcon size={32} />
              <div className="potion-home-empty-title" style={{ marginTop: 10 }}>
                {query.trim() ? 'No matching entries' : 'Your Media Shelf is clean'}
              </div>
              <p className="potion-home-empty-desc">
                Track Movies &amp; TV (TMDB), Anime (AniList), Books (OpenLibrary / Google Books),
                and Games (RAWG / Steam) — or add custom entries manually with your own cover art.
              </p>
              <button type="button" className="potion-btn-primary" onClick={openAddModal}>
                <PlusIcon size={14} /> Add First Entry
              </button>
            </div>
          ) : (
            <div className="potion-poster-grid">
              {visibleItems.map((item) => {
                const pct =
                  item.totalUnits > 0
                    ? Math.min(100, Math.round((item.progress / item.totalUnits) * 100))
                    : item.status === 'completed'
                    ? 100
                    : 0;
                return (
                  <div
                    key={item.id}
                    className="potion-poster-card"
                    onClick={() => openEditModal(item)}
                  >
                    <div className="potion-poster-art">
                      {item.coverUrl ? (
                        <img src={item.coverUrl} alt={item.title} loading="lazy" />
                      ) : (
                        <div className="potion-poster-fallback">
                          <TrackerIcon size={28} />
                          <span>{item.title}</span>
                        </div>
                      )}

                      <div className="potion-poster-badges">
                        <span className={`potion-poster-status st-${item.status}`}>
                          {statusLabel(item.category, item.status)}
                        </span>
                        {item.rating > 0 && (
                          <span className="potion-poster-rating">
                            <StarIcon size={10} filled /> {item.rating}
                          </span>
                        )}
                      </div>

                      <div className="potion-poster-scrim">
                        <div className="potion-poster-title">{item.title}</div>
                        <div className="potion-poster-sub">
                          {[item.year, item.subtitle].filter(Boolean).join(' · ') || item.category}
                        </div>

                        <div className="potion-poster-prog-row">
                          <div className="potion-poster-bar">
                            <div className="potion-poster-bar-fill" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="potion-poster-prog-text">
                            {item.progress}
                            {item.totalUnits > 0 ? `/${item.totalUnits}` : ''} {item.unitLabel}
                          </span>
                          {item.status !== 'completed' && (
                            <button
                              type="button"
                              className="potion-poster-plus"
                              title="Increment progress +1"
                              onClick={(e) => incrementProgress(item.id, e)}
                            >
                              +1
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Entry Modal */}
      {modalOpen && (
        <div className="potion-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div
            className="potion-modal"
            style={{ maxWidth: 560 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="potion-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>
                  {editingId ? 'Edit Entry' : 'Add to Tracker'}
                </span>
                {!editingId && (
                  <div className="potion-segmented">
                    <button
                      type="button"
                      className={modalTab === 'search' ? 'is-active' : ''}
                      onClick={() => setModalTab('search')}
                    >
                      Search API
                    </button>
                    <button
                      type="button"
                      className={modalTab === 'manual' ? 'is-active' : ''}
                      onClick={() => setModalTab('manual')}
                    >
                      Manual
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                className="potion-icon-btn"
                onClick={() => setModalOpen(false)}
              >
                <CloseIcon size={14} />
              </button>
            </div>

            {modalTab === 'search' ? (
              <div className="potion-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <form
                  style={{ display: 'flex', gap: 8 }}
                  onSubmit={(e) => void handleRunSearch(e)}
                >
                  <select
                    className="potion-modal-select"
                    style={{ width: 138 }}
                    value={searchCat}
                    onChange={(e) => setSearchCat(e.target.value as MediaCategory)}
                  >
                    <option value="anime">Anime (AniList)</option>
                    <option value="movies-tv">Movies &amp; TV (TMDB)</option>
                    <option value="books">Books</option>
                    <option value="games">Games</option>
                  </select>
                  <input
                    type="text"
                    autoFocus
                    className="potion-modal-input"
                    style={{ flex: 1 }}
                    placeholder="Search title…"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="potion-btn-primary"
                    style={{ height: 38, flexShrink: 0 }}
                    disabled={searchLoading}
                  >
                    {searchLoading ? '…' : 'Search'}
                  </button>
                </form>

                {searchError && (
                  <div
                    style={{
                      fontSize: 12.5,
                      color: 'var(--danger)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span>{searchError}</span>
                    {searchCat === 'movies-tv' && (
                      <button
                        type="button"
                        className="potion-btn-secondary"
                        style={{ height: 26, fontSize: 11.5 }}
                        onClick={() => {
                          setModalOpen(false);
                          onOpenApiSettings();
                        }}
                      >
                        Open API Settings
                      </button>
                    )}
                  </div>
                )}

                <div className="potion-tracker-search-list">
                  {searchResults.map((res) => (
                    <button
                      key={res.externalId}
                      type="button"
                      className="potion-tracker-search-row"
                      onClick={() => pickSearchResult(res)}
                    >
                      {res.coverUrl ? (
                        <img src={res.coverUrl} alt="" className="potion-tracker-thumb" />
                      ) : (
                        <div className="potion-tracker-thumb is-empty" />
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                          {res.title}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {[res.year, res.subtitle, res.source].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                      <span className="potion-doc-card-badge">Select</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveForm}>
                <div
                  className="potion-modal-body"
                  style={{ display: 'flex', flexDirection: 'column', gap: 11, maxHeight: '64vh', overflowY: 'auto' }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <select
                      className="potion-modal-select"
                      value={formCategory}
                      onChange={(e) => {
                        const c = e.target.value as MediaCategory;
                        setFormCategory(c);
                        setFormUnit(DEFAULT_UNIT[c]);
                      }}
                    >
                      <option value="movies-tv">Movies &amp; TV</option>
                      <option value="books">Books</option>
                      <option value="games">Games</option>
                      <option value="anime">Anime</option>
                    </select>
                    <select
                      className="potion-modal-select"
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as MediaStatus)}
                    >
                      <option value="in-progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="planned">Plan to</option>
                      <option value="dropped">Dropped</option>
                    </select>
                  </div>

                  <input
                    type="text"
                    required
                    className="potion-modal-input"
                    placeholder="Title…"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                  />

                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
                    <input
                      type="text"
                      className="potion-modal-input"
                      placeholder="Author / Studio / Genre…"
                      value={formSubtitle}
                      onChange={(e) => setFormSubtitle(e.target.value)}
                    />
                    <input
                      type="text"
                      className="potion-modal-input"
                      placeholder="Year"
                      value={formYear}
                      onChange={(e) => setFormYear(e.target.value)}
                    />
                  </div>

                  {/* Cover URL + Local Image Upload */}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      className="potion-modal-input"
                      style={{ flex: 1 }}
                      placeholder="Cover image URL or upload…"
                      value={formCover}
                      onChange={(e) => setFormCover(e.target.value)}
                    />
                    <button
                      type="button"
                      className="potion-btn-secondary"
                      style={{ height: 38, flexShrink: 0 }}
                      onClick={() => coverInputRef.current?.click()}
                    >
                      <ImageIcon size={14} /> Upload
                    </button>
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) setFormCover(await fileToDataUrl(f));
                        e.target.value = '';
                      }}
                    />
                  </div>

                  {/* Progress & Rating */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
                    <input
                      type="number"
                      min={0}
                      className="potion-modal-input"
                      placeholder="Done"
                      title="Current progress"
                      value={formProgress}
                      onChange={(e) => setFormProgress(Number(e.target.value))}
                    />
                    <input
                      type="number"
                      min={0}
                      className="potion-modal-input"
                      placeholder="Total"
                      title="Total episodes / pages / hours"
                      value={formTotal}
                      onChange={(e) => setFormTotal(Number(e.target.value))}
                    />
                    <input
                      type="text"
                      className="potion-modal-input"
                      placeholder="Unit"
                      value={formUnit}
                      onChange={(e) => setFormUnit(e.target.value)}
                    />
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.5}
                      className="potion-modal-input"
                      placeholder="★ /10"
                      title="Rating out of 10"
                      value={formRating}
                      onChange={(e) => setFormRating(Math.min(10, Math.max(0, Number(e.target.value))))}
                    />
                  </div>

                  <textarea
                    className="potion-reader-note-input"
                    rows={2}
                    placeholder="Synopsis / description…"
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                  />

                  <textarea
                    className="potion-reader-note-input"
                    rows={2}
                    placeholder="Personal thoughts or review notes…"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                  />
                </div>

                <div className="potion-modal-footer">
                  {editingId ? (
                    <button
                      type="button"
                      className="potion-btn-secondary"
                      style={{ color: 'var(--danger)' }}
                      onClick={() => deleteItem(editingId)}
                    >
                      <TrashIcon size={13} /> Delete
                    </button>
                  ) : (
                    <span />
                  )}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="potion-btn-secondary"
                      onClick={() => setModalOpen(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="potion-btn-primary">
                      {editingId ? 'Save Changes' : 'Add to Shelf'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
};
