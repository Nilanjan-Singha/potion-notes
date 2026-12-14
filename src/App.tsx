import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorJSData } from 'nextgen-block-editor';
import type {
  NoteTab,
  NoteViewMode,
  PotionConfig,
  SearchResult,
  VaultNode,
} from './types';
import {
  decodeNoteContent,
  encodeNoteContent,
  extractNoteStats,
  extractOutline,
} from './utils/noteCodec';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { NoteCanvas } from './components/NoteCanvas';
import { RightInspector } from './components/RightInspector';
import { OnboardingModal } from './components/OnboardingModal';
import { SettingsModal } from './components/SettingsModal';
import { EditPencilIcon, PreviewEyeIcon } from './components/Icons';

const DEFAULT_CONFIG: PotionConfig = {
  vaultPath: null,
  recentVaults: [],
  onboarded: false,
  theme: 'cloud',
  font: 'sans',
  measure: 'standard',
  glassIntensity: 'medium',
  bookmarks: [],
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
  const [config, setConfig] = useState<PotionConfig>(DEFAULT_CONFIG);
  const [ready, setReady] = useState(false);
  const [tree, setTree] = useState<VaultNode[]>([]);
  const [tabs, setTabs] = useState<NoteTab[]>([]);
  const [activeTabPath, setActiveTabPath] = useState<string | null>(null);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(262);
  const [resizing, setResizing] = useState(false);
  const [sidebarPanel, setSidebarPanel] = useState<'search' | 'bookmarks'>('search');

  const [searchQuery, setSearchQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [maximized, setMaximized] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const api = window.potion;

  // Apply theme attributes to root element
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
      if (api) {
        const next = await api.updateConfig(patch);
        setConfig(next);
      }
    },
    [api]
  );

  const refreshTree = useCallback(async () => {
    if (!api) return [];
    const nextTree = await api.listTree();
    setTree(nextTree);
    return nextTree;
  }, [api]);

  const openNote = useCallback(
    async (filePath: string) => {
      const existing = tabs.find((t) => t.path === filePath);
      if (existing) {
        setActiveTabPath(filePath);
        return;
      }
      if (!api) return;
      try {
        const res = await api.readNote(filePath);
        const data = decodeNoteContent(res.content);
        const name = filePath.split(/[\\/]/).pop()?.replace(/\.(md|markdown|txt)$/i, '') || 'Untitled';
        const vaultPrefix = config.vaultPath ? config.vaultPath.replace(/\\/g, '/') + '/' : '';
        const normalized = filePath.replace(/\\/g, '/');
        const relPath =
          vaultPrefix && normalized.startsWith(vaultPrefix)
            ? normalized.slice(vaultPrefix.length)
            : name;

        const newTab: NoteTab = {
          path: filePath,
          name,
          relPath,
          pinned: false,
          mode: 'edit',
          data,
          mtimeMs: res.mtimeMs,
          birthtimeMs: res.birthtimeMs,
          loaded: true,
        };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabPath(filePath);
      } catch {
        // File might have been moved/deleted externally
        void refreshTree();
      }
    },
    [api, tabs, config.vaultPath, refreshTree]
  );

  // Initial boot
  useEffect(() => {
    let unsub: (() => void) | undefined;
    (async () => {
      if (!api) {
        setReady(true);
        return;
      }
      unsub = api.onWindowState((s) => setMaximized(s.maximized));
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
          const name = first.split(/[\\/]/).pop()?.replace(/\.(md|markdown|txt)$/i, '') || 'Welcome';
          const normalized = first.replace(/\\/g, '/');
          const prefix = loaded.vaultPath.replace(/\\/g, '/') + '/';
          const relPath = normalized.startsWith(prefix) ? normalized.slice(prefix.length) : name;
          setTabs([
            {
              path: first,
              name,
              relPath,
              pinned: false,
              mode: 'edit',
              data: decodeNoteContent(res.content),
              mtimeMs: res.mtimeMs,
              birthtimeMs: res.birthtimeMs,
              loaded: true,
            },
          ]);
          setActiveTabPath(first);
        }
      }
      setReady(true);
    })();
    return () => {
      if (unsub) unsub();
    };
  }, [api]);

  // Live vault search (debounced)
  useEffect(() => {
    if (!api || !searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const results = await api.searchVault(searchQuery, caseSensitive);
      setSearchResults(results);
    }, 160);
    return () => window.clearTimeout(timer);
  }, [api, searchQuery, caseSensitive]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.path === activeTabPath) || null,
    [tabs, activeTabPath]
  );

  const stats = useMemo(() => extractNoteStats(activeTab?.data), [activeTab?.data]);
  const outline = useMemo(() => extractOutline(activeTab?.data), [activeTab?.data]);

  const handleCreateNote = useCallback(
    async (folderPath?: string | null, customTitle?: string) => {
      if (!api || !config.vaultPath) {
        setShowOnboarding(true);
        return;
      }
      const created = await api.createNote({
        folderPath: folderPath || null,
        title: customTitle || 'Untitled',
        initialContent: '',
      });
      await refreshTree();
      const newTab: NoteTab = {
        path: created.path,
        name: created.name,
        relPath: created.relPath,
        pinned: false,
        mode: 'edit',
        data: { blocks: [] },
        mtimeMs: created.mtimeMs,
        loaded: true,
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabPath(created.path);
    },
    [api, config.vaultPath, refreshTree]
  );

  const handleOpenDailyNote = useCallback(async () => {
    if (!api || !config.vaultPath) {
      setShowOnboarding(true);
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const journalPath = `${config.vaultPath}\\Journal`;
    const dailyFile = `${journalPath}\\${today}.md`;

    try {
      await api.readNote(dailyFile);
      await openNote(dailyFile);
    } catch {
      const created = await api.createNote({
        folderPath: journalPath,
        title: today,
        initialContent: `# ${today}\n\n## Focus\n\n- [ ] \n`,
      });
      await refreshTree();
      await openNote(created.path);
    }
  }, [api, config.vaultPath, openNote, refreshTree]);

  const handleCreateFolder = useCallback(
    async (parentPath?: string | null) => {
      if (!api || !config.vaultPath) return;
      await api.createFolder({ parentPath: parentPath || null, name: 'New Folder' });
      await refreshTree();
    },
    [api, config.vaultPath, refreshTree]
  );

  const handleChangeNoteData = useCallback(
    (data: EditorJSData) => {
      if (!activeTabPath || !api) return;
      const targetPath = activeTabPath;
      setTabs((prev) =>
        prev.map((t) => (t.path === targetPath ? { ...t, data, dirty: true } : t))
      );
      setSaveState('saving');

      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const serialized = encodeNoteContent(data);
          const res = await api.writeNote(targetPath, serialized);
          setTabs((prev) =>
            prev.map((t) =>
              t.path === targetPath ? { ...t, dirty: false, mtimeMs: res.mtimeMs } : t
            )
          );
          setSaveState('saved');
        } catch {
          setSaveState('saved');
        }
      }, 420);
    },
    [activeTabPath, api]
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
      if (!api) return;
      const res = await api.renameEntry(targetPath, newName);
      setTabs((prev) =>
        prev.map((t) =>
          t.path === res.oldPath
            ? { ...t, path: res.newPath, name: res.name, relPath: res.relPath }
            : t
        )
      );
      if (activeTabPath === res.oldPath) {
        setActiveTabPath(res.newPath);
      }
      if (config.bookmarks.includes(res.oldPath)) {
        void updateConfig({
          bookmarks: config.bookmarks.map((b) => (b === res.oldPath ? res.newPath : b)),
        });
      }
      await refreshTree();
    },
    [api, activeTabPath, config.bookmarks, updateConfig, refreshTree]
  );

  const handleDeleteEntry = useCallback(
    async (targetPath: string) => {
      if (!api) return;
      await api.deleteEntry(targetPath);
      setTabs((prev) => {
        const next = prev.filter(
          (t) => t.path !== targetPath && !t.path.startsWith(targetPath + '\\')
        );
        if (
          activeTabPath === targetPath ||
          (activeTabPath && activeTabPath.startsWith(targetPath + '\\'))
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

  const handleSelectVault = useCallback(
    async (seedStarter = true) => {
      if (!api) return;
      const result = await api.selectVault({ seedStarter });
      if (!result) return;
      setConfig(result.config);
      setTabs([]);
      setActiveTabPath(null);
      const t = await api.listTree();
      setTree(t);
      const first = findFirstFile(t);
      if (first) {
        const noteRes = await api.readNote(first);
        const name = first.split(/[\\/]/).pop()?.replace(/\.(md|markdown|txt)$/i, '') || 'Welcome';
        setTabs([
          {
            path: first,
            name,
            relPath: name,
            pinned: false,
            mode: 'edit',
            data: decodeNoteContent(noteRes.content),
            mtimeMs: noteRes.mtimeMs,
            loaded: true,
          },
        ]);
        setActiveTabPath(first);
      }
    },
    [api]
  );

  const handleUseDefaultVault = useCallback(
    async (seedStarter = true) => {
      if (!api) return;
      const result = await api.useDefaultVault({ seedStarter });
      setConfig(result.config);
      setTabs([]);
      setActiveTabPath(null);
      const t = await api.listTree();
      setTree(t);
      const first = findFirstFile(t);
      if (first) {
        const noteRes = await api.readNote(first);
        const name = first.split(/[\\/]/).pop()?.replace(/\.(md|markdown|txt)$/i, '') || 'Welcome';
        setTabs([
          {
            path: first,
            name,
            relPath: name,
            pinned: false,
            mode: 'edit',
            data: decodeNoteContent(noteRes.content),
            mtimeMs: noteRes.mtimeMs,
            loaded: true,
          },
        ]);
        setActiveTabPath(first);
      }
    },
    [api]
  );

  const handleSwitchVault = useCallback(
    async (vaultPath: string) => {
      if (!api) return;
      try {
        const result = await api.switchVault(vaultPath);
        setConfig(result.config);
        setTabs([]);
        setActiveTabPath(null);
        const t = await api.listTree();
        setTree(t);
        const first = findFirstFile(t);
        if (first) void openNote(first);
      } catch {
        // ignore missing folder
      }
    },
    [api, openNote]
  );

  const handleJumpToHeading = useCallback((blockIndex: number) => {
    const container = canvasRef.current;
    if (!container) return;
    const blocks = container.querySelectorAll('.ce-block, .ng-renderer-blocks > div');
    const target = blocks[blockIndex];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  // Global Keyboard Shortcuts (Obsidian-style)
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
        setSidebarPanel('search');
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

  // Left sidebar drag resize
  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setResizing(true);
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: MouseEvent) => {
      const nextW = Math.min(400, Math.max(200, startW + (ev.clientX - startX)));
      setSidebarWidth(nextW);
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
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        sidebarWidth={sidebarWidth}
        sidebarPanel={sidebarPanel}
        tabs={tabs}
        activeTabPath={activeTabPath}
        maximized={maximized}
        onToggleLeft={() => setLeftOpen((v) => !v)}
        onToggleRight={() => setRightOpen((v) => !v)}
        onSelectSidebarPanel={(panel) => {
          setLeftOpen(true);
          setSidebarPanel(panel);
          if (panel === 'search') {
            setTimeout(() => searchInputRef.current?.focus(), 40);
          }
        }}
        onOpenDailyNote={() => void handleOpenDailyNote()}
        onSelectTab={(p) => setActiveTabPath(p)}
        onCloseTab={handleCloseTab}
        onNewNote={() => void handleCreateNote(null)}
        onWindowControl={(action) => void api?.windowControl(action)}
      />

      <div className="potion-body">
        {leftOpen && (
          <>
            <Sidebar
              width={sidebarWidth}
              vaultName={vaultName}
              panel={sidebarPanel}
              tree={tree}
              activePath={activeTabPath}
              bookmarks={config.bookmarks}
              outline={outline}
              searchQuery={searchQuery}
              caseSensitive={caseSensitive}
              searchResults={searchResults}
              searchInputRef={searchInputRef}
              onSearchQueryChange={setSearchQuery}
              onToggleCaseSensitive={() => setCaseSensitive((v) => !v)}
              onOpenNote={(p) => void openNote(p)}
              onCreateNote={(folder) => void handleCreateNote(folder)}
              onCreateFolder={(parent) => void handleCreateFolder(parent)}
              onRenameEntry={handleRenameEntry}
              onDeleteEntry={handleDeleteEntry}
              onToggleBookmark={handleToggleBookmark}
              onRevealInExplorer={(p) => void api?.revealInExplorer(p)}
              onChooseVault={() => setShowSettings(true)}
              onOpenTour={() => setShowOnboarding(true)}
              onOpenSettings={() => setShowSettings(true)}
              onJumpToHeading={handleJumpToHeading}
            />
            <div
              className={`potion-sidebar-resizer${resizing ? ' is-dragging' : ''}`}
              onMouseDown={startResize}
            />
          </>
        )}

        <NoteCanvas
          tab={activeTab}
          theme={config.theme}
          isBookmarked={!!(activeTab && config.bookmarks.includes(activeTab.path))}
          canvasRef={canvasRef}
          onChangeMode={handleChangeMode}
          onChangeData={handleChangeNoteData}
          onRenameNote={async (newTitle) => {
            if (activeTab) await handleRenameEntry(activeTab.path, newTitle);
          }}
          onTogglePin={() => {
            if (!activeTab) return;
            setTabs((prev) =>
              prev.map((t) => (t.path === activeTab.path ? { ...t, pinned: !t.pinned } : t))
            );
          }}
          onToggleBookmark={() => {
            if (activeTab) handleToggleBookmark(activeTab.path);
          }}
          onCreateNote={() => void handleCreateNote(null)}
        />

        {rightOpen && (
          <RightInspector
            tab={activeTab}
            outline={outline}
            stats={stats}
            onJumpToHeading={handleJumpToHeading}
          />
        )}
      </div>

      {/* Slim Obsidian-style Status Bar */}
      <footer className="potion-statusbar">
        <div className="potion-status-left">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span className="potion-status-dot" />
            {saveState === 'saving' ? 'Saving…' : 'Saved locally'}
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
          onUpdate={(patch) => void updateConfig(patch)}
          onChooseVault={() => void handleSelectVault(false)}
          onSwitchVault={(p) => {
            void handleSwitchVault(p);
            setShowSettings(false);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
};
