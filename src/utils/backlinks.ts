import type { EditorJSData } from 'nextgen-block-editor';
import type { NoteTab } from '../types';
import { decodeNoteDocument } from './noteCodec';

export interface BacklinkEntry {
  sourcePath: string;
  sourceName: string;
  sourceRelPath: string;
  snippet: string;
  count: number;
}

export interface OutgoingLinkEntry {
  targetTitle: string;
  alias?: string;
  resolvedPath: string | null;
  resolvedName?: string;
}

export interface BacklinkIndex {
  linked: BacklinkEntry[];
  unlinked: BacklinkEntry[];
  outgoing: OutgoingLinkEntry[];
}

const WIKILINK_RE = /\[\[([^[\]|]+?)(?:\|([^[\]]+?))?\]\]/g;

function stripHtml(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractPlainTextFromBlocks(data?: EditorJSData | null): string {
  if (!data?.blocks?.length) return '';
  const parts: string[] = [];
  for (const b of data.blocks) {
    const d = (b.data || {}) as Record<string, unknown>;
    if (typeof d.text === 'string') {
      const clean = stripHtml(d.text);
      if (clean) parts.push(clean);
    } else if (typeof d.code === 'string') {
      parts.push(d.code);
    } else if (Array.isArray(d.items)) {
      for (const it of d.items) {
        if (typeof it === 'string') {
          const c = stripHtml(it);
          if (c) parts.push(c);
        } else if (it && typeof it === 'object') {
          const obj = it as { content?: string; text?: string };
          const raw = obj.content || obj.text || '';
          const c = stripHtml(raw);
          if (c) parts.push(c);
        }
      }
    }
  }
  return parts.join('\n');
}

export function extractWikiLinks(text: string): { target: string; alias?: string }[] {
  const found: { target: string; alias?: string }[] = [];
  const seen = new Set<string>();
  WIKILINK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = WIKILINK_RE.exec(text)) !== null) {
    const target = m[1].trim();
    const alias = m[2]?.trim();
    if (!target) continue;
    const key = target.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ target, alias });
  }
  return found;
}

function buildSnippet(text: string, matchIndex: number, matchLen: number): string {
  const start = Math.max(0, matchIndex - 52);
  const end = Math.min(text.length, matchIndex + matchLen + 72);
  let slice = text.slice(start, end).replace(/\n+/g, ' ').trim();
  if (start > 0) slice = `…${slice}`;
  if (end < text.length) slice = `${slice}…`;
  return slice;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeTitle(s: string): string {
  return s.replace(/\.(md|markdown|txt)$/i, '').trim().toLowerCase();
}

export async function computeBacklinksForNote(params: {
  targetTab: NoteTab;
  allFiles: { path: string; name: string; relPath?: string }[];
  openTabs: NoteTab[];
  readNote: (path: string) => Promise<{ content: string }>;
}): Promise<BacklinkIndex> {
  const { targetTab, allFiles, openTabs, readNote } = params;

  const targetNameNorm = normalizeTitle(targetTab.name);
  const targetRelNorm = normalizeTitle(targetTab.relPath || targetTab.name);

  // Build file lookup map for resolving outgoing [[wikilinks]]
  const fileByNormName = new Map<string, { path: string; name: string }>();
  for (const f of allFiles) {
    const k = normalizeTitle(f.name);
    if (!fileByNormName.has(k)) fileByNormName.set(k, { path: f.path, name: f.name });
    if (f.relPath) {
      const kr = normalizeTitle(f.relPath);
      if (!fileByNormName.has(kr)) fileByNormName.set(kr, { path: f.path, name: f.name });
    }
  }

  // 1. Outgoing [[wikilinks]] from the active note
  const activeText = extractPlainTextFromBlocks(targetTab.data);
  const outgoingRaw = extractWikiLinks(activeText);
  const outgoing: OutgoingLinkEntry[] = outgoingRaw.map(({ target, alias }) => {
    const resolved = fileByNormName.get(normalizeTitle(target)) || null;
    return {
      targetTitle: target,
      alias,
      resolvedPath: resolved?.path ?? null,
      resolvedName: resolved?.name,
    };
  });

  // 2. Scan all other notes for Linked ([[Title]]) and Unlinked mentions
  const openMap = new Map<string, NoteTab>();
  for (const t of openTabs) openMap.set(t.path, t);

  const linked: BacklinkEntry[] = [];
  const unlinked: BacklinkEntry[] = [];

  const canScanUnlinked = targetNameNorm.length >= 3 && targetNameNorm !== 'untitled';
  const unlinkedRe = canScanUnlinked
    ? new RegExp(`(?<![\\w\\[])${escapeRegExp(targetTab.name.trim())}(?![\\w\\]])`, 'i')
    : null;

  const otherFiles = allFiles.filter((f) => f.path !== targetTab.path);

  await Promise.all(
    otherFiles.map(async (f) => {
      try {
        let plain = '';
        const openTab = openMap.get(f.path);
        if (openTab && openTab.loaded) {
          if (openTab.kind !== 'note') return;
          plain = extractPlainTextFromBlocks(openTab.data);
        } else {
          const res = await readNote(f.path);
          const decoded = decodeNoteDocument(res.content);
          if (decoded.kind !== 'note') return;
          plain = extractPlainTextFromBlocks(decoded.data);
        }
        if (!plain) return;

        // Check explicit [[wikilinks]]
        WIKILINK_RE.lastIndex = 0;
        let matchCount = 0;
        let firstIdx = -1;
        let firstLen = 0;
        let m: RegExpExecArray | null;
        while ((m = WIKILINK_RE.exec(plain)) !== null) {
          const linkTarget = normalizeTitle(m[1]);
          if (linkTarget === targetNameNorm || linkTarget === targetRelNorm) {
            if (firstIdx < 0) {
              firstIdx = m.index;
              firstLen = m[0].length;
            }
            matchCount += 1;
          }
        }

        if (matchCount > 0) {
          linked.push({
            sourcePath: f.path,
            sourceName: f.name,
            sourceRelPath: f.relPath || f.name,
            snippet: buildSnippet(plain, firstIdx, firstLen),
            count: matchCount,
          });
          return;
        }

        // Check unlinked plain-text mention
        if (unlinkedRe) {
          const um = unlinkedRe.exec(plain);
          if (um) {
            unlinked.push({
              sourcePath: f.path,
              sourceName: f.name,
              sourceRelPath: f.relPath || f.name,
              snippet: buildSnippet(plain, um.index, um[0].length),
              count: 1,
            });
          }
        }
      } catch {
        // ignore unreadable file
      }
    })
  );

  linked.sort((a, b) => b.count - a.count || a.sourceName.localeCompare(b.sourceName));
  unlinked.sort((a, b) => a.sourceName.localeCompare(b.sourceName));

  return { linked, unlinked, outgoing };
}
