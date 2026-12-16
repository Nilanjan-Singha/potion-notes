import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  MediaTrackerItem,
  PotionLayoutMode,
  PotionSpace,
  PotionTheme,
  VaultFileNode,
  VaultNode,
  WorkspaceView,
} from '../types';
import {
  ArchiveIcon,
  BellIcon,
  BookOpenIcon,
  CalendarIcon,
  CheckCircleIcon,
  FileTextIcon,
  FocusTimerIcon,
  FolderIcon,
  GridIcon,
  KanbanIcon,
  MoodboardIcon,
  NetworkGraphIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SidebarLeftIcon,
  SidebarRightIcon,
  SparklesIcon,
  SplitPaneIcon,
  TableIcon,
  TrackerIcon,
  TrashIcon,
  WhiteboardIcon,
} from './Icons';

interface CommandPaletteProps {
  tree: VaultNode[];
  spaces: PotionSpace[];
  activeSpace: PotionSpace;
  trackerItems: MediaTrackerItem[];
  theme: PotionTheme;
  layoutMode: PotionLayoutMode;
  focusRunning: boolean;
  onClose: () => void;
  onOpenNote: (path: string, inSplit?: boolean) => void;
  onNavigateView: (view: WorkspaceView) => void;
  onSelectSpace: (spaceId: string) => void;
  onChangeTheme: (theme: PotionTheme) => void;
  onChangeLayoutMode: (mode: PotionLayoutMode) => void;
  onCreateNote: () => void;
  onCreateDailyNote: () => void;
  onCreateWhiteboard: () => void;
  onCreateDatabase: () => void;
  onCreateMoodboard: () => void;
  onCreateReader: () => void;
  onCreateKanban: () => void;
  onCreateFolder: () => void;
  onToggleSplit: () => void;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
  onToggleFocus: () => void;
  onOpenSettings: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Documents' | 'Tracker' | 'Create' | 'Navigate' | 'Spaces' | 'Actions & Themes';
  label: string;
  hint?: string;
  keywords: string;
  icon: React.ReactNode;
  canSplit?: boolean;
  run: (altKey?: boolean) => void;
}

function flattenFiles(nodes: VaultNode[], acc: VaultFileNode[] = []): VaultFileNode[] {
  for (const n of nodes) {
    if (n.type === 'file') acc.push(n);
    else flattenFiles(n.children, acc);
  }
  return acc;
}

