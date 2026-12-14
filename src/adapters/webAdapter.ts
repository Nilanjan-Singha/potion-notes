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

const STORAGE_KEY = 'potion_web_vault_v2';

interface WebVaultState {
  config: PotionConfig;
  folders: string[]; // relative folder paths e.g. "Equal. Product Design Agency/UX audit & Nav Architecture"
  files: Record<
    string,
    {
      content: string;
      mtimeMs: number;
      birthtimeMs: number;
      deleted?: boolean;
    }
  >;
}

const NOW = Date.now();
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

function createSeedState(): WebVaultState {
  const vaultPath = 'Potion Web Vault';
  const defaultNavPath =
    `${vaultPath}/Equal. Product Design Agency/UX audit & Nav Architecture/The Essentials of Navigation Architecture.md`;
  const fav1 = `${vaultPath}/Design inspiration/How to work with Design systems.md`;
  const fav2 = `${vaultPath}/Something to read/Typography. Chapter 1. Lesson 3.md`;
  const fav3 = `${vaultPath}/Personal stuff/Technical task for UX Designer.md`;

  return {
    config: {
      vaultPath,
      recentVaults: [vaultPath],
      onboarded: true,
      theme: 'obsidian',
      font: 'sans',
      measure: 'standard',
      glassIntensity: 'medium',
      bookmarks: [fav1, fav2, fav3],
    },
    folders: [
      'Equal. Product Design Agency',
      'Equal. Product Design Agency/Estimate. OlderVoid team',
      'Equal. Product Design Agency/UX audit & Nav Architecture',
      'Personal stuff',
      'Design inspiration',
      'Something to read',
      'Draft',
    ],
    files: {
      [defaultNavPath]: {
        birthtimeMs: NOW - 2 * DAY,
        mtimeMs: NOW - 12 * HOUR,
        content: `---
tags: [Design Thinking, UI/UX Design]
---

> In the ever-evolving landscape of digital design, navigation architecture stands as a cornerstone of user experience (UX). It is the blueprint that guides users through an application or website, ensuring that they can find information quickly and efficiently.

## What is Navigation Architecture?

Navigation architecture refers to the structure and organization of a website or application's navigation system. It encompasses the hierarchy of content, the placement of navigational elements, and the pathways that users take to access different sections of the digital product. Effective navigation architecture is crucial for enhancing usability and improving the overall user experience.

## Why is Navigation Architecture Important?

1. **User Experience:** Good navigation architecture ensures that users can find what they are looking for without frustration. It reduces the *cognitive load* and makes the interaction with the digital product intuitive and enjoyable.
2. **Engagement and Retention:** When users can navigate easily, they are more likely to stay longer, explore more content, and return in the future. Poor navigation, on the other hand, can lead to higher bounce rates and lower user retention.
3. **Discoverability:** Clear hierarchy paired with fast search and Obsidian-style tabs lets power users move effortlessly between deep folders and quick notes.
`,
      },
      [`${vaultPath}/Equal. Product Design Agency/UX audit & Nav Architecture/UX audit.md`]: {
        birthtimeMs: NOW - 4 * DAY,
        mtimeMs: NOW - 18 * HOUR,
        content: `---
tags: [UX Audit, Research]
---

## Key Audit Findings

- Consolidate primary navigation into 4 clear top-level sections.
- Introduce instant keyboard search (\`Ctrl+F\`) and recent notes (\`Ctrl+R\`).
- Preserve reading focus with a dedicated **Preview** mode toggle (\`Ctrl+E\`).
`,
      },
      [`${vaultPath}/Equal. Product Design Agency/Dribbble shots.md`]: {
        birthtimeMs: NOW - 5 * DAY,
        mtimeMs: NOW - 2 * DAY,
        content: `---
tags: [Visual, Inspiration]
---

## Visual Direction Notes

- Deep obsidian matte surfaces with subtle liquid-glass translucency on sidebars.
- Warm amber callout accents for key insights and highlights.
- Crisp 1px hairline borders that separate structure without visual noise.
`,
      },
      [fav1]: {
        birthtimeMs: NOW - 6 * DAY,
        mtimeMs: NOW - 1 * DAY,
        content: `---
tags: [Design Systems]
---

## Core Token Architecture

Keep spacing, elevation, and typography tokens minimal so components stay lightweight and consistent across desktop and web previews.
`,
      },
      [fav2]: {
        birthtimeMs: NOW - 7 * DAY,
        mtimeMs: NOW - 3 * DAY,
        content: `---
tags: [Typography]
---

## Rhythm & Measure

Optimal reading measure lives between 65 and 75 characters per line, paired with generous line height (1.7+) and crisp contrast.
`,
      },
      [fav3]: {
        birthtimeMs: NOW - 3 * DAY,
        mtimeMs: NOW - 8 * HOUR,
        content: `---
tags: [Hiring, UX]
---

## Take-home Prompt

Design a calm, local-first notes application that combines editorial clarity with power-user tabs and keyboard navigation.
`,
      },
      [`${vaultPath}/Draft/Untitled Architecture Draft.md`]: {
        birthtimeMs: NOW - 1 * DAY,
        mtimeMs: NOW - 3 * HOUR,
        content: `---
tags: [Draft]
---

Quick rough notes on plugin architecture and local Markdown sync.
`,
      },
    },
  };
}

function loadState(): WebVaultState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WebVaultState;
      if (parsed && parsed.config && parsed.files) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  const seeded = createSeedState();
  saveState(seeded);
  return seeded;
}

function saveState(state: WebVaultState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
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
    if (entry.deleted) continue;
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

    async deleteEntry(targetPath) {
      const state = loadState();
      const vaultRoot = state.config.vaultPath || 'Potion Web Vault';
      if (state.files[targetPath]) {
        state.files[targetPath].deleted = true;
      } else {
        const rel = targetPath.startsWith(`${vaultRoot}/`)
          ? targetPath.slice(vaultRoot.length + 1)
          : targetPath;
        state.folders = state.folders.filter((f) => f !== rel && !f.startsWith(`${rel}/`));
        for (const k of Object.keys(state.files)) {
          if (k.startsWith(`${targetPath}/`)) {
            state.files[k].deleted = true;
          }
        }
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
        if (entry.deleted) continue;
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

    async windowControl() {
      return { maximized: false };
    },

    onWindowState() {
      return () => {};
    },
  };
}
