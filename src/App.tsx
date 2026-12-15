import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorJSData } from 'nextgen-block-editor';
import { getPotionAdapter, isElectronRuntime } from './adapters';
import { ESSENTIAL_BLOCKS } from './config/editorBlocks';
import type {
  DatabaseSceneData,
  NoteTab,
  NoteViewMode,
  PotionConfig,
  PotionSpace,
  SearchResult,
  VaultNode,
  WhiteboardSceneData,
  WorkspaceView,
} from './types';
import {
  createDefaultDatabase,
  decodeNoteDocument,
  encodeDatabaseContent,
  encodeNoteContent,
  encodeWhiteboardContent,
  extractNoteStats,
  extractOutline,
} from './utils/noteCodec';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { NoteCanvas } from './components/NoteCanvas';
import { HomeView } from './components/HomeView';
import { TasksView, type PotionTask } from './components/TasksView';
import { CalendarView, type CalendarEvent } from './components/CalendarView';
import { RemindersView, type PotionReminder } from './components/RemindersView';
import { FocusView } from './components/FocusView';
import { RightInspector } from './components/RightInspector';
import { OnboardingModal } from './components/OnboardingModal';
import { SettingsModal } from './components/SettingsModal';
import { EditPencilIcon, PreviewEyeIcon } from './components/Icons';
import { useFocusTimer } from './hooks/useFocusTimer';

const WhiteboardCanvas = React.lazy(() => import('./components/WhiteboardCanvas'));
const DatabaseCanvas = React.lazy(() => import('./components/DatabaseCanvas'));

const SPACE_COLORS = ['#d9a441', '#4ade80', '#60a5fa', '#c084fc', '#fb7185', '#34d399'];

const DEFAULT_SPACE: PotionSpace = {
  id: 'default',
  name: 'Personal',
  color: '#d9a441',
  folderName: '',
};

const DEFAULT_CONFIG: PotionConfig = {
  vaultPath: null,
  recentVaults: [],
  onboarded: false,
  theme: 'obsidian',
  font: 'sans',
  measure: 'standard',
  glassIntensity: 'medium',
  bookmarks: [],
  spaces: [DEFAULT_SPACE],
  activeSpaceId: 'default',
};

function findFirstFile(nodes: VaultNode[]): string | null {
  for (const node of nodes) {
    if (node.type === 'file') return node.path;
  }
  for (const node of nodes) {
    if (node.type === 'folder') {
      const found = findFirstFile(node.children);
      if (found) return found;
    }
  }
  return null;
}