function scoreMatch(item: PaletteItem, q: string): number {
  if (!q) return 1;
  const label = item.label.toLowerCase();
  const kw = item.keywords.toLowerCase();
  if (label === q) return 100;
  if (label.startsWith(q)) return 80;
  if (label.includes(q)) return 60;
  if (kw.includes(q)) return 40;
  // Subsequence fuzzy match on label
  let qi = 0;
  for (let i = 0; i < label.length && qi < q.length; i += 1) {
    if (label[i] === q[qi]) qi += 1;
  }
  if (qi === q.length) return 20;
  return 0;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  tree,
  spaces,
  activeSpace,
  trackerItems,
  theme,
  layoutMode,
  focusRunning,
  onClose,
  onOpenNote,
  onNavigateView,
  onSelectSpace,
  onChangeTheme,
  onChangeLayoutMode,
  onCreateNote,
  onCreateDailyNote,
  onCreateWhiteboard,
  onCreateDatabase,
  onCreateMoodboard,
  onCreateReader,
  onCreateKanban,
  onCreateFolder,
  onToggleSplit,
  onToggleSidebar,
  onToggleInspector,
  onToggleFocus,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const allItems = useMemo<PaletteItem[]>(() => {
    const files = flattenFiles(tree).sort((a, b) => b.mtimeMs - a.mtimeMs);
    const items: PaletteItem[] = [];

    for (const f of files) {
      const lower = f.name.toLowerCase();
      const icon = /whiteboard|sketch/.test(lower) ? (
        <WhiteboardIcon size={14} />
      ) : /database|table/.test(lower) ? (
        <TableIcon size={14} />
      ) : /moodboard/.test(lower) ? (
        <MoodboardIcon size={14} />
      ) : /reader/.test(lower) ? (
        <BookOpenIcon size={14} />
      ) : /kanban/.test(lower) ? (
        <KanbanIcon size={14} />
      ) : (
        <FileTextIcon size={14} />
      );
      items.push({
        id: `doc:${f.path}`,
        group: 'Documents',
        label: f.name,
        hint: f.relPath.includes('/') ? f.relPath.slice(0, f.relPath.lastIndexOf('/')) : activeSpace.name,
        keywords: `${f.name} ${f.relPath} note doc file`,
        icon,
        canSplit: true,
        run: (altKey) => onOpenNote(f.path, altKey),
      });
    }

    for (const tr of trackerItems.filter((t) => t.spaceId === activeSpace.id)) {
      items.push({
        id: `tr:${tr.id}`,
        group: 'Tracker',
        label: tr.title,
        hint: [tr.category, tr.year].filter(Boolean).join(' · '),
        keywords: `${tr.title} ${tr.subtitle || ''} ${tr.category} tracker media`,
        icon: <TrackerIcon size={14} />,
        run: () => onNavigateView('tracker'),
      });
    }

    // Create actions
    items.push(
      {
        id: 'create:note',
        group: 'Create',
        label: 'New Document',
        hint: 'Ctrl+N',
        keywords: 'create new note document page write',
        icon: <PlusIcon size={14} />,
        run: onCreateNote,
      },
      {
        id: 'create:daily',
        group: 'Create',
        label: 'New Daily Note',
        hint: 'Today',
        keywords: 'create daily journal today note',
        icon: <CalendarIcon size={14} />,
        run: onCreateDailyNote,
      },
      {
        id: 'create:whiteboard',
        group: 'Create',
        label: 'New Whiteboard',
        hint: 'Canvas',
        keywords: 'create new whiteboard excalidraw draw diagram sketch',
        icon: <WhiteboardIcon size={14} />,
        run: onCreateWhiteboard,
      },
      {
        id: 'create:database',
        group: 'Create',
        label: 'New Database Table',
        hint: 'Canvas',
        keywords: 'create new database table spreadsheet grid',
        icon: <TableIcon size={14} />,
        run: onCreateDatabase,
      },
      {
        id: 'create:moodboard',
        group: 'Create',
        label: 'New Moodboard',
        hint: 'Canvas',
        keywords: 'create new moodboard masonry links sticky images',
        icon: <MoodboardIcon size={14} />,
        run: onCreateMoodboard,
      },
      {
        id: 'create:reader',
        group: 'Create',
        label: 'New PDF / Article Reader',
        hint: 'Canvas',
        keywords: 'create new pdf reader article highlights',
        icon: <BookOpenIcon size={14} />,
        run: onCreateReader,
      },
      {
        id: 'create:kanban',
        group: 'Create',
        label: 'New Kanban Board',
        hint: 'Canvas',
        keywords: 'create new kanban board project research syllabus track columns',
        icon: <KanbanIcon size={14} />,
        run: onCreateKanban,
      },
      {
        id: 'create:folder',
        group: 'Create',
        label: 'New Folder',
        keywords: 'create new folder directory',
        icon: <FolderIcon size={14} />,
        run: onCreateFolder,
      }
    );

    // Navigate views
    items.push(
      {
        id: 'nav:all-docs',
        group: 'Navigate',
        label: 'All Docs',
        hint: 'Home',
        keywords: 'home all docs grid files',
        icon: <GridIcon size={14} />,
        run: () => onNavigateView('all-docs'),
      },
      {
        id: 'nav:tasks',
        group: 'Navigate',
        label: 'Tasks Board',
        keywords: 'tasks kanban todo board',
        icon: <CheckCircleIcon size={14} />,
        run: () => onNavigateView('tasks'),
      },
      {
        id: 'nav:calendar',
        group: 'Navigate',
        label: 'Calendar',
        keywords: 'calendar schedule week events',
        icon: <CalendarIcon size={14} />,
        run: () => onNavigateView('calendar'),
      },
      {
        id: 'nav:reminders',
        group: 'Navigate',
        label: 'Reminders',
        keywords: 'reminders alerts due',
        icon: <BellIcon size={14} />,
        run: () => onNavigateView('reminders'),
      },
      {
        id: 'nav:focus',
        group: 'Navigate',
        label: 'Focus Timer',
        keywords: 'focus pomodoro timer countdown',
        icon: <FocusTimerIcon size={14} />,
        run: () => onNavigateView('focus'),
      },
      {
        id: 'nav:tracker',
        group: 'Navigate',
        label: 'Media Tracker',
        keywords: 'tracker movies tv books games anime shelf',
        icon: <TrackerIcon size={14} />,
        run: () => onNavigateView('tracker'),
      },
      {
        id: 'nav:connections',
        group: 'Navigate',
        label: 'Connections Graph',
        keywords: 'connections graph network links backlinks mindmap',
        icon: <NetworkGraphIcon size={14} />,
        run: () => onNavigateView('connections'),
      },
      {
        id: 'nav:curation',
        group: 'Navigate',
        label: 'Curation Dashboard',
        keywords: 'curation mood playlists wishlist bucket list goals now dashboard',
        icon: <SparklesIcon size={14} />,
        run: () => onNavigateView('curation'),
      },
      {
        id: 'nav:archived',
        group: 'Navigate',
        label: 'Archived Library',
        keywords: 'archived archive library',
        icon: <ArchiveIcon size={14} />,
        run: () => onNavigateView('archived'),
      },
      {
        id: 'nav:deleted',
        group: 'Navigate',
        label: 'Deleted / Trash',
        keywords: 'deleted trash restore bin',
        icon: <TrashIcon size={14} />,
        run: () => onNavigateView('deleted'),
      },
      {
        id: 'nav:settings',
        group: 'Navigate',
        label: 'Workspace Settings',
        keywords: 'settings preferences api keys blocks theme',
        icon: <SettingsIcon size={14} />,
        run: onOpenSettings,
      }
    );

    // Spaces
    for (const sp of spaces) {
      items.push({
        id: `space:${sp.id}`,
        group: 'Spaces',
        label: `Switch Space: ${sp.name}`,
        hint: sp.id === activeSpace.id ? 'Active' : undefined,
        keywords: `space workspace switch ${sp.name}`,
        icon: (
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              background: sp.color,
              display: 'inline-block',
            }}
          />
        ),
        run: () => onSelectSpace(sp.id),
      });
    }

    // Actions & Themes
    items.push(
      {
        id: 'layout:toggle',
        group: 'Actions & Themes',
        label:
          layoutMode === 'dock'
            ? 'Layout: Switch to Classic Sidebar'
            : 'Layout: Switch to Floating Dock',
        hint: layoutMode === 'dock' ? 'Dock Active' : 'Classic Active',
        keywords: 'layout dock classic sidebar mac floating switch style',
        icon: <SidebarLeftIcon size={14} />,
        run: () => onChangeLayoutMode(layoutMode === 'dock' ? 'classic' : 'dock'),
      },
      {
        id: 'act:focus',
        group: 'Actions & Themes',
        label: focusRunning ? 'Pause Focus Timer' : 'Start Focus Timer',
        keywords: 'focus pomodoro timer start pause resume',
        icon: <FocusTimerIcon size={14} />,
        run: onToggleFocus,
      },
      {
        id: 'act:split',
        group: 'Actions & Themes',
        label: 'Toggle Split Pane',
        hint: 'Ctrl+Shift+\\',
        keywords: 'split pane side by side',
        icon: <SplitPaneIcon size={14} />,
        run: onToggleSplit,
      },
      {
        id: 'act:sidebar',
        group: 'Actions & Themes',
        label: 'Toggle Left Sidebar',
        hint: 'Ctrl+\\',
        keywords: 'sidebar left toggle hide show',
        icon: <SidebarLeftIcon size={14} />,
        run: onToggleSidebar,
      },
      {
        id: 'act:inspector',
        group: 'Actions & Themes',
        label: 'Toggle Right Inspector',
        keywords: 'inspector outline right sidebar toggle',
        icon: <SidebarRightIcon size={14} />,
        run: onToggleInspector,
      },
      {
        id: 'theme:obsidian',
        group: 'Actions & Themes',
        label: 'Theme: Obsidian Dark',
        hint: theme === 'obsidian' ? 'Active' : undefined,
        keywords: 'theme dark obsidian appearance',
        icon: <span className="potion-cmd-swatch" style={{ background: '#14151a' }} />,
        run: () => onChangeTheme('obsidian'),
      },
      {
        id: 'theme:macos-dark',
        group: 'Actions & Themes',
        label: 'Theme: macOS Sequoia Dark',
        hint: theme === 'macos-dark' ? 'Active' : undefined,
        keywords: 'theme dark macos apple sequoia appearance',
        icon: <span className="potion-cmd-swatch" style={{ background: '#1c1c1e' }} />,
        run: () => onChangeTheme('macos-dark'),
      },
      {
        id: 'theme:macos-light',
        group: 'Actions & Themes',
        label: 'Theme: macOS Sequoia Light',
        hint: theme === 'macos-light' ? 'Active' : undefined,
        keywords: 'theme light macos apple sequoia appearance',
        icon: <span className="potion-cmd-swatch" style={{ background: '#f5f5f7' }} />,
        run: () => onChangeTheme('macos-light'),
      },
      {
        id: 'theme:catppuccin-mocha',
        group: 'Actions & Themes',
        label: 'Theme: Catppuccin Mocha',
        hint: theme === 'catppuccin-mocha' ? 'Active' : undefined,
        keywords: 'theme dark catppuccin mocha mauve pastel appearance',
        icon: <span className="potion-cmd-swatch" style={{ background: '#1e1e2e' }} />,
        run: () => onChangeTheme('catppuccin-mocha'),
      },
      {
        id: 'theme:nord',
        group: 'Actions & Themes',
        label: 'Theme: Nord Frost',
        hint: theme === 'nord' ? 'Active' : undefined,
        keywords: 'theme dark nord frost arctic appearance',
        icon: <span className="potion-cmd-swatch" style={{ background: '#2e3440' }} />,
        run: () => onChangeTheme('nord'),
      },
      {
        id: 'theme:midnight',
        group: 'Actions & Themes',
        label: 'Theme: Midnight OLED',
        hint: theme === 'midnight' ? 'Active' : undefined,
        keywords: 'theme dark midnight oled black appearance',
        icon: <span className="potion-cmd-swatch" style={{ background: '#08090c' }} />,
        run: () => onChangeTheme('midnight'),
      },
      {
        id: 'theme:cloud',
        group: 'Actions & Themes',
        label: 'Theme: Cloud Glass',
        hint: theme === 'cloud' ? 'Active' : undefined,
        keywords: 'theme light cloud glass appearance',
        icon: <span className="potion-cmd-swatch" style={{ background: '#eef2f7' }} />,
        run: () => onChangeTheme('cloud'),
      },
      {
        id: 'theme:parchment',
        group: 'Actions & Themes',
        label: 'Theme: Warm Parchment',
        hint: theme === 'parchment' ? 'Active' : undefined,
        keywords: 'theme warm parchment sepia paper appearance',
        icon: <span className="potion-cmd-swatch" style={{ background: '#f5efe4' }} />,
        run: () => onChangeTheme('parchment'),
      }
    );

    return items;
  }, [
    tree,
    spaces,
    activeSpace,
    trackerItems,
    theme,
    layoutMode,
    focusRunning,
    onOpenNote,
    onNavigateView,
    onSelectSpace,
    onChangeTheme,
    onChangeLayoutMode,
    onCreateNote,
    onCreateDailyNote,
    onCreateWhiteboard,
    onCreateDatabase,
    onCreateMoodboard,
    onCreateReader,
    onCreateKanban,
    onCreateFolder,
    onToggleSplit,
    onToggleSidebar,
    onToggleInspector,
    onToggleFocus,
    onOpenSettings,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Show top 6 recent docs + Create + Navigate + Actions
      const docs = allItems.filter((i) => i.group === 'Documents').slice(0, 6);
      const rest = allItems.filter((i) => i.group !== 'Documents');
      return [...docs, ...rest];
    }
    return allItems
      .map((item) => ({ item, score: scoreMatch(item, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item)
      .slice(0, 30);
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector('.potion-cmd-row.is-selected');
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  }, [selectedIdx]);

  const execute = (item: PaletteItem | undefined, altKey = false) => {
    if (!item) return;
    onClose();
    item.run(altKey);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      execute(filtered[selectedIdx], e.altKey);
    }
  };

  // Group filtered items preserving order
  const grouped = useMemo(() => {
    const groups: { name: string; rows: { item: PaletteItem; flatIdx: number }[] }[] = [];
    const byName = new Map<string, { item: PaletteItem; flatIdx: number }[]>();
    filtered.forEach((item, flatIdx) => {
      let arr = byName.get(item.group);
      if (!arr) {
        arr = [];
        byName.set(item.group, arr);
        groups.push({ name: item.group, rows: arr });
      }
      arr.push({ item, flatIdx });
    });
    return groups;
  }, [filtered]);

  return (
    <div className="potion-cmd-backdrop" onClick={onClose}>
      <div
        className="potion-cmd-panel"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        role="dialog"
        aria-label="Command Palette"
      >
        <div className="potion-cmd-input-row">
          <SearchIcon size={16} />
          <input
            ref={inputRef}
            type="text"
            className="potion-cmd-input"
            placeholder="Jump to note, tracker, canvas, space, or command…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <kbd className="potion-cmd-kbd">Ctrl+P</kbd>
        </div>

        <div className="potion-cmd-list" ref={listRef}>
          {grouped.length === 0 ? (
            <div className="potion-cmd-empty">No matching notes or commands</div>
          ) : (
            grouped.map((g) => (
              <div key={g.name} className="potion-cmd-group">
                <div className="potion-cmd-group-label">{g.name}</div>
                {g.rows.map(({ item, flatIdx }) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`potion-cmd-row${flatIdx === selectedIdx ? ' is-selected' : ''}`}
                    onMouseEnter={() => setSelectedIdx(flatIdx)}
                    onClick={(e) => execute(item, e.altKey)}
                  >
                    <span className="potion-cmd-icon">{item.icon}</span>
                    <span className="potion-cmd-label">{item.label}</span>
                    {item.hint && <span className="potion-cmd-hint">{item.hint}</span>}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>

        <div className="potion-cmd-footer">
          <span>
            <kbd>↑↓</kbd> Navigate
          </span>
          <span>
            <kbd>↵</kbd> Open
          </span>
          <span>
            <kbd>Alt+↵</kbd> Open in Split
          </span>
          <span>
            <kbd>Esc</kbd> Close
          </span>
        </div>
      </div>
    </div>
  );
};
