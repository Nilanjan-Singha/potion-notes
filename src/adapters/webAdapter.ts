/**
 * MODULAR / PLUGGABLE WEBAPP ADAPTER (Completely Removable)
 * ---------------------------------------------------------
 * Implements the exact same `PotionAPI` contract as Electron's preload IPC
 * using `localStorage`, so you can preview & iterate on Potion in any browser
 * (`npm run dev`) without rebuilding the Windows `.exe`.
 *
 * To remove webapp mode completely:
 *   1. Delete this file (`src/adapters/webAdapter.ts`).
 *   2. Remove the `createWebAdapter` import/fallback in `src/adapters/index.ts`.
 */

import type {
  PotionAPI,
  PotionConfig,
  SearchResult,
  VaultFileNode,
  VaultFolderNode,
  VaultNode,
} from '../types';

const STORAGE_KEY = 'potion_web_vault_v3';
const CONFIG_STORAGE_KEY = 'potion_web_config_v1';

interface WebVaultState {
  config: PotionConfig;
  folders: string[];
  files: Record<
    string,
    {
      content: string;
      mtimeMs: number;
      birthtimeMs: number;
      deleted?: boolean;
      deletedAt?: number;
      archived?: boolean;
      archivedAt?: number;
    }
  >;
}

function createEmptyState(): WebVaultState {
  const vaultPath = 'My Workspace';
  return {
    config: {
      vaultPath,
      recentVaults: [vaultPath],
      onboarded: true,
      theme: 'obsidian',
      font: 'sans',
      measure: 'standard',
      glassIntensity: 'medium',
      bookmarks: [],
    },
    folders: [],
    files: {},
  };
}

