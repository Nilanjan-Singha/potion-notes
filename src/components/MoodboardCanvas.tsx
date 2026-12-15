import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  LinkMetadata,
  MoodboardCard,
  MoodboardSceneData,
  NoteTab,
  NoteViewMode,
  StickyColor,
} from '../types';
import {
  CloseIcon,
  EditPencilIcon,
  FolderIcon,
  ImageIcon,
  MoodboardIcon,
  PinIcon,
  PlusIcon,
  PreviewEyeIcon,
  SearchIcon,
  StarIcon,
  StickyNoteIcon,
} from './Icons';

interface MoodboardCanvasProps {
  tab: NoteTab;
  isStarred: boolean;
  onChangeMode: (mode: NoteViewMode) => void;
  onChangeMoodboard: (mb: MoodboardSceneData) => void;
  onFetchMetadata: (url: string) => Promise<LinkMetadata>;
  onRenameMoodboard: (newTitle: string) => Promise<void>;
  onTogglePin: () => void;
  onToggleStar: () => void;
}

const STICKY_COLORS: { id: StickyColor; hex: string }[] = [
  { id: 'yellow', hex: '#fde047' },
  { id: 'peach', hex: '#fdba74' },
  { id: 'mint', hex: '#86efac' },
  { id: 'sky', hex: '#7dd3fc' },
  { id: 'lavender', hex: '#d8b4fe' },
  { id: 'rose', hex: '#fda4af' },
];

const URL_RE = /^https?:\/\/\S+$/i;