export const App: React.FC = () => {
  const api = useMemo(() => getPotionAdapter(), []);
  const isElectron = useMemo(() => isElectronRuntime(), []);
  const focusTimer = useFocusTimer();

  const [config, setConfig] = useState<PotionConfig>(DEFAULT_CONFIG);
  const [ready, setReady] = useState(false);
  const [tree, setTree] = useState<VaultNode[]>([]);
  const [tabs, setTabs] = useState<NoteTab[]>([]);
  const [activeTabPath, setActiveTabPath] = useState<string | null>(null);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(false);
  const [activeView, setActiveView] = useState<WorkspaceView>('all-docs');
  const [sidebarWidth, setSidebarWidth] = useState(266);
  const [resizing, setResizing] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [tasks, setTasks] = useState<PotionTask[]>(() => {
    try {
      const raw = localStorage.getItem('potion_tasks_v1');
      if (raw) return JSON.parse(raw) as PotionTask[];
    } catch {
      // ignore
    }
    return [];
  });

  const handleChangeTasks = useCallback((next: PotionTask[]) => {
    setTasks(next);
    try {
      localStorage.setItem('potion_tasks_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(() => {
    try {
      const raw = localStorage.getItem('potion_calendar_v1');
      if (raw) return JSON.parse(raw) as CalendarEvent[];
    } catch {
      // ignore
    }
    return [];
  });

  const handleChangeCalendarEvents = useCallback((next: CalendarEvent[]) => {
    setCalendarEvents(next);
    try {
      localStorage.setItem('potion_calendar_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const [reminders, setReminders] = useState<PotionReminder[]>(() => {
    try {
      const raw = localStorage.getItem('potion_reminders_v1');
      if (raw) return JSON.parse(raw) as PotionReminder[];
    } catch {
      // ignore
    }
    return [];
  });

  const handleChangeReminders = useCallback((next: PotionReminder[]) => {
    setReminders(next);
    try {
      localStorage.setItem('potion_reminders_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [maximized, setMaximized] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-potion-theme', config.theme);
    root.setAttribute('data-potion-font', config.font);
    root.setAttribute('data-potion-measure', config.measure);
    root.setAttribute('data-potion-glass', config.glassIntensity);
    root.setAttribute('data-ng-theme', config.theme === 'obsidian' ? 'dark' : 'light');
  }, [config.theme, config.font, config.measure, config.glassIntensity]);

  const updateConfig = useCallback(
    async (patch: Partial<PotionConfig>) => {
      setConfig((prev) => ({ ...prev, ...patch }));
      const next = await api.updateConfig(patch);
      setConfig(next);
    },
    [api]
  );

  const refreshTree = useCallback(async () => {
    const nextTree = await api.listTree();
    setTree(nextTree);
    return nextTree;
  }, [api]);

  const makeTabFromRead = useCallback(
    (
      filePath: string,
      vaultPath: string | null,
      res: { content: string; mtimeMs: number; birthtimeMs: number }
    ): NoteTab => {
      const decoded = decodeNoteDocument(res.content);
      const name =
        filePath.split(/[\\/]/).pop()?.replace(/\.(md|markdown|txt)$/i, '') || 'Untitled';
      const normalized = filePath.replace(/\\/g, '/');
      const prefix = vaultPath ? vaultPath.replace(/\\/g, '/') + '/' : '';
      const relPath =
        prefix && normalized.startsWith(prefix) ? normalized.slice(prefix.length) : name;

      return {
        path: filePath,
        name,
        relPath,
        kind: decoded.kind,
        pinned: false,
        mode: 'edit',
        tags: decoded.tags,
        data: decoded.data,
        whiteboardData: decoded.whiteboardData,
        databaseData: decoded.databaseData,
        mtimeMs: res.mtimeMs,
        birthtimeMs: res.birthtimeMs,
        loaded: true,
      };
    },
    []
  );

  const openNote = useCallback(
    async (filePath: string) => {
      const existing = tabs.find((t) => t.path === filePath);
      if (existing) {
        setActiveTabPath(filePath);
        setActiveView('editor');
        return;
      }
      try {
        const res = await api.readNote(filePath);
        const newTab = makeTabFromRead(filePath, config.vaultPath, res);
        setTabs((prev) => [...prev, newTab]);
        setActiveTabPath(filePath);
        setActiveView('editor');
      } catch {
        void refreshTree();
      }
    },
    [api, tabs, config.vaultPath, makeTabFromRead, refreshTree]
  );

  // Initial boot
  useEffect(() => {
    const unsub = api.onWindowState((s) => setMaximized(s.maximized));
    (async () => {
      const loaded = await api.getConfig();
      setConfig(loaded);

      if (!loaded.onboarded || !loaded.vaultPath) {
        setShowOnboarding(true);
      }

      if (loaded.vaultPath) {
        const t = await api.listTree();
        setTree(t);
        const first = findFirstFile(t);
        if (first) {
          const res = await api.readNote(first);
          const firstTab = makeTabFromRead(first, loaded.vaultPath, res);
          setTabs([firstTab]);
          setActiveTabPath(first);
        }
      }
      setReady(true);
    })();
    return () => unsub();
  }, [api, makeTabFromRead]);

  // Live vault search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const results = await api.searchVault(searchQuery, caseSensitive);
      setSearchResults(results);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [api, searchQuery, caseSensitive]);

  const spaces = useMemo<PotionSpace[]>(
    () => (config.spaces && config.spaces.length > 0 ? config.spaces : [DEFAULT_SPACE]),
    [config.spaces]
  );

  const activeSpace = useMemo<PotionSpace>(
    () => spaces.find((s) => s.id === config.activeSpaceId) || spaces[0],
    [spaces, config.activeSpaceId]
  );

  const spaceFolderNames = useMemo(
    () => new Set(spaces.map((s) => s.folderName).filter(Boolean)),
    [spaces]
  );

  const spaceTree = useMemo<VaultNode[]>(() => {
    if (!activeSpace.folderName) {
      return tree.filter((n) => !(n.type === 'folder' && spaceFolderNames.has(n.name)));
    }
    const found = tree.find(
      (n) => n.type === 'folder' && n.name === activeSpace.folderName
    );
    return found && found.type === 'folder' ? found.children : [];
  }, [tree, activeSpace, spaceFolderNames]);

  const activeSpaceRootPath = useMemo(() => {
    if (!config.vaultPath) return null;
    if (!activeSpace.folderName) return null;
    const sep = config.vaultPath.includes('\\') ? '\\' : '/';
    return `${config.vaultPath}${sep}${activeSpace.folderName}`;
  }, [config.vaultPath, activeSpace]);

  const handleSelectSpace = useCallback(
    (spaceId: string) => {
      void updateConfig({ activeSpaceId: spaceId });
    },
    [updateConfig]
  );

  const handleCreateSpace = useCallback(
    async (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      const folderName = clean;
      if (config.vaultPath) {
        await api.createFolder({ parentPath: null, name: folderName });
        await refreshTree();
      }
      const newSpace: PotionSpace = {
        id: `sp-${Date.now()}`,
        name: clean,
        color: SPACE_COLORS[spaces.length % SPACE_COLORS.length],
        folderName,
      };
      await updateConfig({
        spaces: [...spaces, newSpace],
        activeSpaceId: newSpace.id,
      });
    },
    [api, config.vaultPath, refreshTree, spaces, updateConfig]
  );

  const activeTab = useMemo(
    () => tabs.find((t) => t.path === activeTabPath) || null,
    [tabs, activeTabPath]
  );

  const stats = useMemo(() => extractNoteStats(activeTab?.data), [activeTab?.data]);
  const outline = useMemo(() => extractOutline(activeTab?.data), [activeTab?.data]);

  const persistTab = useCallback(
    (targetPath: string, data: EditorJSData, tags: string[]) => {
      setSaveState('saving');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const serialized = encodeNoteContent(data, tags);
          const res = await api.writeNote(targetPath, serialized);
          setTabs((prev) =>
            prev.map((t) =>
              t.path === targetPath ? { ...t, dirty: false, mtimeMs: res.mtimeMs } : t
            )
          );
        } finally {
          setSaveState('saved');
        }
      }, 400);
    },
    [api]
  );

  const handleChangeNoteData = useCallback(
    (data: EditorJSData) => {
      if (!activeTab) return;
      const targetPath = activeTab.path;
      const tags = activeTab.tags;
      setTabs((prev) =>
        prev.map((t) => (t.path === targetPath ? { ...t, data, dirty: true } : t))
      );
      persistTab(targetPath, data, tags);
    },
    [activeTab, persistTab]
  );

  const handleChangeNoteTags = useCallback(
    (tags: string[]) => {
      if (!activeTab) return;
      const targetPath = activeTab.path;
      const data = activeTab.data;
      setTabs((prev) =>
        prev.map((t) => (t.path === targetPath ? { ...t, tags, dirty: true } : t))
      );
      persistTab(targetPath, data, tags);
    },
    [activeTab, persistTab]
  );

  const handleCreateNote = useCallback(
    async (
      folderPath?: string | null,
      customTitle?: string,
      preset?: { tags?: string[]; data?: EditorJSData }
    ) => {
      if (!config.vaultPath) {
        setShowOnboarding(true);
        return;
      }
      const initialTags = preset?.tags || [];
      const initialData: EditorJSData = preset?.data || { blocks: [] };
      const initialContent =
        initialData.blocks.length > 0 || initialTags.length > 0
          ? encodeNoteContent(initialData, initialTags)
          : '';

      const created = await api.createNote({
        folderPath: folderPath ?? activeSpaceRootPath,
        title: customTitle || 'Untitled',
        initialContent,
      });
      await refreshTree();
      const newTab: NoteTab = {
        path: created.path,
        name: created.name,
        relPath: created.relPath,
        kind: 'note',
        pinned: false,
        mode: config.defaultMode || 'edit',
        tags: initialTags,
        data: initialData,
        mtimeMs: created.mtimeMs,
        birthtimeMs: created.mtimeMs,
        loaded: true,
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabPath(created.path);
      setActiveView('editor');
    },
    [api, config.vaultPath, config.defaultMode, activeSpaceRootPath, refreshTree]
  );

  const handleChangeWhiteboardScene = useCallback(
    (scene: WhiteboardSceneData) => {
      if (!activeTab || activeTab.kind !== 'whiteboard') return;
      const targetPath = activeTab.path;
      const tags = activeTab.tags;
      setTabs((prev) =>
        prev.map((t) =>
          t.path === targetPath ? { ...t, whiteboardData: scene, dirty: true } : t
        )
      );
      setSaveState('saving');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const serialized = encodeWhiteboardContent(scene, tags);
          const res = await api.writeNote(targetPath, serialized);
          setTabs((prev) =>
            prev.map((t) =>
              t.path === targetPath ? { ...t, dirty: false, mtimeMs: res.mtimeMs } : t
            )
          );
        } finally {
          setSaveState('saved');
        }
      }, 450);
    },
    [activeTab, api]
  );

  const handleCreateWhiteboard = useCallback(
    async (folderPath?: string | null) => {
      if (!config.vaultPath) {
        setShowOnboarding(true);
        return;
      }
      const initialScene: WhiteboardSceneData = { elements: [], appState: {} };
      const initialTags = ['Whiteboard'];
      const created = await api.createNote({
        folderPath: folderPath ?? activeSpaceRootPath,
        title: 'Untitled Whiteboard',
        initialContent: encodeWhiteboardContent(initialScene, initialTags),
      });
      await refreshTree();
      const newTab: NoteTab = {
        path: created.path,
        name: created.name,
        relPath: created.relPath,
        kind: 'whiteboard',
        pinned: false,
        mode: 'edit',
        tags: initialTags,
        data: { blocks: [] },
        whiteboardData: initialScene,
        mtimeMs: created.mtimeMs,
        birthtimeMs: created.mtimeMs,
        loaded: true,
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabPath(created.path);
      setActiveView('editor');
    },
    [api, config.vaultPath, activeSpaceRootPath, refreshTree]
  );

  const handleChangeDatabaseData = useCallback(
    (dbData: DatabaseSceneData) => {
      if (!activeTab || activeTab.kind !== 'database') return;
      const targetPath = activeTab.path;
      const tags = activeTab.tags;
      setTabs((prev) =>
        prev.map((t) =>
          t.path === targetPath ? { ...t, databaseData: dbData, dirty: true } : t
        )
      );
      setSaveState('saving');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const serialized = encodeDatabaseContent(dbData, tags);
          const res = await api.writeNote(targetPath, serialized);
          setTabs((prev) =>
            prev.map((t) =>
              t.path === targetPath ? { ...t, dirty: false, mtimeMs: res.mtimeMs } : t
            )
          );
        } finally {
          setSaveState('saved');
        }
      }, 350);
    },
    [activeTab, api]
  );

  const handleCreateDatabase = useCallback(
    async (folderPath?: string | null) => {
      if (!config.vaultPath) {
        setShowOnboarding(true);
        return;
      }
      const initialDb = createDefaultDatabase();
      const initialTags = ['Database'];
      const created = await api.createNote({
        folderPath: folderPath ?? activeSpaceRootPath,
        title: 'Untitled Database',
        initialContent: encodeDatabaseContent(initialDb, initialTags),
      });
      await refreshTree();
      const newTab: NoteTab = {
        path: created.path,
        name: created.name,
        relPath: created.relPath,
        kind: 'database',
        pinned: false,
        mode: 'edit',
        tags: initialTags,
        data: { blocks: [] },
        databaseData: initialDb,
        mtimeMs: created.mtimeMs,
        birthtimeMs: created.mtimeMs,
        loaded: true,
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabPath(created.path);
      setActiveView('editor');
    },
    [api, config.vaultPath, activeSpaceRootPath, refreshTree]
  );

  const handleCreateDailyNote = useCallback(() => {
    const today = new Date().toISOString().slice(0, 10);
    void handleCreateNote(null, today, {
      tags: ['Daily'],
      data: {
        blocks: [
          { type: 'header', data: { text: 'Focus', level: 2 } },
          { type: 'checklist', data: { items: [{ text: '', checked: false }] } },
        ],
      },
    });
  }, [handleCreateNote]);

  const handleCreateFolder = useCallback(
    async (parentPath?: string | null) => {
      if (!config.vaultPath) return;
      await api.createFolder({ parentPath: parentPath ?? activeSpaceRootPath, name: 'New Folder' });
      await refreshTree();
    },
    [api, config.vaultPath, activeSpaceRootPath, refreshTree]
  );

  const handleChangeMode = useCallback(
    (mode: NoteViewMode) => {
      if (!activeTabPath) return;
      setTabs((prev) =>
        prev.map((t) => (t.path === activeTabPath ? { ...t, mode } : t))
      );
    },
    [activeTabPath]
  );

  const handleCloseTab = useCallback(
    (pathToClose: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      setTabs((prev) => {
        const idx = prev.findIndex((t) => t.path === pathToClose);
        const next = prev.filter((t) => t.path !== pathToClose);
        if (activeTabPath === pathToClose) {
          const fallback = next[Math.max(0, idx - 1)] || next[0] || null;
          setActiveTabPath(fallback ? fallback.path : null);
        }
        return next;
      });
    },
    [activeTabPath]
  );

  const handleRenameEntry = useCallback(
    async (targetPath: string, newName: string) => {
      const res = await api.renameEntry(targetPath, newName);
      setTabs((prev) =>
        prev.map((t) =>
          t.path === res.oldPath
            ? { ...t, path: res.newPath, name: res.name, relPath: res.relPath }
            : t
        )
      );
      if (activeTabPath === res.oldPath) setActiveTabPath(res.newPath);
      if (config.bookmarks.includes(res.oldPath)) {
        void updateConfig({
          bookmarks: config.bookmarks.map((b) => (b === res.oldPath ? res.newPath : b)),
        });
      }
      await refreshTree();
    },
    [api, activeTabPath, config.bookmarks, updateConfig, refreshTree]
  );

  const handleMoveEntry = useCallback(
    async (sourcePath: string, targetFolderPath: string | null) => {
      const dest = targetFolderPath ?? activeSpaceRootPath;
      try {
        const res = await api.moveEntry(sourcePath, dest);
        if (res.oldPath === res.newPath) return;

        const replacePrefix = (p: string) => {
          if (p === res.oldPath) return res.newPath;
          if (p.startsWith(res.oldPath + '\\') || p.startsWith(res.oldPath + '/')) {
            return res.newPath + p.slice(res.oldPath.length);
          }
          return p;
        };

        setTabs((prev) =>
          prev.map((t) => {
            const updatedPath = replacePrefix(t.path);
            if (updatedPath === t.path) return t;
            const norm = updatedPath.replace(/\\/g, '/');
            const prefix = config.vaultPath ? config.vaultPath.replace(/\\/g, '/') + '/' : '';
            const relPath = prefix && norm.startsWith(prefix) ? norm.slice(prefix.length) : t.name;
            return { ...t, path: updatedPath, relPath };
          })
        );

        if (activeTabPath) {
          const updatedActive = replacePrefix(activeTabPath);
          if (updatedActive !== activeTabPath) setActiveTabPath(updatedActive);
        }

        const updatedBookmarks = config.bookmarks.map(replacePrefix);
        if (updatedBookmarks.some((b, i) => b !== config.bookmarks[i])) {
          void updateConfig({ bookmarks: updatedBookmarks });
        }

        await refreshTree();
      } catch {
        // ignore invalid moves (e.g. folder into itself)
      }
    },
    [api, activeSpaceRootPath, activeTabPath, config.vaultPath, config.bookmarks, updateConfig, refreshTree]
  );

  const handleDeleteEntry = useCallback(
    async (targetPath: string) => {
      await api.deleteEntry(targetPath);
      setTabs((prev) => {
        const next = prev.filter(
          (t) =>
            t.path !== targetPath &&
            !t.path.startsWith(targetPath + '\\') &&
            !t.path.startsWith(targetPath + '/')
        );
        if (
          activeTabPath === targetPath ||
          (activeTabPath &&
            (activeTabPath.startsWith(targetPath + '\\') ||
              activeTabPath.startsWith(targetPath + '/')))
        ) {
          setActiveTabPath(next[0]?.path || null);
        }
        return next;
      });
      await refreshTree();
    },
    [api, activeTabPath, refreshTree]
  );

  const handleToggleBookmark = useCallback(
    (filePath: string) => {
      const exists = config.bookmarks.includes(filePath);
      const next = exists
        ? config.bookmarks.filter((b) => b !== filePath)
        : [filePath, ...config.bookmarks];
      void updateConfig({ bookmarks: next });
    },
    [config.bookmarks, updateConfig]
  );

  const loadVaultAfterSwitch = useCallback(
    async (vaultPath: string, nextConfig: PotionConfig) => {
      setConfig(nextConfig);
      setTabs([]);
      setActiveTabPath(null);
      const t = await api.listTree();
      setTree(t);
      const first = findFirstFile(t);
      if (first) {
        const res = await api.readNote(first);
        setTabs([makeTabFromRead(first, vaultPath, res)]);
        setActiveTabPath(first);
      }
    },
    [api, makeTabFromRead]
  );

  const handleSelectVault = useCallback(
    async (seedStarter = true) => {
      const result = await api.selectVault({ seedStarter });
      if (!result) return;
      await loadVaultAfterSwitch(result.vaultPath, result.config);
    },
    [api, loadVaultAfterSwitch]
  );

  const handleUseDefaultVault = useCallback(
    async (seedStarter = true) => {
      const result = await api.useDefaultVault({ seedStarter });
      await loadVaultAfterSwitch(result.vaultPath, result.config);
    },
    [api, loadVaultAfterSwitch]
  );

  const handleSwitchVault = useCallback(
    async (vaultPath: string) => {
      try {
        const result = await api.switchVault(vaultPath);
        await loadVaultAfterSwitch(result.vaultPath, result.config);
      } catch {
        // ignore missing folder
      }
    },
    [api, loadVaultAfterSwitch]
  );

  const handleJumpToHeading = useCallback((blockIndex: number) => {
    const container = canvasRef.current;
    if (!container) return;
    const blocks = container.querySelectorAll('.ce-block, .ng-renderer-blocks > div');
    const target = blocks[blockIndex];
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();

      if (key === 'e') {
        e.preventDefault();
        if (activeTab) {
          handleChangeMode(activeTab.mode === 'edit' ? 'preview' : 'edit');
        }
      } else if (key === 'n') {
        e.preventDefault();
        void handleCreateNote(null);
      } else if (key === 'f' && !e.shiftKey) {
        e.preventDefault();
        setLeftOpen(true);
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 40);
      } else if (key === '\\') {
        e.preventDefault();
        setLeftOpen((v) => !v);
      } else if (key === 'w' && activeTab && !activeTab.pinned) {
        e.preventDefault();
        handleCloseTab(activeTab.path);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, handleChangeMode, handleCreateNote, handleCloseTab]);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setResizing(true);
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: MouseEvent) => {
      setSidebarWidth(Math.min(400, Math.max(210, startW + (ev.clientX - startX))));
    };
    const onUp = () => {
      setResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const vaultName = config.vaultPath
    ? config.vaultPath.split(/[\\/]/).filter(Boolean).pop() || 'Vault'
    : 'No Vault';

  if (!ready) return null;

  return (
    <div className="potion-shell">
      <TopBar
        isElectron={isElectron}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        showHome={activeView === 'all-docs'}
        sidebarWidth={sidebarWidth}
        tabs={tabs}
        activeTabPath={activeTabPath}
        maximized={maximized}
        onToggleLeft={() => setLeftOpen((v) => !v)}
        onToggleRight={() => setRightOpen((v) => !v)}
        onToggleHome={() =>
          setActiveView((v) => (v === 'all-docs' && activeTab ? 'editor' : 'all-docs'))
        }
        onQuickSearch={() => {
          setLeftOpen(true);
          setSearchOpen(true);
          setTimeout(() => searchInputRef.current?.focus(), 40);
        }}
        onOpenSettings={() => setShowSettings(true)}
        onSelectTab={(p) => {
          setActiveTabPath(p);
          setActiveView('editor');
        }}
        onCloseTab={handleCloseTab}
        onNewNote={() => void handleCreateNote(null)}
        onNewDailyNote={handleCreateDailyNote}
        onNewWhiteboard={() => void handleCreateWhiteboard(null)}
        onNewDatabase={() => void handleCreateDatabase(null)}
        onNewFolder={() => void handleCreateFolder(null)}
        onWindowControl={(action) => void api.windowControl(action)}
      />

      <div className="potion-body">
        {leftOpen && (
          <>
            <Sidebar
              width={sidebarWidth}
              vaultName={vaultName}
              spaces={spaces}
              activeSpace={activeSpace}
              activeView={activeView}
              tree={spaceTree}
              activePath={activeTabPath}
              bookmarks={config.bookmarks}
              taskCount={tasks.filter((t) => t.spaceId === activeSpace.id && t.column !== 'done').length}
              reminderCount={reminders.filter((r) => r.spaceId === activeSpace.id && !r.done).length}
              focusTimer={focusTimer}
              searchOpen={searchOpen}
              searchQuery={searchQuery}
              caseSensitive={caseSensitive}
              searchResults={searchResults}
              searchInputRef={searchInputRef}
              onSelectSpace={handleSelectSpace}
              onCreateSpace={handleCreateSpace}
              onSelectView={(v) => setActiveView(v)}
              onSearchQueryChange={setSearchQuery}
              onToggleCaseSensitive={() => setCaseSensitive((v) => !v)}
              onCloseSearch={() => {
                setSearchQuery('');
                setSearchOpen(false);
              }}
              onOpenNote={(p) => void openNote(p)}
              onCreateNote={(folder) => void handleCreateNote(folder)}
              onCreateFolder={(parent) => void handleCreateFolder(parent)}
              onRenameEntry={handleRenameEntry}
              onMoveEntry={handleMoveEntry}
              onDeleteEntry={handleDeleteEntry}
              onToggleBookmark={handleToggleBookmark}
              onRevealInExplorer={(p) => void api.revealInExplorer(p)}
              onChooseVault={() => setShowSettings(true)}
              onOpenTour={() => setShowOnboarding(true)}
              onOpenSettings={() => setShowSettings(true)}
            />
            <div
              className={`potion-sidebar-resizer${resizing ? ' is-dragging' : ''}`}
              onMouseDown={startResize}
            />
          </>
        )}

        {activeView === 'all-docs' || (activeView === 'editor' && !activeTab) ? (
          <HomeView
            space={activeSpace}
            tree={spaceTree}
            bookmarks={config.bookmarks}
            onReadPreview={async (p) => {
              const res = await api.readNote(p);
              return res.content;
            }}
            onOpenNote={(p) => void openNote(p)}
            onCreateNote={(folder) => void handleCreateNote(folder)}
            onCreateWhiteboard={(folder) => void handleCreateWhiteboard(folder)}
            onCreateDatabase={(folder) => void handleCreateDatabase(folder)}
            onCreateFolder={(folder) => void handleCreateFolder(folder)}
            onMoveEntry={handleMoveEntry}
          />
        ) : activeView === 'tasks' ? (
          <TasksView
            space={activeSpace}
            tasks={tasks}
            onChangeTasks={handleChangeTasks}
          />
        ) : activeView === 'calendar' ? (
          <CalendarView
            space={activeSpace}
            events={calendarEvents}
            onChangeEvents={handleChangeCalendarEvents}
            onOpenDailyNote={(dateIso) => {
              void handleCreateNote(null, dateIso, {
                tags: ['Daily'],
                data: {
                  blocks: [
                    { type: 'header', data: { text: 'Focus', level: 2 } },
                    { type: 'checklist', data: { items: [{ text: '', checked: false }] } },
                  ],
                },
              });
            }}
          />
        ) : activeView === 'focus' ? (
          <FocusView timer={focusTimer} />
        ) : activeView === 'reminders' ? (
          <RemindersView
            space={activeSpace}
            reminders={reminders}
            onChangeReminders={handleChangeReminders}
          />
        ) : activeTab?.kind === 'whiteboard' ? (
          <Suspense
            fallback={
              <main className="potion-workspace">
                <div className="potion-empty-state">
                  <p>Loading whiteboard canvas…</p>
                </div>
              </main>
            }
          >
            <WhiteboardCanvas
              tab={activeTab}
              theme={config.theme}
              isStarred={config.bookmarks.includes(activeTab.path)}
              onChangeMode={handleChangeMode}
              onChangeScene={handleChangeWhiteboardScene}
              onRenameBoard={async (newTitle) => {
                await handleRenameEntry(activeTab.path, newTitle);
              }}
              onTogglePin={() => {
                setTabs((prev) =>
                  prev.map((t) => (t.path === activeTab.path ? { ...t, pinned: !t.pinned } : t))
                );
              }}
              onToggleStar={() => handleToggleBookmark(activeTab.path)}
            />
          </Suspense>
        ) : activeTab?.kind === 'database' ? (
          <Suspense
            fallback={
              <main className="potion-workspace">
                <div className="potion-empty-state">
                  <p>Loading database…</p>
                </div>
              </main>
            }
          >
            <DatabaseCanvas
              tab={activeTab}
              isStarred={config.bookmarks.includes(activeTab.path)}
              onChangeMode={handleChangeMode}
              onChangeDatabase={handleChangeDatabaseData}
              onRenameDatabase={async (newTitle) => {
                await handleRenameEntry(activeTab.path, newTitle);
              }}
              onTogglePin={() => {
                setTabs((prev) =>
                  prev.map((t) => (t.path === activeTab.path ? { ...t, pinned: !t.pinned } : t))
                );
              }}
              onToggleStar={() => handleToggleBookmark(activeTab.path)}
            />
          </Suspense>
        ) : activeTab ? (
          <NoteCanvas
            tab={activeTab}
            theme={config.theme}
            enabledBlocks={config.enabledBlocks?.length ? config.enabledBlocks : ESSENTIAL_BLOCKS}
            isStarred={!!(activeTab && config.bookmarks.includes(activeTab.path))}
            canvasRef={canvasRef}
            onChangeMode={handleChangeMode}
            onChangeData={handleChangeNoteData}
            onChangeTags={handleChangeNoteTags}
            onRenameNote={async (newTitle) => {
              if (activeTab) await handleRenameEntry(activeTab.path, newTitle);
            }}
            onTogglePin={() => {
              if (!activeTab) return;
              setTabs((prev) =>
                prev.map((t) => (t.path === activeTab.path ? { ...t, pinned: !t.pinned } : t))
              );
            }}
            onToggleStar={() => {
              if (activeTab) handleToggleBookmark(activeTab.path);
            }}
            onCreateNote={() => void handleCreateNote(null)}
          />
        ) : null}

        {rightOpen && (
          <RightInspector
            tab={activeTab}
            outline={outline}
            stats={stats}
            onJumpToHeading={handleJumpToHeading}
          />
        )}
      </div>

      {/* Slim Obsidian Status Bar */}
      {config.showStatusBar !== false && (
        <footer className="potion-statusbar">
        <div className="potion-status-left">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span className="potion-status-dot" />
            {saveState === 'saving'
              ? 'Saving…'
              : isElectron
              ? 'Saved locally'
              : 'Saved in browser preview'}
          </span>
        </div>

        <div className="potion-status-right">
          {activeTab && (
            <>
              <button
                type="button"
                className="potion-status-btn"
                title="Switch Edit / Preview Mode (Ctrl+E)"
                onClick={() =>
                  handleChangeMode(activeTab.mode === 'edit' ? 'preview' : 'edit')
                }
              >
                {activeTab.mode === 'edit' ? (
                  <>
                    <EditPencilIcon size={12} /> Editing
                  </>
                ) : (
                  <>
                    <PreviewEyeIcon size={12} /> Preview
                  </>
                )}
              </button>
              <span>
                {stats.words} words {stats.chars} characters
              </span>
            </>
          )}
        </div>
      </footer>
      )}

      {showOnboarding && (
        <OnboardingModal
          vaultPath={config.vaultPath}
          theme={config.theme}
          font={config.font}
          canDismiss={!!(config.onboarded && config.vaultPath)}
          onSelectFolder={(seed) => handleSelectVault(seed)}
          onUseDefaultFolder={(seed) => handleUseDefaultVault(seed)}
          onChangeTheme={(theme) => void updateConfig({ theme })}
          onChangeFont={(font) => void updateConfig({ font })}
          onFinish={() => {
            setShowOnboarding(false);
            void updateConfig({ onboarded: true });
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          config={config}
          isElectron={isElectron}
          onUpdate={(patch) => void updateConfig(patch)}
          onChooseVault={() => void handleSelectVault(false)}
          onSwitchVault={(p) => {
            void handleSwitchVault(p);
            setShowSettings(false);
          }}
          onOpenTour={() => setShowOnboarding(true)}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
};