function loadSavedConfig(): Partial<PotionConfig> | null {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PotionConfig>;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function saveConfigOnly(config: PotionConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

function loadState(): WebVaultState {
  const savedCfg = loadSavedConfig();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WebVaultState;
      if (parsed && parsed.config && parsed.files) {
        if (savedCfg) {
          parsed.config = { ...parsed.config, ...savedCfg };
        }
        return parsed;
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  const fresh = createEmptyState();
  if (savedCfg) {
    fresh.config = { ...fresh.config, ...savedCfg };
  }
  saveState(fresh);
  return fresh;
}

function saveState(state: WebVaultState): void {
  saveConfigOnly(state.config);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors — config is already persisted in CONFIG_STORAGE_KEY
  }
}

function sanitize(name: string): string {
  return String(name || '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .trim()
    .slice(0, 120);
}

function buildTree(state: WebVaultState): VaultNode[] {
  const vaultRoot = state.config.vaultPath || 'Potion Web Vault';
  const rootFolders = new Map<string, VaultFolderNode>();
  const topLevel: VaultNode[] = [];

  const ensureFolder = (relFolderPath: string): VaultFolderNode => {
    const parts = relFolderPath.split('/').filter(Boolean);
    let accum = '';
    let parentChildren = topLevel;
    let current!: VaultFolderNode;

    for (const part of parts) {
      accum = accum ? `${accum}/${part}` : part;
      let existing = rootFolders.get(accum);
      if (!existing) {
        existing = {
          type: 'folder',
          name: part,
          path: `${vaultRoot}/${accum}`,
          relPath: accum,
          children: [],
        };
        rootFolders.set(accum, existing);
        parentChildren.push(existing);
      }
      current = existing;
      parentChildren = existing.children;
    }
    return current;
  };

  for (const folder of state.folders) {
    ensureFolder(folder);
  }

  for (const [fullPath, entry] of Object.entries(state.files)) {
    if (entry.deleted || entry.archived) continue;
    const prefix = `${vaultRoot}/`;
    const relPath = fullPath.startsWith(prefix) ? fullPath.slice(prefix.length) : fullPath;
    const segments = relPath.split('/');
    const fileName = segments.pop() || 'Untitled.md';
    const name = fileName.replace(/\.(md|markdown|txt)$/i, '');

    const fileNode: VaultFileNode = {
      type: 'file',
      name,
      fileName,
      path: fullPath,
      relPath,
      mtimeMs: entry.mtimeMs,
      size: entry.content.length,
    };

    if (segments.length > 0) {
      const folder = ensureFolder(segments.join('/'));
      folder.children.push(fileNode);
    } else {
      topLevel.push(fileNode);
    }
  }

  return topLevel;
}

export function createWebAdapter(): PotionAPI {
  return {
    async getConfig() {
      return loadState().config;
    },

    async updateConfig(patch) {
      const state = loadState();
      state.config = { ...state.config, ...patch };
      saveState(state);
      return state.config;
    },

    async selectVault() {
      const state = loadState();
      const vaultPath = state.config.vaultPath || 'Potion Web Vault';
      state.config.vaultPath = vaultPath;
      saveState(state);
      return { vaultPath, config: state.config };
    },

    async useDefaultVault() {
      const state = loadState();
      const vaultPath = 'Potion Web Vault';
      state.config.vaultPath = vaultPath;
      saveState(state);
      return { vaultPath, config: state.config };
    },

    async switchVault(vaultPath) {
      const state = loadState();
      state.config.vaultPath = vaultPath;
      saveState(state);
      return { vaultPath, config: state.config };
    },

    async listTree() {
      return buildTree(loadState());
    },

    async readNote(filePath) {
      const state = loadState();
      const entry = state.files[filePath];
      if (!entry) throw new Error('Note not found');
      return {
        path: filePath,
        content: entry.content,
        mtimeMs: entry.mtimeMs,
        birthtimeMs: entry.birthtimeMs,
      };
    },

    async writeNote(filePath, content) {
      const state = loadState();
      const existing = state.files[filePath];
      const now = Date.now();
      state.files[filePath] = {
        content,
        mtimeMs: now,
        birthtimeMs: existing?.birthtimeMs || now,
        deleted: false,
      };
      saveState(state);
      return { ok: true, mtimeMs: now };
    },

    async createNote({ folderPath, title, initialContent = '' }) {
      const state = loadState();
      const vaultRoot = state.config.vaultPath || 'Potion Web Vault';
      const dir = folderPath || vaultRoot;
      const baseName = sanitize(title || 'Untitled') || 'Untitled';
      let candidate = `${dir}/${baseName}.md`;
      let counter = 1;
      while (state.files[candidate] && !state.files[candidate].deleted) {
        candidate = `${dir}/${baseName} ${counter}.md`;
        counter += 1;
      }

      const now = Date.now();
      state.files[candidate] = {
        content: initialContent,
        mtimeMs: now,
        birthtimeMs: now,
      };

      const relDir = dir.startsWith(`${vaultRoot}/`) ? dir.slice(vaultRoot.length + 1) : '';
      if (relDir && !state.folders.includes(relDir)) {
        state.folders.push(relDir);
      }

      saveState(state);
      const fileName = candidate.split('/').pop() || `${baseName}.md`;
      const relPath = candidate.startsWith(`${vaultRoot}/`)
        ? candidate.slice(vaultRoot.length + 1)
        : fileName;

      return {
        type: 'file',
        name: fileName.replace(/\.md$/i, ''),
        fileName,
        path: candidate,
        relPath,
        mtimeMs: now,
      };
    },

    async createFolder({ parentPath, name }) {
      const state = loadState();
      const vaultRoot = state.config.vaultPath || 'Potion Web Vault';
      const clean = sanitize(name || 'New Folder') || 'New Folder';
      const relParent =
        parentPath && parentPath.startsWith(`${vaultRoot}/`)
          ? parentPath.slice(vaultRoot.length + 1)
          : '';
      let rel = relParent ? `${relParent}/${clean}` : clean;
      let counter = 1;
      while (state.folders.includes(rel)) {
        rel = relParent ? `${relParent}/${clean} ${counter}` : `${clean} ${counter}`;
        counter += 1;
      }
      state.folders.push(rel);
      saveState(state);
      return {
        type: 'folder',
        name: rel.split('/').pop() || clean,
        path: `${vaultRoot}/${rel}`,
        relPath: rel,
        children: [],
      };
    },

    async renameEntry(targetPath, newName) {
      const state = loadState();
      const vaultRoot = state.config.vaultPath || 'Potion Web Vault';
      const clean = sanitize(newName);
      if (!clean) throw new Error('Invalid name');

      if (state.files[targetPath]) {
        const dir = targetPath.slice(0, targetPath.lastIndexOf('/'));
        const newPath = `${dir}/${clean.endsWith('.md') ? clean : `${clean}.md`}`;
        state.files[newPath] = state.files[targetPath];
        if (newPath !== targetPath) delete state.files[targetPath];
        saveState(state);
        return {
          oldPath: targetPath,
          newPath,
          name: clean.replace(/\.md$/i, ''),
          relPath: newPath.startsWith(`${vaultRoot}/`) ? newPath.slice(vaultRoot.length + 1) : newPath,
        };
      }

      // Folder rename
      const oldRel = targetPath.startsWith(`${vaultRoot}/`)
        ? targetPath.slice(vaultRoot.length + 1)
        : targetPath;
      const parentRel = oldRel.includes('/') ? oldRel.slice(0, oldRel.lastIndexOf('/')) : '';
      const newRel = parentRel ? `${parentRel}/${clean}` : clean;
      const newFull = `${vaultRoot}/${newRel}`;

      state.folders = state.folders.map((f) =>
        f === oldRel ? newRel : f.startsWith(`${oldRel}/`) ? `${newRel}${f.slice(oldRel.length)}` : f
      );
      const nextFiles: WebVaultState['files'] = {};
      for (const [k, v] of Object.entries(state.files)) {
        if (k.startsWith(`${targetPath}/`)) {
          nextFiles[`${newFull}${k.slice(targetPath.length)}`] = v;
        } else {
          nextFiles[k] = v;
        }
      }
      state.files = nextFiles;
      saveState(state);
      return { oldPath: targetPath, newPath: newFull, name: clean, relPath: newRel };
    },

    async moveEntry(sourcePath, targetFolderPath) {
      const state = loadState();
      const vaultRoot = state.config.vaultPath || 'My Workspace';
      const destDir = targetFolderPath || vaultRoot;

      if (sourcePath === destDir || destDir.startsWith(`${sourcePath}/`)) {
        return {
          oldPath: sourcePath,
          newPath: sourcePath,
          relPath: sourcePath.startsWith(`${vaultRoot}/`)
            ? sourcePath.slice(vaultRoot.length + 1)
            : sourcePath,
        };
      }

      const baseName = sourcePath.split('/').pop() || '';
      const newPath = `${destDir}/${baseName}`;

      if (newPath === sourcePath) {
        return {
          oldPath: sourcePath,
          newPath,
          relPath: newPath.startsWith(`${vaultRoot}/`) ? newPath.slice(vaultRoot.length + 1) : newPath,
        };
      }

      // Single file move
      if (state.files[sourcePath]) {
        state.files[newPath] = state.files[sourcePath];
        delete state.files[sourcePath];
        const relDestDir = destDir.startsWith(`${vaultRoot}/`)
          ? destDir.slice(vaultRoot.length + 1)
          : '';
        if (relDestDir && !state.folders.includes(relDestDir)) {
          state.folders.push(relDestDir);
        }
        saveState(state);
        return {
          oldPath: sourcePath,
          newPath,
          relPath: newPath.startsWith(`${vaultRoot}/`) ? newPath.slice(vaultRoot.length + 1) : newPath,
        };
      }

      // Folder move (including nested subfolders & files)
      const oldRel = sourcePath.startsWith(`${vaultRoot}/`)
        ? sourcePath.slice(vaultRoot.length + 1)
        : sourcePath;
      const newRel = newPath.startsWith(`${vaultRoot}/`)
        ? newPath.slice(vaultRoot.length + 1)
        : newPath;

      state.folders = Array.from(
        new Set(
          state.folders.map((f) =>
            f === oldRel
              ? newRel
              : f.startsWith(`${oldRel}/`)
              ? `${newRel}${f.slice(oldRel.length)}`
              : f
          )
        )
      );
      if (!state.folders.includes(newRel)) state.folders.push(newRel);

      const nextFiles: WebVaultState['files'] = {};
      for (const [k, v] of Object.entries(state.files)) {
        if (k.startsWith(`${sourcePath}/`)) {
          nextFiles[`${newPath}${k.slice(sourcePath.length)}`] = v;
        } else {
          nextFiles[k] = v;
        }
      }
      state.files = nextFiles;
      saveState(state);
      return { oldPath: sourcePath, newPath, relPath: newRel };
    },

    async deleteEntry(targetPath) {
      const state = loadState();
      const vaultRoot = state.config.vaultPath || 'My Workspace';
      const now = Date.now();
      if (state.files[targetPath]) {
        state.files[targetPath].deleted = true;
        state.files[targetPath].deletedAt = now;
        state.files[targetPath].archived = false;
      } else {
        const rel = targetPath.startsWith(`${vaultRoot}/`)
          ? targetPath.slice(vaultRoot.length + 1)
          : targetPath;
        state.folders = state.folders.filter((f) => f !== rel && !f.startsWith(`${rel}/`));
        for (const k of Object.keys(state.files)) {
          if (k.startsWith(`${targetPath}/`)) {
            state.files[k].deleted = true;
            state.files[k].deletedAt = now;
          }
        }
      }
      saveState(state);
      return { ok: true };
    },

    async archiveEntry(targetPath) {
      const state = loadState();
      const now = Date.now();
      if (state.files[targetPath]) {
        state.files[targetPath].archived = true;
        state.files[targetPath].archivedAt = now;
        state.files[targetPath].deleted = false;
      } else {
        for (const k of Object.keys(state.files)) {
          if (k.startsWith(`${targetPath}/`)) {
            state.files[k].archived = true;
            state.files[k].archivedAt = now;
          }
        }
      }
      saveState(state);
      return { ok: true };
    },

    async listArchived() {
      const state = loadState();
      const vaultRoot = state.config.vaultPath || 'My Workspace';
      return Object.entries(state.files)
        .filter(([, v]) => v.archived && !v.deleted)
        .map(([p, v]) => {
          const rel = p.startsWith(`${vaultRoot}/`) ? p.slice(vaultRoot.length + 1) : p;
          return {
            path: p,
            name: (rel.split('/').pop() || rel).replace(/\.(md|markdown|txt)$/i, ''),
            originalRelPath: rel,
            timestampMs: v.archivedAt || v.mtimeMs,
          };
        })
        .sort((a, b) => b.timestampMs - a.timestampMs);
    },

    async restoreArchived(archivedPath) {
      const state = loadState();
      if (state.files[archivedPath]) {
        state.files[archivedPath].archived = false;
        delete state.files[archivedPath].archivedAt;
        saveState(state);
      }
      return { ok: true, restoredPath: archivedPath };
    },

    async listTrash() {
      const state = loadState();
      const vaultRoot = state.config.vaultPath || 'My Workspace';
      return Object.entries(state.files)
        .filter(([, v]) => v.deleted)
        .map(([p, v]) => {
          const rel = p.startsWith(`${vaultRoot}/`) ? p.slice(vaultRoot.length + 1) : p;
          return {
            path: p,
            name: (rel.split('/').pop() || rel).replace(/\.(md|markdown|txt)$/i, ''),
            originalRelPath: rel,
            timestampMs: v.deletedAt || v.mtimeMs,
          };
        })
        .sort((a, b) => b.timestampMs - a.timestampMs);
    },

    async restoreTrash(trashPath) {
      const state = loadState();
      if (state.files[trashPath]) {
        state.files[trashPath].deleted = false;
        delete state.files[trashPath].deletedAt;
        saveState(state);
      }
      return { ok: true, restoredPath: trashPath };
    },

    async deletePermanently(targetPath) {
      const state = loadState();
      delete state.files[targetPath];
      saveState(state);
      return { ok: true };
    },

    async emptyTrash() {
      const state = loadState();
      for (const [k, v] of Object.entries(state.files)) {
        if (v.deleted) delete state.files[k];
      }
      saveState(state);
      return { ok: true };
    },

    async searchVault(query, caseSensitive = false) {
      const state = loadState();
      const vaultRoot = state.config.vaultPath || 'Potion Web Vault';
      if (!query.trim()) return [];
      const needle = caseSensitive ? query.trim() : query.trim().toLowerCase();
      const results: SearchResult[] = [];

      for (const [fullPath, entry] of Object.entries(state.files)) {
        if (entry.deleted || entry.archived) continue;
        const relPath = fullPath.startsWith(`${vaultRoot}/`)
          ? fullPath.slice(vaultRoot.length + 1)
          : fullPath;
        const name = (relPath.split('/').pop() || '').replace(/\.md$/i, '');
        const clean = entry.content
          .replace(/^---[\s\S]*?---\s*/m, '')
          .replace(/<!--\s*potion-blocks:[\s\S]*?-->\s*$/m, '');
        const hTitle = caseSensitive ? name : name.toLowerCase();
        const hBody = caseSensitive ? clean : clean.toLowerCase();
        const bIdx = hBody.indexOf(needle);

        if (hTitle.includes(needle) || bIdx !== -1) {
          let snippet = '';
          if (bIdx !== -1) {
            const start = Math.max(0, bIdx - 34);
            const end = Math.min(clean.length, bIdx + needle.length + 64);
            snippet = clean.slice(start, end).replace(/\s+/g, ' ').trim();
          }
          results.push({ path: fullPath, name, relPath, snippet });
        }
      }
      return results;
    },

    async revealInExplorer() {
      // No-op in web preview mode
    },

    async fetchMetadata(url) {
      const res = await fetch(`/api/metadata?url=${encodeURIComponent(url)}`);
      if (!res.ok) throw new Error('Failed to fetch metadata');
      return res.json();
    },

    async fetchArticle(url) {
      const res = await fetch(`/api/article?url=${encodeURIComponent(url)}`);
      if (!res.ok) throw new Error('Failed to extract article');
      return res.json();
    },

    async searchMedia({ category, query, apiKeys }) {
      const res = await fetch(
        `/api/media-search?category=${encodeURIComponent(category)}&q=${encodeURIComponent(query)}`,
        {
          headers: {
            ...(apiKeys?.tmdbKey ? { 'x-tmdb-key': apiKeys.tmdbKey } : {}),
            ...(apiKeys?.rawgKey ? { 'x-rawg-key': apiKeys.rawgKey } : {}),
            ...(apiKeys?.googleBooksKey ? { 'x-gbooks-key': apiKeys.googleBooksKey } : {}),
          },
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Media search failed');
      return json.items || [];
    },

    async aiChat(payload) {
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'AI request failed');
      return json;
    },

    async windowControl() {
      return { maximized: false };
    },

    onWindowState() {
      return () => {};
    },
  };
}
