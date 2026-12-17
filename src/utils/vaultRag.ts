/**
 * Local-first Vault RAG & Canvas Context Extractor for Potion AI.
 * Zero external vector DB, zero embedding cost, mtime-cached in memory.
 */
import type { AiSourceRef, NoteTab, PotionAPI, VaultFileNode, VaultNode } from '../types';
import type { PotionTask } from '../components/TasksView';
import type { PotionReminder } from '../components/RemindersView';
import type { CalendarEvent } from '../components/CalendarView';
import { decodeNoteDocument } from './noteCodec';
import { extractPdfPages, selectRelevantPdfContext } from './pdfTextExtractor';

interface IndexedChunk {
  path: string;
  title: string;
  kind: AiSourceRef['kind'];
  text: string;
  lower: string;
  tags: string[];
}

interface CachedFileIndex {
  mtimeMs: number;
  title: string;
  kind: AiSourceRef['kind'];
  chunks: IndexedChunk[];
}

const fileIndexCache = new Map<string, CachedFileIndex>();

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'have', 'are',
  'was', 'were', 'what', 'when', 'where', 'which', 'about', 'into', 'there',
  'their', 'would', 'could', 'should', 'please', 'can', 'you', 'help', 'show',
  'tell', 'give', 'make', 'find', 'list', 'notes', 'note',
]);

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

export function extractEditorBlocksText(blocks: Array<{ type?: string; data?: Record<string, unknown> }>): string {
  const parts: string[] = [];
  for (const b of blocks || []) {
    const d = (b?.data || {}) as Record<string, unknown>;
    if (typeof d.text === 'string') {
      const t = stripHtml(d.text);
      if (t) parts.push(t);
    }
    if (typeof d.title === 'string' && d.title.trim()) {
      parts.push(stripHtml(d.title));
    }
    if (typeof d.message === 'string' && d.message.trim()) {
      parts.push(stripHtml(d.message));
    }
    if (typeof d.code === 'string' && d.code.trim()) {
      parts.push(`\`\`\`\n${d.code}\n\`\`\``);
    }
    if (Array.isArray(d.items)) {
      const lines = d.items
        .map((it) => {
          if (typeof it === 'string') return `- ${stripHtml(it)}`;
          if (it && typeof it === 'object') {
            const obj = it as { content?: string; text?: string; checked?: boolean };
            const txt = stripHtml(obj.content || obj.text || '');
            if (!txt) return '';
            return typeof obj.checked === 'boolean'
              ? `${obj.checked ? '[x]' : '[ ]'} ${txt}`
              : `- ${txt}`;
          }
          return '';
        })
        .filter(Boolean);
      if (lines.length) parts.push(lines.join('\n'));
    }
    if (Array.isArray(d.content)) {
      // Table rows
      const rows = d.content
        .filter((r): r is unknown[] => Array.isArray(r))
        .map((row) => row.map((c) => stripHtml(String(c ?? ''))).join(' | '))
        .filter(Boolean);
      if (rows.length) parts.push(rows.join('\n'));
    }
  }
  return parts.join('\n\n');
}

