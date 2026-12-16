import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  HighlightColor,
  NoteTab,
  ReaderArticleResult,
  ReaderHighlight,
  ReaderSceneData,
} from '../types';
import {
  getArticleScroll,
  getCachedPdfUrl,
  loadPdfBlobUrl,
  savePdfBlob,
  setArticleScroll,
} from '../utils/pdfStore';
import {
  BookOpenIcon,
  CloseIcon,
  FileTextIcon,
  FolderIcon,
  PinIcon,
  PlusIcon,
  SidebarRightIcon,
  SparklesIcon,
  StarIcon,
} from './Icons';

interface ReaderCanvasProps {
  tab: NoteTab;
  isStarred: boolean;
  onChangeReader: (next: ReaderSceneData) => void;
  onFetchArticle: (url: string) => Promise<ReaderArticleResult>;
  onExtractToNote: (title: string, sourceUrl: string | undefined, highlights: ReaderHighlight[]) => Promise<void>;
  onRenameReader: (newTitle: string) => Promise<void>;
  onTogglePin: () => void;
  onToggleStar: () => void;
}

const HL_COLORS: { id: HighlightColor; hex: string; label: string }[] = [
  { id: 'amber', hex: '#fbbf24', label: 'Amber' },
  { id: 'emerald', hex: '#34d399', label: 'Emerald' },
  { id: 'sky', hex: '#38bdf8', label: 'Sky' },
  { id: 'rose', hex: '#fb7185', label: 'Rose' },
];

