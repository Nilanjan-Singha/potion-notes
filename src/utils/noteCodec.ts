import type { EditorJSData } from 'nextgen-block-editor';
import type {
  DatabaseSceneData,
  KanbanSceneData,
  MoodboardSceneData,
  NoteKind,
  OutlineItem,
  ReaderSceneData,
  WhiteboardSceneData,
} from '../types';

function stripTagsBasic(s: unknown): string {
  return typeof s === 'string' ? s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim() : '';
}

function blocksToMarkdown(data: EditorJSData): string {
  const blocks = Array.isArray(data.blocks) ? data.blocks : [];
  const out: string[] = [];
  for (const b of blocks) {
    const d = (b.data || {}) as Record<string, unknown>;
    if (b.type === 'header') {
      const lvl = Math.max(1, Math.min(6, Number(d.level) || 2));
      out.push(`${'#'.repeat(lvl)} ${stripTagsBasic(d.text)}`);
    } else if (b.type === 'paragraph') {
      const txt = stripTagsBasic(d.text);
      if (txt) out.push(txt);
    } else if (b.type === 'list' && Array.isArray(d.items)) {
      const ordered = d.style === 'ordered';
      const lines = d.items.map((it, i) => {
        const text =
          typeof it === 'string'
            ? stripTagsBasic(it)
            : stripTagsBasic((it as { content?: string; text?: string }).content || (it as { text?: string }).text);
        return ordered ? `${i + 1}. ${text}` : `- ${text}`;
      });
      if (lines.length) out.push(lines.join('\n'));
    } else if (b.type === 'checklist' && Array.isArray(d.items)) {
      const lines = d.items.map((it) => {
        const item = it as { text?: string; checked?: boolean };
        return `- [${item.checked ? 'x' : ' '}] ${stripTagsBasic(item.text)}`;
      });
      if (lines.length) out.push(lines.join('\n'));
    } else if (b.type === 'quote') {
      out.push(`> ${stripTagsBasic(d.text)}`);
    } else if (b.type === 'code') {
      const lang = typeof d.language === 'string' ? d.language : '';
      out.push(`\`\`\`${lang}\n${String(d.code || '')}\n\`\`\``);
    } else if (b.type === 'delimiter') {
      out.push('---');
    }
  }
  return out.join('\n\n');
}

function markdownToBlocks(md: string): EditorJSData['blocks'] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: EditorJSData['blocks'] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ type: 'code', data: { code: codeLines.join('\n'), language: lang } });
      continue;
    }
    const hMatch = /^(#{1,6})\s+(.+)$/.exec(line);
    if (hMatch) {
      blocks.push({ type: 'header', data: { level: hMatch[1].length, text: hMatch[2].trim() } });
      i += 1;
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      blocks.push({ type: 'delimiter', data: {} });
      i += 1;
      continue;
    }
    if (/^[-*]\s+\[[ xX]\]\s+/.test(line)) {
      const items: { text: string; checked: boolean }[] = [];
      while (i < lines.length && /^[-*]\s+\[[ xX]\]\s+/.test(lines[i])) {
        const m = /^[-*]\s+\[([ xX])\]\s+(.*)$/.exec(lines[i]);
        if (m) items.push({ checked: m[1].toLowerCase() === 'x', text: m[2] });
        i += 1;
      }
      blocks.push({ type: 'checklist', data: { items } });
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i]) && !/^[-*]\s+\[[ xX]\]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'list', data: { style: 'unordered', items } });
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'list', data: { style: 'ordered', items } });
      continue;
    }
    if (line.startsWith('> ')) {
      blocks.push({ type: 'quote', data: { text: line.slice(2).trim(), caption: '' } });
      i += 1;
      continue;
    }
    blocks.push({ type: 'paragraph', data: { text: line.trim() } });
    i += 1;
  }
  return blocks;
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const TRAILER_RE = /\n?<!--\s*potion-blocks:([A-Za-z0-9+/=]+)\s*-->\s*$/;
const WHITEBOARD_RE = /\n?<!--\s*potion-whiteboard:([A-Za-z0-9+/=]+)\s*-->\s*$/;
const DATABASE_RE = /\n?<!--\s*potion-database:([A-Za-z0-9+/=]+)\s*-->\s*$/;
const MOODBOARD_RE = /\n?<!--\s*potion-moodboard:([A-Za-z0-9+/=]+)\s*-->\s*$/;
const READER_RE = /\n?<!--\s*potion-reader:([A-Za-z0-9+/=]+)\s*-->\s*$/;
const KANBAN_RE = /\n?<!--\s*potion-kanban:([A-Za-z0-9+/=]+)\s*-->\s*$/;

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64Utf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export interface DecodedNote {
  kind: NoteKind;
  tags: string[];
  data: EditorJSData;
  whiteboardData?: WhiteboardSceneData;
  databaseData?: DatabaseSceneData;
  moodboardData?: MoodboardSceneData;
  readerData?: ReaderSceneData;
  kanbanData?: KanbanSceneData;
}

