/**
 * Lazy-loaded PDF text extractor for Potion AI ("Chat with PDF").
 * Dynamically imports `pdfjs-dist` ONLY when a user actually chats with a PDF,
 * keeping startup bundle size and idle RAM untouched.
 */
import { loadPdfBlob } from './pdfStore';

export interface PdfPageText {
  page: number;
  text: string;
}

const memoryPageCache = new Map<string, PdfPageText[]>();
const TEXT_DB_NAME = 'potion_pdf_text_cache_v1';
const TEXT_STORE = 'pages';

function openTextDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(TEXT_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TEXT_STORE)) {
        db.createObjectStore(TEXT_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readCachedPages(cacheKey: string): Promise<PdfPageText[] | null> {
  const mem = memoryPageCache.get(cacheKey);
  if (mem) return mem;
  try {
    const db = await openTextDb();
    const res = await new Promise<PdfPageText[] | undefined>((resolve, reject) => {
      const tx = db.transaction(TEXT_STORE, 'readonly');
      const req = tx.objectStore(TEXT_STORE).get(cacheKey);
      req.onsuccess = () => resolve(req.result as PdfPageText[] | undefined);
      req.onerror = () => reject(req.error);
    });
    if (Array.isArray(res) && res.length > 0) {
      memoryPageCache.set(cacheKey, res);
      return res;
    }
  } catch {
    // ignore IndexedDB failures
  }
  return null;
}

async function writeCachedPages(cacheKey: string, pages: PdfPageText[]): Promise<void> {
  memoryPageCache.set(cacheKey, pages);
  try {
    const db = await openTextDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TEXT_STORE, 'readwrite');
      tx.objectStore(TEXT_STORE).put(pages, cacheKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore cache write failures
  }
}

async function dataUrlToUint8Array(dataUrl: string): Promise<Uint8Array> {
  const res = await fetch(dataUrl);
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

let workerConfigured = false;

export async function extractPdfPages(opts: {
  pdfStorageKey?: string;
  pdfDataUrl?: string;
  maxPages?: number;
}): Promise<PdfPageText[]> {
  const cacheKey = opts.pdfStorageKey || (opts.pdfDataUrl ? `data_${opts.pdfDataUrl.length}_${opts.pdfDataUrl.slice(-24)}` : '');
  if (!cacheKey) return [];

  const cached = await readCachedPages(cacheKey);
  if (cached) return cached;

  let bytes: Uint8Array | null = null;
  if (opts.pdfStorageKey) {
    const blob = await loadPdfBlob(opts.pdfStorageKey);
    if (blob) {
      bytes = new Uint8Array(await blob.arrayBuffer());
    }
  }
  if (!bytes && opts.pdfDataUrl) {
    bytes = await dataUrlToUint8Array(opts.pdfDataUrl);
  }
  if (!bytes || bytes.byteLength === 0) return [];

  const pdfjs = await import('pdfjs-dist');
  if (!workerConfigured) {
    try {
      const workerUrl = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    } catch {
      // Fallback: disable worker if bundler URL fails
    }
    workerConfigured = true;
  }

  const loadingTask = pdfjs.getDocument({
    data: bytes,
    useSystemFonts: true,
  });
  const doc = await loadingTask.promise;
  const total = Math.min(doc.numPages, opts.maxPages ?? 120);
  const pages: PdfPageText[] = [];

  for (let p = 1; p <= total; p += 1) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const text = (content.items as Array<{ str?: string }>)
      .map((item) => (typeof item.str === 'string' ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text) {
      pages.push({ page: p, text });
    }
  }

  await loadingTask.destroy();

  if (pages.length > 0) {
    await writeCachedPages(cacheKey, pages);
  }
  return pages;
}

/**
 * Selects the most relevant PDF pages for a user query, always prioritizing
 * any explicitly mentioned page number or the currently viewed page.
 */
export function selectRelevantPdfContext(
  pages: PdfPageText[],
  query: string,
  currentPage?: number,
  maxChars = 11000
): { contextText: string; usedPages: number[] } {
  if (pages.length === 0) return { contextText: '', usedPages: [] };

  // If the entire PDF fits comfortably, send all of it
  const totalChars = pages.reduce((acc, p) => acc + p.text.length + 16, 0);
  if (totalChars <= maxChars) {
    return {
      contextText: pages.map((p) => `[Page ${p.page}]\n${p.text}`).join('\n\n'),
      usedPages: pages.map((p) => p.page),
    };
  }

  const qLower = query.toLowerCase();
  const explicitPages = new Set<number>();
  const pageMatches = qLower.matchAll(/\b(?:page|p\.?|pg\.?)\s*(\d+)\b/g);
  for (const m of pageMatches) {
    const num = Number(m[1]);
    if (num >= 1) explicitPages.add(num);
  }

  const terms = qLower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored = pages.map((p) => {
    const lower = p.text.toLowerCase();
    let score = 0;
    if (explicitPages.has(p.page)) score += 100;
    if (currentPage && p.page === currentPage) score += 25;
    if (p.page === 1) score += 6; // title / abstract boost
    for (const term of terms) {
      let idx = lower.indexOf(term);
      let hits = 0;
      while (idx !== -1 && hits < 6) {
        hits += 1;
        idx = lower.indexOf(term, idx + term.length);
      }
      score += hits * 3;
    }
    return { ...p, score };
  });

  scored.sort((a, b) => b.score - a.score || a.page - b.page);

  const picked: PdfPageText[] = [];
  let budget = maxChars;
  for (const item of scored) {
    const entryLen = item.text.length + 18;
    if (picked.length > 0 && budget - entryLen < 0) continue;
    picked.push({
      page: item.page,
      text: item.text.slice(0, Math.max(1200, budget - 20)),
    });
    budget -= entryLen;
    if (budget < 400) break;
  }

  picked.sort((a, b) => a.page - b.page);
  return {
    contextText: picked.map((p) => `[Page ${p.page}]\n${p.text}`).join('\n\n'),
    usedPages: picked.map((p) => p.page),
  };
}
