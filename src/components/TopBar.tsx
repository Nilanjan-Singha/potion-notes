import React from 'react';
import type { NoteTab } from '../types';
import {
  BookmarkIcon,
  CalendarIcon,
  CloseIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SidebarLeftIcon,
  SidebarRightIcon,
  WinCloseIcon,
  WinMaximizeIcon,
  WinMinimizeIcon,
  WinRestoreIcon,
} from './Icons';

interface TopBarProps {
  leftOpen: boolean;
  rightOpen: boolean;
  sidebarWidth: number;
  sidebarPanel: 'search' | 'bookmarks';
  tabs: NoteTab[];
  activeTabPath: string | null;
  maximized: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onSelectSidebarPanel: (panel: 'search' | 'bookmarks') => void;
  onOpenDailyNote: () => void;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string, e: React.MouseEvent) => void;
  onNewNote: () => void;
  onWindowControl: (action: 'minimize' | 'maximize' | 'close') => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  leftOpen,
  rightOpen,
  sidebarWidth,
  sidebarPanel,
  tabs,
  activeTabPath,
  maximized,
  onToggleLeft,
  onToggleRight,
  onSelectSidebarPanel,
  onOpenDailyNote,
  onSelectTab,
  onCloseTab,
  onNewNote,
  onWindowControl,
}) => {
  return (
    <header className="potion-topbar">
      <div
        className={`potion-topbar-left${leftOpen ? '' : ' is-collapsed'}`}
        style={{ width: leftOpen ? sidebarWidth : undefined }}
      >
        <div className="potion-ribbon-icons">
          {leftOpen && (
            <>
              <button
                type="button"
                className="potion-icon-btn"
                title="Today's Daily Note"
                onClick={onOpenDailyNote}
              >
                <CalendarIcon size={15} />
              </button>
              <button
                type="button"
                className={`potion-icon-btn${sidebarPanel === 'bookmarks' ? ' is-active' : ''}`}
                title="Bookmarks"
                onClick={() => onSelectSidebarPanel('bookmarks')}
              >
                <BookmarkIcon size={15} />
              </button>
              <button
                type="button"
                className={`potion-icon-btn${sidebarPanel === 'search' ? ' is-active' : ''}`}
                title="Search Vault (Ctrl+F)"
                onClick={() => onSelectSidebarPanel('search')}
              >
                <SearchIcon size={15} />
              </button>
            </>
          )}
        </div>
        <button
          type="button"
          className="potion-icon-btn"
          title="Toggle Left Sidebar (Ctrl+\)"
          onClick={onToggleLeft}
        >
          <SidebarLeftIcon size={15} />
        </button>
      </div>

      <div className="potion-tabbar" role="tablist" aria-label="Open notes">
        {tabs.map((tab) => {
          const isActive = tab.path === activeTabPath;
          return (
            <div
              key={tab.path}
              role="tab"
              aria-selected={isActive}
              className={`potion-tab${isActive ? ' is-active' : ''}`}
              onClick={() => onSelectTab(tab.path)}
              title={tab.relPath}
            >
              {tab.pinned && (
                <span className="potion-tab-pin" title="Pinned">
                  <PinIcon size={11} />
                </span>
              )}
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

        <button
          type="button"
          className="potion-icon-btn potion-tab-add"
          title="New Note (Ctrl+N)"
          onClick={onNewNote}
        >
          <PlusIcon size={14} />
        </button>
      </div>

      <div className="potion-topbar-right">
        <button
          type="button"
          className={`potion-icon-btn${rightOpen ? ' is-active' : ''}`}
          title="Toggle Outline & Info Panel"
          onClick={onToggleRight}
        >
          <SidebarRightIcon size={15} />
        </button>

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
      </div>
    </header>
  );
};
