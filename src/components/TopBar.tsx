import React from 'react';
import type { NoteTab } from '../types';
import {
  CloseIcon,
  PinIcon,
  PlusIcon,
  PotionLogo,
  SidebarLeftIcon,
  SidebarRightIcon,
  WinCloseIcon,
  WinMaximizeIcon,
  WinMinimizeIcon,
  WinRestoreIcon,
} from './Icons';

interface TopBarProps {
  isElectron: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  sidebarWidth: number;
  tabs: NoteTab[];
  activeTabPath: string | null;
  maximized: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string, e: React.MouseEvent) => void;
  onNewNote: () => void;
  onWindowControl: (action: 'minimize' | 'maximize' | 'close') => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  isElectron,
  leftOpen,
  rightOpen,
  sidebarWidth,
  tabs,
  activeTabPath,
  maximized,
  onToggleLeft,
  onToggleRight,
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
        {!isElectron && <span className="potion-web-badge">Web Preview</span>}

        <button
          type="button"
          className={`potion-icon-btn${rightOpen ? ' is-active' : ''}`}
          title="Toggle Outline & Info Inspector"
          onClick={onToggleRight}
        >
          <SidebarRightIcon size={15} />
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
    </header>
  );
};
