import React, { startTransition, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorJSData } from 'nextgen-block-editor';
import { getPotionAdapter, isElectronRuntime } from './adapters';
import { ESSENTIAL_BLOCKS } from './config/editorBlocks';
import {
  isDarkPotionTheme,
  type AiActionRecord,
  type AiChatWireMessage,
  type AiSourceRef,
  type AiToolCall,
  type CurationStore,
  type DatabaseSceneData,
  KanbanSceneData,
  LibraryItem,
  MediaCategory,
  MediaStatus,
  MediaTrackerItem,
  MoodId,
  MoodboardSceneData,
  NoteTab,
  NoteViewMode,
  PastelFolderTone,
  PotionConfig,
  PotionLayoutMode,
  PotionSpace,
  ReaderHighlight,
  ReaderSceneData,
  SearchResult,
  VaultNode,
  WhiteboardSceneData,
  WorkspaceView,
} from './types';
import {
  createDefaultDatabase,
  createDefaultKanban,
  decodeNoteDocument,
  encodeDatabaseContent,
  encodeKanbanContent,
  encodeMoodboardContent,
  encodeNoteContent,
  encodeReaderContent,
  encodeWhiteboardContent,
  extractNoteStats,
  extractOutline,
} from './utils/noteCodec';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import type { PotionTask } from './components/TasksView';
import type { CalendarEvent } from './components/CalendarView';
import type { PotionReminder } from './components/RemindersView';
import { CurationView } from './components/CurationView';
import type { SettingsSection } from './components/SettingsModal';
import { VoiceOrb } from './components/VoiceOrb';
import { SplashScreen } from './components/SplashScreen';
import { computeTitleMatchScore, getActiveAiTools } from './utils/aiTools';
import { extractActiveCanvasContext, retrieveVaultContext } from './utils/vaultRag';
import {
  CloseIcon,
  EditPencilIcon,
  FileTextIcon,
  PlusIcon,
  PreviewEyeIcon,
  SwapIcon,
  TableIcon,
  WhiteboardIcon,
} from './components/Icons';
import { useFocusTimer } from './hooks/useFocusTimer';
import { useVoiceDictation } from './hooks/useVoiceDictation';
import {
  buildDailyJournalNote,
  getLocalDateIso,
  JOURNAL_FOLDER_NAME,
} from './utils/dailyJournal';
import {
  pullWorkspaceSnapshot,
  pushWorkspaceSnapshot,
} from './utils/cloudSyncEngine';
import {
  computeBacklinksForNote,
  type BacklinkIndex,
} from './utils/backlinks';