export async function extractActiveCanvasContext(
  tab: NoteTab,
  query: string
): Promise<{ text: string; sources: AiSourceRef[] }> {
  if (tab.kind === 'note') {
    const text = extractEditorBlocksText(tab.data.blocks || []).slice(0, 12000);
    const tagLine = tab.tags?.length ? `Tags: ${tab.tags.map((t) => `#${t}`).join(' ')}\n\n` : '';
    return {
      text: `${tagLine}${text}`.trim(),
      sources: [{ title: tab.name, path: tab.path, kind: 'note' }],
    };
  }

  if (tab.kind === 'reader' && tab.readerData) {
    const r = tab.readerData;
    const hlText = (r.highlights || [])
      .map((h) => `- "${h.text}"${h.note ? ` (Note: ${h.note})` : ''}`)
      .join('\n');

    if (r.sourceType === 'pdf') {
      const pages = await extractPdfPages({
        pdfStorageKey: r.pdfStorageKey,
        pdfDataUrl: r.pdfDataUrl,
      });
      const { contextText, usedPages } = selectRelevantPdfContext(
        pages,
        query,
        r.pdfPage,
        11000
      );
      const header = [
        `PDF Document: ${r.pdfName || tab.name}`,
        r.pdfPage ? `Currently viewing: Page ${r.pdfPage}` : '',
        pages.length ? `Total extracted pages: ${pages.length}` : 'No extractable text layer found in PDF.',
      ]
        .filter(Boolean)
        .join('\n');
      const full = [
        header,
        hlText ? `User Highlights:\n${hlText}` : '',
        contextText,
      ]
        .filter(Boolean)
        .join('\n\n');
      const sources: AiSourceRef[] =
        usedPages.length > 0
          ? usedPages.slice(0, 4).map((p) => ({
              title: r.pdfName || tab.name,
              path: tab.path,
              kind: 'pdf',
              page: p,
            }))
          : [{ title: r.pdfName || tab.name, path: tab.path, kind: 'pdf' }];
      return { text: full, sources };
    }

    // Web article reader
    const body = (r.blocks || [])
      .map((b) => (b.items?.length ? b.items.join('\n') : b.text || ''))
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 10000);
    const full = [
      `Article: ${r.title || tab.name}`,
      r.url ? `Source: ${r.url}` : '',
      r.author ? `Author: ${r.author}` : '',
      hlText ? `User Highlights:\n${hlText}` : '',
      body,
    ]
      .filter(Boolean)
      .join('\n\n');
    return {
      text: full,
      sources: [{ title: r.title || tab.name, path: tab.path, kind: 'reader' }],
    };
  }

  if (tab.kind === 'database' && tab.databaseData) {
    const cols = tab.databaseData.columns.filter((c) => !c.hidden);
    const header = cols.map((c) => c.name).join(' | ');
    const rows = tab.databaseData.rows
      .slice(0, 80)
      .map((row) => cols.map((c) => String(row.cells[c.id] ?? '')).join(' | '))
      .join('\n');
    return {
      text: `Database: ${tab.name}\n${header}\n${rows}`.slice(0, 10000),
      sources: [{ title: tab.name, path: tab.path, kind: 'database' }],
    };
  }

  if (tab.kind === 'kanban' && tab.kanbanData) {
    const colMap = new Map(tab.kanbanData.columns.map((c) => [c.id, c.title]));
    const lines = tab.kanbanData.cards.map(
      (card) =>
        `- [${colMap.get(card.columnId) || 'Column'}] ${card.title}${
          card.priority ? ` (${card.priority})` : ''
        }${card.description ? `: ${card.description}` : ''}`
    );
    return {
      text: `Kanban Board: ${tab.name}\n${lines.join('\n')}`.slice(0, 10000),
      sources: [{ title: tab.name, path: tab.path, kind: 'kanban' }],
    };
  }

  if (tab.kind === 'moodboard' && tab.moodboardData) {
    const lines = tab.moodboardData.cards.map(
      (it) =>
        `- ${it.title || it.type}${it.text || it.description ? `: ${it.text || it.description}` : ''}${
          it.url ? ` (${it.url})` : ''
        }`
    );
    return {
      text: `Moodboard: ${tab.name}\n${lines.join('\n')}`.slice(0, 8000),
      sources: [{ title: tab.name, path: tab.path, kind: 'moodboard' }],
    };
  }

  return { text: '', sources: [] };
}

function flattenVaultFiles(nodes: VaultNode[]): VaultFileNode[] {
  const out: VaultFileNode[] = [];
  for (const n of nodes) {
    if (n.type === 'file') out.push(n);
    else out.push(...flattenVaultFiles(n.children));
  }
  return out;
}

function chunkText(text: string, size = 900, overlap = 120): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= size) return [clean];
  const out: string[] = [];
  let i = 0;
  while (i < clean.length) {
    out.push(clean.slice(i, i + size));
    if (i + size >= clean.length) break;
    i += size - overlap;
  }
  return out;
}