export function createDefaultKanban(): KanbanSceneData {
  return {
    columns: [
      { id: 'col-1', title: 'Backlog', color: '#64748b' },
      { id: 'col-2', title: 'In Progress', color: '#3b82f6' },
      { id: 'col-3', title: 'Review', color: '#f59e0b' },
      { id: 'col-4', title: 'Done', color: '#10b981' },
    ],
    cards: [],
  };
}

export function createDefaultDatabase(): DatabaseSceneData {
  return {
    columns: [
      { id: 'c1', name: 'Text 1', type: 'text' },
      { id: 'c2', name: 'Text 2', type: 'text' },
      { id: 'c3', name: 'Text 3', type: 'select' },
      { id: 'c4', name: 'Text 4', type: 'number' },
      { id: 'c5', name: 'Text 5', type: 'date' },
    ],
    rows: Array.from({ length: 5 }, (_, i) => ({
      id: `r-${Date.now()}-${i}`,
      cells: {},
    })),
    rowHeight: 'medium',
    striped: false,
  };
}

function parseFrontmatter(raw: string): { kind: NoteKind; tags: string[]; body: string } {
  const fmMatch = raw.match(FRONTMATTER_RE);
  if (!fmMatch) return { kind: 'note', tags: [], body: raw };

  const fmBlock = fmMatch[1];
  const body = raw.slice(fmMatch[0].length);
  const kindMatch = fmBlock.match(/^type:\s*(\w+)/m);
  const kind: NoteKind =
    kindMatch && kindMatch[1] === 'whiteboard'
      ? 'whiteboard'
      : kindMatch && kindMatch[1] === 'database'
      ? 'database'
      : kindMatch && kindMatch[1] === 'moodboard'
      ? 'moodboard'
      : kindMatch && kindMatch[1] === 'reader'
      ? 'reader'
      : kindMatch && kindMatch[1] === 'kanban'
      ? 'kanban'
      : 'note';

  const tagsMatch = fmBlock.match(/^tags:\s*\[(.*?)\]/m);
  const tags = tagsMatch
    ? tagsMatch[1]
        .split(',')
        .map((t) => t.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean)
    : [];

  return { kind, tags, body };
}

/**
 * Decodes a local .md file into { kind, tags, data, whiteboardData, databaseData }.
 */
