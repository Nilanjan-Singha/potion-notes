import React, { useState } from 'react';
import type { PotionSpace, VaultNode, WorkspaceView } from '../types';
import { formatClock, type FocusTimerState } from '../hooks/useFocusTimer';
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
  SparklesIcon,
  SidebarLeftIcon,
  StarIcon,
  TableIcon,
  TrackerIcon,
  TrashIcon,
  WhiteboardIcon,
} from './Icons';

interface FloatingDockProps {
  spaces: PotionSpace[];
  activeSpace: PotionSpace;
  activeView: WorkspaceView;
  tree: VaultNode[];
  bookmarks: string[];
  taskCount: number;
  reminderCount: number;
  trackerCount: number;
  archivedCount: number;
  deletedCount: number;
  focusTimer: FocusTimerState;
  onSelectView: (view: WorkspaceView) => void;
  onSelectSpace: (spaceId: string) => void;
  onOpenNote: (path: string) => void;
  onNewNote: () => void;
  onNewDailyNote: () => void;
  onNewWhiteboard: () => void;
  onNewDatabase: () => void;
  onNewMoodboard: () => void;
  onNewReader: () => void;
  onNewKanban: () => void;
  onNewFolder: () => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  onSwitchToClassic: () => void;
}

export const FloatingDock: React.FC<FloatingDockProps> = ({
  spaces,
  activeSpace,
  activeView,
  bookmarks,
  taskCount,
  reminderCount,
  trackerCount,
  archivedCount,
  deletedCount,
  focusTimer,
  onSelectView,
  onSelectSpace,
  onOpenNote,
  onNewNote,
  onNewDailyNote,
  onNewWhiteboard,
  onNewDatabase,
  onNewMoodboard,
  onNewReader,
  onNewKanban,
  onNewFolder,
  onOpenPalette,
  onOpenSettings,
  onSwitchToClassic,
}) => {
  const [popover, setPopover] = useState<'none' | 'spaces' | 'new' | 'library'>('none');

  const togglePopover = (p: 'spaces' | 'new' | 'library') => {
    setPopover((cur) => (cur === p ? 'none' : p));
  };

  return (
    <>
      {popover !== 'none' && (
        <div className="potion-dock-backdrop" onClick={() => setPopover('none')} />
      )}

      <nav className="potion-dock-wrap" aria-label="Potion Dock">
        {/* Floating Popovers above the Dock */}
        {popover === 'spaces' && (
          <div className="potion-dock-popover" style={{ left: 8 }}>
            <div className="potion-dock-pop-title">Spaces</div>
            {spaces.map((sp) => (
              <button
                key={sp.id}
                type="button"
                className={`potion-dock-pop-item${sp.id === activeSpace.id ? ' is-active' : ''}`}
                onClick={() => {
                  onSelectSpace(sp.id);
                  setPopover('none');
                }}
              >
                <span className="potion-folder-dot" style={{ background: sp.color }} />
                <span>{sp.name}</span>
              </button>
            ))}
          </div>
        )}

        {popover === 'library' && (
          <div className="potion-dock-popover" style={{ right: 112 }}>
            <div className="potion-dock-pop-title">Library</div>
            <button
              type="button"
              className="potion-dock-pop-item"
              onClick={() => {
                onSelectView('archived');
                setPopover('none');
              }}
            >
              <ArchiveIcon size={13} />
              <span style={{ flex: 1 }}>Archived</span>
              <span className="potion-count-badge">{archivedCount}</span>
            </button>
            <button
              type="button"
              className="potion-dock-pop-item"
              onClick={() => {
                onSelectView('deleted');
                setPopover('none');
              }}
            >
              <TrashIcon size={13} />
              <span style={{ flex: 1 }}>Deleted</span>
              <span className="potion-count-badge">{deletedCount}</span>
            </button>
            {bookmarks.length > 0 && (
              <>
                <div className="potion-menu-sep" />
                <div className="potion-dock-pop-title">Favourites</div>
                {bookmarks.slice(0, 6).map((bp) => {
                  const name = bp.split(/[\\/]/).pop()?.replace(/\.md$/i, '') || bp;
                  return (
                    <button
                      key={bp}
                      type="button"
                      className="potion-dock-pop-item"
                      onClick={() => {
                        onOpenNote(bp);
                        setPopover('none');
                      }}
                    >
                      <StarIcon size={12} filled />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {name}
                      </span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        )}

        {popover === 'new' && (
          <div className="potion-dock-popover" style={{ right: 72 }}>
            <div className="potion-dock-pop-title">Create New</div>
            <button
              type="button"
              className="potion-dock-pop-item"
              onClick={() => {
                setPopover('none');
                onNewNote();
              }}
            >
              <FileTextIcon size={13} /> <span>Document</span>
            </button>
            <button
              type="button"
              className="potion-dock-pop-item"
              onClick={() => {
                setPopover('none');
                onNewDailyNote();
              }}
            >
              <CalendarIcon size={13} /> <span>Daily Note</span>
            </button>
            <button
              type="button"
              className="potion-dock-pop-item"
              onClick={() => {
                setPopover('none');
                onNewWhiteboard();
              }}
            >
              <WhiteboardIcon size={13} /> <span>Whiteboard</span>
            </button>
            <button
              type="button"
              className="potion-dock-pop-item"
              onClick={() => {
                setPopover('none');
                onNewDatabase();
              }}
            >
              <TableIcon size={13} /> <span>Database Table</span>
            </button>
            <button
              type="button"
              className="potion-dock-pop-item"
              onClick={() => {
                setPopover('none');
                onNewMoodboard();
              }}
            >
              <MoodboardIcon size={13} /> <span>Moodboard</span>
            </button>
            <button
              type="button"
              className="potion-dock-pop-item"
              onClick={() => {
                setPopover('none');
                onNewReader();
              }}
            >
              <BookOpenIcon size={13} /> <span>PDF / Article Reader</span>
            </button>
            <button
              type="button"
              className="potion-dock-pop-item"
              onClick={() => {
                setPopover('none');
                onNewKanban();
              }}
            >
              <KanbanIcon size={13} /> <span>Kanban Board</span>
            </button>
            <button
              type="button"
              className="potion-dock-pop-item"
              onClick={() => {
                setPopover('none');
                onNewFolder();
              }}
            >
              <FolderIcon size={13} /> <span>Folder</span>
            </button>
          </div>
        )}

        {/* macOS Liquid-Glass Dock Bar */}
        <div className="potion-dock">
          {/* Active Space Switcher */}
          <button
            type="button"
            className="potion-dock-item"
            data-label={`Space: ${activeSpace.name}`}
            onClick={() => togglePopover('spaces')}
          >
            <span
              className="potion-dock-space-orb"
              style={{ background: activeSpace.color }}
            />
          </button>

          <div className="potion-dock-sep" />

          <button
            type="button"
            className={`potion-dock-item${activeView === 'all-docs' ? ' is-active' : ''}`}
            data-label="All Docs"
            onClick={() => {
              setPopover('none');
              onSelectView('all-docs');
            }}
          >
            <GridIcon size={18} />
          </button>

          <button
            type="button"
            className={`potion-dock-item${activeView === 'curation' ? ' is-active' : ''}`}
            data-label="Curation"
            onClick={() => {
              setPopover('none');
              onSelectView('curation');
            }}
          >
            <SparklesIcon size={18} />
          </button>

          <button
            type="button"
            className={`potion-dock-item${activeView === 'tasks' ? ' is-active' : ''}`}
            data-label="Tasks"
            onClick={() => {
              setPopover('none');
              onSelectView('tasks');
            }}
          >
            <CheckCircleIcon size={18} />
            {taskCount > 0 && <span className="potion-dock-badge">{taskCount}</span>}
          </button>

          <button
            type="button"
            className={`potion-dock-item${activeView === 'calendar' ? ' is-active' : ''}`}
            data-label="Calendar"
            onClick={() => {
              setPopover('none');
              onSelectView('calendar');
            }}
          >
            <CalendarIcon size={18} />
          </button>

          <button
            type="button"
            className={`potion-dock-item${activeView === 'reminders' ? ' is-active' : ''}`}
            data-label="Reminders"
            onClick={() => {
              setPopover('none');
              onSelectView('reminders');
            }}
          >
            <BellIcon size={18} />
            {reminderCount > 0 && <span className="potion-dock-badge">{reminderCount}</span>}
          </button>

          <button
            type="button"
            className={`potion-dock-item${activeView === 'focus' ? ' is-active' : ''}${
              focusTimer.status !== 'idle' ? ' has-timer' : ''
            }`}
            data-label={
              focusTimer.status !== 'idle'
                ? `Focus (${formatClock(focusTimer.remainingSeconds)})`
                : 'Focus'
            }
            onClick={() => {
              setPopover('none');
              onSelectView('focus');
            }}
          >
            {focusTimer.status !== 'idle' ? (
              <span className="potion-dock-timer-pill">
                <span
                  className={`potion-nothing-led${
                    focusTimer.status === 'running' ? ' is-blinking' : ' is-lit'
                  }`}
                />
                <span>{formatClock(focusTimer.remainingSeconds)}</span>
              </span>
            ) : (
              <FocusTimerIcon size={18} />
            )}
          </button>

          <button
            type="button"
            className={`potion-dock-item${activeView === 'tracker' ? ' is-active' : ''}`}
            data-label="Tracker"
            onClick={() => {
              setPopover('none');
              onSelectView('tracker');
            }}
          >
            <TrackerIcon size={18} />
            {trackerCount > 0 && <span className="potion-dock-badge">{trackerCount}</span>}
          </button>

          <button
            type="button"
            className={`potion-dock-item${activeView === 'connections' ? ' is-active' : ''}`}
            data-label="Connections"
            onClick={() => {
              setPopover('none');
              onSelectView('connections');
            }}
          >
            <NetworkGraphIcon size={18} />
          </button>

          <div className="potion-dock-sep" />

          <button
            type="button"
            className={`potion-dock-item${
              popover === 'library' || activeView === 'archived' || activeView === 'deleted'
                ? ' is-active'
                : ''
            }`}
            data-label="Library & Favourites"
            onClick={() => togglePopover('library')}
          >
            <ArchiveIcon size={17} />
          </button>

          <button
            type="button"
            className={`potion-dock-item is-accent${popover === 'new' ? ' is-active' : ''}`}
            data-label="New Canvas / Note"
            onClick={() => togglePopover('new')}
          >
            <PlusIcon size={18} />
          </button>

          <button
            type="button"
            className="potion-dock-item"
            data-label="Command Palette (Ctrl+P)"
            onClick={() => {
              setPopover('none');
              onOpenPalette();
            }}
          >
            <SearchIcon size={17} />
          </button>

          <button
            type="button"
            className="potion-dock-item"
            data-label="Settings"
            onClick={() => {
              setPopover('none');
              onOpenSettings();
            }}
          >
            <SettingsIcon size={17} />
          </button>

          <button
            type="button"
            className="potion-dock-item"
            data-label="Switch to Classic Sidebar"
            onClick={() => {
              setPopover('none');
              onSwitchToClassic();
            }}
          >
            <SidebarLeftIcon size={17} />
          </button>
        </div>
      </nav>
    </>
  );
};