const NoteCanvas = React.lazy(() =>
  import('./components/NoteCanvas').then((m) => ({ default: m.NoteCanvas }))
);
const HomeView = React.lazy(() =>
  import('./components/HomeView').then((m) => ({ default: m.HomeView }))
);
const TasksView = React.lazy(() =>
  import('./components/TasksView').then((m) => ({ default: m.TasksView }))
);
const CalendarView = React.lazy(() =>
  import('./components/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const RemindersView = React.lazy(() =>
  import('./components/RemindersView').then((m) => ({ default: m.RemindersView }))
);
const FocusView = React.lazy(() =>
  import('./components/FocusView').then((m) => ({ default: m.FocusView }))
);
const TrackerView = React.lazy(() =>
  import('./components/TrackerView').then((m) => ({ default: m.TrackerView }))
);
const ConnectionsView = React.lazy(() =>
  import('./components/ConnectionsView').then((m) => ({ default: m.ConnectionsView }))
);
const LibraryView = React.lazy(() =>
  import('./components/LibraryView').then((m) => ({ default: m.LibraryView }))
);
const RightInspector = React.lazy(() =>
  import('./components/RightInspector').then((m) => ({ default: m.RightInspector }))
);
const ProductTour = React.lazy(() =>
  import('./components/ProductTour').then((m) => ({ default: m.ProductTour }))
);
const SettingsModal = React.lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const CommandPalette = React.lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const FloatingDock = React.lazy(() =>
  import('./components/FloatingDock').then((m) => ({ default: m.FloatingDock }))
);
const AiChatDrawer = React.lazy(() =>
  import('./components/AiChatDrawer').then((m) => ({ default: m.AiChatDrawer }))
);
const WhiteboardCanvas = React.lazy(() => import('./components/WhiteboardCanvas'));
const DatabaseCanvas = React.lazy(() => import('./components/DatabaseCanvas'));
const MoodboardCanvas = React.lazy(() => import('./components/MoodboardCanvas'));
const ReaderCanvas = React.lazy(() => import('./components/ReaderCanvas'));
const KanbanCanvas = React.lazy(() => import('./components/KanbanCanvas'));

const SPACE_COLORS = ['#d9a441', '#4ade80', '#60a5fa', '#c084fc', '#fb7185', '#34d399'];

const DEFAULT_SPACE: PotionSpace = {
  id: 'default',
  name: 'Personal',
  color: '#d9a441',
  folderName: '',
};

const LAYOUT_MODE_STORAGE_KEY = 'potion_layout_mode_v1';

function readCachedLayoutMode(): PotionLayoutMode | undefined {
  try {
    const raw = window.localStorage.getItem(LAYOUT_MODE_STORAGE_KEY);
    if (raw === 'dock' || raw === 'classic') return raw;
  } catch {
    // ignore storage errors
  }
  return undefined;
}

function writeCachedLayoutMode(mode: PotionLayoutMode): void {
  try {
    window.localStorage.setItem(LAYOUT_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

const DEFAULT_CONFIG: PotionConfig = {
  vaultPath: null,
  recentVaults: [],
  onboarded: false,
  theme: 'obsidian',
  font: 'sans',
  measure: 'standard',
  glassIntensity: 'medium',
  layoutMode: 'classic',
  bookmarks: [],
  spaces: [DEFAULT_SPACE],
  activeSpaceId: 'default',
};

function flattenSpaceFiles(nodes: VaultNode[]): { path: string; name: string }[] {
  const out: { path: string; name: string }[] = [];
  for (const n of nodes) {
    if (n.type === 'file') out.push({ path: n.path, name: n.name });
    else out.push(...flattenSpaceFiles(n.children));
  }
  return out;
}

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

  const [config, setConfig] = useState<PotionConfig>(() => ({
    ...DEFAULT_CONFIG,
    layoutMode: readCachedLayoutMode() || DEFAULT_CONFIG.layoutMode,
  }));
  const [ready, setReady] = useState(false);
  const [splashReady, setSplashReady] = useState(false);
  const [splashStatus, setSplashStatus] = useState('Loading workspace…');
  const [tree, setTree] = useState<VaultNode[]>([]);
  const [archivedItems, setArchivedItems] = useState<LibraryItem[]>([]);
  const [trashItems, setTrashItems] = useState<LibraryItem[]>([]);
  const [tabs, setTabs] = useState<NoteTab[]>([]);
  const [activeTabPath, setActiveTabPath] = useState<string | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitTabPath, setSplitTabPath] = useState<string | null>(null);
  const [splitRatio, setSplitRatio] = useState(50);
  const [splitResizing, setSplitResizing] = useState(false);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(false);
  const [activeView, setActiveView] = useState<WorkspaceView>('curation');
  const [visitedViews, setVisitedViews] = useState<Set<WorkspaceView>>(
    () => new Set<WorkspaceView>(['curation'])
  );
  const navigateView = useCallback((v: WorkspaceView) => {
    startTransition(() => {
      setActiveView(v);
    });
  }, []);
  useEffect(() => {
    const v: WorkspaceView = activeView === 'editor' && !activeTabPath ? 'all-docs' : activeView;
    setVisitedViews((prev) => {
      if (prev.has(v)) return prev;
      const next = new Set(prev);
      next.add(v);
      return next;
    });
  }, [activeView, activeTabPath]);
  const [sidebarWidth, setSidebarWidth] = useState(266);
  const [resizing, setResizing] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('general');
  const [showAiChat, setShowAiChat] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [backlinks, setBacklinks] = useState<BacklinkIndex>({
    linked: [],
    unlinked: [],
    outgoing: [],
  });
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

  const updateTasks = useCallback((updater: (prev: PotionTask[]) => PotionTask[]) => {
    setTasks((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem('potion_tasks_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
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

  const updateCalendarEvents = useCallback((updater: (prev: CalendarEvent[]) => CalendarEvent[]) => {
    setCalendarEvents((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem('potion_calendar_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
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

  const updateReminders = useCallback((updater: (prev: PotionReminder[]) => PotionReminder[]) => {
    setReminders((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem('potion_reminders_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const [trackerItems, setTrackerItems] = useState<MediaTrackerItem[]>(() => {
    try {
      const raw = localStorage.getItem('potion_tracker_v1');
      if (raw) return JSON.parse(raw) as MediaTrackerItem[];
    } catch {
      // ignore
    }
    return [];
  });

  const handleChangeTrackerItems = useCallback((next: MediaTrackerItem[]) => {
    setTrackerItems(next);
    try {
      localStorage.setItem('potion_tracker_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const updateTrackerItems = useCallback((updater: (prev: MediaTrackerItem[]) => MediaTrackerItem[]) => {
    setTrackerItems((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem('potion_tracker_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const [curation, setCuration] = useState<CurationStore>(() => {
    try {
      const raw = localStorage.getItem('potion_curation_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CurationStore>;
        return {
          profile: parsed.profile || {},
          galleryCards: Array.isArray(parsed.galleryCards) ? parsed.galleryCards : [],
          moods: parsed.moods || {},
          habits: Array.isArray(parsed.habits) ? parsed.habits : [],
          playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
          wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : [],
          bucketList: Array.isArray(parsed.bucketList) ? parsed.bucketList : [],
          goals: Array.isArray(parsed.goals) ? parsed.goals : [],
          quotes: Array.isArray(parsed.quotes) ? parsed.quotes : [],
          places: Array.isArray(parsed.places) ? parsed.places : [],
          sites: Array.isArray(parsed.sites) ? parsed.sites : [],
          customFolders: Array.isArray(parsed.customFolders) ? parsed.customFolders : [],
          folderOverrides: parsed.folderOverrides || {},
        };
      }
    } catch {
      // ignore
    }
    return {
      profile: {},
      galleryCards: [],
      moods: {},
      habits: [],
      playlists: [],
      wishlist: [],
      bucketList: [],
      goals: [],
      quotes: [],
      places: [],
      sites: [],
      customFolders: [],
      folderOverrides: {},
    };
  });

  const curationSaveTimerRef = useRef<number | null>(null);
  const latestCurationRef = useRef<CurationStore>(curation);
  latestCurationRef.current = curation;

  useEffect(() => {
    const flush = () => {
      if (curationSaveTimerRef.current !== null) {
        window.clearTimeout(curationSaveTimerRef.current);
        curationSaveTimerRef.current = null;
        try {
          localStorage.setItem('potion_curation_v1', JSON.stringify(latestCurationRef.current));
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, []);

  const handleChangeCuration = useCallback((next: CurationStore) => {
    setCuration(next);
    latestCurationRef.current = next;
    if (curationSaveTimerRef.current !== null) {
      window.clearTimeout(curationSaveTimerRef.current);
    }
    curationSaveTimerRef.current = window.setTimeout(() => {
      curationSaveTimerRef.current = null;
      try {
        localStorage.setItem('potion_curation_v1', JSON.stringify(latestCurationRef.current));
      } catch {
        // ignore
      }
    }, 350);
  }, []);
  const updateCuration = useCallback((updater: (prev: CurationStore) => CurationStore) => {
    setCuration((prev) => {
      const next = updater(prev);
      latestCurationRef.current = next;
      if (curationSaveTimerRef.current !== null) {
        window.clearTimeout(curationSaveTimerRef.current);
        curationSaveTimerRef.current = null;
      }
      try {
        localStorage.setItem('potion_curation_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [maximized, setMaximized] = useState(false);
  const [linkEndpoint, setLinkEndpoint] = useState<string>('/api/fetchUrl');

  useEffect(() => {
    if (api.getMetadataEndpoint) {
      void api.getMetadataEndpoint().then((ep) => {
        if (ep) setLinkEndpoint(ep);
      }).catch(() => {});
    }
  }, [api]);

  const aiConfigRef = useRef(config.aiAssistant);
  aiConfigRef.current = config.aiAssistant;

  const handleEditorAiRequest = useCallback(
    async ({
      mode,
      prompt,
      context,
    }: {
      mode: 'continue' | 'ask';
      prompt: string;
      context: string;
    }): Promise<string> => {
      const aiCfg = aiConfigRef.current || {
        provider: 'openai' as const,
        model: 'gpt-4o-mini',
        keys: {},
      };
      const apiKey = aiCfg.keys?.[aiCfg.provider]?.trim() || '';
      if (!apiKey && aiCfg.provider !== 'custom') {
        return 'Configure your AI API key in Settings → AI Assistant to use inline AI.';
      }
      const userPrompt =
        mode === 'continue'
          ? `Continue writing naturally from this note context:\n\n${context}\n\n${prompt || 'Continue the next paragraph cleanly.'}`
          : `${prompt}${context ? `\n\nNote context:\n${context}` : ''}`;
      try {
        const res = await api.aiChat({
          provider: aiCfg.provider,
          model: aiCfg.model || 'gpt-4o-mini',
          apiKey,
          baseUrl: aiCfg.customBaseUrl,
          systemPrompt:
            aiCfg.systemPrompt ||
            'You are Potion AI embedded inside a block note editor. Reply concisely in clean plain text or Markdown ready to insert into the note.',
          messages: [{ role: 'user', content: userPrompt }],
        });
        return res.reply || 'No response received.';
      } catch (err) {
        return err instanceof Error ? `AI error: ${err.message}` : 'AI request failed.';
      }
    },
    [api]
  );

  const saveTimersRef = useRef<Record<string, number>>({});
  const ensuredJournalRef = useRef<Set<string>>(new Set());
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const isDark = isDarkPotionTheme(config.theme);
    root.setAttribute('data-potion-theme', config.theme);
    root.setAttribute('data-potion-font', config.font);
    root.setAttribute('data-potion-measure', config.measure);
    root.setAttribute('data-potion-glass', config.glassIntensity);
    root.setAttribute('data-ng-theme', isDark ? 'dark' : 'light');
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    root.classList.toggle('dark', isDark);

    const hex = config.accentColor?.trim();
    if (hex && /^#[0-9a-fA-F]{6}$/.test(hex)) {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      root.style.setProperty('--accent', hex);
      root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, ${isDark ? 0.16 : 0.13})`);
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-soft');
    }
  }, [config.theme, config.font, config.measure, config.glassIntensity, config.accentColor]);

  const updateConfig = useCallback(
    async (patch: Partial<PotionConfig>) => {
      if (patch.layoutMode === 'dock' || patch.layoutMode === 'classic') {
        writeCachedLayoutMode(patch.layoutMode);
      }
      setConfig((prev) => ({ ...prev, ...patch }));
      const next = await api.updateConfig(patch);
      if (next.layoutMode === 'dock' || next.layoutMode === 'classic') {
        writeCachedLayoutMode(next.layoutMode);
      }
      setConfig((prev) => ({ ...prev, ...next, ...patch }));
    },
    [api]
  );

  const refreshLibrary = useCallback(async () => {
    const [arch, tr] = await Promise.all([api.listArchived(), api.listTrash()]);
    setArchivedItems(arch);
    setTrashItems(tr);
  }, [api]);

  const refreshTree = useCallback(async () => {
    const nextTree = await api.listTree();
    setTree(nextTree);
    void refreshLibrary();
    return nextTree;
  }, [api, refreshLibrary]);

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
        moodboardData: decoded.moodboardData,
        readerData: decoded.readerData,
        kanbanData: decoded.kanbanData,
        mtimeMs: res.mtimeMs,
        birthtimeMs: res.birthtimeMs,
        loaded: true,
      };
    },
    []
  );

  const openNoteInSplit = useCallback(
    async (filePath: string) => {
      const existing = tabs.find((t) => t.path === filePath);
      if (existing) {
        startTransition(() => {
          setSplitTabPath(filePath);
          setSplitOpen(true);
          if (activeView !== 'editor') setActiveView('editor');
        });
        return;
      }
      try {
        const res = await api.readNote(filePath);
        const newTab = makeTabFromRead(filePath, config.vaultPath, res);
        startTransition(() => {
          setTabs((prev) => [...prev, newTab]);
          setSplitTabPath(filePath);
          setSplitOpen(true);
          if (activeView !== 'editor') setActiveView('editor');
        });
      } catch {
        void refreshTree();
      }
    },
    [api, tabs, config.vaultPath, activeView, makeTabFromRead, refreshTree]
  );

  const openNote = useCallback(
    async (filePath: string) => {
      const existing = tabs.find((t) => t.path === filePath);
      if (existing) {
        startTransition(() => {
          setActiveTabPath(filePath);
          setActiveView('editor');
        });
        return;
      }
      try {
        const res = await api.readNote(filePath);
        const newTab = makeTabFromRead(filePath, config.vaultPath, res);
        startTransition(() => {
          setTabs((prev) => [...prev, newTab]);
          setActiveTabPath(filePath);
          setActiveView('editor');
        });
      } catch {
        void refreshTree();
      }
    },
    [api, tabs, config.vaultPath, makeTabFromRead, refreshTree]
  );

  // Initial boot: load config, vault tree, fonts, and ALL lazy view/canvas chunks behind the splash screen
  useEffect(() => {
    const unsub = api.onWindowState((s) => setMaximized(s.maximized));
    let cancelled = false;

    const preloadChunksPromise = Promise.allSettled([
      import('./components/NoteCanvas'),
      import('./components/HomeView'),
      import('./components/TasksView'),
      import('./components/CalendarView'),
      import('./components/RemindersView'),
      import('./components/FocusView'),
      import('./components/TrackerView'),
      import('./components/ConnectionsView'),
      import('./components/LibraryView'),
      import('./components/RightInspector'),
      import('./components/FloatingDock'),
      import('./components/WhiteboardCanvas'),
      import('./components/DatabaseCanvas'),
      import('./components/MoodboardCanvas'),
      import('./components/ReaderCanvas'),
      import('./components/KanbanCanvas'),
      import('./components/SettingsModal'),
      import('./components/CommandPalette'),
      import('./components/AiChatDrawer'),
    ]);

    const fontsPromise =
      typeof document !== 'undefined' && document.fonts?.ready
        ? Promise.race([
            document.fonts.ready,
            new Promise((resolve) => window.setTimeout(resolve, 1500)),
          ])
        : Promise.resolve();

    (async () => {
      setSplashStatus('Loading workspace…');
      const loaded = await api.getConfig();
      if (cancelled) return;
      const cachedLayout = readCachedLayoutMode();
      const resolvedLayout: PotionLayoutMode =
        loaded.layoutMode === 'dock' || loaded.layoutMode === 'classic'
          ? loaded.layoutMode
          : cachedLayout || 'classic';
      writeCachedLayoutMode(resolvedLayout);
      setConfig({ ...DEFAULT_CONFIG, ...loaded, layoutMode: resolvedLayout });
      if (loaded.layoutMode !== resolvedLayout) {
        void api.updateConfig({ layoutMode: resolvedLayout });
      }

      let activeVaultPath = loaded.vaultPath;
      if (!activeVaultPath) {
        try {
          const defRes = await api.useDefaultVault({ seedStarter: false });
          if (defRes?.vaultPath) {
            activeVaultPath = defRes.vaultPath;
            setConfig((prev) => ({ ...prev, vaultPath: defRes.vaultPath }));
          }
        } catch {
          // ignore
        }
      }

      if (!loaded.onboarded) {
        setShowOnboarding(true);
      }

      if (activeVaultPath) {
        const t = await api.listTree();
        if (cancelled) return;
        setTree(t);
        void refreshLibrary();
        const first = findFirstFile(t);
        if (first) {
          const res = await api.readNote(first);
          if (cancelled) return;
          const firstTab = makeTabFromRead(first, activeVaultPath, res);
          setTabs([firstTab]);
          setActiveTabPath(first);
        }
      }

      setSplashStatus('Preloading views & canvases…');
      await Promise.all([preloadChunksPromise, fontsPromise]);
      if (cancelled) return;

      // Mount core keep-alive views behind the splash screen so first switch has zero flash or lag
      setVisitedViews(
        new Set<WorkspaceView>([
          'curation',
          'all-docs',
          'tasks',
          'calendar',
          'focus',
          'tracker',
          'reminders',
          'editor',
        ])
      );
      setSplashStatus('Preparing interface…');
      setReady(true);

      // Give React + Chromium two frames + a short settle beat to paint behind the splash overlay
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.setTimeout(() => {
            if (!cancelled) {
              setSplashStatus('Ready');
              setSplashReady(true);
            }
          }, 220);
        });
      });
    })();
    return () => {
      cancelled = true;
      unsub();
    };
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

  const splitTab = useMemo(
    () => tabs.find((t) => t.path === splitTabPath) || null,
    [tabs, splitTabPath]
  );

  const spaceFileList = useMemo(() => flattenSpaceFiles(spaceTree), [spaceTree]);

  const stats = useMemo(() => extractNoteStats(activeTab?.data), [activeTab?.data]);
  const outline = useMemo(() => extractOutline(activeTab?.data), [activeTab?.data]);

  useEffect(() => {
    if (!activeTab || activeTab.kind !== 'note' || !activeTab.loaded) {
      setBacklinks({ linked: [], unlinked: [], outgoing: [] });
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void computeBacklinksForNote({
        targetTab: activeTab,
        allFiles: spaceFileList,
        openTabs: tabs,
        readNote: (p) => api.readNote(p),
      }).then((res) => {
        if (!cancelled) setBacklinks(res);
      });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeTab, spaceFileList, tabs, api]);

  const scheduleWrite = useCallback(
    (targetPath: string, getSerialized: () => string, delay = 400) => {
      setSaveState('saving');
      if (saveTimersRef.current[targetPath]) {
        window.clearTimeout(saveTimersRef.current[targetPath]);
      }
      saveTimersRef.current[targetPath] = window.setTimeout(async () => {
        try {
          const res = await api.writeNote(targetPath, getSerialized());
          setTabs((prev) =>
            prev.map((t) =>
              t.path === targetPath ? { ...t, dirty: false, mtimeMs: res.mtimeMs } : t
            )
          );
        } finally {
          setSaveState('saved');
        }
      }, delay);
    },
    [api]
  );

  const voiceDictation = useVoiceDictation({
    provider: config.voiceProvider || 'browser',
    elevenLabsKey: config.apiKeys?.elevenLabsKey,
    language: config.voiceLanguage || 'en-US',
    hasActiveNote: Boolean(activeView === 'editor' && activeTab && activeTab.kind === 'note'),
    onDictatedText: (text) => {
      if (!activeTab || activeTab.kind !== 'note') return;
      const nextData: EditorJSData = {
        ...activeTab.data,
        blocks: [
          ...(activeTab.data.blocks || []),
          { type: 'paragraph', data: { text } },
        ],
      };
      setTabs((prev) =>
        prev.map((t) =>
          t.path === activeTab.path
            ? { ...t, data: nextData, dirty: true, dictationRev: (t.dictationRev || 0) + 1 }
            : t
        )
      );
      scheduleWrite(activeTab.path, () => encodeNoteContent(nextData, activeTab.tags));
    },
  });

  const handleChangeNoteDataFor = useCallback(
    (targetPath: string, data: EditorJSData, tags: string[]) => {
      setTabs((prev) =>
        prev.map((t) => (t.path === targetPath ? { ...t, data, dirty: true } : t))
      );
      scheduleWrite(targetPath, () => encodeNoteContent(data, tags), config.autoSaveMs || 400);
    },
    [scheduleWrite, config.autoSaveMs]
  );

  const handleChangeNoteTagsFor = useCallback(
    (targetPath: string, data: EditorJSData, tags: string[]) => {
      setTabs((prev) =>
        prev.map((t) => (t.path === targetPath ? { ...t, tags, dirty: true } : t))
      );
      scheduleWrite(targetPath, () => encodeNoteContent(data, tags), 300);
    },
    [scheduleWrite]
  );

  const handleChangeWhiteboardFor = useCallback(
    (targetPath: string, scene: WhiteboardSceneData, tags: string[]) => {
      setTabs((prev) =>
        prev.map((t) =>
          t.path === targetPath ? { ...t, whiteboardData: scene, dirty: true } : t
        )
      );
      scheduleWrite(targetPath, () => encodeWhiteboardContent(scene, tags), 450);
    },
    [scheduleWrite]
  );

  const handleChangeDatabaseFor = useCallback(
    (targetPath: string, dbData: DatabaseSceneData, tags: string[]) => {
      setTabs((prev) =>
        prev.map((t) =>
          t.path === targetPath ? { ...t, databaseData: dbData, dirty: true } : t
        )
      );
      scheduleWrite(targetPath, () => encodeDatabaseContent(dbData, tags), 350);
    },
    [scheduleWrite]
  );

  const handleChangeMoodboardFor = useCallback(
    (targetPath: string, mbData: MoodboardSceneData, tags: string[]) => {
      setTabs((prev) =>
        prev.map((t) =>
          t.path === targetPath ? { ...t, moodboardData: mbData, dirty: true } : t
        )
      );
      scheduleWrite(targetPath, () => encodeMoodboardContent(mbData, tags), 350);
    },
    [scheduleWrite]
  );

  const handleChangeReaderFor = useCallback(
    (targetPath: string, readerData: ReaderSceneData, tags: string[]) => {
      setTabs((prev) =>
        prev.map((t) =>
          t.path === targetPath ? { ...t, readerData, dirty: true } : t
        )
      );
      scheduleWrite(targetPath, () => encodeReaderContent(readerData, tags), 350);
    },
    [scheduleWrite]
  );

  const handleChangeKanbanFor = useCallback(
    (targetPath: string, kanbanData: KanbanSceneData, tags: string[]) => {
      setTabs((prev) =>
        prev.map((t) =>
          t.path === targetPath ? { ...t, kanbanData, dirty: true } : t
        )
      );
      scheduleWrite(targetPath, () => encodeKanbanContent(kanbanData, tags), 300);
    },
    [scheduleWrite]
  );

  const handleChangeModeFor = useCallback((targetPath: string, mode: NoteViewMode) => {
    setTabs((prev) =>
      prev.map((t) => (t.path === targetPath ? { ...t, mode } : t))
    );
  }, []);

  const handleCreateNote = useCallback(
    async (
      folderPath?: string | null,
      customTitle?: string,
      preset?: { tags?: string[]; data?: EditorJSData; openInRightSplit?: boolean }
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
      if (preset?.openInRightSplit) {
        setSplitTabPath(created.path);
        setSplitOpen(true);
      } else {
        setActiveTabPath(created.path);
      }
      setActiveView('editor');
      return created.path;
    },
    [api, config.vaultPath, config.defaultMode, activeSpaceRootPath, refreshTree]
  );

  const handleCreateWhiteboard = useCallback(
    async (folderPath?: string | null, openInRightSplit = false) => {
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
      if (openInRightSplit) {
        setSplitTabPath(created.path);
        setSplitOpen(true);
      } else {
        setActiveTabPath(created.path);
      }
      setActiveView('editor');
    },
    [api, config.vaultPath, activeSpaceRootPath, refreshTree]
  );

  const handleCreateDatabase = useCallback(
    async (folderPath?: string | null, openInRightSplit = false) => {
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
      if (openInRightSplit) {
        setSplitTabPath(created.path);
        setSplitOpen(true);
      } else {
        setActiveTabPath(created.path);
      }
      setActiveView('editor');
    },
    [api, config.vaultPath, activeSpaceRootPath, refreshTree]
  );

  const handleCreateMoodboard = useCallback(
    async (folderPath?: string | null, openInRightSplit = false) => {
      if (!config.vaultPath) {
        setShowOnboarding(true);
        return;
      }
      const initialMb: MoodboardSceneData = { cards: [] };
      const initialTags = ['Moodboard'];
      const created = await api.createNote({
        folderPath: folderPath ?? activeSpaceRootPath,
        title: 'Untitled Moodboard',
        initialContent: encodeMoodboardContent(initialMb, initialTags),
      });
      await refreshTree();
      const newTab: NoteTab = {
        path: created.path,
        name: created.name,
        relPath: created.relPath,
        kind: 'moodboard',
        pinned: false,
        mode: 'edit',
        tags: initialTags,
        data: { blocks: [] },
        moodboardData: initialMb,
        mtimeMs: created.mtimeMs,
        birthtimeMs: created.mtimeMs,
        loaded: true,
      };
      setTabs((prev) => [...prev, newTab]);
      if (openInRightSplit) {
        setSplitTabPath(created.path);
        setSplitOpen(true);
      } else {
        setActiveTabPath(created.path);
      }
      setActiveView('editor');
    },
    [api, config.vaultPath, activeSpaceRootPath, refreshTree]
  );

  const handleCreateReader = useCallback(
    async (folderPath?: string | null, openInRightSplit = false) => {
      if (!config.vaultPath) {
        setShowOnboarding(true);
        return;
      }
      const initialReader: ReaderSceneData = { sourceType: 'empty', highlights: [] };
      const initialTags = ['Reader'];
      const created = await api.createNote({
        folderPath: folderPath ?? activeSpaceRootPath,
        title: 'Untitled Reader',
        initialContent: encodeReaderContent(initialReader, initialTags),
      });
      await refreshTree();
      const newTab: NoteTab = {
        path: created.path,
        name: created.name,
        relPath: created.relPath,
        kind: 'reader',
        pinned: false,
        mode: 'edit',
        tags: initialTags,
        data: { blocks: [] },
        readerData: initialReader,
        mtimeMs: created.mtimeMs,
        birthtimeMs: created.mtimeMs,
        loaded: true,
      };
      setTabs((prev) => [...prev, newTab]);
      if (openInRightSplit) {
        setSplitTabPath(created.path);
        setSplitOpen(true);
      } else {
        setActiveTabPath(created.path);
      }
      setActiveView('editor');
    },
    [api, config.vaultPath, activeSpaceRootPath, refreshTree]
  );

  const handleCreateKanban = useCallback(
    async (folderPath?: string | null, openInRightSplit = false) => {
      if (!config.vaultPath) {
        setShowOnboarding(true);
        return;
      }
      const initialKanban = createDefaultKanban();
      const initialTags = ['Kanban'];
      const created = await api.createNote({
        folderPath: folderPath ?? activeSpaceRootPath,
        title: 'Untitled Board',
        initialContent: encodeKanbanContent(initialKanban, initialTags),
      });
      await refreshTree();
      const newTab: NoteTab = {
        path: created.path,
        name: created.name,
        relPath: created.relPath,
        kind: 'kanban',
        pinned: false,
        mode: 'edit',
        tags: initialTags,
        data: { blocks: [] },
        kanbanData: initialKanban,
        mtimeMs: created.mtimeMs,
        birthtimeMs: created.mtimeMs,
        loaded: true,
      };
      setTabs((prev) => [...prev, newTab]);
      if (openInRightSplit) {
        setSplitTabPath(created.path);
        setSplitOpen(true);
      } else {
        setActiveTabPath(created.path);
      }
      setActiveView('editor');
    },
    [api, config.vaultPath, activeSpaceRootPath, refreshTree]
  );

  const handleExtractHighlightsToNote = useCallback(
    async (title: string, sourceUrl: string | undefined, highlights: ReaderHighlight[]) => {
      const blocks: EditorJSData['blocks'] = [];
      if (sourceUrl) {
        blocks.push({
          type: 'paragraph',
          data: { text: `Source: <a href="${sourceUrl}">${sourceUrl}</a>` },
        });
      }
      blocks.push({ type: 'header', data: { text: 'Extracted Highlights', level: 2 } });
      for (const h of highlights) {
        blocks.push({
          type: 'quote',
          data: { text: h.text, caption: h.page || '' },
        });
        if (h.note?.trim()) {
          blocks.push({
            type: 'paragraph',
            data: { text: h.note.trim() },
          });
        }
      }
      await handleCreateNote(null, `Highlights — ${title}`, {
        tags: ['Highlights', 'Reading'],
        data: { blocks },
        openInRightSplit: true,
      });
    },
    [handleCreateNote]
  );

  const handleOpenEventNote = useCallback(
    async (ev: CalendarEvent) => {
      if (ev.linkedNotePath) {
        try {
          await api.readNote(ev.linkedNotePath);
          await openNote(ev.linkedNotePath);
          return;
        } catch {
          // linked file was deleted/moved; create fresh below
        }
      }
      if (!config.vaultPath) return;
      const noteTitle = `${ev.date} — ${ev.title}`;
      const initialTags = ['Meeting'];
      const initialData: EditorJSData = {
        blocks: [
          { type: 'header', data: { text: 'Agenda', level: 2 } },
          { type: 'paragraph', data: { text: '' } },
          { type: 'header', data: { text: 'Notes', level: 2 } },
          { type: 'paragraph', data: { text: '' } },
          { type: 'header', data: { text: 'Action Items', level: 2 } },
          { type: 'checklist', data: { items: [{ text: '', checked: false }] } },
        ],
      };
      const created = await api.createNote({
        folderPath: activeSpaceRootPath,
        title: noteTitle,
        initialContent: encodeNoteContent(initialData, initialTags),
      });
      await refreshTree();
      handleChangeCalendarEvents(
        calendarEvents.map((item) =>
          item.id === ev.id ? { ...item, linkedNotePath: created.path } : item
        )
      );
      const newTab: NoteTab = {
        path: created.path,
        name: created.name,
        relPath: created.relPath,
        kind: 'note',
        pinned: false,
        mode: 'edit',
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
    [api, config.vaultPath, activeSpaceRootPath, openNote, refreshTree, calendarEvents, handleChangeCalendarEvents]
  );

  const ensureJournalFolder = useCallback(async (): Promise<string | null> => {
    if (!config.vaultPath) return null;
    const existing = spaceTree.find(
      (n) => n.type === 'folder' && n.name === JOURNAL_FOLDER_NAME
    );
    if (existing) return existing.path;
    const res = await api.createFolder({
      parentPath: activeSpaceRootPath,
      name: JOURNAL_FOLDER_NAME,
    });
    await refreshTree();
    return res.path;
  }, [api, config.vaultPath, activeSpaceRootPath, spaceTree, refreshTree]);

  // Permanently keep a Journal folder at the root of each active Space
  useEffect(() => {
    if (!ready || !config.vaultPath) return;
    const spaceKey = activeSpaceRootPath || config.vaultPath;
    const hasJournal = spaceTree.some(
      (n) => n.type === 'folder' && n.name === JOURNAL_FOLDER_NAME
    );
    if (hasJournal || ensuredJournalRef.current.has(spaceKey)) return;
    ensuredJournalRef.current.add(spaceKey);
    void (async () => {
      try {
        await api.createFolder({
          parentPath: activeSpaceRootPath,
          name: JOURNAL_FOLDER_NAME,
        });
        await refreshTree();
      } catch {
        ensuredJournalRef.current.delete(spaceKey);
      }
    })();
  }, [ready, config.vaultPath, activeSpaceRootPath, spaceTree, api, refreshTree]);

  const handleCreateDailyNote = useCallback(
    async (targetDateIso?: string) => {
      if (!config.vaultPath) {
        setShowOnboarding(true);
        return;
      }
      const dateIso = targetDateIso || getLocalDateIso();
      const journalFolder = spaceTree.find(
        (n) => n.type === 'folder' && n.name === JOURNAL_FOLDER_NAME
      );
      if (journalFolder && journalFolder.type === 'folder') {
        const existingToday = journalFolder.children.find(
          (c) => c.type === 'file' && c.name === dateIso
        );
        if (existingToday) {
          await openNote(existingToday.path);
          return;
        }
      }

      const journalPath = await ensureJournalFolder();
      const preset = buildDailyJournalNote({
        dateIso,
        spaceId: activeSpace.id,
        tasks,
        events: calendarEvents,
        reminders,
      });
      await handleCreateNote(journalPath, dateIso, preset);
    },
    [
      config.vaultPath,
      spaceTree,
      openNote,
      ensureJournalFolder,
      activeSpace.id,
      tasks,
      calendarEvents,
      reminders,
      handleCreateNote,
    ]
  );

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
      handleChangeModeFor(activeTabPath, mode);
    },
    [activeTabPath, handleChangeModeFor]
  );

  const handleToggleSplit = useCallback(() => {
    setSplitOpen((wasOpen) => {
      if (wasOpen) return false;
      if (!splitTabPath) {
        const otherTab = tabs.find((t) => t.path !== activeTabPath);
        if (otherTab) setSplitTabPath(otherTab.path);
      }
      if (activeView !== 'editor' && activeTab) setActiveView('editor');
      return true;
    });
  }, [splitTabPath, tabs, activeTabPath, activeView, activeTab]);

  const handleSwapSplit = useCallback(() => {
    if (!splitTabPath) return;
    const prevLeft = activeTabPath;
    setActiveTabPath(splitTabPath);
    setSplitTabPath(prevLeft);
  }, [activeTabPath, splitTabPath]);

  const startSplitResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    setSplitResizing(true);
    const rect = container.getBoundingClientRect();
    const onMove = (ev: MouseEvent) => {
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.min(72, Math.max(28, pct)));
    };
    const onUp = () => {
      setSplitResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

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
      if (splitTabPath === res.oldPath) setSplitTabPath(res.newPath);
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
        if (splitTabPath) {
          const updatedSplit = replacePrefix(splitTabPath);
          if (updatedSplit !== splitTabPath) setSplitTabPath(updatedSplit);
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

  const closeTabsForPath = useCallback(
    (targetPath: string) => {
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
        if (
          splitTabPath === targetPath ||
          (splitTabPath &&
            (splitTabPath.startsWith(targetPath + '\\') ||
              splitTabPath.startsWith(targetPath + '/')))
        ) {
          setSplitTabPath(null);
        }
        return next;
      });
    },
    [activeTabPath, splitTabPath]
  );

  const isProtectedJournalPath = useCallback(
    (targetPath: string) => {
      const jf = spaceTree.find(
        (n) => n.type === 'folder' && n.name === JOURNAL_FOLDER_NAME
      );
      return Boolean(jf && jf.path === targetPath);
    },
    [spaceTree]
  );

  const handleArchiveEntry = useCallback(
    async (targetPath: string) => {
      if (isProtectedJournalPath(targetPath)) return;
      await api.archiveEntry(targetPath);
      closeTabsForPath(targetPath);
      await refreshTree();
    },
    [api, closeTabsForPath, refreshTree, isProtectedJournalPath]
  );

  const handleDeleteEntry = useCallback(
    async (targetPath: string) => {
      if (isProtectedJournalPath(targetPath)) return;
      await api.deleteEntry(targetPath);
      closeTabsForPath(targetPath);
      await refreshTree();
    },
    [api, closeTabsForPath, refreshTree, isProtectedJournalPath]
  );

  const handleRestoreArchived = useCallback(
    async (archivedPath: string) => {
      await api.restoreArchived(archivedPath);
      await refreshTree();
    },
    [api, refreshTree]
  );

  const handleRestoreTrash = useCallback(
    async (trashPath: string) => {
      await api.restoreTrash(trashPath);
      await refreshTree();
    },
    [api, refreshTree]
  );

  const handleDeletePermanently = useCallback(
    async (targetPath: string) => {
      await api.deletePermanently(targetPath);
      await refreshLibrary();
    },
    [api, refreshLibrary]
  );

  const handleEmptyTrash = useCallback(async () => {
    await api.emptyTrash();
    await refreshLibrary();
  }, [api, refreshLibrary]);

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

      if (key === 'p') {
        e.preventDefault();
        setShowPalette((v) => !v);
      } else if (key === 'e') {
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
      } else if (key === '\\' && e.shiftKey) {
        e.preventDefault();
        handleToggleSplit();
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
  }, [activeTab, handleChangeMode, handleCreateNote, handleCloseTab, handleToggleSplit]);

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

  const isDockLayout = config.layoutMode === 'dock';

  // Silently pre-warm lazy canvas chunks behind the scenes right after initial load
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => {
      void import('./components/DatabaseCanvas');
      void import('./components/MoodboardCanvas');
      void import('./components/ReaderCanvas');
      void import('./components/KanbanCanvas');
    }, 120);
    return () => window.clearTimeout(t);
  }, [ready]);

  return (
    <>
      <SplashScreen ready={splashReady} status={splashStatus} />
      {ready && (
    <div className="potion-shell" data-potion-layout={isDockLayout ? 'dock' : 'classic'}>
      <TopBar
        isElectron={isElectron}
        isDockLayout={isDockLayout}
        leftOpen={!isDockLayout && leftOpen}
        rightOpen={rightOpen}
        splitOpen={splitOpen}
        showHome={activeView === 'curation'}
        sidebarWidth={sidebarWidth}
        tabs={tabs}
        activeTabPath={activeTabPath}
        maximized={maximized}
        dictationState={voiceDictation.state}
        onToggleDictation={voiceDictation.toggle}
        onToggleDock={() => {
          void updateConfig({ layoutMode: isDockLayout ? 'classic' : 'dock' });
        }}
        onToggleLeft={() => {
          if (isDockLayout) {
            void updateConfig({ layoutMode: 'classic' });
            setLeftOpen(true);
          } else {
            setLeftOpen((v) => !v);
          }
        }}
        onToggleRight={() => setRightOpen((v) => !v)}
        onToggleSplit={handleToggleSplit}
        onToggleHome={() =>
          navigateView(activeView === 'curation' && activeTab ? 'editor' : 'curation')
        }
        onQuickSearch={() => setShowPalette(true)}
        onOpenSettings={() => setShowSettings(true)}
        onSelectTab={(p, altKey) => {
          if (altKey) {
            void openNoteInSplit(p);
          } else {
            startTransition(() => {
              setActiveTabPath(p);
              setActiveView('editor');
            });
          }
        }}
        onCloseTab={handleCloseTab}
        onNewNote={() => void handleCreateNote(null)}
        onNewDailyNote={() => void handleCreateDailyNote()}
        onNewWhiteboard={() => void handleCreateWhiteboard(null)}
        onNewDatabase={() => void handleCreateDatabase(null)}
        onNewMoodboard={() => void handleCreateMoodboard(null)}
        onNewReader={() => void handleCreateReader(null)}
        onNewKanban={() => void handleCreateKanban(null)}
        onNewFolder={() => void handleCreateFolder(null)}
        onWindowControl={(action) => void api.windowControl(action)}
      />

      <div className="potion-body">
        {!isDockLayout && leftOpen && (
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
              trackerCount={trackerItems.filter((i) => i.spaceId === activeSpace.id).length}
              archivedCount={archivedItems.length}
              deletedCount={trashItems.length}
              focusTimer={focusTimer}
              searchOpen={searchOpen}
              searchQuery={searchQuery}
              caseSensitive={caseSensitive}
              searchResults={searchResults}
              searchInputRef={searchInputRef}
              onSelectSpace={handleSelectSpace}
              onCreateSpace={handleCreateSpace}
              onSelectView={navigateView}
              onSearchQueryChange={setSearchQuery}
              onToggleCaseSensitive={() => setCaseSensitive((v) => !v)}
              onCloseSearch={() => {
                setSearchQuery('');
                setSearchOpen(false);
              }}
              onOpenNote={(p) => void openNote(p)}
              onOpenInSplit={(p) => void openNoteInSplit(p)}
              onCreateNote={(folder) => void handleCreateNote(folder)}
              onCreateFolder={(parent) => void handleCreateFolder(parent)}
              onRenameEntry={handleRenameEntry}
              onMoveEntry={handleMoveEntry}
              onArchiveEntry={handleArchiveEntry}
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

        <Suspense fallback={<main className="potion-workspace" />}>
        {(() => {
          const effView: WorkspaceView =
            activeView === 'editor' && !activeTab ? 'all-docs' : activeView;
          const isMounted = (v: WorkspaceView) => effView === v || visitedViews.has(v);
          return (
            <>
              {isMounted('all-docs') && (
                <div
                  data-potion-view="all-docs"
                  className={`potion-view-pane${effView === 'all-docs' ? '' : ' is-hidden'}`}
                >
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
                    onCreateMoodboard={(folder) => void handleCreateMoodboard(folder)}
                    onCreateReader={(folder) => void handleCreateReader(folder)}
                    onCreateKanban={(folder) => void handleCreateKanban(folder)}
                    onCreateFolder={(folder) => void handleCreateFolder(folder)}
                    onMoveEntry={handleMoveEntry}
                    onDeleteEntry={(p) => void handleDeleteEntry(p)}
                  />
                </div>
              )}

              {isMounted('tasks') && (
                <div
                  data-potion-view="tasks"
                  className={`potion-view-pane${effView === 'tasks' ? '' : ' is-hidden'}`}
                >
                  <TasksView
                    space={activeSpace}
                    tasks={tasks}
                    onChangeTasks={handleChangeTasks}
                  />
                </div>
              )}

              {isMounted('calendar') && (
                <div
                  data-potion-view="calendar"
                  className={`potion-view-pane${effView === 'calendar' ? '' : ' is-hidden'}`}
                >
                  <CalendarView
                    space={activeSpace}
                    events={calendarEvents}
                    tasks={tasks}
                    reminders={reminders}
                    onChangeEvents={handleChangeCalendarEvents}
                    onToggleTask={(taskId) => {
                      handleChangeTasks(
                        tasks.map((t) =>
                          t.id === taskId
                            ? {
                                ...t,
                                column: t.column === 'done' ? 'todo' : 'done',
                                progress: t.column === 'done' ? 0 : 100,
                              }
                            : t
                        )
                      );
                    }}
                    onOpenEventNote={handleOpenEventNote}
                    onNavigateView={navigateView}
                    onOpenDailyNote={(dateIso) => {
                      void handleCreateDailyNote(dateIso);
                    }}
                  />
                </div>
              )}

              {isMounted('focus') && (
                <div
                  data-potion-view="focus"
                  className={`potion-view-pane${effView === 'focus' ? '' : ' is-hidden'}`}
                >
                  <FocusView timer={focusTimer} />
                </div>
              )}

              {isMounted('tracker') && (
                <div
                  data-potion-view="tracker"
                  className={`potion-view-pane${effView === 'tracker' ? '' : ' is-hidden'}`}
                >
                  <TrackerView
                    space={activeSpace}
                    items={trackerItems}
                    apiKeys={config.apiKeys}
                    defaultView={config.trackerDefaultView || 'shelf'}
                    onChangeItems={handleChangeTrackerItems}
                    onSearchMedia={(params) => api.searchMedia(params)}
                    onOpenApiSettings={() => setShowSettings(true)}
                  />
                </div>
              )}

              {effView === 'connections' && (
                <div data-potion-view="connections" className="potion-view-pane">
                  <ConnectionsView
                    space={activeSpace}
                    theme={config.theme}
                    tree={spaceTree}
                    openTabs={tabs}
                    events={calendarEvents}
                    readNote={(p) => api.readNote(p)}
                    onOpenNote={(p, inSplit) => {
                      if (inSplit) void openNoteInSplit(p);
                      else void openNote(p);
                    }}
                    onNavigateView={navigateView}
                  />
                </div>
              )}

              {isMounted('curation') && (
                <div
                  data-potion-view="curation"
                  className={`potion-view-pane${effView === 'curation' ? '' : ' is-hidden'}`}
                >
                  <CurationView
                    space={activeSpace}
                    curation={curation}
                    trackerItems={trackerItems}
                    tasks={tasks}
                    reminders={reminders}
                    events={calendarEvents}
                    availableNotes={spaceFileList}
                    onChangeCuration={handleChangeCuration}
                    onOpenNote={(p) => void openNote(p)}
                    onToggleTask={(taskId) => {
                      handleChangeTasks(
                        tasks.map((t) =>
                          t.id === taskId
                            ? {
                                ...t,
                                column: t.column === 'done' ? 'todo' : 'done',
                                progress: t.column === 'done' ? 0 : 100,
                              }
                            : t
                        )
                      );
                    }}
                    onToggleReminder={(remId) => {
                      handleChangeReminders(
                        reminders.map((r) => (r.id === remId ? { ...r, done: !r.done } : r))
                      );
                    }}
                    onFetchMetadata={(url) => api.fetchMetadata(url)}
                    onNavigateView={navigateView}
                    onOpenDailyNote={(dateIso) => {
                      void handleCreateDailyNote(dateIso);
                    }}
                  />
                </div>
              )}

              {isMounted('reminders') && (
                <div
                  data-potion-view="reminders"
                  className={`potion-view-pane${effView === 'reminders' ? '' : ' is-hidden'}`}
                >
                  <RemindersView
                    space={activeSpace}
                    reminders={reminders}
                    onChangeReminders={handleChangeReminders}
                  />
                </div>
              )}

              {effView === 'archived' && (
                <div data-potion-view="archived" className="potion-view-pane">
                  <LibraryView
                    mode="archived"
                    items={archivedItems}
                    onRestore={handleRestoreArchived}
                    onDeletePermanently={handleDeletePermanently}
                  />
                </div>
              )}

              {effView === 'deleted' && (
                <div data-potion-view="deleted" className="potion-view-pane">
                  <LibraryView
                    mode="deleted"
                    items={trashItems}
                    onRestore={handleRestoreTrash}
                    onDeletePermanently={handleDeletePermanently}
                    onEmptyTrash={handleEmptyTrash}
                  />
                </div>
              )}

              {activeTab && isMounted('editor') && (
                <div
                  data-potion-view="editor"
                  className={`potion-view-pane${effView === 'editor' ? '' : ' is-hidden'}`}
                >
                  <div className="potion-split-container" ref={splitContainerRef}>
            {/* Primary Left Pane */}
            <div
              className="potion-split-pane"
              style={{ width: splitOpen ? `${splitRatio}%` : '100%', flex: splitOpen ? 'none' : 1 }}
            >
              {activeTab.kind === 'whiteboard' ? (
                <Suspense fallback={null}>
                  <WhiteboardCanvas
                    tab={activeTab}
                    theme={config.theme}
                    isStarred={config.bookmarks.includes(activeTab.path)}
                    onChangeMode={(m) => handleChangeModeFor(activeTab.path, m)}
                    onChangeScene={(sc) =>
                      handleChangeWhiteboardFor(activeTab.path, sc, activeTab.tags)
                    }
                    onRenameBoard={async (newTitle) => {
                      await handleRenameEntry(activeTab.path, newTitle);
                    }}
                    onTogglePin={() => {
                      setTabs((prev) =>
                        prev.map((t) =>
                          t.path === activeTab.path ? { ...t, pinned: !t.pinned } : t
                        )
                      );
                    }}
                    onToggleStar={() => handleToggleBookmark(activeTab.path)}
                  />
                </Suspense>
              ) : activeTab.kind === 'database' ? (
                <Suspense fallback={null}>
                  <DatabaseCanvas
                    tab={activeTab}
                    isStarred={config.bookmarks.includes(activeTab.path)}
                    onChangeMode={(m) => handleChangeModeFor(activeTab.path, m)}
                    onChangeDatabase={(db) =>
                      handleChangeDatabaseFor(activeTab.path, db, activeTab.tags)
                    }
                    onRenameDatabase={async (newTitle) => {
                      await handleRenameEntry(activeTab.path, newTitle);
                    }}
                    onTogglePin={() => {
                      setTabs((prev) =>
                        prev.map((t) =>
                          t.path === activeTab.path ? { ...t, pinned: !t.pinned } : t
                        )
                      );
                    }}
                    onToggleStar={() => handleToggleBookmark(activeTab.path)}
                  />
                </Suspense>
              ) : activeTab.kind === 'moodboard' ? (
                <Suspense fallback={null}>
                  <MoodboardCanvas
                    tab={activeTab}
                    isStarred={config.bookmarks.includes(activeTab.path)}
                    onChangeMode={(m) => handleChangeModeFor(activeTab.path, m)}
                    onChangeMoodboard={(mb) =>
                      handleChangeMoodboardFor(activeTab.path, mb, activeTab.tags)
                    }
                    onFetchMetadata={(url) => api.fetchMetadata(url)}
                    onRenameMoodboard={async (newTitle) => {
                      await handleRenameEntry(activeTab.path, newTitle);
                    }}
                    onTogglePin={() => {
                      setTabs((prev) =>
                        prev.map((t) =>
                          t.path === activeTab.path ? { ...t, pinned: !t.pinned } : t
                        )
                      );
                    }}
                    onToggleStar={() => handleToggleBookmark(activeTab.path)}
                  />
                </Suspense>
              ) : activeTab.kind === 'reader' ? (
                <Suspense fallback={null}>
                  <ReaderCanvas
                    tab={activeTab}
                    isStarred={config.bookmarks.includes(activeTab.path)}
                    onChangeReader={(rd) =>
                      handleChangeReaderFor(activeTab.path, rd, activeTab.tags)
                    }
                    onFetchArticle={(url) => api.fetchArticle(url)}
                    onExtractToNote={handleExtractHighlightsToNote}
                    onRenameReader={async (newTitle) => {
                      await handleRenameEntry(activeTab.path, newTitle);
                    }}
                    onTogglePin={() => {
                      setTabs((prev) =>
                        prev.map((t) =>
                          t.path === activeTab.path ? { ...t, pinned: !t.pinned } : t
                        )
                      );
                    }}
                    onToggleStar={() => handleToggleBookmark(activeTab.path)}
                  />
                </Suspense>
              ) : activeTab.kind === 'kanban' ? (
                <Suspense fallback={null}>
                  <KanbanCanvas
                    tab={activeTab}
                    isStarred={config.bookmarks.includes(activeTab.path)}
                    onChangeKanban={(kb) =>
                      handleChangeKanbanFor(activeTab.path, kb, activeTab.tags)
                    }
                    onRenameKanban={async (newTitle) => {
                      await handleRenameEntry(activeTab.path, newTitle);
                    }}
                    onTogglePin={() => {
                      setTabs((prev) =>
                        prev.map((t) =>
                          t.path === activeTab.path ? { ...t, pinned: !t.pinned } : t
                        )
                      );
                    }}
                    onToggleStar={() => handleToggleBookmark(activeTab.path)}
                  />
                </Suspense>
              ) : (
                <NoteCanvas
                  tab={activeTab}
                  theme={config.theme}
                  enabledBlocks={
                    config.enabledBlocks?.length ? config.enabledBlocks : ESSENTIAL_BLOCKS
                  }
                  isStarred={config.bookmarks.includes(activeTab.path)}
                  canvasRef={canvasRef}
                  backlinks={backlinks}
                  availableNotes={spaceFileList}
                  linkEndpoint={linkEndpoint}
                  onAiRequest={handleEditorAiRequest}
                  onChangeMode={(m) => handleChangeModeFor(activeTab.path, m)}
                  onChangeData={(d) => handleChangeNoteDataFor(activeTab.path, d, activeTab.tags)}
                  onChangeTags={(tgs) => handleChangeNoteTagsFor(activeTab.path, activeTab.data, tgs)}
                  onRenameNote={async (newTitle) => {
                    await handleRenameEntry(activeTab.path, newTitle);
                  }}
                  onTogglePin={() => {
                    setTabs((prev) =>
                      prev.map((t) =>
                        t.path === activeTab.path ? { ...t, pinned: !t.pinned } : t
                      )
                    );
                  }}
                  onToggleStar={() => handleToggleBookmark(activeTab.path)}
                  onCreateNote={() => void handleCreateNote(null)}
                  onOpenBacklink={(p, inSplit) => {
                    if (inSplit) void openNoteInSplit(p);
                    else void openNote(p);
                  }}
                  onOpenOrCreateWikiLink={(title, inSplit) => {
                    void handleCreateNote(null, title, { openInRightSplit: Boolean(inSplit) });
                  }}
                  onInsertWikiLink={(targetTitle) => {
                    const nextData: EditorJSData = {
                      ...activeTab.data,
                      blocks: [
                        ...(activeTab.data.blocks || []),
                        { type: 'paragraph', data: { text: `[[${targetTitle}]]` } },
                      ],
                    };
                    setTabs((prev) =>
                      prev.map((t) =>
                        t.path === activeTab.path
                          ? { ...t, data: nextData, dirty: true, dictationRev: (t.dictationRev || 0) + 1 }
                          : t
                      )
                    );
                    scheduleWrite(activeTab.path, () => encodeNoteContent(nextData, activeTab.tags));
                  }}
                />
              )}
            </div>

            {/* Right Split Pane */}
            {splitOpen && (
              <>
                <div
                  className={`potion-split-resizer${splitResizing ? ' is-dragging' : ''}`}
                  onMouseDown={startSplitResize}
                />
                <div className="potion-split-pane" style={{ flex: 1 }}>
                  <div className="potion-split-bar">
                    <select
                      className="potion-split-select"
                      value={splitTab?.path || ''}
                      aria-label="Choose document for right split pane"
                      onChange={(e) => {
                        if (e.target.value) void openNoteInSplit(e.target.value);
                      }}
                    >
                      <option value="">Choose doc, board, or table…</option>
                      {spaceFileList.map((f) => (
                        <option key={f.path} value={f.path}>
                          {f.name}
                        </option>
                      ))}
                    </select>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      {splitTab && (
                        <button
                          type="button"
                          className="potion-icon-btn"
                          style={{ width: 24, height: 24 }}
                          title="Swap Left and Right Panes"
                          onClick={handleSwapSplit}
                        >
                          <SwapIcon size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="potion-icon-btn"
                        style={{ width: 24, height: 24 }}
                        title="Close Split Pane"
                        onClick={() => setSplitOpen(false)}
                      >
                        <CloseIcon size={12} />
                      </button>
                    </div>
                  </div>

                  {!splitTab ? (
                    <div className="potion-split-picker">
                      <div style={{ fontSize: 15, fontWeight: 650 }}>Open Side-by-Side</div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)', maxWidth: 280 }}>
                        Pick a document below, or create a new Note, Whiteboard, or Database right
                        in this split pane.
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                        <button
                          type="button"
                          className="potion-btn-secondary"
                          style={{ height: 32, fontSize: 12 }}
                          onClick={() =>
                            void handleCreateNote(null, 'Untitled', { openInRightSplit: true })
                          }
                        >
                          <PlusIcon size={12} /> Note
                        </button>
                        <button
                          type="button"
                          className="potion-btn-secondary"
                          style={{ height: 32, fontSize: 12 }}
                          onClick={() => void handleCreateWhiteboard(null, true)}
                        >
                          <WhiteboardIcon size={13} /> Whiteboard
                        </button>
                        <button
                          type="button"
                          className="potion-btn-secondary"
                          style={{ height: 32, fontSize: 12 }}
                          onClick={() => void handleCreateDatabase(null, true)}
                        >
                          <TableIcon size={13} /> Database
                        </button>
                      </div>

                      {spaceFileList.length > 0 && (
                        <div className="potion-split-picker-list">
                          {spaceFileList.map((f) => (
                            <button
                              key={f.path}
                              type="button"
                              className="potion-search-item"
                              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                              onClick={() => void openNoteInSplit(f.path)}
                            >
                              <FileTextIcon size={13} />
                              <span className="potion-search-item-title">{f.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : splitTab.kind === 'whiteboard' ? (
                    <Suspense
                      fallback={
                        <main className="potion-workspace">
                          <div className="potion-empty-state">
                            <p>Loading whiteboard…</p>
                          </div>
                        </main>
                      }
                    >
                      <WhiteboardCanvas
                        tab={splitTab}
                        theme={config.theme}
                        isStarred={config.bookmarks.includes(splitTab.path)}
                        onChangeMode={(m) => handleChangeModeFor(splitTab.path, m)}
                        onChangeScene={(sc) =>
                          handleChangeWhiteboardFor(splitTab.path, sc, splitTab.tags)
                        }
                        onRenameBoard={async (newTitle) => {
                          await handleRenameEntry(splitTab.path, newTitle);
                        }}
                        onTogglePin={() => {
                          setTabs((prev) =>
                            prev.map((t) =>
                              t.path === splitTab.path ? { ...t, pinned: !t.pinned } : t
                            )
                          );
                        }}
                        onToggleStar={() => handleToggleBookmark(splitTab.path)}
                      />
                    </Suspense>
                  ) : splitTab.kind === 'database' ? (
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
                        tab={splitTab}
                        isStarred={config.bookmarks.includes(splitTab.path)}
                        onChangeMode={(m) => handleChangeModeFor(splitTab.path, m)}
                        onChangeDatabase={(db) =>
                          handleChangeDatabaseFor(splitTab.path, db, splitTab.tags)
                        }
                        onRenameDatabase={async (newTitle) => {
                          await handleRenameEntry(splitTab.path, newTitle);
                        }}
                        onTogglePin={() => {
                          setTabs((prev) =>
                            prev.map((t) =>
                              t.path === splitTab.path ? { ...t, pinned: !t.pinned } : t
                            )
                          );
                        }}
                        onToggleStar={() => handleToggleBookmark(splitTab.path)}
                      />
                    </Suspense>
                  ) : splitTab.kind === 'moodboard' ? (
                    <Suspense
                      fallback={
                        <main className="potion-workspace">
                          <div className="potion-empty-state">
                            <p>Loading moodboard…</p>
                          </div>
                        </main>
                      }
                    >
                      <MoodboardCanvas
                        tab={splitTab}
                        isStarred={config.bookmarks.includes(splitTab.path)}
                        onChangeMode={(m) => handleChangeModeFor(splitTab.path, m)}
                        onChangeMoodboard={(mb) =>
                          handleChangeMoodboardFor(splitTab.path, mb, splitTab.tags)
                        }
                        onFetchMetadata={(url) => api.fetchMetadata(url)}
                        onRenameMoodboard={async (newTitle) => {
                          await handleRenameEntry(splitTab.path, newTitle);
                        }}
                        onTogglePin={() => {
                          setTabs((prev) =>
                            prev.map((t) =>
                              t.path === splitTab.path ? { ...t, pinned: !t.pinned } : t
                            )
                          );
                        }}
                        onToggleStar={() => handleToggleBookmark(splitTab.path)}
                      />
                    </Suspense>
                  ) : splitTab.kind === 'reader' ? (
                    <Suspense
                      fallback={
                        <main className="potion-workspace">
                          <div className="potion-empty-state">
                            <p>Loading reader…</p>
                          </div>
                        </main>
                      }
                    >
                      <ReaderCanvas
                        tab={splitTab}
                        isStarred={config.bookmarks.includes(splitTab.path)}
                        onChangeReader={(rd) =>
                          handleChangeReaderFor(splitTab.path, rd, splitTab.tags)
                        }
                        onFetchArticle={(url) => api.fetchArticle(url)}
                        onExtractToNote={handleExtractHighlightsToNote}
                        onRenameReader={async (newTitle) => {
                          await handleRenameEntry(splitTab.path, newTitle);
                        }}
                        onTogglePin={() => {
                          setTabs((prev) =>
                            prev.map((t) =>
                              t.path === splitTab.path ? { ...t, pinned: !t.pinned } : t
                            )
                          );
                        }}
                        onToggleStar={() => handleToggleBookmark(splitTab.path)}
                      />
                    </Suspense>
                  ) : splitTab.kind === 'kanban' ? (
                    <Suspense
                      fallback={
                        <main className="potion-workspace">
                          <div className="potion-empty-state">
                            <p>Loading Kanban board…</p>
                          </div>
                        </main>
                      }
                    >
                      <KanbanCanvas
                        tab={splitTab}
                        isStarred={config.bookmarks.includes(splitTab.path)}
                        onChangeKanban={(kb) =>
                          handleChangeKanbanFor(splitTab.path, kb, splitTab.tags)
                        }
                        onRenameKanban={async (newTitle) => {
                          await handleRenameEntry(splitTab.path, newTitle);
                        }}
                        onTogglePin={() => {
                          setTabs((prev) =>
                            prev.map((t) =>
                              t.path === splitTab.path ? { ...t, pinned: !t.pinned } : t
                            )
                          );
                        }}
                        onToggleStar={() => handleToggleBookmark(splitTab.path)}
                      />
                    </Suspense>
                  ) : (
                    <NoteCanvas
                      tab={splitTab}
                      theme={config.theme}
                      enabledBlocks={
                        config.enabledBlocks?.length ? config.enabledBlocks : ESSENTIAL_BLOCKS
                      }
                      isStarred={config.bookmarks.includes(splitTab.path)}
                      canvasRef={canvasRef}
                      linkEndpoint={linkEndpoint}
                      onAiRequest={handleEditorAiRequest}
                      onChangeMode={(m) => handleChangeModeFor(splitTab.path, m)}
                      onChangeData={(d) => handleChangeNoteDataFor(splitTab.path, d, splitTab.tags)}
                      onChangeTags={(tgs) =>
                        handleChangeNoteTagsFor(splitTab.path, splitTab.data, tgs)
                      }
                      onRenameNote={async (newTitle) => {
                        await handleRenameEntry(splitTab.path, newTitle);
                      }}
                      onTogglePin={() => {
                        setTabs((prev) =>
                          prev.map((t) =>
                            t.path === splitTab.path ? { ...t, pinned: !t.pinned } : t
                          )
                        );
                      }}
                      onToggleStar={() => handleToggleBookmark(splitTab.path)}
                      onCreateNote={() =>
                        void handleCreateNote(null, 'Untitled', { openInRightSplit: true })
                      }
                    />
                  )}
                </div>
              </>
            )}
                  </div>
                </div>
              )}
            </>
          );
        })()}

        {rightOpen && (
          <RightInspector
            tab={activeTab}
            outline={outline}
            backlinks={backlinks}
            stats={stats}
            onJumpToHeading={handleJumpToHeading}
            onOpenBacklink={(p, inSplit) => {
              if (inSplit) void openNoteInSplit(p);
              else void openNote(p);
            }}
            onOpenOrCreateWikiLink={(title, inSplit) => {
              void handleCreateNote(null, title, { openInRightSplit: Boolean(inSplit) });
            }}
          />
        )}
        </Suspense>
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

      <Suspense fallback={null}>
      {showOnboarding && (
        <ProductTour
          onEnsureDashboard={() => navigateView('curation')}
          onFinish={() => {
            setShowOnboarding(false);
            void updateConfig({ onboarded: true });
          }}
        />
      )}

      {isDockLayout && (
        <FloatingDock
          spaces={spaces}
          activeSpace={activeSpace}
          activeView={activeView}
          tree={spaceTree}
          bookmarks={config.bookmarks}
          taskCount={tasks.filter((t) => t.spaceId === activeSpace.id && t.column !== 'done').length}
          reminderCount={reminders.filter((r) => r.spaceId === activeSpace.id && !r.done).length}
          trackerCount={trackerItems.filter((i) => i.spaceId === activeSpace.id).length}
          archivedCount={archivedItems.length}
          deletedCount={trashItems.length}
          focusTimer={focusTimer}
          onSelectView={navigateView}
          onSelectSpace={handleSelectSpace}
          onOpenNote={(p) => void openNote(p)}
          onNewNote={() => void handleCreateNote(null)}
          onNewDailyNote={() => void handleCreateDailyNote()}
          onNewWhiteboard={() => void handleCreateWhiteboard(null)}
          onNewDatabase={() => void handleCreateDatabase(null)}
          onNewMoodboard={() => void handleCreateMoodboard(null)}
          onNewReader={() => void handleCreateReader(null)}
          onNewKanban={() => void handleCreateKanban(null)}
          onNewFolder={() => void handleCreateFolder(null)}
          onOpenPalette={() => setShowPalette(true)}
          onOpenSettings={() => setShowSettings(true)}
          onSwitchToClassic={() => {
            void updateConfig({ layoutMode: 'classic' });
            setLeftOpen(true);
          }}
        />
      )}

      <AiChatDrawer
        open={showAiChat}
        aiConfig={config.aiAssistant}
        activeCanvasTitle={
          activeView === 'editor' && activeTab && activeTab.kind !== 'whiteboard'
            ? activeTab.kind === 'reader' && activeTab.readerData?.sourceType === 'pdf'
              ? activeTab.readerData.pdfName || activeTab.name
              : activeTab.name
            : undefined
        }
        activeCanvasKind={
          activeView === 'editor' && activeTab
            ? activeTab.kind === 'reader'
              ? activeTab.readerData?.sourceType === 'pdf'
                ? 'pdf'
                : 'reader'
              : activeTab.kind === 'note' ||
                activeTab.kind === 'database' ||
                activeTab.kind === 'kanban' ||
                activeTab.kind === 'moodboard'
              ? activeTab.kind
              : undefined
            : undefined
        }
        vaultFiles={flattenSpaceFiles(spaceTree)}
        onSendChat={async (msgs, opts) => {
          const ai = config.aiAssistant || {
            provider: 'openai' as const,
            model: 'gpt-4o-mini',
            keys: {},
          };
          const apiKey = ai.keys?.[ai.provider] || '';
          const lastUserQuery = [...msgs].reverse().find((m) => m.role === 'user')?.content || '';
          const todayIso = new Date().toISOString().slice(0, 10);

          let contextText = '';
          let sources: AiSourceRef[] = [];

          try {
            if (opts.scope === 'canvas' && activeView === 'editor' && activeTab) {
              const activeRes = await extractActiveCanvasContext(activeTab, lastUserQuery);
              contextText = activeRes.text;
              sources = [...activeRes.sources];
              if (opts.pinnedPaths.length > 0) {
                const pinnedRes = await retrieveVaultContext({
                  api,
                  tree: spaceTree,
                  query: lastUserQuery,
                  pinnedPaths: opts.pinnedPaths,
                  spaceId: activeSpace.id,
                  maxChars: 5000,
                });
                if (pinnedRes.contextText) {
                  contextText = [contextText, pinnedRes.contextText].filter(Boolean).join('\n\n');
                  for (const s of pinnedRes.sources) {
                    if (!sources.some((x) => x.path === s.path && x.page === s.page)) {
                      sources.push(s);
                    }
                  }
                }
              }
            } else if (opts.scope === 'vault') {
              const vaultRes = await retrieveVaultContext({
                api,
                tree: spaceTree,
                query: lastUserQuery,
                pinnedPaths: opts.pinnedPaths,
                tasks,
                reminders,
                events: calendarEvents,
                spaceId: activeSpace.id,
              });
              contextText = vaultRes.contextText;
              sources = vaultRes.sources;
            } else if (opts.pinnedPaths.length > 0) {
              const pinnedRes = await retrieveVaultContext({
                api,
                tree: spaceTree,
                query: lastUserQuery,
                pinnedPaths: opts.pinnedPaths,
                spaceId: activeSpace.id,
                maxChars: 6500,
              });
              contextText = pinnedRes.contextText;
              sources = pinnedRes.sources;
            }
          } catch {
            // Continue gracefully even if context extraction fails
          }

          const activeTools = getActiveAiTools(config.aiAssistant);
          const systemPrompt = [
            ai.systemPrompt?.trim() ||
              'You are Potion AI, a concise, helpful writing and workspace assistant inside Potion.',
            activeTools.length > 0
              ? `\nToday's date is ${todayIso}. You have tools to create tasks, reminders, calendar events, notes, visual canvases (Kanban/Database/Moodboard), modify existing canvases, manage dashboard folders/lists/songs, log moods & habits, and update the watchlist. Only call tools when the user clearly asks to create, add, remove, log, or modify something.`
              : `\nToday's date is ${todayIso}.`,
            contextText
              ? `\n\nWorkspace Context:\n---\n${contextText}\n---`
              : '',
          ].join('');

          const executeToolCall = async (
            call: AiToolCall
          ): Promise<{ resultText: string; record?: AiActionRecord; needsConfirm?: boolean }> => {
            const args = call.arguments || {};
            if (call.name === 'create_task') {
              const title = String(args.title || '').trim();
              if (!title) return { resultText: 'Error: missing task title.' };
              const id = `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
              const colRaw = String(args.column || 'todo');
              const column = (['todo', 'in-progress', 'in-review', 'done'].includes(colRaw)
                ? colRaw
                : 'todo') as PotionTask['column'];
              const newTask: PotionTask = {
                id,
                spaceId: activeSpace.id,
                column,
                title,
                note: typeof args.note === 'string' ? args.note : undefined,
                dueDate: typeof args.dueDate === 'string' ? args.dueDate : undefined,
                dueTime: typeof args.dueTime === 'string' ? args.dueTime : undefined,
                category: typeof args.category === 'string' ? args.category : undefined,
                tags: [],
                tint: 'blue',
                progress: column === 'done' ? 100 : 0,
                subtasks: [],
                createdAt: Date.now(),
              };
              updateTasks((prev) => [newTask, ...prev]);
              return {
                resultText: JSON.stringify({ ok: true, id, title, dueDate: newTask.dueDate }),
                record: {
                  id: `act_${id}`,
                  tool: 'create_task',
                  label: `Task: ${title}`,
                  detail: [newTask.dueDate, newTask.dueTime].filter(Boolean).join(' ') || undefined,
                  entityType: 'task',
                  entityId: id,
                },
              };
            }

            if (call.name === 'create_reminder') {
              const title = String(args.title || '').trim();
              if (!title) return { resultText: 'Error: missing reminder title.' };
              const id = `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
              const colorRaw = String(args.color || 'blue');
              const color = (['rose', 'amber', 'blue', 'emerald', 'violet'].includes(colorRaw)
                ? colorRaw
                : 'blue') as PotionReminder['color'];
              const dueDate = typeof args.dueDate === 'string' && args.dueDate ? args.dueDate : todayIso;
              const dueTime = typeof args.dueTime === 'string' ? args.dueTime : '';
              const newRem: PotionReminder = {
                id,
                spaceId: activeSpace.id,
                title,
                dueDate,
                dueTime,
                color,
                done: false,
                createdAt: Date.now(),
              };
              updateReminders((prev) => [newRem, ...prev]);
              return {
                resultText: JSON.stringify({ ok: true, id, title, dueDate, dueTime }),
                record: {
                  id: `act_${id}`,
                  tool: 'create_reminder',
                  label: `Reminder: ${title}`,
                  detail: [dueDate, dueTime].filter(Boolean).join(' ') || undefined,
                  entityType: 'reminder',
                  entityId: id,
                },
              };
            }

            if (call.name === 'create_calendar_event') {
              const title = String(args.title || '').trim();
              if (!title) return { resultText: 'Error: missing event title.' };
              const id = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
              const date = typeof args.date === 'string' && args.date ? args.date : todayIso;
              const rawStart = Number(args.startHour);
              const startHour = Number.isFinite(rawStart) ? Math.min(22, Math.max(7, rawStart)) : 10;
              const rawDur = Number(args.durationHours);
              const durationHours = Number.isFinite(rawDur) ? Math.min(4, Math.max(0.5, rawDur)) : 1;
              const catRaw = String(args.category || 'meetings');
              const category = ['work', 'focus', 'personal', 'meetings'].includes(catRaw)
                ? catRaw
                : 'meetings';
              const colorMap: Record<string, CalendarEvent['color']> = {
                work: 'orange',
                focus: 'emerald',
                personal: 'blue',
                meetings: 'violet',
              };
              const newEvt: CalendarEvent = {
                id,
                spaceId: activeSpace.id,
                title,
                date,
                startHour,
                durationHours,
                color: colorMap[category] || 'violet',
                category,
                location: typeof args.location === 'string' ? args.location : undefined,
                notes: typeof args.notes === 'string' ? args.notes : undefined,
              };
              updateCalendarEvents((prev) => [...prev, newEvt]);
              const hh = Math.floor(startHour);
              const mm = Math.round((startHour - hh) * 60);
              const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
              return {
                resultText: JSON.stringify({ ok: true, id, title, date, time: timeStr }),
                record: {
                  id: `act_${id}`,
                  tool: 'create_calendar_event',
                  label: `Event: ${title}`,
                  detail: `${date} ${timeStr}`,
                  entityType: 'event',
                  entityId: id,
                },
              };
            }

            if (call.name === 'create_note') {
              const title = String(args.title || 'AI Note').trim();
              const body = String(args.content || '').trim();
              const tags = Array.isArray(args.tags)
                ? args.tags.map((t) => String(t).trim()).filter(Boolean)
                : [];
              const paragraphs = body
                .split(/\n{2,}/)
                .map((p) => p.trim())
                .filter(Boolean);
              const createdPath = await handleCreateNote(null, title, {
                tags,
                data: {
                  blocks: paragraphs.map((p) => ({ type: 'paragraph', data: { text: p } })),
                },
              });
              if (createdPath) {
                sources.push({ title, path: createdPath, kind: 'note' });
              }
              return {
                resultText: JSON.stringify({ ok: true, title, path: createdPath || '' }),
                record: createdPath
                  ? {
                      id: `act_note_${Date.now()}`,
                      tool: 'create_note',
                      label: `Note: ${title}`,
                      entityType: 'note',
                      entityId: createdPath,
                    }
                  : undefined,
              };
            }

            if (call.name === 'create_canvas') {
              const kind = String(args.kind || 'kanban');
              const title = String(args.title || 'AI Canvas').trim();
              if (!config.vaultPath) return { resultText: 'Error: no vault selected.' };

              if (kind === 'kanban') {
                const colNames =
                  Array.isArray(args.columns) && args.columns.length > 0
                    ? args.columns.map((c) => String(c).trim()).filter(Boolean)
                    : ['Backlog', 'In Progress', 'Review', 'Done'];
                const palette = ['#64748b', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899'];
                const columns = colNames.map((c, idx) => ({
                  id: `col-${idx + 1}`,
                  title: c,
                  color: palette[idx % palette.length],
                }));
                const rawCards = Array.isArray(args.cards) ? (args.cards as Record<string, unknown>[]) : [];
                const cards = rawCards.map((c, idx) => {
                  const targetColName = String(c.column || '').toLowerCase();
                  const matchedCol =
                    columns.find((col) => col.title.toLowerCase() === targetColName) ||
                    columns.find((col) => col.title.toLowerCase().includes(targetColName) && targetColName) ||
                    columns[0];
                  const prio = String(c.priority || 'medium');
                  return {
                    id: `kcard-${Date.now()}-${idx}`,
                    columnId: matchedCol.id,
                    title: String(c.title || 'Card').trim(),
                    description: typeof c.description === 'string' ? c.description : undefined,
                    priority: (['low', 'medium', 'high'].includes(prio) ? prio : 'medium') as
                      | 'low'
                      | 'medium'
                      | 'high',
                    createdAt: Date.now() + idx,
                  };
                });
                const kbData: KanbanSceneData = { columns, cards };
                const created = await api.createNote({
                  folderPath: activeSpaceRootPath,
                  title,
                  initialContent: encodeKanbanContent(kbData, ['Kanban']),
                });
                await refreshTree();
                await openNote(created.path);
                sources.push({ title: created.name, path: created.path, kind: 'kanban' });
                return {
                  resultText: JSON.stringify({ ok: true, kind: 'kanban', title: created.name, cards: cards.length }),
                  record: {
                    id: `act_kb_${Date.now()}`,
                    tool: 'create_canvas',
                    label: `Kanban: ${created.name}`,
                    detail: `${cards.length} cards`,
                    entityType: 'note',
                    entityId: created.path,
                  },
                };
              }

              if (kind === 'database') {
                const colNames =
                  Array.isArray(args.columns) && args.columns.length > 0
                    ? args.columns.map((c) => String(c).trim()).filter(Boolean)
                    : ['Name', 'Details', 'Status'];
                const columns = colNames.map((c, idx) => ({
                  id: `col_${idx + 1}`,
                  name: c,
                  type: 'text' as const,
                }));
                const rawRows = Array.isArray(args.rows) ? (args.rows as unknown[][]) : [];
                const rows = rawRows.map((r, rIdx) => {
                  const cells: Record<string, string | boolean> = {};
                  columns.forEach((col, cIdx) => {
                    cells[col.id] = Array.isArray(r) ? String(r[cIdx] ?? '') : '';
                  });
                  return { id: `row_${Date.now()}_${rIdx}`, cells };
                });
                const dbData: DatabaseSceneData = { columns, rows, viewMode: 'table' };
                const created = await api.createNote({
                  folderPath: activeSpaceRootPath,
                  title,
                  initialContent: encodeDatabaseContent(dbData, ['Database']),
                });
                await refreshTree();
                await openNote(created.path);
                sources.push({ title: created.name, path: created.path, kind: 'database' });
                return {
                  resultText: JSON.stringify({ ok: true, kind: 'database', title: created.name, rows: rows.length }),
                  record: {
                    id: `act_db_${Date.now()}`,
                    tool: 'create_canvas',
                    label: `Database: ${created.name}`,
                    detail: `${rows.length} rows`,
                    entityType: 'note',
                    entityId: created.path,
                  },
                };
              }

              // Moodboard
              const rawCards = Array.isArray(args.cards) ? (args.cards as Record<string, unknown>[]) : [];
              const stickies = ['yellow', 'peach', 'mint', 'sky', 'lavender', 'rose'] as const;
              const mbCards = rawCards.map((c, idx) => {
                const url = typeof c.url === 'string' && c.url.startsWith('http') ? c.url : undefined;
                if (url) {
                  return {
                    id: `mb-${Date.now()}-${idx}`,
                    type: 'link' as const,
                    url,
                    title: String(c.title || url),
                    description: typeof c.description === 'string' ? c.description : '',
                    createdAt: Date.now() + idx,
                  };
                }
                return {
                  id: `mb-${Date.now()}-${idx}`,
                  type: 'sticky' as const,
                  title: String(c.title || '').trim(),
                  text: String(c.description || c.title || '').trim(),
                  color: stickies[idx % stickies.length],
                  createdAt: Date.now() + idx,
                };
              });
              const mbData: MoodboardSceneData = { cards: mbCards };
              const created = await api.createNote({
                folderPath: activeSpaceRootPath,
                title,
                initialContent: encodeMoodboardContent(mbData, ['Moodboard']),
              });
              await refreshTree();
              await openNote(created.path);
              sources.push({ title: created.name, path: created.path, kind: 'moodboard' });
              return {
                resultText: JSON.stringify({ ok: true, kind: 'moodboard', title: created.name, cards: mbCards.length }),
                record: {
                  id: `act_mb_${Date.now()}`,
                  tool: 'create_canvas',
                  label: `Moodboard: ${created.name}`,
                  detail: `${mbCards.length} items`,
                  entityType: 'note',
                  entityId: created.path,
                },
              };
            }

            if (call.name === 'modify_canvas') {
              const op = String(args.operation || 'add');
              const targetName = String(args.canvasName || '').trim().toLowerCase();
              const text = String(args.text || '').trim();

              let targetPath: string | null = null;
              let targetTitle = '';
              if (targetName) {
                const openMatch = tabs.find((t) => t.name.toLowerCase().includes(targetName));
                if (openMatch) {
                  targetPath = openMatch.path;
                  targetTitle = openMatch.name;
                } else {
                  const fileMatch = flattenSpaceFiles(spaceTree).find((f) =>
                    f.name.toLowerCase().includes(targetName)
                  );
                  if (fileMatch) {
                    targetPath = fileMatch.path;
                    targetTitle = fileMatch.name;
                  }
                }
              } else if (activeTab) {
                targetPath = activeTab.path;
                targetTitle = activeTab.name;
              }

              if (!targetPath) {
                return { resultText: 'Error: no matching canvas found. Open a canvas or specify canvasName.' };
              }

              const readRes = await api.readNote(targetPath);
              const prevRaw = readRes.content;
              const decoded = decodeNoteDocument(prevRaw);
              let nextRaw = prevRaw;
              let summaryDetail = text || op;

              if (decoded.kind === 'note') {
                const blocks = [...(decoded.data.blocks || [])];
                if (op === 'add' && text) {
                  blocks.push({ type: 'paragraph', data: { text } });
                } else if (op === 'remove' && text) {
                  const q = text.toLowerCase();
                  const filtered = blocks.filter((b) => {
                    const d = (b.data || {}) as Record<string, unknown>;
                    return !String(d.text || '').toLowerCase().includes(q);
                  });
                  blocks.splice(0, blocks.length, ...filtered);
                }
                const nextData = { ...decoded.data, blocks };
                nextRaw = encodeNoteContent(nextData, decoded.tags);
                setTabs((prev) =>
                  prev.map((t) =>
                    t.path === targetPath
                      ? { ...t, data: nextData, dictationRev: (t.dictationRev || 0) + 1 }
                      : t
                  )
                );
              } else if (decoded.kind === 'kanban' && decoded.kanbanData) {
                const kb: KanbanSceneData = {
                  columns: [...decoded.kanbanData.columns],
                  cards: [...decoded.kanbanData.cards],
                };
                const colQuery = String(args.column || '').toLowerCase();
                const matchedCol =
                  kb.columns.find((c) => c.title.toLowerCase() === colQuery) ||
                  kb.columns.find((c) => colQuery && c.title.toLowerCase().includes(colQuery)) ||
                  kb.columns[0];
                if (op === 'add' && text && matchedCol) {
                  const prio = String(args.priority || 'medium');
                  kb.cards.push({
                    id: `kcard-${Date.now()}`,
                    columnId: matchedCol.id,
                    title: text,
                    description: typeof args.description === 'string' ? args.description : undefined,
                    priority: (['low', 'medium', 'high'].includes(prio) ? prio : 'medium') as
                      | 'low'
                      | 'medium'
                      | 'high',
                    createdAt: Date.now(),
                  });
                  summaryDetail = `+ "${text}" → ${matchedCol.title}`;
                } else if (op === 'remove' && text) {
                  const q = text.toLowerCase();
                  kb.cards = kb.cards.filter((c) => !c.title.toLowerCase().includes(q));
                  summaryDetail = `Removed "${text}"`;
                } else if (op === 'move' && text && matchedCol) {
                  const q = text.toLowerCase();
                  kb.cards = kb.cards.map((c) =>
                    c.title.toLowerCase().includes(q) ? { ...c, columnId: matchedCol.id } : c
                  );
                  summaryDetail = `Moved "${text}" → ${matchedCol.title}`;
                }
                nextRaw = encodeKanbanContent(kb, decoded.tags);
                setTabs((prev) =>
                  prev.map((t) => (t.path === targetPath ? { ...t, kanbanData: kb } : t))
                );
              } else if (decoded.kind === 'database' && decoded.databaseData) {
                const db: DatabaseSceneData = {
                  ...decoded.databaseData,
                  rows: [...decoded.databaseData.rows],
                };
                if (op === 'add') {
                  const vals = Array.isArray(args.rowValues)
                    ? args.rowValues.map((v) => String(v ?? ''))
                    : [text, typeof args.description === 'string' ? args.description : ''];
                  const cells: Record<string, string | boolean> = {};
                  db.columns.forEach((col, idx) => {
                    cells[col.id] = vals[idx] ?? '';
                  });
                  db.rows.push({ id: `row_${Date.now()}`, cells });
                  summaryDetail = `+ row "${vals[0] || text}"`;
                } else if (op === 'remove' && text) {
                  const q = text.toLowerCase();
                  db.rows = db.rows.filter(
                    (row) => !Object.values(row.cells).some((v) => String(v).toLowerCase().includes(q))
                  );
                  summaryDetail = `Removed row "${text}"`;
                }
                nextRaw = encodeDatabaseContent(db, decoded.tags);
                setTabs((prev) =>
                  prev.map((t) => (t.path === targetPath ? { ...t, databaseData: db } : t))
                );
              } else if (decoded.kind === 'moodboard' && decoded.moodboardData) {
                const mb: MoodboardSceneData = { cards: [...decoded.moodboardData.cards] };
                if (op === 'add' && text) {
                  const desc = typeof args.description === 'string' ? args.description : '';
                  if (desc.startsWith('http') || text.startsWith('http')) {
                    const url = desc.startsWith('http') ? desc : text;
                    mb.cards.push({
                      id: `mb-${Date.now()}`,
                      type: 'link',
                      url,
                      title: text.startsWith('http') ? url : text,
                      createdAt: Date.now(),
                    });
                  } else {
                    mb.cards.push({
                      id: `mb-${Date.now()}`,
                      type: 'sticky',
                      title: text,
                      text: desc || text,
                      color: 'yellow',
                      createdAt: Date.now(),
                    });
                  }
                  summaryDetail = `+ "${text}"`;
                } else if (op === 'remove' && text) {
                  const q = text.toLowerCase();
                  mb.cards = mb.cards.filter(
                    (c) =>
                      !`${c.title || ''} ${c.text || ''} ${c.url || ''}`.toLowerCase().includes(q)
                  );
                  summaryDetail = `Removed "${text}"`;
                }
                nextRaw = encodeMoodboardContent(mb, decoded.tags);
                setTabs((prev) =>
                  prev.map((t) => (t.path === targetPath ? { ...t, moodboardData: mb } : t))
                );
              }

              await api.writeNote(targetPath, nextRaw);
              return {
                resultText: JSON.stringify({ ok: true, canvas: targetTitle, operation: op }),
                record: {
                  id: `act_mod_${Date.now()}`,
                  tool: 'modify_canvas',
                  label: `${targetTitle}`,
                  detail: summaryDetail,
                  entityType: 'canvas',
                  entityId: targetPath,
                  undoSnapshot: prevRaw,
                },
              };
            }

            if (call.name === 'manage_dashboard_folder') {
              const action = String(args.action || 'add_item');
              const folderRaw = String(args.folder || '').trim();
              const folderKey = folderRaw.toLowerCase().replace(/[^a-z0-9]/g, '');
              const title = String(args.title || '').trim();
              const url = typeof args.url === 'string' ? args.url.trim() : '';
              const extra = typeof args.extra === 'string' ? args.extra.trim() : '';
              const toneRaw = String(args.tone || 'sage');
              const tone = (['blush', 'sage', 'peach', 'butter', 'lavender', 'sky'].includes(toneRaw)
                ? toneRaw
                : 'sage') as PastelFolderTone;

              const prevSnapshot: CurationStore = JSON.parse(JSON.stringify(curation));

              if (action === 'create_folder') {
                if (!folderRaw) return { resultText: 'Error: missing folder name.' };
                const newFolder = {
                  id: `cf_${Date.now()}`,
                  spaceId: activeSpace.id,
                  label: folderRaw,
                  tone,
                  items: [],
                  createdAt: Date.now(),
                };
                updateCuration((prev) => ({
                  ...prev,
                  customFolders: [...(prev.customFolders || []), newFolder],
                }));
                return {
                  resultText: JSON.stringify({ ok: true, folder: folderRaw, tone }),
                  record: {
                    id: `act_cf_${Date.now()}`,
                    tool: 'manage_dashboard_folder',
                    label: `Folder: ${folderRaw}`,
                    detail: tone,
                    entityType: 'curation',
                    entityId: newFolder.id,
                    undoSnapshot: prevSnapshot,
                  },
                };
              }

              if (!title) return { resultText: 'Error: missing item title.' };
              const q = title.toLowerCase();

              if (folderKey.includes('wish')) {
                updateCuration((prev) => ({
                  ...prev,
                  wishlist:
                    action === 'remove_item'
                      ? prev.wishlist.filter((w) => !w.title.toLowerCase().includes(q))
                      : [
                          {
                            id: `wish_${Date.now()}`,
                            spaceId: activeSpace.id,
                            title,
                            url: url || undefined,
                            price: extra || undefined,
                            priority: 'want',
                            bought: false,
                            createdAt: Date.now(),
                          },
                          ...prev.wishlist,
                        ],
                }));
              } else if (folderKey.includes('bucket')) {
                updateCuration((prev) => ({
                  ...prev,
                  bucketList:
                    action === 'remove_item'
                      ? prev.bucketList.filter((b) => !b.title.toLowerCase().includes(q))
                      : [
                          {
                            id: `bkt_${Date.now()}`,
                            spaceId: activeSpace.id,
                            title,
                            category: 'Life',
                            targetYear: extra || undefined,
                            done: false,
                            createdAt: Date.now(),
                          },
                          ...prev.bucketList,
                        ],
                }));
              } else if (folderKey.includes('goal')) {
                updateCuration((prev) => ({
                  ...prev,
                  goals:
                    action === 'remove_item'
                      ? prev.goals.filter((g) => !g.title.toLowerCase().includes(q))
                      : [
                          {
                            id: `goal_${Date.now()}`,
                            spaceId: activeSpace.id,
                            title,
                            progress: Math.min(100, Math.max(0, Number(extra) || 0)),
                            createdAt: Date.now(),
                          },
                          ...prev.goals,
                        ],
                }));
              } else if (
                folderKey.includes('play') ||
                folderKey.includes('song') ||
                folderKey.includes('music')
              ) {
                updateCuration((prev) => ({
                  ...prev,
                  playlists:
                    action === 'remove_item'
                      ? prev.playlists.filter((p) => !p.title.toLowerCase().includes(q))
                      : [
                          {
                            id: `pl_${Date.now()}`,
                            spaceId: activeSpace.id,
                            title,
                            url: url || '',
                            vibe: extra || undefined,
                            createdAt: Date.now(),
                          },
                          ...prev.playlists,
                        ],
                }));
              } else if (folderKey.includes('quote')) {
                updateCuration((prev) => ({
                  ...prev,
                  quotes:
                    action === 'remove_item'
                      ? (prev.quotes || []).filter((x) => !x.text.toLowerCase().includes(q))
                      : [
                          {
                            id: `qt_${Date.now()}`,
                            spaceId: activeSpace.id,
                            text: title,
                            author: extra || undefined,
                            createdAt: Date.now(),
                          },
                          ...(prev.quotes || []),
                        ],
                }));
              } else if (folderKey.includes('place') || folderKey.includes('spot')) {
                updateCuration((prev) => ({
                  ...prev,
                  places:
                    action === 'remove_item'
                      ? (prev.places || []).filter((p) => !p.name.toLowerCase().includes(q))
                      : [
                          {
                            id: `plc_${Date.now()}`,
                            spaceId: activeSpace.id,
                            name: title,
                            city: extra || undefined,
                            visited: false,
                            createdAt: Date.now(),
                          },
                          ...(prev.places || []),
                        ],
                }));
              } else if (folderKey.includes('site') || folderKey.includes('web')) {
                const siteUrl = url || (title.startsWith('http') ? title : `https://${title}`);
                let faviconUrl: string | undefined;
                try {
                  const host = new URL(siteUrl).hostname;
                  faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
                } catch {
                  // ignore
                }
                updateCuration((prev) => ({
                  ...prev,
                  sites:
                    action === 'remove_item'
                      ? (prev.sites || []).filter(
                          (s) => !`${s.title} ${s.url}`.toLowerCase().includes(q)
                        )
                      : [
                          {
                            id: `site_${Date.now()}`,
                            spaceId: activeSpace.id,
                            title,
                            url: siteUrl,
                            faviconUrl,
                            createdAt: Date.now(),
                          },
                          ...(prev.sites || []),
                        ],
                }));
              } else {
                // Custom Dashboard folder (match existing or auto-create on add)
                updateCuration((prev) => {
                  const list = [...(prev.customFolders || [])];
                  const idx = list.findIndex(
                    (f) => f.spaceId === activeSpace.id && f.label.toLowerCase() === folderRaw.toLowerCase()
                  );
                  if (idx >= 0) {
                    const f = list[idx];
                    list[idx] = {
                      ...f,
                      items:
                        action === 'remove_item'
                          ? f.items.filter((it) => !it.text.toLowerCase().includes(q))
                          : [
                              {
                                id: `ci_${Date.now()}`,
                                text: title,
                                url: url || undefined,
                                createdAt: Date.now(),
                              },
                              ...f.items,
                            ],
                    };
                  } else if (action === 'add_item') {
                    list.push({
                      id: `cf_${Date.now()}`,
                      spaceId: activeSpace.id,
                      label: folderRaw || 'Curated',
                      tone,
                      items: [
                        {
                          id: `ci_${Date.now()}`,
                          text: title,
                          url: url || undefined,
                          createdAt: Date.now(),
                        },
                      ],
                      createdAt: Date.now(),
                    });
                  }
                  return { ...prev, customFolders: list };
                });
              }

              return {
                resultText: JSON.stringify({ ok: true, action, folder: folderRaw, title }),
                record: {
                  id: `act_cur_${Date.now()}`,
                  tool: 'manage_dashboard_folder',
                  label: `${action === 'remove_item' ? 'Removed' : 'Added'}: ${title}`,
                  detail: folderRaw,
                  entityType: 'curation',
                  entityId: `cur_${Date.now()}`,
                  undoSnapshot: prevSnapshot,
                },
              };
            }

            if (call.name === 'track_mood_and_habit') {
              const action = String(args.action || 'log_mood');
              const dateIso = typeof args.date === 'string' && args.date ? args.date : todayIso;
              const prevSnapshot: CurationStore = JSON.parse(JSON.stringify(curation));

              if (action === 'log_mood') {
                const moodRaw = String(args.mood || 'radiant');
                const mood = (['radiant', 'focused', 'calm', 'electric', 'meh', 'drained'].includes(moodRaw)
                  ? moodRaw
                  : 'radiant') as MoodId;
                const note = typeof args.note === 'string' ? args.note.trim() : undefined;
                const key = `${activeSpace.id}::${dateIso}`;
                updateCuration((prev) => ({
                  ...prev,
                  moods: { ...prev.moods, [key]: { dateIso, mood, note } },
                }));
                return {
                  resultText: JSON.stringify({ ok: true, date: dateIso, mood, note }),
                  record: {
                    id: `act_mood_${Date.now()}`,
                    tool: 'track_mood_and_habit',
                    label: `Mood: ${mood}`,
                    detail: dateIso,
                    entityType: 'curation',
                    entityId: key,
                    undoSnapshot: prevSnapshot,
                  },
                };
              }

              const habitName = String(args.habitName || '').trim();
              if (!habitName) return { resultText: 'Error: missing habitName.' };

              if (action === 'create_habit') {
                const newHabit = {
                  id: `hab_${Date.now()}`,
                  spaceId: activeSpace.id,
                  name: habitName,
                  emoji: typeof args.emoji === 'string' && args.emoji ? args.emoji : '✨',
                  color: '#34d399',
                  frequency: 'daily' as const,
                  completedDates: [],
                  createdAt: Date.now(),
                };
                updateCuration((prev) => ({
                  ...prev,
                  habits: [...(prev.habits || []), newHabit],
                }));
                return {
                  resultText: JSON.stringify({ ok: true, habit: habitName }),
                  record: {
                    id: `act_hab_${Date.now()}`,
                    tool: 'track_mood_and_habit',
                    label: `Habit: ${newHabit.emoji} ${habitName}`,
                    entityType: 'curation',
                    entityId: newHabit.id,
                    undoSnapshot: prevSnapshot,
                  },
                };
              }

              // check_in_habit
              updateCuration((prev) => {
                const habits = [...(prev.habits || [])];
                const idx = habits.findIndex(
                  (h) => h.spaceId === activeSpace.id && h.name.toLowerCase().includes(habitName.toLowerCase())
                );
                if (idx >= 0) {
                  const h = habits[idx];
                  const nextDates = h.completedDates.includes(dateIso)
                    ? h.completedDates
                    : [...h.completedDates, dateIso];
                  habits[idx] = { ...h, completedDates: nextDates };
                } else {
                  habits.push({
                    id: `hab_${Date.now()}`,
                    spaceId: activeSpace.id,
                    name: habitName,
                    emoji: typeof args.emoji === 'string' && args.emoji ? args.emoji : '✅',
                    color: '#34d399',
                    frequency: 'daily',
                    completedDates: [dateIso],
                    createdAt: Date.now(),
                  });
                }
                return { ...prev, habits };
              });
              return {
                resultText: JSON.stringify({ ok: true, checkedIn: habitName, date: dateIso }),
                record: {
                  id: `act_chk_${Date.now()}`,
                  tool: 'track_mood_and_habit',
                  label: `Checked in: ${habitName}`,
                  detail: dateIso,
                  entityType: 'curation',
                  entityId: habitName,
                  undoSnapshot: prevSnapshot,
                },
              };
            }

            if (call.name === 'manage_watchlist') {
              const action = String(args.action || 'add');
              const title = String(args.title || '').trim();
              if (!title) return { resultText: 'Error: missing media title.' };
              const catRaw = String(args.category || 'movies-tv');
              const category = (['movies-tv', 'books', 'games', 'anime'].includes(catRaw)
                ? catRaw
                : 'movies-tv') as MediaCategory;
              const statusRaw = String(args.status || 'planned');
              const status = (['planned', 'in-progress', 'completed', 'dropped'].includes(statusRaw)
                ? statusRaw
                : 'planned') as MediaStatus;

              const prevSnapshot: MediaTrackerItem[] = JSON.parse(JSON.stringify(trackerItems));
              const q = title.toLowerCase();

              if (action === 'remove') {
                updateTrackerItems((prev) => prev.filter((m) => !m.title.toLowerCase().includes(q)));
                return {
                  resultText: JSON.stringify({ ok: true, removed: title }),
                  record: {
                    id: `act_wl_${Date.now()}`,
                    tool: 'manage_watchlist',
                    label: `Removed: ${title}`,
                    detail: 'Watchlist',
                    entityType: 'watchlist',
                    entityId: title,
                    undoSnapshot: prevSnapshot,
                  },
                };
              }

              if (action === 'update_status') {
                updateTrackerItems((prev) =>
                  prev.map((m) =>
                    m.title.toLowerCase().includes(q)
                      ? { ...m, status, updatedAt: Date.now() }
                      : m
                  )
                );
                return {
                  resultText: JSON.stringify({ ok: true, title, status }),
                  record: {
                    id: `act_wl_${Date.now()}`,
                    tool: 'manage_watchlist',
                    label: `${title} → ${status}`,
                    detail: 'Watchlist',
                    entityType: 'watchlist',
                    entityId: title,
                    undoSnapshot: prevSnapshot,
                  },
                };
              }

              // Add with automatic live metadata / cover art lookup + 75% match probability gate
              const confirmed = Boolean(args.confirmed);
              const categoryLabel: Record<MediaCategory, string> = {
                'movies-tv': 'Movies / TV',
                books: 'Book',
                games: 'Game',
                anime: 'Anime',
              };
              let coverUrl: string | undefined;
              let year: string | undefined;
              let subtitle: string | undefined;
              let description: string | undefined;
              let totalUnits = 1;
              let unitLabel = category === 'books' ? 'pages' : category === 'games' ? 'hrs' : 'ep';
              let resolvedTitle = title;
              let probabilityScore = 0;
              let sourceName = '';

              try {
                const hits = await api.searchMedia({ category, query: title, apiKeys: config.apiKeys });
                if (hits && hits.length > 0) {
                  const top = hits[0];
                  resolvedTitle = top.title || title;
                  coverUrl = top.coverUrl || undefined;
                  year = top.year || undefined;
                  subtitle = top.subtitle || undefined;
                  description = top.description || undefined;
                  totalUnits = top.totalUnits || 1;
                  unitLabel = top.unitLabel || unitLabel;
                  sourceName = top.source || '';
                  probabilityScore = computeTitleMatchScore(title, resolvedTitle);
                }
              } catch {
                // Offline or API error — probabilityScore stays 0
              }

              if (!confirmed && probabilityScore < 75) {
                return {
                  needsConfirm: true,
                  resultText: JSON.stringify({
                    ok: false,
                    needsConfirmation: true,
                    probabilityScore,
                    candidate: {
                      name: resolvedTitle,
                      description:
                        description?.slice(0, 260) ||
                        subtitle ||
                        (probabilityScore === 0
                          ? 'No exact API match found (will be added manually without cover art).'
                          : 'No description available.'),
                      type: categoryLabel[category],
                      category,
                      year: year || undefined,
                      source: sourceName || undefined,
                    },
                    instruction:
                      'Match probability is under 75%. Do NOT add it yet. Show the user the candidate Name, Description, Type, and match score, and ask Yes / No if they want to add it. If they reply Yes, call manage_watchlist with confirmed: true.',
                  }),
                };
              }

              const newItem: MediaTrackerItem = {
                id: `media_${Date.now()}`,
                spaceId: activeSpace.id,
                category,
                status,
                title: resolvedTitle,
                subtitle,
                year,
                coverUrl,
                description,
                rating: 0,
                progress: status === 'completed' ? totalUnits : 0,
                totalUnits,
                unitLabel,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              };
              updateTrackerItems((prev) => [newItem, ...prev]);
              return {
                resultText: JSON.stringify({
                  ok: true,
                  title: resolvedTitle,
                  category,
                  status,
                  probabilityScore,
                  hasCover: Boolean(coverUrl),
                }),
                record: {
                  id: `act_wl_${newItem.id}`,
                  tool: 'manage_watchlist',
                  label: `Watchlist: ${resolvedTitle}`,
                  detail: `${categoryLabel[category]}${probabilityScore ? ` · ${probabilityScore}%` : ''}`,
                  entityType: 'watchlist',
                  entityId: newItem.id,
                  undoSnapshot: prevSnapshot,
                },
              };
            }

            return { resultText: `Unknown tool: ${call.name}` };
          };

          try {
            const wireMessages: AiChatWireMessage[] = msgs.map((m) => ({
              role: m.role,
              content: m.content,
            }));
            const executedActions: AiActionRecord[] = [];
            let pendingConfirm = false;

            let res = await api.aiChat({
              provider: ai.provider,
              model: ai.model,
              apiKey,
              baseUrl: ai.customBaseUrl,
              systemPrompt,
              messages: wireMessages,
              tools: activeTools,
            });

            // Handle up to 3 rounds of tool calls cleanly
            let round = 0;
            while (res.toolCalls && res.toolCalls.length > 0 && round < 3) {
              round += 1;
              wireMessages.push({
                role: 'assistant',
                content: res.reply || '',
                toolCalls: res.toolCalls,
              });
              for (const call of res.toolCalls) {
                const toolRes = await executeToolCall(call);
                if (toolRes.record) executedActions.push(toolRes.record);
                if (toolRes.needsConfirm) pendingConfirm = true;
                wireMessages.push({
                  role: 'tool',
                  toolCallId: call.id,
                  toolName: call.name,
                  content: toolRes.resultText,
                });
              }
              res = await api.aiChat({
                provider: ai.provider,
                model: ai.model,
                apiKey,
                baseUrl: ai.customBaseUrl,
                systemPrompt,
                messages: wireMessages,
                tools: activeTools,
              });
            }

            return {
              ok: true,
              reply: res.reply,
              model: res.model,
              sources,
              actions: executedActions,
              needsConfirm: pendingConfirm,
            };
          } catch (err) {
            return {
              ok: false,
              error: err instanceof Error ? err.message : 'AI request failed.',
            };
          }
        }}
        onUndoAction={async (action) => {
          if (action.entityType === 'task') {
            updateTasks((prev) => prev.filter((t) => t.id !== action.entityId));
          } else if (action.entityType === 'reminder') {
            updateReminders((prev) => prev.filter((r) => r.id !== action.entityId));
          } else if (action.entityType === 'event') {
            updateCalendarEvents((prev) => prev.filter((e) => e.id !== action.entityId));
          } else if (action.entityType === 'note' && action.entityId) {
            await handleDeleteEntry(action.entityId);
          } else if (action.entityType === 'curation' && action.undoSnapshot) {
            updateCuration(() => action.undoSnapshot as CurationStore);
          } else if (action.entityType === 'watchlist' && Array.isArray(action.undoSnapshot)) {
            handleChangeTrackerItems(action.undoSnapshot as MediaTrackerItem[]);
          } else if (action.entityType === 'canvas' && typeof action.undoSnapshot === 'string') {
            await api.writeNote(action.entityId, action.undoSnapshot);
            const restored = decodeNoteDocument(action.undoSnapshot);
            setTabs((prev) =>
              prev.map((t) =>
                t.path === action.entityId
                  ? {
                      ...t,
                      data: restored.data,
                      kanbanData: restored.kanbanData,
                      databaseData: restored.databaseData,
                      moodboardData: restored.moodboardData,
                      dictationRev: (t.dictationRev || 0) + 1,
                    }
                  : t
              )
            );
          }
        }}
        onOpenSource={(src) => {
          void openNote(src.path).then(() => {
            if (src.kind === 'pdf' && src.page) {
              setTabs((prev) =>
                prev.map((t) =>
                  t.path === src.path && t.kind === 'reader' && t.readerData
                    ? { ...t, readerData: { ...t.readerData, pdfPage: src.page } }
                    : t
                )
              );
            }
          });
        }}
        onSaveAsNote={async (title, content) => {
          const paragraphs = content
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter(Boolean);
          await handleCreateNote(null, title, {
            tags: ['AI'],
            data: {
              blocks: paragraphs.map((p) => ({ type: 'paragraph', data: { text: p } })),
            },
          });
        }}
        onInsertIntoNote={
          activeView === 'editor' && activeTab && activeTab.kind === 'note'
            ? (text) => {
                const paragraphs = text
                  .split(/\n{2,}/)
                  .map((p) => p.trim())
                  .filter(Boolean);
                if (!paragraphs.length) return;
                const nextData: EditorJSData = {
                  ...activeTab.data,
                  blocks: [
                    ...(activeTab.data.blocks || []),
                    ...paragraphs.map((p) => ({ type: 'paragraph', data: { text: p } })),
                  ],
                };
                setTabs((prev) =>
                  prev.map((t) =>
                    t.path === activeTab.path
                      ? { ...t, data: nextData, dirty: true, dictationRev: (t.dictationRev || 0) + 1 }
                      : t
                  )
                );
                scheduleWrite(activeTab.path, () => encodeNoteContent(nextData, activeTab.tags));
              }
            : undefined
        }
        onOpenAiSettings={() => {
          setSettingsSection('ai');
          setShowSettings(true);
        }}
        onClose={() => setShowAiChat(false)}
      />

      <VoiceOrb
        aiOpen={showAiChat}
        aiIcon={config.aiAssistant?.icon || 'sapphire'}
        onToggleAi={() => setShowAiChat((v) => !v)}
        dictationState={voiceDictation.state}
        dictationProvider={config.voiceProvider || 'browser'}
        dictationClock={voiceDictation.clockStr}
        dictationInterim={voiceDictation.interimText}
        dictationError={voiceDictation.errorMsg}
        dictationClip={voiceDictation.lastClip}
        onClearDictationError={voiceDictation.clearError}
        onClearDictationClip={voiceDictation.clearClip}
        onStopDictation={voiceDictation.toggle}
        onCreateVoiceNote={(text) => {
          const title = `Voice Note ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }).replace(/:/g, '-')}`;
          void handleCreateNote(null, title, {
            tags: ['Voice'],
            data: { blocks: [{ type: 'paragraph', data: { text } }] },
          });
        }}
        onOpenVoiceSettings={() => {
          setSettingsSection('integrations');
          setShowSettings(true);
        }}
      />

      {showPalette && (
        <CommandPalette
          tree={spaceTree}
          spaces={spaces}
          activeSpace={activeSpace}
          trackerItems={trackerItems}
          theme={config.theme}
          layoutMode={config.layoutMode || 'classic'}
          focusRunning={focusTimer.status === 'running'}
          onClose={() => setShowPalette(false)}
          onOpenNote={(p, inSplit) => {
            if (inSplit) void openNoteInSplit(p);
            else void openNote(p);
          }}
          onNavigateView={navigateView}
          onSelectSpace={handleSelectSpace}
          onChangeTheme={(t) => void updateConfig({ theme: t })}
          onChangeLayoutMode={(mode) => void updateConfig({ layoutMode: mode })}
          onCreateNote={() => void handleCreateNote(null)}
          onCreateDailyNote={() => void handleCreateDailyNote()}
          onCreateWhiteboard={() => void handleCreateWhiteboard(null)}
          onCreateDatabase={() => void handleCreateDatabase(null)}
          onCreateMoodboard={() => void handleCreateMoodboard(null)}
          onCreateReader={() => void handleCreateReader(null)}
          onCreateKanban={() => void handleCreateKanban(null)}
          onCreateFolder={() => void handleCreateFolder(null)}
          onToggleSplit={handleToggleSplit}
          onToggleSidebar={() => setLeftOpen((v) => !v)}
          onToggleInspector={() => setRightOpen((v) => !v)}
          onToggleFocus={() => {
            if (focusTimer.status === 'running') focusTimer.pause();
            else focusTimer.startOrResume();
          }}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {showSettings && (
        <SettingsModal
          config={config}
          isElectron={isElectron}
          initialSection={settingsSection}
          onUpdate={(patch) => void updateConfig(patch)}
          onChooseVault={() => void handleSelectVault(false)}
          onSwitchVault={(p) => {
            void handleSwitchVault(p);
            setShowSettings(false);
          }}
          onDetectCloudFolders={async () => {
            if (api.detectCloudFolders) {
              return api.detectCloudFolders();
            }
            return { onedrive: null, gdrive: null };
          }}
          onConnectCloudFolder={async (provider) => {
            if (!api.connectCloudFolder) {
              return {
                ok: false,
                message: 'Folder sync is available in the Windows desktop app. Use Cloud API Sync below in browser mode.',
              };
            }
            const res = await api.connectCloudFolder({ provider });
            if (!res) return { ok: false, message: 'Cancelled.' };
            setConfig(res.config);
            setTabs([]);
            setActiveTabPath(null);
            await refreshTree();
            await refreshLibrary();
            return {
              ok: true,
              message: `Synced to ${res.vaultPath}${res.copiedCount > 0 ? ` (${res.copiedCount} files copied)` : ''}.`,
            };
          }}
          onPushCloudSync={async () => {
            const cfg = config.cloudSync || { provider: 'local' as const };
            const res = await pushWorkspaceSnapshot(cfg, {
              version: 1,
              updatedAt: Date.now(),
              spaces,
              tasks,
              calendarEvents,
              reminders,
              trackerItems,
              curation,
            });
            if (res.ok) {
              void updateConfig({
                cloudSync: { ...cfg, lastSyncedAt: Date.now() },
              });
            }
            return res;
          }}
          onPullCloudSync={async () => {
            const cfg = config.cloudSync || { provider: 'local' as const };
            const res = await pullWorkspaceSnapshot(cfg);
            if (res.ok && res.snapshot) {
              const s = res.snapshot;
              if (Array.isArray(s.tasks)) handleChangeTasks(s.tasks as PotionTask[]);
              if (Array.isArray(s.calendarEvents))
                handleChangeCalendarEvents(s.calendarEvents as CalendarEvent[]);
              if (Array.isArray(s.reminders))
                handleChangeReminders(s.reminders as PotionReminder[]);
              if (Array.isArray(s.trackerItems))
                handleChangeTrackerItems(s.trackerItems as MediaTrackerItem[]);
              if (s.curation && typeof s.curation === 'object') {
                handleChangeCuration(s.curation as CurationStore);
              }
              if (Array.isArray(s.spaces) && s.spaces.length > 0) {
                void updateConfig({
                  spaces: s.spaces as PotionSpace[],
                  cloudSync: { ...cfg, lastSyncedAt: Date.now() },
                });
              }
            }
            return { ok: res.ok, message: res.message };
          }}
          onOpenTour={() => setShowOnboarding(true)}
          onClose={() => {
            setShowSettings(false);
            setSettingsSection('general');
          }}
        />
      )}
      </Suspense>
    </div>
      )}
    </>
  );
};