export function decodeNoteDocument(raw: string): DecodedNote {
  if (!raw || !raw.trim()) {
    return { kind: 'note', tags: [], data: { blocks: [] } };
  }

  const { kind, tags, body } = parseFrontmatter(raw);

  // Dedicated full-canvas Whiteboard file
  const wbMatch = body.match(WHITEBOARD_RE);
  if (kind === 'whiteboard' || wbMatch) {
    let whiteboardData: WhiteboardSceneData = { elements: [], appState: {} };
    if (wbMatch && wbMatch[1]) {
      try {
        const parsed = JSON.parse(fromBase64Utf8(wbMatch[1])) as WhiteboardSceneData;
        if (parsed && Array.isArray(parsed.elements)) {
          whiteboardData = parsed;
        }
      } catch {
        // start empty if corrupted
      }
    }
    return {
      kind: 'whiteboard',
      tags,
      data: { blocks: [] },
      whiteboardData,
    };
  }

  // Dedicated full-canvas Database file
  const dbMatch = body.match(DATABASE_RE);
  if (kind === 'database' || dbMatch) {
    let databaseData: DatabaseSceneData = createDefaultDatabase();
    if (dbMatch && dbMatch[1]) {
      try {
        const parsed = JSON.parse(fromBase64Utf8(dbMatch[1])) as DatabaseSceneData;
        if (parsed && Array.isArray(parsed.columns) && Array.isArray(parsed.rows)) {
          databaseData = parsed;
        }
      } catch {
        // start default if corrupted
      }
    }
    return {
      kind: 'database',
      tags,
      data: { blocks: [] },
      databaseData,
    };
  }

  // Dedicated full-canvas Moodboard file
  const mbMatch = body.match(MOODBOARD_RE);
  if (kind === 'moodboard' || mbMatch) {
    let moodboardData: MoodboardSceneData = { cards: [] };
    if (mbMatch && mbMatch[1]) {
      try {
        const parsed = JSON.parse(fromBase64Utf8(mbMatch[1])) as MoodboardSceneData;
        if (parsed && Array.isArray(parsed.cards)) {
          moodboardData = parsed;
        }
      } catch {
        // start empty if corrupted
      }
    }
    return {
      kind: 'moodboard',
      tags,
      data: { blocks: [] },
      moodboardData,
    };
  }

  // Dedicated PDF / Article Reader file
  const readerMatch = body.match(READER_RE);
  if (kind === 'reader' || readerMatch) {
    let readerData: ReaderSceneData = { sourceType: 'empty', highlights: [] };
    if (readerMatch && readerMatch[1]) {
      try {
        const parsed = JSON.parse(fromBase64Utf8(readerMatch[1])) as ReaderSceneData;
        if (parsed && Array.isArray(parsed.highlights)) {
          readerData = parsed;
        }
      } catch {
        // start empty if corrupted
      }
    }
    return {
      kind: 'reader',
      tags,
      data: { blocks: [] },
      readerData,
    };
  }

  // Dedicated customizable Kanban Board file
  const kbMatch = body.match(KANBAN_RE);
  if (kind === 'kanban' || kbMatch) {
    let kanbanData: KanbanSceneData = createDefaultKanban();
    if (kbMatch && kbMatch[1]) {
      try {
        const parsed = JSON.parse(fromBase64Utf8(kbMatch[1])) as KanbanSceneData;
        if (parsed && Array.isArray(parsed.columns) && Array.isArray(parsed.cards)) {
          kanbanData = parsed;
        }
      } catch {
        // start default if corrupted
      }
    }
    return {
      kind: 'kanban',
      tags,
      data: { blocks: [] },
      kanbanData,
    };
  }

function normalizeBlocksForEditor(data: EditorJSData): EditorJSData {
  if (!data || !Array.isArray(data.blocks)) return { blocks: [] };
  return {
    ...data,
    blocks: data.blocks.map((block) => {
      const d = (block.data || {}) as Record<string, unknown>;
      // Migrate legacy 'checklist' blocks to @editorjs/list v2 checklist format
      if (block.type === 'checklist') {
        const rawItems = Array.isArray(d.items) ? d.items : [];
        const items = rawItems.map((it) => {
          if (typeof it === 'string') {
            return { content: it, meta: { checked: false }, items: [] };
          }
          const obj = (it || {}) as { text?: string; content?: string; checked?: boolean; meta?: { checked?: boolean } };
          return {
            content: obj.content ?? obj.text ?? '',
            meta: { checked: Boolean(obj.meta?.checked ?? obj.checked) },
            items: [],
          };
        });
        return {
          ...block,
          type: 'list',
          data: { style: 'checklist', items },
        };
      }
      // Normalize @editorjs/list v2 string items into { content, meta, items }
      if (block.type === 'list' && Array.isArray(d.items)) {
        const style = d.style === 'ordered' || d.style === 'checklist' ? d.style : 'unordered';
        const items = d.items.map((it) => {
          if (typeof it === 'string') {
            return {
              content: it,
              meta: style === 'checklist' ? { checked: false } : {},
              items: [],
            };
          }
          const obj = (it || {}) as { content?: string; text?: string; meta?: Record<string, unknown>; items?: unknown[] };
          return {
            content: obj.content ?? obj.text ?? '',
            meta: obj.meta || (style === 'checklist' ? { checked: false } : {}),
            items: Array.isArray(obj.items) ? obj.items : [],
          };
        });
        return {
          ...block,
          data: { ...d, style, items },
        };
      }
      return block;
    }),
  };
}

  const match = body.match(TRAILER_RE);
  if (match && match[1]) {
    try {
      const json = fromBase64Utf8(match[1]);
      const parsed = JSON.parse(json) as EditorJSData;
      if (parsed && Array.isArray(parsed.blocks)) {
        return { kind: 'note', tags, data: normalizeBlocksForEditor(parsed) };
      }
    } catch {
      // Fall back to markdown parsing
    }
  }

  const cleanMd = body.replace(TRAILER_RE, '').trim();
  if (!cleanMd) return { kind: 'note', tags, data: { blocks: [] } };

  try {
    const parsed = markdownToBlocks(cleanMd);
    if (Array.isArray(parsed)) {
      return { kind: 'note', tags, data: normalizeBlocksForEditor({ blocks: parsed }) };
    }
  } catch {
    // Fallback single paragraph
  }

  return {
    kind: 'note',
    tags,
    data: {
      blocks: [{ type: 'paragraph', data: { text: cleanMd } }],
    },
  };
}