async function indexFile(api: PotionAPI, file: VaultFileNode): Promise<CachedFileIndex | null> {
  const existing = fileIndexCache.get(file.path);
  if (existing && existing.mtimeMs === file.mtimeMs) {
    return existing;
  }

  try {
    const res = await api.readNote(file.path);
    const decoded = decodeNoteDocument(res.content);
    let kind: AiSourceRef['kind'] = 'note';
    let plain = '';

    if (decoded.kind === 'note') {
      kind = 'note';
      plain = extractEditorBlocksText(decoded.data.blocks || []);
    } else if (decoded.kind === 'reader' && decoded.readerData) {
      kind = decoded.readerData.sourceType === 'pdf' ? 'pdf' : 'reader';
      const hls = (decoded.readerData.highlights || []).map((h) => h.text).join('\n');
      const paras = (decoded.readerData.blocks || [])
        .map((b) => (b.items?.length ? b.items.join('\n') : b.text || ''))
        .filter(Boolean)
        .join('\n');
      plain = [decoded.readerData.title || file.name, hls, paras].filter(Boolean).join('\n\n');
    } else if (decoded.kind === 'database' && decoded.databaseData) {
      kind = 'database';
      const cols = decoded.databaseData.columns.filter((c) => !c.hidden);
      plain = decoded.databaseData.rows
        .slice(0, 50)
        .map((row) => cols.map((c) => `${c.name}: ${String(row.cells[c.id] ?? '')}`).join(', '))
        .join('\n');
    } else if (decoded.kind === 'kanban' && decoded.kanbanData) {
      kind = 'kanban';
      plain = decoded.kanbanData.cards
        .map((c) => `${c.title}${c.description ? ` — ${c.description}` : ''}`)
        .join('\n');
    } else if (decoded.kind === 'moodboard' && decoded.moodboardData) {
      kind = 'moodboard';
      plain = decoded.moodboardData.cards
        .map((i) => `${i.title || ''} ${i.text || i.description || ''} ${i.url || ''}`.trim())
        .filter(Boolean)
        .join('\n');
    } else {
      return null;
    }

    const tags = decoded.tags || [];
    const chunks = chunkText(plain || file.name).map((text) => ({
      path: file.path,
      title: file.name,
      kind,
      text,
      lower: `${file.name} ${tags.join(' ')} ${text}`.toLowerCase(),
      tags,
    }));

    const entry: CachedFileIndex = {
      mtimeMs: file.mtimeMs,
      title: file.name,
      kind,
      chunks,
    };
    fileIndexCache.set(file.path, entry);
    return entry;
  } catch {
    return null;
  }
}

