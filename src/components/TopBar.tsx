import React, { useEffect, useRef, useState } from 'react';
import type { NoteTab } from '../types';
import {
  CalendarIcon,
  CloseIcon,
  FileTextIcon,
  FolderIcon,
  GridIcon,
  MoreHorizontalIcon,
  PinIcon,
  PlusIcon,
  PotionLogo,
  SearchIcon,
  SettingsIcon,
  SidebarLeftIcon,
  SidebarRightIcon,
  TableIcon,
  WhiteboardIcon,
  WinCloseIcon,
  WinMaximizeIcon,
  WinMinimizeIcon,
  WinRestoreIcon,
} from './Icons';

interface TopBarProps {
  isElectron: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  showHome: boolean;
  sidebarWidth: number;
  tabs: NoteTab[];
  activeTabPath: string | null;
  maximized: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleHome: () => void;
  onQuickSearch: () => void;
  onOpenSettings: () => void;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string, e: React.MouseEvent) => void;
  onNewNote: () => void;
  onNewDailyNote: () => void;
  onNewWhiteboard: () => void;
  onNewDatabase: () => void;
  onNewFolder: () => void;
  onWindowControl: (action: 'minimize' | 'maximize' | 'close') => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  isElectron,
  leftOpen,
  rightOpen,
  showHome,
  sidebarWidth,
  tabs,
  activeTabPath,
  maximized,
  onToggleLeft,
  onToggleRight,
  onToggleHome,
  onQuickSearch,
  onOpenSettings,
  onSelectTab,
  onCloseTab,
  onNewNote,
  onNewDailyNote,
  onNewWhiteboard,
  onNewDatabase,
  onNewFolder,
  onWindowControl,
}) => {
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const rightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!createMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (rightRef.current && !rightRef.current.contains(e.target as Node)) {
        setCreateMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, [createMenuOpen]);

  return (
    <header className="potion-topbar">
      <div
        className={`potion-topbar-left${leftOpen ? '' : ' is-collapsed'}`}
        style={{ width: leftOpen ? sidebarWidth : undefined }}
      >
        <div className="potion-brand-chip">
          <PotionLogo size={16} />
          {leftOpen && <span>Potion</span>}
        </div>
        <button
          type="button"
          className="potion-icon-btn"
          title="Toggle Sidebar (Ctrl+\)"
          onClick={onToggleLeft}
        >
          <SidebarLeftIcon size={15} />
        </button>
      </div>

      {/* Obsidian Multi-Tab Strip */}
      <div className="potion-tabbar" role="tablist" aria-label="Open notes">
        {tabs.map((tab) => {
          const isActive = !showHome && tab.path === activeTabPath;
          return (
            <div
              key={tab.path}
              role="tab"
              aria-selected={isActive}
              className={`potion-tab${isActive ? ' is-active' : ''}`}
              onClick={() => onSelectTab(tab.path)}
              title={tab.relPath}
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
      </div>

      {/* Top-Right Quick Noting Tools (+ dropdown, Home Grid, Search, Inspector, More) */}
      <div className="potion-topbar-right" ref={rightRef}>
        {!isElectron && <span className="potion-web-badge">Web Preview</span>}

        <button
          type="button"
          className="potion-create-btn"
          title="Create New (Document, Whiteboard, Database, Folder)"
          aria-expanded={createMenuOpen}
          onClick={() => setCreateMenuOpen((v) => !v)}
        >
          <PlusIcon size={14} />
        </button>

        <button
          type="button"
          className={`potion-icon-btn${showHome ? ' is-active' : ''}`}
          title="Home Grid View"
          onClick={onToggleHome}
        >
          <GridIcon size={15} />
        </button>

        <button
          type="button"
          className="potion-icon-btn"
          title="Quick Search (Ctrl+F)"
          onClick={onQuickSearch}
        >
          <SearchIcon size={15} />
        </button>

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

        {createMenuOpen && (
          <div className="potion-create-dropdown" role="menu">
            <button
              type="button"
              className="potion-create-item"
              onClick={() => {
                setCreateMenuOpen(false);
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
                setCreateMenuOpen(false);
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
                setCreateMenuOpen(false);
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
                setCreateMenuOpen(false);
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
                setCreateMenuOpen(false);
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
                setCreateMenuOpen(false);
                onOpenSettings();
              }}
            >
              <SettingsIcon size={14} />
              <span>Workspace Settings</span>
            </button>
          </div>
        )}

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
    </header>
  );
};
