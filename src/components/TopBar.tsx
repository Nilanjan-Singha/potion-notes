import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { NoteTab } from '../types';
import {
  BookOpenIcon,
  CalendarIcon,
  CloseIcon,
  DockIcon,
  FileTextIcon,
  FolderIcon,
  GridIcon,
  KanbanIcon,
  MicIcon,
  MoodboardIcon,
  MoreHorizontalIcon,
  PinIcon,
  PlusIcon,
  PotionLogo,
  SearchIcon,
  SettingsIcon,
  SidebarLeftIcon,
  SidebarRightIcon,
  SplitPaneIcon,
  TableIcon,
  WhiteboardIcon,
  WinCloseIcon,
  WinMaximizeIcon,
  WinMinimizeIcon,
  WinRestoreIcon,
} from './Icons';

interface TopBarProps {
  isElectron: boolean;
  isDockLayout: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  splitOpen: boolean;
  showHome: boolean;
  sidebarWidth: number;
  tabs: NoteTab[];
  activeTabPath: string | null;
  maximized: boolean;
  dictationState?: 'idle' | 'listening' | 'transcribing';
  onToggleDictation?: () => void;
  onToggleDock: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleSplit: () => void;
  onToggleHome: () => void;
  onQuickSearch: () => void;
  onOpenSettings: () => void;
  onSelectTab: (path: string, altKey?: boolean) => void;
  onCloseTab: (path: string, e: React.MouseEvent) => void;
  onNewNote: () => void;
  onNewDailyNote: () => void;
  onNewWhiteboard: () => void;
  onNewDatabase: () => void;
  onNewMoodboard: () => void;
  onNewReader: () => void;
  onNewKanban: () => void;
  onNewFolder: () => void;
  onWindowControl: (action: 'minimize' | 'maximize' | 'close') => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  isElectron,
  isDockLayout,
  leftOpen,
  rightOpen,
  splitOpen,
  showHome,
  sidebarWidth,
  tabs,
  activeTabPath,
  maximized,
  dictationState = 'idle',
  onToggleDictation,
  onToggleDock,
  onToggleLeft,
  onToggleRight,
  onToggleSplit,
  onToggleHome,
  onQuickSearch,
  onOpenSettings,
  onSelectTab,
  onCloseTab,
  onNewNote,
  onNewDailyNote,
  onNewWhiteboard,
  onNewDatabase,
  onNewMoodboard,
  onNewReader,
  onNewKanban,
  onNewFolder,
  onWindowControl,
}) => {
  const [createMenuPos, setCreateMenuPos] = useState<{ top: number; left: number } | null>(null);
  const ghostBtnRef = useRef<HTMLButtonElement>(null);
  const rightNewBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!createMenuPos) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreateMenuPos(null);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [createMenuPos]);

  const openMenuAt = (el: HTMLElement | null) => {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const left = Math.min(rect.left, window.innerWidth - 230);
    setCreateMenuPos({ top: rect.bottom + 6, left: Math.max(8, left) });
  };

  return (
    <header className="potion-topbar">
      <div
        className={`potion-topbar-left${leftOpen ? '' : ' is-collapsed'}`}
        style={{ width: leftOpen ? sidebarWidth : undefined }}
      >
        <button
          type="button"
          className="potion-brand-chip"
          title="Potion — Go to Dashboard"
          onClick={onToggleHome}
        >
          <PotionLogo size={20} className="potion-brand-logo" />
          <span className="potion-brand-wordmark">Potion</span>
        </button>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
          {leftOpen && !isDockLayout && (
            <button
              type="button"
              className="potion-icon-btn"
              title="Switch to Dock View"
              onClick={onToggleDock}
            >
              <DockIcon size={15} />
            </button>
          )}
          <button
            type="button"
            className="potion-icon-btn"
            title={isDockLayout ? 'Switch to Sidebar View' : 'Toggle Sidebar (Ctrl+\\)'}
            onClick={onToggleLeft}
          >
            <SidebarLeftIcon size={15} />
          </button>
        </div>
      </div>

      {/* Obsidian Multi-Tab Strip + Hover Dotted '+' New Potion Tab */}
      <div className="potion-tabbar" role="tablist" aria-label="Open notes">
        {tabs.map((tab) => {
          const isActive = !showHome && tab.path === activeTabPath;
          return (
            <div
              key={tab.path}
              role="tab"
              aria-selected={isActive}
              className={`potion-tab${isActive ? ' is-active' : ''}`}
              onClick={(e) => onSelectTab(tab.path, e.altKey)}
              title={`${tab.relPath} (Alt+Click to open in Split Pane)`}
            >
              {tab.pinned && <PinIcon size={11} />}
              <span className="potion-tab-title">{tab.name}</span>
              {!tab.pinned && (
                <button
                  type="button"
                  className="potion-tab-close"
                  aria-label={`Close ${tab.name}`}
                  onClick={(e) => onCloseTab(tab.path, e)}
                >
                  <CloseIcon size={11} />
                </button>
              )}
            </div>
          );
        })}

        {/* Dotted ghost tab right next to the open docs */}
        <div className="potion-tab-ghost-wrap">
          <button
            ref={ghostBtnRef}
            type="button"
            className={`potion-tab-ghost${createMenuPos ? ' is-open' : ''}`}
            title="Create new Document, Whiteboard, Database, or Daily Note"
            onClick={() => {
              if (createMenuPos) setCreateMenuPos(null);
              else openMenuAt(ghostBtnRef.current);
            }}
          >
            <PlusIcon size={12} />
            <span>New</span>
          </button>
        </div>
      </div>

      {/* Clean Top-Right Utility Bar (all canvases live under + New) */}
      <div className="potion-topbar-right">
        <button
          ref={rightNewBtnRef}
          type="button"
          className="potion-quick-tool-btn is-primary"
          title="Create New Document, Whiteboard, Database, Moodboard, Reader, or Folder"
          onClick={() => openMenuAt(rightNewBtnRef.current)}
        >
          <PlusIcon size={13} />
          <span>New</span>
        </button>

        <button
          type="button"
          className={`potion-icon-btn${showHome ? ' is-active' : ''}`}
          title="All Docs (Home)"
          onClick={onToggleHome}
        >
          <GridIcon size={15} />
        </button>

        <button
          type="button"
          className="potion-icon-btn"
          title="Command Palette (Ctrl+P)"
          onClick={onQuickSearch}
        >
          <SearchIcon size={15} />
        </button>

        <button
          type="button"
          className={`potion-icon-btn${splitOpen ? ' is-active' : ''}`}
          title="Toggle Split Pane (Ctrl+Shift+\)"
          onClick={onToggleSplit}
        >
          <SplitPaneIcon size={15} />
        </button>

        <button
          type="button"
          className="potion-icon-btn"
          title="New PDF & Article Reader"
          onClick={onNewReader}
        >
          <BookOpenIcon size={15} />
        </button>

        {onToggleDictation && (
          <button
            type="button"
            className={`potion-icon-btn potion-mic-btn${
              dictationState === 'listening'
                ? ' is-recording'
                : dictationState === 'transcribing'
                ? ' is-active'
                : ''
            }`}
            title={
              dictationState === 'listening'
                ? 'Stop Voice Dictation'
                : dictationState === 'transcribing'
                ? 'Transcribing audio…'
                : 'Start Voice Dictation'
            }
            aria-label="Voice Dictation"
            onClick={onToggleDictation}
          >
            <MicIcon size={15} />
            {dictationState === 'listening' && <span className="potion-mic-rec-dot" />}
          </button>
        )}

        <button
          type="button"
          className={`potion-icon-btn${rightOpen ? ' is-active' : ''}`}
          title="Toggle Outline & Info Inspector"
          onClick={onToggleRight}
        >
          <SidebarRightIcon size={15} />
        </button>

        <button
          type="button"
          className="potion-icon-btn"
          title="Settings"
          onClick={onOpenSettings}
        >
          <MoreHorizontalIcon size={15} />
        </button>

        {isElectron && (
          <div className="potion-win-controls">
            <button
              type="button"
              className="potion-win-btn"
              aria-label="Minimize"
              onClick={() => onWindowControl('minimize')}
            >
              <WinMinimizeIcon />
            </button>
            <button
              type="button"
              className="potion-win-btn"
              aria-label={maximized ? 'Restore' : 'Maximize'}
              onClick={() => onWindowControl('maximize')}
            >
              {maximized ? <WinRestoreIcon /> : <WinMaximizeIcon />}
            </button>
            <button
              type="button"
              className="potion-win-btn is-close"
              aria-label="Close"
              onClick={() => onWindowControl('close')}
            >
              <WinCloseIcon />
            </button>
          </div>
        )}
      </div>

      {/* Portaled Create New Dropdown Menu (never clipped!) */}
      {createMenuPos &&
        createPortal(
          <div
            className="potion-context-backdrop"
            onClick={() => setCreateMenuPos(null)}
          >
            <div
              className="potion-create-dropdown"
              style={{
                position: 'fixed',
                top: createMenuPos.top,
                left: createMenuPos.left,
                right: 'auto',
                zIndex: 9999,
              }}
              role="menu"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="potion-create-item"
                onClick={() => {
                  setCreateMenuPos(null);
                  onNewNote();
                }}
              >
                <span className="potion-create-icon c-doc">
                  <FileTextIcon size={13} />
                </span>
                <span>Document</span>
              </button>

              <button
                type="button"
                className="potion-create-item"
                onClick={() => {
                  setCreateMenuPos(null);
                  onNewDailyNote();
                }}
              >
                <span className="potion-create-icon c-daily">
                  <CalendarIcon size={13} />
                </span>
                <span>Daily Note</span>
              </button>

              <button
                type="button"
                className="potion-create-item"
                onClick={() => {
                  setCreateMenuPos(null);
                  onNewDatabase();
                }}
              >
                <span className="potion-create-icon c-db">
                  <TableIcon size={13} />
                </span>
                <span>Database Table</span>
              </button>

              <button
                type="button"
                className="potion-create-item"
                onClick={() => {
                  setCreateMenuPos(null);
                  onNewWhiteboard();
                }}
              >
                <span className="potion-create-icon c-board">
                  <WhiteboardIcon size={13} />
                </span>
                <span>Whiteboard</span>
              </button>

              <button
                type="button"
                className="potion-create-item"
                onClick={() => {
                  setCreateMenuPos(null);
                  onNewMoodboard();
                }}
              >
                <span className="potion-create-icon c-mood">
                  <MoodboardIcon size={13} />
                </span>
                <span>Moodboard</span>
              </button>

              <button
                type="button"
                className="potion-create-item"
                onClick={() => {
                  setCreateMenuPos(null);
                  onNewReader();
                }}
              >
                <span className="potion-create-icon c-reader">
                  <BookOpenIcon size={13} />
                </span>
                <span>PDF / Article Reader</span>
              </button>

              <button
                type="button"
                className="potion-create-item"
                onClick={() => {
                  setCreateMenuPos(null);
                  onNewKanban();
                }}
              >
                <span className="potion-create-icon c-kanban">
                  <KanbanIcon size={13} />
                </span>
                <span>Kanban Board</span>
              </button>

              <button
                type="button"
                className="potion-create-item"
                onClick={() => {
                  setCreateMenuPos(null);
                  onNewFolder();
                }}
              >
                <span className="potion-create-icon c-folder">
                  <FolderIcon size={13} />
                </span>
                <span>Folder</span>
              </button>

              <div className="potion-menu-sep" />

              <button
                type="button"
                className="potion-create-item"
                onClick={() => {
                  setCreateMenuPos(null);
                  onOpenSettings();
                }}
              >
                <SettingsIcon size={14} />
                <span>Workspace Settings</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </header>
  );
};