export function encodeWhiteboardContent(
  scene: WhiteboardSceneData,
  tags: string[] = ['Whiteboard']
): string {
  const fmLines = ['---', 'type: whiteboard'];
  if (tags.length > 0) fmLines.push(`tags: [${tags.join(', ')}]`);
  fmLines.push('---', '');

  const payload = toBase64Utf8(
    JSON.stringify({
      elements: scene.elements || [],
      appState: scene.appState || {},
    })
  );
  return `${fmLines.join('\n')}<!-- potion-whiteboard:${payload} -->\n`;
}

export function encodeDatabaseContent(
  db: DatabaseSceneData,
  tags: string[] = ['Database']
): string {
  const fmLines = ['---', 'type: database'];
  if (tags.length > 0) fmLines.push(`tags: [${tags.join(', ')}]`);
  fmLines.push('---', '');

  // Human-readable Markdown table preview
  const visibleCols = db.columns.filter((c) => !c.hidden);
  const headerLine = `| ${visibleCols.map((c) => c.name.replace(/\|/g, '\\|')).join(' | ')} |`;
  const sepLine = `| ${visibleCols.map(() => '---').join(' | ')} |`;
  const rowLines = db.rows.map(
    (r) =>
      `| ${visibleCols
        .map((c) => String(r.cells[c.id] ?? '').replace(/\|/g, '\\|'))
        .join(' | ')} |`
  );

  const payload = toBase64Utf8(JSON.stringify(db));
  return `${fmLines.join('\n')}${headerLine}\n${sepLine}\n${rowLines.join('\n')}\n\n<!-- potion-database:${payload} -->\n`;
}

export function encodeMoodboardContent(
  mb: MoodboardSceneData,
  tags: string[] = ['Moodboard']
): string {
  const fmLines = ['---', 'type: moodboard'];
  if (tags.length > 0) fmLines.push(`tags: [${tags.join(', ')}]`);
  fmLines.push('---', '');

  const summary = (mb.cards || [])
    .map((c) => {
      if (c.type === 'sticky') return `- ${c.text || ''}`;
      if (c.type === 'link') return `- [${c.title || c.url}](${c.url})`;
      return `- Image card`;
    })
    .join('\n');

  const cleanCards = (mb.cards || []).map(({ loading: _l, ...rest }) => rest);
  const payload = toBase64Utf8(JSON.stringify({ cards: cleanCards }));
  return `${fmLines.join('\n')}${summary}\n\n<!-- potion-moodboard:${payload} -->\n`;
}

export function encodeKanbanContent(
  kb: KanbanSceneData,
  tags: string[] = ['Kanban']
): string {
  const fmLines = ['---', 'type: kanban'];
  if (tags.length > 0) fmLines.push(`tags: [${tags.join(', ')}]`);
  fmLines.push('---', '');

  const summary = (kb.columns || [])
    .map((col) => {
      const colCards = (kb.cards || []).filter((c) => c.columnId === col.id);
      const lines = colCards.map((c) => `- ${c.title}`).join('\n');
      return `## ${col.title}\n${lines}`;
    })
    .join('\n\n');

  const payload = toBase64Utf8(JSON.stringify(kb));
  return `${fmLines.join('\n')}${summary}\n\n<!-- potion-kanban:${payload} -->\n`;
}

