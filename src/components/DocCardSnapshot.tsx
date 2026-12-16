import React, { useMemo } from 'react';
import { decodeNoteDocument } from '../utils/noteCodec';
import type {
  DatabaseSceneData,
  KanbanSceneData,
  MoodboardSceneData,
  ReaderSceneData,
  WhiteboardSceneData,
} from '../types';
import type { EditorJSData } from 'nextgen-block-editor';
import { BookOpenIcon, KanbanIcon, MoodboardIcon, WhiteboardIcon } from './Icons';

interface DocCardSnapshotProps {
  raw: string;
}

function stripHtml(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ─── 1. Whiteboard Vector SVG Snapshot ──────────────────────── */
const WhiteboardSnapshot: React.FC<{ data?: WhiteboardSceneData }> = ({ data }) => {
  const elements = (data?.elements || []).filter(
    (el) => el && !el.isDeleted && typeof el.x === 'number' && typeof el.y === 'number'
  );

  if (elements.length === 0) {
    return (
      <div className="potion-snap-wb is-empty">
        <WhiteboardIcon size={20} />
        <span>Empty whiteboard</span>
      </div>
    );
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    const x = Number(el.x) || 0;
    const y = Number(el.y) || 0;
    const w = Math.abs(Number(el.width) || 0);
    const h = Math.abs(Number(el.height) || 0);
    const pts = Array.isArray(el.points) ? (el.points as [number, number][]) : null;
    if (pts && pts.length > 0) {
      for (const [px, py] of pts) {
        minX = Math.min(minX, x + px);
        minY = Math.min(minY, y + py);
        maxX = Math.max(maxX, x + px);
        maxY = Math.max(maxY, y + py);
      }
    } else {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + Math.max(w, 12));
      maxY = Math.max(maxY, y + Math.max(h, 12));
    }
  }

  const pad = Math.max(24, Math.max(maxX - minX, maxY - minY) * 0.12);
  const vbX = minX - pad;
  const vbY = minY - pad;
  const vbW = Math.max(120, maxX - minX + pad * 2);
  const vbH = Math.max(80, maxY - minY + pad * 2);
  const strokeBase = Math.max(2, Math.min(vbW, vbH) * 0.012);

  return (
    <div className="potion-snap-wb">
      <svg
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        preserveAspectRatio="xMidYMid meet"
        className="potion-snap-wb-svg"
      >
        {elements.slice(0, 48).map((el, idx) => {
          const type = String(el.type || '');
          const x = Number(el.x) || 0;
          const y = Number(el.y) || 0;
          const w = Math.abs(Number(el.width) || 0);
          const h = Math.abs(Number(el.height) || 0);
          const rawStroke = typeof el.strokeColor === 'string' ? el.strokeColor : '#1e1e24';
          const stroke = rawStroke === 'transparent' ? 'none' : rawStroke;
          const rawBg = typeof el.backgroundColor === 'string' ? el.backgroundColor : 'transparent';
          const fill = rawBg === 'transparent' ? 'none' : rawBg;
          const sw = Math.max(strokeBase, (Number(el.strokeWidth) || 2) * (strokeBase / 2));
          const key = String(el.id || idx);

          if (type === 'rectangle') {
            return (
              <rect
                key={key}
                x={x}
                y={y}
                width={w}
                height={h}
                rx={Math.min(w, h) * 0.08}
                fill={fill}
                stroke={stroke}
                strokeWidth={sw}
              />
            );
          }
          if (type === 'ellipse') {
            return (
              <ellipse
                key={key}
                cx={x + w / 2}
                cy={y + h / 2}
                rx={w / 2}
                ry={h / 2}
                fill={fill}
                stroke={stroke}
                strokeWidth={sw}
              />
            );
          }
          if (type === 'diamond') {
            const pts = `${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`;
            return (
              <polygon
                key={key}
                points={pts}
                fill={fill}
                stroke={stroke}
                strokeWidth={sw}
              />
            );
          }
          if (type === 'line' || type === 'arrow' || type === 'freedraw') {
            const pts = Array.isArray(el.points) ? (el.points as [number, number][]) : [];
            if (pts.length < 2) return null;
            const d = pts
              .map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${x + px} ${y + py}`)
              .join(' ');
            return (
              <path
                key={key}
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={sw}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          }
          if (type === 'text') {
            const text = String(el.text || '').split('\n')[0];
            if (!text) return null;
            const fs = Math.max(12, Number(el.fontSize) || 18);
            return (
              <text
                key={key}
                x={x}
                y={y + fs}
                fill={stroke === 'none' ? '#1e1e24' : stroke}
                fontSize={fs}
                fontFamily="system-ui, sans-serif"
                fontWeight="600"
              >
                {text.slice(0, 32)}
              </text>
            );
          }
          return null;
        })}
      </svg>
    </div>
  );
};

/* ─── 2. Database Live Mini-Grid Snapshot ────────────────────── */
const DatabaseSnapshot: React.FC<{ data?: DatabaseSceneData }> = ({ data }) => {
  const cols = (data?.columns || []).filter((c) => !c.hidden).slice(0, 4);
  const rows = (data?.rows || []).slice(0, 5);

  if (cols.length === 0) {
    return (
      <div className="potion-snap-empty">Empty database</div>
    );
  }

  return (
    <div className="potion-snap-db">
      <div
        className="potion-snap-db-row is-head"
        style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}
      >
        {cols.map((c) => (
          <span key={c.id} className="potion-snap-db-cell">
            {c.name}
          </span>
        ))}
      </div>
      {rows.map((r) => (
        <div
          key={r.id}
          className="potion-snap-db-row"
          style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}
        >
          {cols.map((c) => {
            const val = r.cells?.[c.id];
            return (
              <span key={c.id} className="potion-snap-db-cell">
                {c.type === 'checkbox' ? (
                  <span className={`potion-snap-check${val ? ' is-on' : ''}`} />
                ) : val ? (
                  String(val)
                ) : (
                  <span className="potion-snap-dash">—</span>
                )}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
};

/* ─── 3. Moodboard Mini Collage Snapshot ─────────────────────── */
const MoodboardSnapshot: React.FC<{ data?: MoodboardSceneData }> = ({ data }) => {
  const cards = (data?.cards || []).slice(0, 6);
  if (cards.length === 0) {
    return (
      <div className="potion-snap-empty-icon">
        <MoodboardIcon size={20} />
        <span>Empty moodboard</span>
      </div>
    );
  }

  return (
    <div className="potion-snap-mb">
      {cards.map((card) => {
        if (card.type === 'image' && card.image) {
          return (
            <div key={card.id} className="potion-snap-mb-tile is-img">
              <img src={card.image} alt="" loading="lazy" />
            </div>
          );
        }
        if (card.type === 'sticky') {
          return (
            <div
              key={card.id}
              className={`potion-snap-mb-tile is-sticky sticky-${card.color || 'yellow'}`}
            >
              <span>{(card.text || 'Note').slice(0, 46)}</span>
            </div>
          );
        }
        return (
          <div key={card.id} className="potion-snap-mb-tile is-link">
            {card.image && <img src={card.image} alt="" loading="lazy" />}
            <span>{(card.title || card.siteName || card.url || 'Link').slice(0, 34)}</span>
          </div>
        );
      })}
    </div>
  );
};

/* ─── 4. Reader / PDF Snapshot ───────────────────────────────── */
const ReaderSnapshot: React.FC<{ data?: ReaderSceneData }> = ({ data }) => {
  if (!data || data.sourceType === 'empty') {
    return (
      <div className="potion-snap-empty-icon">
        <BookOpenIcon size={20} />
        <span>Drop PDF or paste URL</span>
      </div>
    );
  }

  const firstImg = data.blocks?.find((b) => b.tag === 'image' && b.src)?.src;
  const firstText = data.blocks?.find((b) => b.tag === 'p' && b.text)?.text || '';
  const hlCount = data.highlights?.length || 0;

  return (
    <div className="potion-snap-reader">
      {firstImg && (
        <div className="potion-snap-reader-hero">
          <img src={firstImg} alt="" loading="lazy" />
        </div>
      )}
      <div className="potion-snap-reader-meta">
        <span className="potion-snap-reader-badge">
          {data.sourceType === 'pdf' ? 'PDF' : data.siteName || 'ARTICLE'}
        </span>
        {hlCount > 0 && (
          <span className="potion-snap-reader-hl">{hlCount} highlights</span>
        )}
      </div>
      <div className="potion-snap-reader-title">
        {data.title || data.pdfName || 'Saved Document'}
      </div>
      {firstText && <p className="potion-snap-reader-body">{firstText.slice(0, 110)}</p>}
    </div>
  );
};

/* ─── 5. Kanban Live Mini-Board Snapshot ─────────────────────── */
const KanbanSnapshot: React.FC<{ data?: KanbanSceneData }> = ({ data }) => {
  const cols = (data?.columns || []).slice(0, 4);
  const cards = data?.cards || [];
  if (cols.length === 0) {
    return (
      <div className="potion-snap-empty-icon">
        <KanbanIcon size={20} />
        <span>Empty Kanban</span>
      </div>
    );
  }
  return (
    <div
      className="potion-snap-kb"
      style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}
    >
      {cols.map((col) => {
        const colCards = cards.filter((c) => c.columnId === col.id).slice(0, 3);
        return (
          <div key={col.id} className="potion-snap-kb-col">
            <div className="potion-snap-kb-head">
              <span className="potion-snap-kb-dot" style={{ background: col.color }} />
              <span>{col.title}</span>
            </div>
            {colCards.map((c) => (
              <div key={c.id} className="potion-snap-kb-card">
                {c.title}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
};

/* ─── 6. Rich Note Miniature Page Snapshot ───────────────────── */
const NoteSnapshot: React.FC<{ data: EditorJSData }> = ({ data }) => {
  const blocks = (data?.blocks || []).slice(0, 8);
  const meaningful = blocks.filter((b) => {
    const d = (b.data || {}) as Record<string, unknown>;
    if (b.type === 'image') return Boolean((d.file as { url?: string } | undefined)?.url || d.url);
    if (b.type === 'checklist' || b.type === 'list') return Array.isArray(d.items) && d.items.length > 0;
    if (b.type === 'code') return Boolean(String(d.code || '').trim());
    return Boolean(stripHtml(d.text));
  });

  if (meaningful.length === 0) {
    return <p className="potion-craft-excerpt is-empty">Empty note — click to write…</p>;
  }

  return (
    <div className="potion-snap-note">
      {meaningful.slice(0, 6).map((b, i) => {
        const d = (b.data || {}) as Record<string, unknown>;
        if (b.type === 'header') {
          return (
            <div key={b.id || i} className="potion-snap-note-h">
              {stripHtml(d.text)}
            </div>
          );
        }
        if (b.type === 'image') {
          const url = String((d.file as { url?: string } | undefined)?.url || d.url || '');
          return url ? (
            <div key={b.id || i} className="potion-snap-note-img">
              <img src={url} alt="" loading="lazy" />
            </div>
          ) : null;
        }
        if (b.type === 'code') {
          return (
            <div key={b.id || i} className="potion-snap-note-code">
              {String(d.code || '').slice(0, 80)}
            </div>
          );
        }
        if (b.type === 'quote' || b.type === 'callout') {
          return (
            <div key={b.id || i} className="potion-snap-note-quote">
              {stripHtml(d.text)}
            </div>
          );
        }
        if (b.type === 'checklist' && Array.isArray(d.items)) {
          return (
            <div key={b.id || i} className="potion-snap-note-list">
              {(d.items as { text?: string; checked?: boolean }[]).slice(0, 3).map((it, idx) => (
                <div key={idx} className="potion-snap-note-li">
                  <span className={`potion-snap-check${it.checked ? ' is-on' : ''}`} />
                  <span>{stripHtml(it.text)}</span>
                </div>
              ))}
            </div>
          );
        }
        if (b.type === 'list' && Array.isArray(d.items)) {
          return (
            <div key={b.id || i} className="potion-snap-note-list">
              {(d.items as (string | { content?: string; text?: string })[])
                .slice(0, 3)
                .map((it, idx) => (
                  <div key={idx} className="potion-snap-note-li">
                    <span className="potion-snap-bullet">•</span>
                    <span>
                      {stripHtml(typeof it === 'string' ? it : it.content || it.text || '')}
                    </span>
                  </div>
                ))}
            </div>
          );
        }
        return (
          <div key={b.id || i} className="potion-snap-note-p">
            {stripHtml(d.text)}
          </div>
        );
      })}
    </div>
  );
};

export const DocCardSnapshot: React.FC<DocCardSnapshotProps> = React.memo(({ raw }) => {
  const decoded = useMemo(() => decodeNoteDocument(raw), [raw]);

  if (decoded.kind === 'whiteboard') {
    return <WhiteboardSnapshot data={decoded.whiteboardData} />;
  }
  if (decoded.kind === 'database') {
    return <DatabaseSnapshot data={decoded.databaseData} />;
  }
  if (decoded.kind === 'moodboard') {
    return <MoodboardSnapshot data={decoded.moodboardData} />;
  }
  if (decoded.kind === 'reader') {
    return <ReaderSnapshot data={decoded.readerData} />;
  }
  if (decoded.kind === 'kanban') {
    return <KanbanSnapshot data={decoded.kanbanData} />;
  }
  return <NoteSnapshot data={decoded.data} />;
});