function renderHighlightedText(text: string, highlights: ReaderHighlight[]): React.ReactNode {
  if (!highlights.length) return text;
  const matches: { start: number; end: number; color: HighlightColor }[] = [];
  for (const h of highlights) {
    if (!h.text || h.text.length < 3) continue;
    const idx = text.indexOf(h.text);
    if (idx !== -1) {
      matches.push({ start: idx, end: idx + h.text.length, color: h.color });
    }
  }
  if (!matches.length) return text;
  matches.sort((a, b) => a.start - b.start);

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  matches.forEach((m, i) => {
    if (m.start < cursor) return;
    if (m.start > cursor) parts.push(text.slice(cursor, m.start));
    parts.push(
      <mark key={`${m.start}-${i}`} className={`potion-hl hl-${m.color}`}>
        {text.slice(m.start, m.end)}
      </mark>
    );
    cursor = m.end;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

export const ReaderCanvas: React.FC<ReaderCanvasProps> = ({
  tab,
  isStarred,
  onChangeReader,
  onFetchArticle,
  onExtractToNote,
  onRenameReader,
  onTogglePin,
  onToggleStar,
}) => {
  const reader: ReaderSceneData = tab.readerData || {
    sourceType: 'empty',
    highlights: [],
  };

  const [titleDraft, setTitleDraft] = useState(tab.name);
  const [urlInput, setUrlInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [fontSize, setFontSize] = useState(17);
  const [readerFont, setReaderFont] = useState<'serif' | 'sans'>('serif');
  const [railTab, setRailTab] = useState<'highlights' | 'toc'>('highlights');
  const [railOpen, setRailOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('potion_reader_rail_open');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const toggleRail = () => {
    setRailOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('potion_reader_rail_open', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(
    () => reader.pdfDataUrl || getCachedPdfUrl(reader.pdfStorageKey)
  );
  const [pdfPageDraft, setPdfPageDraft] = useState<string>(String(reader.pdfPage || 1));

  // Floating selection highlight popup for web articles
  const [selectionPopup, setSelectionPopup] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);

  // Manual quote/highlight form for PDFs (or quick note)
  const [addingManual, setAddingManual] = useState(false);
  const [manualText, setManualText] = useState('');
  const [manualPage, setManualPage] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [manualColor, setManualColor] = useState<HighlightColor>('amber');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const articleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitleDraft(tab.name);
    setSelectionPopup(null);
    setErrorMsg('');
    setPdfPageDraft(String(reader.pdfPage || 1));
  }, [tab.path, tab.name, reader.pdfPage]);

  // Restore persisted PDF from in-memory cache or IndexedDB whenever switching tabs/views/canvases
  useEffect(() => {
    if (reader.sourceType !== 'pdf') return;
    if (reader.pdfDataUrl) {
      setPdfBlobUrl(reader.pdfDataUrl);
      return;
    }
    const key = reader.pdfStorageKey;
    if (!key) {
      setPdfBlobUrl(null);
      return;
    }
    const instant = getCachedPdfUrl(key);
    if (instant) {
      setPdfBlobUrl(instant);
      return;
    }
    let cancelled = false;
    void loadPdfBlobUrl(key).then((url) => {
      if (!cancelled) setPdfBlobUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [tab.path, reader.sourceType, reader.pdfStorageKey, reader.pdfDataUrl]);

  // Restore article scroll position across view/canvas switches
  useEffect(() => {
    if (reader.sourceType !== 'article' || !articleRef.current) return;
    const saved = getArticleScroll(tab.path) || reader.articleScrollTop || 0;
    if (saved > 0) {
      requestAnimationFrame(() => {
        if (articleRef.current) articleRef.current.scrollTop = saved;
      });
    }
  }, [tab.path, reader.sourceType, reader.articleScrollTop]);

  const handleLoadUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const article = await onFetchArticle(raw);
      onChangeReader({
        ...reader,
        sourceType: 'article',
        url: article.url,
        title: article.title,
        author: article.author,
        siteName: article.siteName,
        favicon: article.favicon,
        blocks: article.blocks,
      });
      setUrlInput('');
      if (tab.name.startsWith('Untitled') && article.title) {
        void onRenameReader(article.title.slice(0, 72));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load article');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadPdfFile = async (file: File) => {
    const storageKey = reader.pdfStorageKey || `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const blobUrl = await savePdfBlob(storageKey, file);
    setPdfBlobUrl(blobUrl);
    const localPath = (file as File & { path?: string }).path;
    const cleanName = file.name.replace(/\.pdf$/i, '');
    setPdfPageDraft('1');
    onChangeReader({
      ...reader,
      sourceType: 'pdf',
      title: cleanName,
      pdfName: file.name,
      pdfStorageKey: storageKey,
      pdfLocalPath: localPath || reader.pdfLocalPath,
      pdfPage: 1,
      pdfDataUrl: blobUrl,
    });
    if (tab.name.startsWith('Untitled')) {
      void onRenameReader(cleanName.slice(0, 72));
    }
  };

  const setPdfPage = (nextPage: number) => {
    const safe = Math.max(1, Math.floor(nextPage || 1));
    setPdfPageDraft(String(safe));
    if (safe !== (reader.pdfPage || 1)) {
      onChangeReader({ ...reader, pdfPage: safe });
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files || []);
    const pdf = files.find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdf) {
      void handleLoadPdfFile(pdf);
      return;
    }
    const droppedUrl =
      e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (droppedUrl && /^https?:\/\//i.test(droppedUrl.trim())) {
      setUrlInput(droppedUrl.trim().split('\n')[0]);
    }
  };

  const handleArticleMouseUp = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      setSelectionPopup(null);
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 3) {
      setSelectionPopup(null);
      return;
    }
    const range = sel.getRangeAt(0);
    if (articleRef.current && !articleRef.current.contains(range.commonAncestorContainer)) {
      return;
    }
    const rect = range.getBoundingClientRect();
    setSelectionPopup({
      text,
      x: Math.min(window.innerWidth - 180, Math.max(120, rect.left + rect.width / 2)),
      y: Math.max(56, rect.top - 46),
    });
  };

  const addHighlight = (color: HighlightColor) => {
    if (!selectionPopup) return;
    const item: ReaderHighlight = {
      id: `hl-${Date.now()}`,
      text: selectionPopup.text,
      color,
      createdAt: Date.now(),
    };
    onChangeReader({ ...reader, highlights: [item, ...reader.highlights] });
    window.getSelection()?.removeAllRanges();
    setSelectionPopup(null);
  };

  const addManualHighlight = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    const item: ReaderHighlight = {
      id: `hl-${Date.now()}`,
      text: manualText.trim(),
      note: manualNote.trim() || undefined,
      page: manualPage.trim() || undefined,
      color: manualColor,
      createdAt: Date.now(),
    };
    onChangeReader({ ...reader, highlights: [item, ...reader.highlights] });
    setManualText('');
    setManualPage('');
    setManualNote('');
    setAddingManual(false);
  };

  const updateHighlightNote = (id: string, note: string) => {
    onChangeReader({
      ...reader,
      highlights: reader.highlights.map((h) => (h.id === id ? { ...h, note } : h)),
    });
  };

  const deleteHighlight = (id: string) => {
    onChangeReader({
      ...reader,
      highlights: reader.highlights.filter((h) => h.id !== id),
    });
  };

  const tocHeadings = useMemo(
    () =>
      (reader.blocks || []).filter(
        (b) => b.tag === 'heading' || b.tag === 'h1' || b.tag === 'h2' || b.tag === 'h3' || b.tag === 'h4'
      ),
    [reader.blocks]
  );

  const readMins = useMemo(() => {
    const words = (reader.blocks || []).reduce(
      (sum, b) => sum + b.text.split(/\s+/).filter(Boolean).length,
      0
    );
    return Math.max(1, Math.ceil(words / 220));
  }, [reader.blocks]);

  const segments = tab.relPath.replace(/\.(md|markdown|txt)$/i, '').split('/').filter(Boolean);
  const folderSegments = segments.slice(0, -1);

  const commitTitle = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== tab.name) void onRenameReader(clean);
    else setTitleDraft(tab.name);
  };

  return (
    <main
      className={`potion-workspace potion-reader-workspace${dragActive ? ' is-drag-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={handleDrop}
    >
      {/* Slim Header Bar */}
      <div className="potion-note-bar potion-whiteboard-bar">
        <div className="potion-breadcrumb" title={tab.relPath}>
          {folderSegments.map((seg, i) => (
            <React.Fragment key={`${seg}-${i}`}>
              <FolderIcon size={12} />
              <span>{seg}</span>
              <span className="potion-breadcrumb-sep">/</span>
            </React.Fragment>
          ))}
          <BookOpenIcon size={13} />
          <input
            type="text"
            className="potion-wb-title-inline"
            value={titleDraft}
            aria-label="Reader title"
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </div>

        <div className="potion-note-controls">
          {reader.sourceType === 'article' && (
            <div className="potion-segmented" style={{ marginRight: 4 }}>
              <button
                type="button"
                className={readerFont === 'serif' ? 'is-active' : ''}
                onClick={() => setReaderFont('serif')}
              >
                Serif
              </button>
              <button
                type="button"
                className={readerFont === 'sans' ? 'is-active' : ''}
                onClick={() => setReaderFont('sans')}
              >
                Sans
              </button>
              <button
                type="button"
                title="Decrease text size"
                onClick={() => setFontSize((s) => Math.max(14, s - 1))}
              >
                A-
              </button>
              <button
                type="button"
                title="Increase text size"
                onClick={() => setFontSize((s) => Math.min(24, s + 1))}
              >
                A+
              </button>
            </div>
          )}

          {reader.sourceType === 'pdf' && pdfBlobUrl && (
            <div
              className="potion-pdf-page-stepper"
              title={
                reader.pdfLocalPath
                  ? `Saved page · ${reader.pdfLocalPath}`
                  : 'Saved page number (preserved when switching views)'
              }
            >
              <button
                type="button"
                aria-label="Previous page"
                onClick={() => setPdfPage((reader.pdfPage || 1) - 1)}
              >
                ‹
              </button>
              <span className="potion-pdf-page-label">Pg</span>
              <input
                type="number"
                min={1}
                className="potion-pdf-page-input"
                value={pdfPageDraft}
                onChange={(e) => setPdfPageDraft(e.target.value)}
                onBlur={() => setPdfPage(Number(pdfPageDraft))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setPdfPage(Number(pdfPageDraft));
                    e.currentTarget.blur();
                  }
                }}
              />
              <button
                type="button"
                aria-label="Next page"
                onClick={() => setPdfPage((reader.pdfPage || 1) + 1)}
              >
                ›
              </button>
            </div>
          )}

          {reader.sourceType !== 'empty' && (
            <button
              type="button"
              className="potion-btn-secondary"
              style={{ height: 27, fontSize: 11.5, padding: '0 9px' }}
              onClick={() => fileInputRef.current?.click()}
            >
              Load PDF
            </button>
          )}

          <button
            type="button"
            className={`potion-icon-btn${railOpen ? ' is-active' : ''}`}
            title={railOpen ? 'Collapse Highlights & Contents sidebar' : 'Show Highlights & Contents sidebar'}
            aria-label="Toggle Reader sidebar"
            onClick={toggleRail}
          >
            <SidebarRightIcon size={15} />
          </button>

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

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleLoadPdfFile(f);
          e.target.value = '';
        }}
      />

      {/* Split Reader Layout: Reading Pane (Left) + Margin Annotations Rail (Right) */}
      <div className="potion-reader-body">
        <div className="potion-reader-main">
          {reader.sourceType === 'empty' ? (
            <div className="potion-reader-empty">
              <BookOpenIcon size={36} />
              <h2>Distraction-Free PDF &amp; Article Reader</h2>
              <p>
                Drop any <code>.pdf</code> file here or paste a web article URL to read cleanly,
                highlight passages, take margin notes, and extract highlights straight into a Potion
                Note.
              </p>

              <form className="potion-reader-url-form" onSubmit={(e) => void handleLoadUrl(e)}>
                <input
                  type="url"
                  className="potion-modal-input"
                  placeholder="https://example.com/article…"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                />
                <button
                  type="submit"
                  className="potion-btn-primary"
                  style={{ height: 38, flexShrink: 0 }}
                  disabled={loading || !urlInput.trim()}
                >
                  {loading ? 'Extracting…' : 'Load Article'}
                </button>
              </form>

              {errorMsg && (
                <div style={{ fontSize: 12.5, color: 'var(--danger)' }}>{errorMsg}</div>
              )}

              <button
                type="button"
                className="potion-btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <FileTextIcon size={14} /> Drop or Choose PDF File…
              </button>
            </div>
          ) : reader.sourceType === 'pdf' ? (
            pdfBlobUrl ? (
              <iframe
                key={`${pdfBlobUrl}#page=${reader.pdfPage || 1}`}
                src={`${pdfBlobUrl}#page=${reader.pdfPage || 1}`}
                title={reader.pdfName || 'PDF Document'}
                className="potion-pdf-frame"
              />
            ) : (
              <div className="potion-reader-empty">
                <FileTextIcon size={32} />
                <h3>Re-attach PDF: {reader.pdfName}</h3>
                <p>
                  Your highlights and margin notes are preserved on the right. Drop or re-select{' '}
                  <strong>{reader.pdfName}</strong> to resume viewing the PDF.
                </p>
                <button
                  type="button"
                  className="potion-btn-primary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Select PDF File…
                </button>
              </div>
            )
          ) : (
            <div
              className="potion-reader-article-scroll"
              onMouseUp={handleArticleMouseUp}
              onScroll={(e) => setArticleScroll(tab.path, e.currentTarget.scrollTop)}
              ref={articleRef}
            >
              <article
                className="potion-reader-article"
                style={{
                  fontFamily: readerFont === 'serif' ? 'var(--font-serif)' : 'var(--font-sans)',
                  fontSize,
                }}
              >
                <div className="potion-reader-source-row">
                  {reader.favicon && (
                    <img src={reader.favicon} alt="" className="potion-mb-favicon" />
                  )}
                  <span>{reader.siteName}</span>
                  {reader.author && (
                    <>
                      <span>·</span>
                      <span>{reader.author}</span>
                    </>
                  )}
                  <span>·</span>
                  <span>~{readMins} min read</span>
                </div>

                <h1 className="potion-reader-h1">{reader.title}</h1>

                <div className="potion-reader-tip">
                  Select any text below to highlight and add a margin annotation.
                </div>

                {(reader.blocks || []).map((b) => {
                  if (b.tag === 'h1' || b.tag === 'h2' || b.tag === 'heading') {
                    return (
                      <h2 key={b.id} id={`reader-${b.id}`} className="potion-reader-h2">
                        {renderHighlightedText(b.text, reader.highlights)}
                      </h2>
                    );
                  }
                  if (b.tag === 'h3' || b.tag === 'h4') {
                    return (
                      <h3 key={b.id} id={`reader-${b.id}`} className="potion-reader-h3">
                        {renderHighlightedText(b.text, reader.highlights)}
                      </h3>
                    );
                  }
                  if (b.tag === 'image' && b.src) {
                    return (
                      <figure key={b.id} className="potion-reader-figure">
                        <img
                          src={b.src}
                          alt={b.caption || ''}
                          loading="lazy"
                          onClick={() => setLightboxImg(b.src || null)}
                        />
                        {b.caption && (
                          <figcaption className="potion-reader-figcaption">
                            {b.caption}
                          </figcaption>
                        )}
                      </figure>
                    );
                  }
                  if (b.tag === 'code') {
                    return (
                      <div key={b.id} className="potion-reader-code-wrap">
                        <div className="potion-reader-code-head">
                          <span>{b.language || 'code'}</span>
                          <button
                            type="button"
                            className="potion-reader-copy-btn"
                            onClick={() => {
                              void navigator.clipboard?.writeText(b.text);
                              setCopiedCodeId(b.id);
                              window.setTimeout(() => setCopiedCodeId(null), 1400);
                            }}
                          >
                            {copiedCodeId === b.id ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <pre className="potion-reader-pre">
                          <code>{b.text}</code>
                        </pre>
                      </div>
                    );
                  }
                  if (b.tag === 'list' && b.items?.length) {
                    const ListTag = b.ordered ? 'ol' : 'ul';
                    return (
                      <ListTag key={b.id} className="potion-reader-list">
                        {b.items.map((item, idx) => (
                          <li key={idx}>
                            {renderHighlightedText(item, reader.highlights)}
                          </li>
                        ))}
                      </ListTag>
                    );
                  }
                  if (b.tag === 'quote') {
                    return (
                      <blockquote key={b.id} className="potion-reader-quote">
                        {renderHighlightedText(b.text, reader.highlights)}
                      </blockquote>
                    );
                  }
                  return (
                    <p key={b.id} className="potion-reader-p">
                      {renderHighlightedText(b.text, reader.highlights)}
                    </p>
                  );
                })}
              </article>
            </div>
          )}
        </div>

        {/* Right Margin Annotations & TOC Rail (Collapsible) */}
        {railOpen && (
        <aside className="potion-reader-rail">
          <div className="potion-reader-rail-head">
            <div className="potion-segmented">
              <button
                type="button"
                className={railTab === 'highlights' ? 'is-active' : ''}
                onClick={() => setRailTab('highlights')}
              >
                Highlights ({reader.highlights.length})
              </button>
              <button
                type="button"
                className={railTab === 'toc' ? 'is-active' : ''}
                onClick={() => setRailTab('toc')}
              >
                Contents ({tocHeadings.length})
              </button>
            </div>
            {railTab === 'highlights' && (
              <button
                type="button"
                className="potion-icon-btn"
                title="Add Highlight / Page Note"
                onClick={() => setAddingManual((v) => !v)}
              >
                <PlusIcon size={14} />
              </button>
            )}
          </div>

          {railTab === 'toc' ? (
            <div className="potion-reader-hl-list">
              {tocHeadings.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '12px 4px' }}>
                  No headings found in this document.
                </div>
              ) : (
                tocHeadings.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className="potion-outline-item"
                    style={{
                      paddingLeft: h.tag === 'h3' || h.tag === 'h4' ? 16 : 8,
                      fontSize: 12.2,
                    }}
                    onClick={() => {
                      document
                        .getElementById(`reader-${h.id}`)
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                  >
                    {h.text}
                  </button>
                ))
              )}
            </div>
          ) : (
            <>
              {/* 1-Click Extract Highlights to Note */}
              <button
                type="button"
                className="potion-btn-primary"
                style={{ width: '100%', height: 34, fontSize: 12.2 }}
                disabled={reader.highlights.length === 0}
                onClick={() =>
                  void onExtractToNote(
                    reader.title || tab.name,
                    reader.url,
                    reader.highlights
                  )
                }
              >
                <SparklesIcon size={13} /> Extract highlights to Note
              </button>

          {/* Manual Quote / PDF Page Note Composer */}
          {addingManual && (
            <form className="potion-reader-manual-form" onSubmit={addManualHighlight}>
              <textarea
                className="potion-reader-note-input"
                rows={3}
                autoFocus
                placeholder="Paste or type a highlighted quote…"
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
              />
              <input
                type="text"
                className="potion-reader-note-input"
                placeholder="Page # (optional, e.g. p. 12)"
                value={manualPage}
                onChange={(e) => setManualPage(e.target.value)}
              />
              <input
                type="text"
                className="potion-reader-note-input"
                placeholder="Margin annotation…"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  {HL_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`potion-rem-dot${manualColor === c.id ? ' is-selected' : ''}`}
                      style={{ background: c.hex, width: 14, height: 14 }}
                      onClick={() => setManualColor(c.id)}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="potion-btn-primary"
                  style={{ height: 27, padding: '0 10px', fontSize: 11.5 }}
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Highlights List */}
          <div className="potion-reader-hl-list">
            {reader.highlights.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '16px 4px' }}>
                {reader.sourceType === 'article'
                  ? 'Select any sentence in the article to highlight it here.'
                  : 'Click + above to capture page quotes & margin notes while reading.'}
              </div>
            ) : (
              reader.highlights.map((h) => (
                <div key={h.id} className={`potion-reader-hl-card hl-${h.color}`}>
                  <div className="potion-reader-hl-top">
                    {h.page ? <span className="potion-doc-card-badge">{h.page}</span> : <span />}
                    <button
                      type="button"
                      className="potion-task-del"
                      title="Delete highlight"
                      onClick={() => deleteHighlight(h.id)}
                    >
                      <CloseIcon size={11} />
                    </button>
                  </div>
                  <div className="potion-reader-hl-quote">“{h.text}”</div>
                  <textarea
                    className="potion-reader-margin-edit"
                    placeholder="Add a margin note…"
                    rows={2}
                    value={h.note || ''}
                    onChange={(e) => updateHighlightNote(h.id, e.target.value)}
                  />
                </div>
              ))
            )}
          </div>
            </>
          )}
        </aside>
        )}
      </div>

      {lightboxImg && (
        <div className="potion-modal-backdrop" onClick={() => setLightboxImg(null)}>
          <img
            src={lightboxImg}
            alt="Zoomed diagram"
            style={{ maxWidth: '92vw', maxHeight: '88vh', borderRadius: 12 }}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Floating Text Selection Highlighter Popover */}
      {selectionPopup && (
        <div
          className="potion-hl-popover"
          style={{ top: selectionPopup.y, left: selectionPopup.x }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <span style={{ fontSize: 11, color: 'var(--text-muted)', marginRight: 4 }}>Highlight:</span>
          {HL_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              className="potion-rem-dot"
              style={{ background: c.hex, width: 17, height: 17 }}
              title={`Highlight ${c.label}`}
              onClick={() => addHighlight(c.id)}
            />
          ))}
        </div>
      )}

      {dragActive && (
        <div className="potion-mb-drop-overlay">
          <div className="potion-mb-drop-pill">Drop PDF or Article URL to Read</div>
        </div>
      )}
    </main>
  );
};

export default ReaderCanvas;
