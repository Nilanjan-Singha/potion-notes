const DB_NAME = 'potion_pdf_store_v1';
const STORE_NAME = 'pdfs';

// Instant in-memory blob URL cache so switching tabs/views has zero flicker
const memoryUrlCache = new Map<string, string>();
const articleScrollCache = new Map<string, number>();

function openPdfDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePdfBlob(key: string, blob: Blob): Promise<string> {
  const prev = memoryUrlCache.get(key);
  if (prev && prev.startsWith('blob:')) {
    URL.revokeObjectURL(prev);
  }
  const url = URL.createObjectURL(blob);
  memoryUrlCache.set(key, url);

  try {
    const db = await openPdfDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Keep memory cache working even if IndexedDB is unavailable
  }

  return url;
}

export function getCachedPdfUrl(key?: string): string | null {
  if (!key) return null;
  return memoryUrlCache.get(key) || null;
}

export async function loadPdfBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openPdfDb();
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error);
    });
    return blob || null;
  } catch {
    return null;
  }
}

export async function loadPdfBlobUrl(key: string): Promise<string | null> {
  const cached = memoryUrlCache.get(key);
  if (cached) return cached;

  try {
    const db = await openPdfDb();
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    memoryUrlCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

export function setArticleScroll(path: string, scrollTop: number): void {
  articleScrollCache.set(path, scrollTop);
}

export function getArticleScroll(path: string): number {
  return articleScrollCache.get(path) || 0;
}