function isUrl(text: string): boolean {
  return URL_RE.test(text.trim());
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function randomTilt(): number {
  const tilts = [-1.4, -0.8, 0.6, 1.2, -0.5, 0.9];
  return tilts[Math.floor(Math.random() * tilts.length)];
}

export const MoodboardCanvas: React.FC<MoodboardCanvasProps> = ({
  tab,
  isStarred,
  onChangeMode,
  onChangeMoodboard,
  onFetchMetadata,
  onRenameMoodboard,
  onTogglePin,
  onToggleStar,
}) => {
  const cards = tab.moodboardData?.cards || [];
  const cardsRef = useRef<MoodboardCard[]>(cards);
  cardsRef.current = cards;

  const [titleDraft, setTitleDraft] = useState(tab.name);
  const [quickInput, setQuickInput] = useState('');
  const [filter, setFilter] = useState<'all' | 'link' | 'image' | 'sticky'>('all');
  const [dragActive, setDragActive] = useState(false);
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const readOnly = tab.mode === 'preview';

  useEffect(() => {
    setTitleDraft(tab.name);
  }, [tab.path, tab.name]);

  const commitCards = useCallback(
    (next: MoodboardCard[]) => {
      cardsRef.current = next;
      onChangeMoodboard({ cards: next });
    },
    [onChangeMoodboard]
  );

  const addStickyNote = useCallback(
    (initialText = '', preferredColor?: StickyColor) => {
      const color =
        preferredColor ||
        STICKY_COLORS[cardsRef.current.length % STICKY_COLORS.length].id;
      const newCard: MoodboardCard = {
        id: `mb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'sticky',
        text: initialText,
        color,
        tilt: randomTilt(),
        createdAt: Date.now(),
      };
      commitCards([newCard, ...cardsRef.current]);
    },
    [commitCards]
  );

  const addImageCard = useCallback(
    (dataUrl: string, caption = '') => {
      const newCard: MoodboardCard = {
        id: `mb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'image',
        image: dataUrl,
        title: caption,
        createdAt: Date.now(),
      };
      commitCards([newCard, ...cardsRef.current]);
    },
    [commitCards]
  );

  const addLinkCard = useCallback(
    async (rawUrl: string) => {
      const cleanUrl = rawUrl.trim();
      const id = `mb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      let host = cleanUrl;
      try {
        host = new URL(cleanUrl).hostname.replace(/^www\./, '');
      } catch {
        // ignore
      }

      const placeholder: MoodboardCard = {
        id,
        type: 'link',
        url: cleanUrl,
        title: host,
        siteName: host,
        loading: true,
        createdAt: Date.now(),
      };
      commitCards([placeholder, ...cardsRef.current]);

      try {
        const meta = await onFetchMetadata(cleanUrl);
        if (meta.platform === 'image' && meta.image) {
          commitCards(
            cardsRef.current.map((c) =>
              c.id === id
                ? { ...c, type: 'image', image: meta.image, title: meta.title, loading: false }
                : c
            )
          );
          return;
        }
        commitCards(
          cardsRef.current.map((c) =>
            c.id === id
              ? {
                  ...c,
                  url: meta.url || cleanUrl,
                  platform: meta.platform,
                  title: meta.title || host,
                  description: meta.description || '',
                  author: meta.author || '',
                  image: meta.image || '',
                  favicon: meta.favicon || '',
                  siteName: meta.siteName || host,
                  extra: meta.extra,
                  loading: false,
                }
              : c
          )
        );
      } catch {
        commitCards(
          cardsRef.current.map((c) => (c.id === id ? { ...c, loading: false } : c))
        );
      }
    },
    [commitCards, onFetchMetadata]
  );

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = quickInput.trim();
    if (!val) return;
    setQuickInput('');
    if (isUrl(val)) {
      void addLinkCard(val);
    } else {
      addStickyNote(val);
    }
  };

  // Global Copy/Paste listener for instant images, URLs, and thoughts
  useEffect(() => {
    if (readOnly) return;
    const onPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const items = e.clipboardData?.items;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              const dataUrl = await fileToDataUrl(file);
              addImageCard(dataUrl);
              return;
            }
          }
        }
      }

      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (!text) return;
      e.preventDefault();
      if (isUrl(text)) {
        void addLinkCard(text);
      } else {
        addStickyNote(text);
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [readOnly, addImageCard, addLinkCard, addStickyNote]);

  // Drag & Drop files (images) or URLs directly onto canvas
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (readOnly || dragCardId) return;

    const files = Array.from(e.dataTransfer.files || []);
    const imgFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imgFiles.length > 0) {
      for (const file of imgFiles) {
        const dataUrl = await fileToDataUrl(file);
        addImageCard(dataUrl, file.name.replace(/\.[^.]+$/, ''));
      }
      return;
    }

    const droppedUrl =
      e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (droppedUrl && isUrl(droppedUrl.split('\n')[0])) {
      void addLinkCard(droppedUrl.split('\n')[0]);
    }
  };

  const updateCard = (id: string, patch: Partial<MoodboardCard>) => {
    commitCards(cards.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const deleteCard = (id: string) => {
    commitCards(cards.filter((c) => c.id !== id));
  };

  const reorderCard = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    const list = [...cards];
    const fromIdx = list.findIndex((c) => c.id === sourceId);
    const toIdx = list.findIndex((c) => c.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    commitCards(list);
  };

  const visibleCards = useMemo(
    () => (filter === 'all' ? cards : cards.filter((c) => c.type === filter)),
    [cards, filter]
  );

  const segments = tab.relPath.replace(/\.(md|markdown|txt)$/i, '').split('/').filter(Boolean);
  const folderSegments = segments.slice(0, -1);

  const commitTitle = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== tab.name) void onRenameMoodboard(clean);
    else setTitleDraft(tab.name);
  };

  return (
    <main
      className={`potion-workspace potion-mb-workspace${dragActive ? ' is-drag-over' : ''}`}
      onDragOver={(e) => {
        if (!readOnly && !dragCardId) {
          e.preventDefault();
          setDragActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={(e) => void handleDrop(e)}
    >
      {/* Top Breadcrumb Bar */}
      <div className="potion-note-bar potion-whiteboard-bar">
        <div className="potion-breadcrumb" title={tab.relPath}>
          {folderSegments.map((seg, i) => (
            <React.Fragment key={`${seg}-${i}`}>
              <FolderIcon size={12} />
              <span>{seg}</span>
              <span className="potion-breadcrumb-sep">/</span>
            </React.Fragment>
          ))}
          <MoodboardIcon size={13} />
          <input
            type="text"
            className="potion-wb-title-inline"
            value={titleDraft}
            aria-label="Moodboard title"
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </div>

        <div className="potion-note-controls">
          <div className="potion-mode-switch" role="group" aria-label="Moodboard mode">
            <button
              type="button"
              className={`potion-mode-btn${tab.mode === 'edit' ? ' is-active' : ''}`}
              onClick={() => onChangeMode('edit')}
            >
              <EditPencilIcon size={13} />
              <span>Collect</span>
            </button>
            <button
              type="button"
              className={`potion-mode-btn${tab.mode === 'preview' ? ' is-active' : ''}`}
              onClick={() => onChangeMode('preview')}
            >
              <PreviewEyeIcon size={13} />
              <span>Gallery</span>
            </button>
          </div>

          <button
            type="button"
            className={`potion-icon-btn${isStarred ? ' is-starred' : ''}`}
            onClick={onToggleStar}
          >
            <StarIcon size={15} filled={isStarred} />
          </button>

          <button
            type="button"
            className={`potion-icon-btn${tab.pinned ? ' is-active' : ''}`}
            onClick={onTogglePin}
          >
            <PinIcon size={14} />
          </button>
        </div>
      </div>

      {/* Moodboard Quick-Collect Bar */}
      {!readOnly && (
        <div className="potion-mb-toolbar">
          <form className="potion-mb-input-form" onSubmit={handleQuickSubmit}>
            <input
              type="text"
              className="potion-mb-url-input"
              placeholder="Paste any link (X, YouTube, GitHub, Reddit, Insta, LinkedIn) or quick thought…"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
            />
            <button
              type="submit"
              className="potion-btn-primary"
              style={{ height: 30, padding: '0 12px', fontSize: 12 }}
              disabled={!quickInput.trim()}
            >
              <PlusIcon size={12} /> Add
            </button>
          </form>

          <div className="potion-mb-toolbar-actions">
            <button
              type="button"
              className="potion-btn-secondary"
              style={{ height: 30, fontSize: 12, padding: '0 10px' }}
              onClick={() => addStickyNote('')}
            >
              <StickyNoteIcon size={13} /> Sticky Note
            </button>

            <button
              type="button"
              className="potion-btn-secondary"
              style={{ height: 30, fontSize: 12, padding: '0 10px' }}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImageIcon size={13} /> Image
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: 'none' }}
              onChange={async (e) => {
                const files = Array.from(e.target.files || []);
                for (const f of files) {
                  const dataUrl = await fileToDataUrl(f);
                  addImageCard(dataUrl, f.name.replace(/\.[^.]+$/, ''));
                }
                e.target.value = '';
              }}
            />
          </div>
        </div>
      )}

      {/* Filter Pills */}
      {cards.length > 0 && (
        <div className="potion-mb-filterbar">
          {(
            [
              ['all', `All (${cards.length})`],
              ['link', 'Links & Posts'],
              ['image', 'Images'],
              ['sticky', 'Sticky Notes'],
            ] as ['all' | 'link' | 'image' | 'sticky', string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`potion-filter-pill${filter === id ? ' is-active' : ''}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Masonry Canvas */}
      <div className="potion-mb-scroll">
        {visibleCards.length === 0 ? (
          <div className="potion-mb-empty">
            <MoodboardIcon size={34} />
            <h3>Collect your visual world</h3>
            <p>
              Press <code>Ctrl + V</code> anywhere or drag &amp; drop images and links from X,
              YouTube, GitHub, Reddit, Instagram, LinkedIn, or the web — or drop a sticky note.
            </p>
            {!readOnly && (
              <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                <button
                  type="button"
                  className="potion-btn-primary"
                  style={{ height: 34, fontSize: 12.5 }}
                  onClick={() => addStickyNote('')}
                >
                  <StickyNoteIcon size={14} /> Add Sticky Note
                </button>
                <button
                  type="button"
                  className="potion-btn-secondary"
                  style={{ height: 34, fontSize: 12.5 }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImageIcon size={14} /> Drop Image
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="potion-mb-masonry">
            {visibleCards.map((card) => {
              const cardDragProps = readOnly
                ? {}
                : {
                    draggable: true,
                    onDragStart: () => setDragCardId(card.id),
                    onDragEnd: () => setDragCardId(null),
                    onDragOver: (e: React.DragEvent) => e.preventDefault(),
                    onDrop: (e: React.DragEvent) => {
                      e.preventDefault();
                      if (dragCardId) reorderCard(dragCardId, card.id);
                      setDragCardId(null);
                    },
                  };

              /* ── Fun Sticky Note Card ── */
              if (card.type === 'sticky') {
                return (
                  <div
                    key={card.id}
                    {...cardDragProps}
                    className={`potion-mb-card potion-sticky-card sticky-${card.color || 'yellow'}`}
                    style={{ '--sticky-tilt': `${card.tilt || 0}deg` } as React.CSSProperties}
                  >
                    {!readOnly && (
                      <div className="potion-sticky-top">
                        <div className="potion-sticky-dots">
                          {STICKY_COLORS.map((sc) => (
                            <button
                              key={sc.id}
                              type="button"
                              className={`potion-sticky-dot${card.color === sc.id ? ' is-selected' : ''}`}
                              style={{ background: sc.hex }}
                              onClick={() => updateCard(card.id, { color: sc.id })}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          className="potion-mb-del"
                          title="Delete sticky"
                          onClick={() => deleteCard(card.id)}
                        >
                          <CloseIcon size={11} />
                        </button>
                      </div>
                    )}
                    <textarea
                      className="potion-sticky-textarea"
                      placeholder="Write a quick thought…"
                      readOnly={readOnly}
                      rows={4}
                      value={card.text || ''}
                      onChange={(e) => updateCard(card.id, { text: e.target.value })}
                    />
                  </div>
                );
              }

              /* ── Full-Bleed Image Card ── */
              if (card.type === 'image') {
                return (
                  <div
                    key={card.id}
                    {...cardDragProps}
                    className="potion-mb-card potion-mb-image-card"
                  >
                    <img src={card.image} alt={card.title || 'Moodboard image'} loading="lazy" />
                    <div className="potion-mb-image-overlay">
                      <button
                        type="button"
                        className="potion-mb-circle-btn"
                        title="Inspect image"
                        onClick={() => setLightboxSrc(card.image || null)}
                      >
                        <SearchIcon size={14} />
                      </button>
                      {!readOnly && (
                        <button
                          type="button"
                          className="potion-mb-circle-btn"
                          title="Remove"
                          onClick={() => deleteCard(card.id)}
                        >
                          <CloseIcon size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              /* ── Dynamic Link / Social Post / GitHub / YouTube Card ── */
              return (
                <div
                  key={card.id}
                  {...cardDragProps}
                  className={`potion-mb-card potion-mb-link-card platform-${card.platform || 'web'}${
                    card.loading ? ' is-loading' : ''
                  }`}
                >
                  {!readOnly && (
                    <button
                      type="button"
                      className="potion-mb-card-del"
                      title="Remove card"
                      onClick={() => deleteCard(card.id)}
                    >
                      <CloseIcon size={11} />
                    </button>
                  )}

                  {/* Hero Media Thumbnail (YouTube / Articles / Social Posts with Media) */}
                  {card.image && (
                    <a
                      href={card.url}
                      target="_blank"
                      rel="noreferrer"
                      className="potion-mb-link-hero"
                    >
                      <img src={card.image} alt={card.title || ''} loading="lazy" />
                      {card.platform === 'youtube' && (
                        <span className="potion-mb-yt-badge">▶</span>
                      )}
                    </a>
                  )}

                  <a
                    href={card.url}
                    target="_blank"
                    rel="noreferrer"
                    className="potion-mb-link-body"
                  >
                    {card.platform === 'x' && <div className="potion-mb-x-mark">𝕏</div>}

                    <div className="potion-mb-link-title">{card.title || card.url}</div>

                    {card.description && (
                      <div className="potion-mb-link-desc">{card.description}</div>
                    )}

                    {/* GitHub Repo Stats (like reference image!) */}
                    {card.platform === 'github' && card.extra && (
                      <div className="potion-mb-gh-meta">
                        {card.extra.language && (
                          <span>
                            <span className="potion-mb-gh-dot" />
                            {card.extra.language}
                          </span>
                        )}
                        {typeof card.extra.stars === 'number' && (
                          <span>★ {card.extra.stars.toLocaleString()}</span>
                        )}
                      </div>
                    )}

                    <div className="potion-mb-link-footer">
                      {card.favicon && (
                        <img
                          src={card.favicon}
                          alt=""
                          className="potion-mb-favicon"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      )}
                      <span>{card.siteName || card.author || card.url}</span>
                    </div>
                  </a>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Drop Overlay */}
      {dragActive && (
        <div className="potion-mb-drop-overlay">
          <div className="potion-mb-drop-pill">Drop image or link onto Moodboard</div>
        </div>
      )}

      {/* Full-Screen Image Lightbox */}
      {lightboxSrc && (
        <div className="potion-modal-backdrop" onClick={() => setLightboxSrc(null)}>
          <img
            src={lightboxSrc}
            alt="Full preview"
            style={{
              maxWidth: '90vw',
              maxHeight: '88vh',
              borderRadius: 14,
              boxShadow: '0 24px 64px rgba(0,0,0,0.65)',
            }}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </main>
  );
};

export default MoodboardCanvas;