export async function retrieveVaultContext(opts: {
  api: PotionAPI;
  tree: VaultNode[];
  query: string;
  pinnedPaths?: string[];
  tasks?: PotionTask[];
  reminders?: PotionReminder[];
  events?: CalendarEvent[];
  spaceId: string;
  maxChars?: number;
}): Promise<{ contextText: string; sources: AiSourceRef[] }> {
  const {
    api,
    tree,
    query,
    pinnedPaths = [],
    tasks = [],
    reminders = [],
    events = [],
    spaceId,
    maxChars = 11500,
  } = opts;

  const files = flattenVaultFiles(tree);
  const queryLower = query.toLowerCase();
  const terms = queryLower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  // Read up to 60 most recently modified files (+ any explicitly @mentioned files)
  const pinnedSet = new Set(pinnedPaths);
  const candidates = [
    ...files.filter((f) => pinnedSet.has(f.path)),
    ...files
      .filter((f) => !pinnedSet.has(f.path))
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
      .slice(0, 60),
  ];

  const indexed = (
    await Promise.all(candidates.map((f) => indexFile(api, f)))
  ).filter((x): x is CachedFileIndex => Boolean(x));

  const sections: string[] = [];
  const sources: AiSourceRef[] = [];
  const seenSourcePaths = new Set<string>();
  let budget = maxChars;

  // 1. Always include explicitly @mentioned files first
  for (const file of indexed) {
    if (!pinnedSet.has(file.chunks[0]?.path || '')) continue;
    const combined = file.chunks.map((c) => c.text).join('\n').slice(0, 3200);
    if (!combined) continue;
    const block = `### [@Mentioned ${file.kind.toUpperCase()}: ${file.title}]\n${combined}`;
    sections.push(block);
    budget -= block.length;
    const p = file.chunks[0].path;
    if (!seenSourcePaths.has(p)) {
      seenSourcePaths.add(p);
      sources.push({ title: file.title, path: p, kind: file.kind });
    }
  }

  // 2. Score all remaining chunks against the user query
  const scoredChunks: Array<{ chunk: IndexedChunk; score: number }> = [];
  for (const file of indexed) {
    for (const chunk of file.chunks) {
      if (pinnedSet.has(chunk.path)) continue;
      let score = 0;
      const titleLower = chunk.title.toLowerCase();
      if (queryLower.length >= 4 && chunk.lower.includes(queryLower)) {
        score += 20;
      }
      for (const term of terms) {
        if (titleLower.includes(term)) score += 10;
        if (chunk.tags.some((t) => t.toLowerCase().includes(term))) score += 8;
        let idx = chunk.lower.indexOf(term);
        let hits = 0;
        while (idx !== -1 && hits < 5) {
          hits += 1;
          idx = chunk.lower.indexOf(term, idx + term.length);
        }
        score += hits * 2.5;
      }
      // Small recency boost if query is broad (e.g. "summarize my workspace")
      if (terms.length === 0) score += 1;
      if (score > 0) {
        scoredChunks.push({ chunk, score });
      }
    }
  }

  scoredChunks.sort((a, b) => b.score - a.score);

  const perFileCount = new Map<string, number>();
  for (const { chunk } of scoredChunks) {
    if (budget < 500) break;
    const count = perFileCount.get(chunk.path) || 0;
    if (count >= 2) continue; // keep diversity across notes
    const block = `### [${chunk.kind.toUpperCase()}: ${chunk.title}]\n${chunk.text}`;
    if (block.length > budget) continue;
    sections.push(block);
    budget -= block.length;
    perFileCount.set(chunk.path, count + 1);
    if (!seenSourcePaths.has(chunk.path)) {
      seenSourcePaths.add(chunk.path);
      sources.push({ title: chunk.title, path: chunk.path, kind: chunk.kind });
    }
    if (sources.length >= 6) break;
  }

  // 3. Include live workspace snapshot (Tasks, Reminders, Calendar) so Vault AI knows your schedule
  const spaceTasks = tasks.filter((t) => t.spaceId === spaceId && t.column !== 'done').slice(0, 15);
  const spaceReminders = reminders.filter((r) => r.spaceId === spaceId && !r.done).slice(0, 15);
  const spaceEvents = events.filter((e) => e.spaceId === spaceId).slice(0, 15);

  const liveLines: string[] = [];
  if (spaceTasks.length) {
    liveLines.push(
      `Open Tasks:\n${spaceTasks
        .map((t) => `- [${t.column}] ${t.title}${t.dueDate ? ` (due ${t.dueDate})` : ''}`)
        .join('\n')}`
    );
  }
  if (spaceReminders.length) {
    liveLines.push(
      `Active Reminders:\n${spaceReminders
        .map((r) => `- ${r.title}${r.dueDate ? ` (${r.dueDate}${r.dueTime ? ` ${r.dueTime}` : ''})` : ''}`)
        .join('\n')}`
    );
  }
  if (spaceEvents.length) {
    liveLines.push(
      `Calendar Events:\n${spaceEvents
        .map((e) => `- ${e.date} ${e.startHour}:00 (${e.durationHours}h): ${e.title}`)
        .join('\n')}`
    );
  }
  if (liveLines.length && budget > 400) {
    sections.push(`### [WORKSPACE SCHEDULE & TASKS]\n${liveLines.join('\n\n').slice(0, Math.min(2400, budget))}`);
  }

  return {
    contextText: sections.join('\n\n'),
    sources,
  };
}