export function encodeReaderContent(
  reader: ReaderSceneData,
  tags: string[] = ['Reader']
): string {
  const fmLines = ['---', 'type: reader'];
  if (tags.length > 0) fmLines.push(`tags: [${tags.join(', ')}]`);
  fmLines.push('---', '');

  const lines: string[] = [];
  if (reader.title) lines.push(`# ${reader.title}`, '');
  if (reader.url) lines.push(`Source: ${reader.url}`, '');
  for (const h of reader.highlights || []) {
    lines.push(`> ${h.text}`);
    if (h.note) lines.push('', h.note);
    lines.push('');
  }

  // Avoid bloating .md files with huge base64 PDF blobs
  const { pdfDataUrl: _omitPdf, ...persistable } = reader;
  const payload = toBase64Utf8(JSON.stringify(persistable));
  return `${fmLines.join('\n')}${lines.join('\n')}\n<!-- potion-reader:${payload} -->\n`;
}

export function decodeNoteContent(raw: string): EditorJSData {
  return decodeNoteDocument(raw).data;
}

/**
 * Encodes { tags, data } as clean Markdown with optional YAML frontmatter and
 * lossless Potion block trailer for rich non-markdown blocks.
 */
export function encodeNoteContent(data: EditorJSData, tags: string[] = []): string {
  const safeData: EditorJSData = {
    time: Date.now(),
    version: data.version || '2.31.7',
    blocks: Array.isArray(data.blocks) ? data.blocks : [],
  };

  const frontmatter =
    tags.length > 0 ? `---\ntags: [${tags.join(', ')}]\n---\n\n` : '';

  let md = '';
  try {
    md = blocksToMarkdown(safeData).trimEnd();
  } catch {
    md = '';
  }

  const basicTypes = new Set(['paragraph', 'header', 'list', 'checklist', 'quote', 'code', 'delimiter']);
  const hasRichBlocks = safeData.blocks.some((b) => !basicTypes.has(b.type));

  if (!hasRichBlocks && md.length > 0) {
    return `${frontmatter}${md}\n`;
  }

  const payload = toBase64Utf8(JSON.stringify({ blocks: safeData.blocks }));
  return `${frontmatter}${md}\n\n<!-- potion-blocks:${payload} -->\n`;
}

export function formatRelativeTime(ms?: number): string {
  if (!ms) return 'just now';
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

export function extractNoteStats(data: EditorJSData | null | undefined): {
  words: number;
  chars: number;
  blocks: number;
  readMins: number;
} {
  const blocks = data?.blocks || [];
  const textParts: string[] = [];

  for (const block of blocks) {
    const d = block.data || {};
    if (typeof d.text === 'string') textParts.push(stripHtml(d.text));
    if (typeof d.caption === 'string') textParts.push(stripHtml(d.caption));
    if (typeof d.code === 'string') textParts.push(d.code);
    if (Array.isArray(d.items)) {
      for (const item of d.items) {
        if (typeof item === 'string') textParts.push(stripHtml(item));
        else if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          if (typeof obj.content === 'string') textParts.push(stripHtml(obj.content));
          if (typeof obj.text === 'string') textParts.push(stripHtml(obj.text));
        }
      }
    }
  }

  const combined = textParts.join(' ').trim();
  const words = combined ? combined.split(/\s+/).filter(Boolean).length : 0;
  const chars = combined.length;
  const readMins = Math.max(1, Math.ceil(words / 220));

  return { words, chars, blocks: blocks.length, readMins };
}

export function extractOutline(data: EditorJSData | null | undefined): OutlineItem[] {
  const blocks = data?.blocks || [];
  const items: OutlineItem[] = [];
  blocks.forEach((b, index) => {
    if (b.type === 'header' && b.data && typeof b.data.text === 'string') {
      const text = stripHtml(b.data.text);
      if (!text) return;
      const level = typeof b.data.level === 'number' ? b.data.level : 2;
      items.push({
        id: b.id || `h-${index}`,
        level: Math.min(6, Math.max(1, level)),
        text,
        index,
      });
    }
  });
  return items;
}
