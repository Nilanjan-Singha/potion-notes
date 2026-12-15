import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { NoteTab } from '../types';
import {
  AMBIENT_SCENES,
  ambientEngine,
  fetchYouTubeMeta,
  type AmbientChannel,
  type AmbientMix,
  type AmbientScene,
  type YouTubeSource,
} from '../utils/ambientAudio';
import { AmbientMixerPopover } from './AmbientMixerPopover';
import {
  BookOpenIcon,
  CalendarIcon,
  CloseIcon,
  FileTextIcon,
  FolderIcon,
  GridIcon,
  HeadphonesIcon,
  KanbanIcon,
  MicIcon,
  MoodboardIcon,
  MoreHorizontalIcon,
  PinIcon,
  PlusIcon,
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
  const [ambPos, setAmbPos] = useState<{ top: number; right: number } | null>(null);
  const [ambPlaying, setAmbPlaying] = useState(false);
  const [ambScene, setAmbScene] = useState<AmbientScene>(AMBIENT_SCENES[0]);
  const [ytSource, setYtSource] = useState<YouTubeSource>({
    type: 'video',
    id: AMBIENT_SCENES[0].youtubeId,
    label: AMBIENT_SCENES[0].name,
  });
  const [ytMounted, setYtMounted] = useState(false);
  const [ambVol, setAmbVol] = useState(0.65);
  const [ambMix, setAmbMix] = useState<AmbientMix>({ ...AMBIENT_SCENES[0].mix });
  const ghostBtnRef = useRef<HTMLButtonElement>(null);
  const rightNewBtnRef = useRef<HTMLButtonElement>(null);
  const ambBtnRef = useRef<HTMLButtonElement>(null);
  const ytFrameRef = useRef<HTMLIFrameElement>(null);

  const sendYtCmd = (func: string, args: unknown[] = []) => {
    try {
      ytFrameRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*'
      );
    } catch {
      // ignore cross-origin before iframe mounts
    }
  };

  useEffect(() => {
    if (!createMenuPos && !ambPos) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreateMenuPos(null);
        setAmbPos(null);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [createMenuPos, ambPos]);

  const ytWatchUrl = (src: YouTubeSource) =>
    src.type === 'playlist'
      ? `https://www.youtube.com/playlist?list=${encodeURIComponent(src.id)}`
      : `https://www.youtube.com/watch?v=${encodeURIComponent(src.id)}`;

  const nativeYt = (payload: {
    action: 'load' | 'play' | 'pause' | 'volume' | 'stop';
    url?: string;
    volume?: number;
  }) => {
    const fn = (
      window as unknown as {
        potion?: { ytControl?: (p: typeof payload) => Promise<unknown> };
      }
    ).potion?.ytControl;
    if (isElectron && fn) {
      void fn(payload);
      return true;
    }
    return false;
  };

  const toggleAmbPlay = () => {
    if (ambPlaying) {
      ambientEngine.pause();
      if (!nativeYt({ action: 'pause' })) sendYtCmd('pauseVideo');
      setAmbPlaying(false);
    } else {
      ambientEngine.setMasterVolume(ambVol);
      ambientEngine.applyMix(ambMix);
      ambientEngine.start();
      if (!nativeYt({ action: 'load', url: ytWatchUrl(ytSource), volume: ambVol })) {
        setYtMounted(true);
        sendYtCmd('setVolume', [Math.round(ambVol * 100)]);
        sendYtCmd('playVideo');
      }
      setAmbPlaying(true);
    }
  };

  const selectAmbScene = (sc: AmbientScene) => {
    const nextSrc: YouTubeSource = { type: 'video', id: sc.youtubeId, label: sc.name };
    setAmbScene(sc);
    setYtSource(nextSrc);
    const nextMix = { ...sc.mix };
    setAmbMix(nextMix);
    ambientEngine.applyMix(nextMix);
    ambientEngine.setMasterVolume(ambVol);
    ambientEngine.start();
    if (!nativeYt({ action: 'load', url: ytWatchUrl(nextSrc), volume: ambVol })) {
      setYtMounted(true);
    }
    setAmbPlaying(true);
  };

  const loadCustomYouTube = (src: YouTubeSource) => {
    const initial: YouTubeSource = {
      ...src,
      thumbnailUrl:
        src.type === 'video'
          ? `https://i.ytimg.com/vi/${encodeURIComponent(src.id)}/hqdefault.jpg`
          : undefined,
    };
    setYtSource(initial);
    ambientEngine.setMasterVolume(ambVol);
    ambientEngine.applyMix(ambMix);
    ambientEngine.start();
    if (!nativeYt({ action: 'load', url: ytWatchUrl(initial), volume: ambVol })) {
      setYtMounted(true);
    }
    setAmbPlaying(true);

    void fetchYouTubeMeta(initial).then((meta) => {
      setYtSource((cur) =>
        cur.id === initial.id && cur.type === initial.type ? { ...cur, ...meta } : cur
      );
    });
  };

  const shuffleAmbScene = () => {
    const others = AMBIENT_SCENES.filter((s) => s.id !== ambScene.id);
    const pick = others[Math.floor(Math.random() * others.length)] || AMBIENT_SCENES[0];
    selectAmbScene(pick);
  };

  const changeAmbVol = (v: number) => {
    setAmbVol(v);
    ambientEngine.setMasterVolume(v);
    if (!nativeYt({ action: 'volume', volume: v })) {
      sendYtCmd('setVolume', [Math.round(v * 100)]);
    }
  };

  const changeAmbChannel = (ch: AmbientChannel, val: number) => {
    setAmbMix((prev) => ({ ...prev, [ch]: val }));
    ambientEngine.setChannel(ch, val);
    if (!ambPlaying && val > 0) {
      ambientEngine.setMasterVolume(ambVol);
      ambientEngine.start();
      setAmbPlaying(true);
    }
  };

  const ytEmbedUrl =
    ytSource.type === 'playlist'
      ? `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(
          ytSource.id
        )}&autoplay=1&loop=1&enablejsapi=1`
      : `https://www.youtube.com/embed/${encodeURIComponent(
          ytSource.id
        )}?autoplay=1&loop=1&playlist=${encodeURIComponent(ytSource.id)}&enablejsapi=1`;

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
          title="Potion — Go to All Docs"
          onClick={onToggleHome}
        >
          <span className="potion-brand-wordmark">Potion</span>
        </button>
        <button
          type="button"
          className="potion-icon-btn"
          title="Toggle Sidebar (Ctrl+\)"
          onClick={onToggleLeft}
        >
          <SidebarLeftIcon size={15} />
        </button>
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
          ref={ambBtnRef}
          type="button"
          className={`potion-icon-btn${ambPlaying || ambPos ? ' is-active' : ''}`}
          title={ambPlaying ? `Ambient Soundscape: ${ambScene.name}` : 'Ambient Soundscapes & Focus Mixer'}
          onClick={() => {
            if (ambPos) {
              setAmbPos(null);
            } else if (ambBtnRef.current) {
              const r = ambBtnRef.current.getBoundingClientRect();
              setAmbPos({ top: r.bottom + 8, right: Math.max(12, window.innerWidth - r.right) });
            }
          }}
        >
          <HeadphonesIcon size={15} />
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

      {/* Persistent Background YouTube Audio Engine (Browser Webapp fallback; Electron uses native hidden BrowserWindow) */}
      {!isElectron && ytMounted && (
        <iframe
          ref={ytFrameRef}
          key={`${ytSource.type}:${ytSource.id}`}
          src={ytEmbedUrl}
          title="Lofi Audio"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; picture-in-picture"
          style={{
            position: 'fixed',
            left: -9999,
            top: -9999,
            width: 240,
            height: 135,
            opacity: 0.01,
            pointerEvents: 'none',
            border: 0,
          }}
          onLoad={() => {
            sendYtCmd('setVolume', [Math.round(ambVol * 100)]);
            if (!ambPlaying) sendYtCmd('pauseVideo');
          }}
        />
      )}

      {/* Portaled Theme-Matched Lofi Center Popover */}
      {ambPos &&
        createPortal(
          <div className="potion-context-backdrop" onClick={() => setAmbPos(null)}>
            <div
              style={{
                position: 'fixed',
                top: ambPos.top,
                right: ambPos.right,
                zIndex: 9999,
              }}
            >
              <AmbientMixerPopover
                playing={ambPlaying}
                scene={ambScene}
                ytSource={ytSource}
                volume={ambVol}
                mix={ambMix}
                onTogglePlay={toggleAmbPlay}
                onSelectScene={selectAmbScene}
                onShuffleScene={shuffleAmbScene}
                onLoadYouTube={loadCustomYouTube}
                onChangeVolume={changeAmbVol}
                onChangeChannel={changeAmbChannel}
                onResetMix={() => {
                  const zero: AmbientMix = {
                    rain: 0,
                    fireplace: 0,
                    wind: 0,
                    waves: 0,
                    river: 0,
                    noise: 0,
                  };
                  setAmbMix(zero);
                  ambientEngine.applyMix(zero);
                }}
              />
            </div>
          </div>,
          document.body
        )}
    </header>
  );
};
