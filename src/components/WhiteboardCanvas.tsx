import React, { useEffect, useRef, useState } from 'react';
import { Excalidraw, WelcomeScreen } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type { NoteTab, NoteViewMode, PotionTheme, WhiteboardSceneData } from '../types';
import {
  EditPencilIcon,
  FolderIcon,
  PinIcon,
  PreviewEyeIcon,
  StarIcon,
  WhiteboardIcon,
} from './Icons';

interface WhiteboardCanvasProps {
  tab: NoteTab;
  theme: PotionTheme;
  isStarred: boolean;
  onChangeMode: (mode: NoteViewMode) => void;
  onChangeScene: (scene: WhiteboardSceneData) => void;
  onRenameBoard: (newTitle: string) => Promise<void>;
  onTogglePin: () => void;
  onToggleStar: () => void;
}

export const WhiteboardCanvas: React.FC<WhiteboardCanvasProps> = ({
  tab,
  theme,
  isStarred,
  onChangeMode,
  onChangeScene,
  onRenameBoard,
  onTogglePin,
  onToggleStar,
}) => {
  const [titleDraft, setTitleDraft] = useState(tab.name);
  const lastSerializedRef = useRef<string>('');

  useEffect(() => {
    setTitleDraft(tab.name);
    lastSerializedRef.current = JSON.stringify(tab.whiteboardData?.elements || []);
  }, [tab.path, tab.name]);

  const segments = tab.relPath.replace(/\.(md|markdown|txt)$/i, '').split('/').filter(Boolean);
  const folderSegments = segments.slice(0, -1);
  const excalidrawTheme = theme === 'obsidian' ? 'dark' : 'light';
  const defaultBg =
    theme === 'obsidian' ? '#f8f9fa' : theme === 'parchment' ? '#fbf8f2' : '#ffffff';

  const commitTitle = () => {
    const clean = titleDraft.trim();
    if (clean && clean !== tab.name) {
      void onRenameBoard(clean);
    } else {
      setTitleDraft(tab.name);
    }
  };

  return (
    <main className="potion-workspace potion-whiteboard-workspace">
      {/* Slim Header Bar */}
      <div className="potion-note-bar potion-whiteboard-bar">
        <div className="potion-breadcrumb" title={tab.relPath}>
          {folderSegments.map((seg, i) => (
            <React.Fragment key={`${seg}-${i}`}>
              <FolderIcon size={12} />
              <span>{seg}</span>
              <span className="potion-breadcrumb-sep">/</span>
            </React.Fragment>
          ))}
          <WhiteboardIcon size={13} />
          <input
            type="text"
            className="potion-wb-title-inline"
            value={titleDraft}
            aria-label="Whiteboard title"
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </div>

        <div className="potion-note-controls">
          <div className="potion-mode-switch" role="group" aria-label="Whiteboard mode">
            <button
              type="button"
              className={`potion-mode-btn${tab.mode === 'edit' ? ' is-active' : ''}`}
              title="Draw / Edit Mode (Ctrl+E)"
              onClick={() => onChangeMode('edit')}
            >
              <EditPencilIcon size={13} />
              <span>Draw</span>
            </button>
            <button
              type="button"
              className={`potion-mode-btn${tab.mode === 'preview' ? ' is-active' : ''}`}
              title="View-Only Preview Mode (Ctrl+E)"
              onClick={() => onChangeMode('preview')}
            >
              <PreviewEyeIcon size={13} />
              <span>Preview</span>
            </button>
          </div>

          <button
            type="button"
            className={`potion-icon-btn${isStarred ? ' is-starred' : ''}`}
            title={isStarred ? 'Remove from Favourites' : 'Add to Favourites'}
            onClick={onToggleStar}
          >
            <StarIcon size={15} filled={isStarred} />
          </button>

          <button
            type="button"
            className={`potion-icon-btn${tab.pinned ? ' is-active' : ''}`}
            title={tab.pinned ? 'Unpin Tab' : 'Pin Tab'}
            onClick={onTogglePin}
          >
            <PinIcon size={14} />
          </button>
        </div>
      </div>

      {/* Full-Canvas Edge-to-Edge Excalidraw Stage */}
      <div className="potion-whiteboard-stage">
        <Excalidraw
          key={tab.path}
          theme={excalidrawTheme}
          viewModeEnabled={tab.mode === 'preview'}
          initialData={{
            elements: (tab.whiteboardData?.elements || []) as never[],
            appState: {
              ...(tab.whiteboardData?.appState || {}),
              viewBackgroundColor:
                tab.whiteboardData?.appState?.viewBackgroundColor &&
                tab.whiteboardData.appState.viewBackgroundColor !== '#121215'
                  ? (tab.whiteboardData.appState.viewBackgroundColor as string)
                  : defaultBg,
              theme: excalidrawTheme,
            },
          }}
          UIOptions={{
            canvasActions: {
              changeViewBackgroundColor: true,
              clearCanvas: true,
              export: { saveFileToDisk: true },
              loadScene: true,
              saveAsImage: true,
              toggleTheme: false,
            },
          }}
          onChange={(elements, appState) => {
            const activeElements = elements.filter((el) => !el.isDeleted);
            const serialized = JSON.stringify(activeElements);
            if (serialized === lastSerializedRef.current) return;
            lastSerializedRef.current = serialized;
            onChangeScene({
              elements: activeElements as unknown as Record<string, unknown>[],
              appState: {
                viewBackgroundColor: appState.viewBackgroundColor,
                gridSize: appState.gridSize,
              },
            });
          }}
        >
          <WelcomeScreen>
            <WelcomeScreen.Center>
              <WelcomeScreen.Center.Heading>
                Diagrams. Made. Simple.
              </WelcomeScreen.Center.Heading>
              <div style={{ fontSize: 13.5, color: 'var(--text-muted)', marginTop: 6 }}>
                Pick a tool &amp; Start drawing!
              </div>
            </WelcomeScreen.Center>
          </WelcomeScreen>
        </Excalidraw>
      </div>
    </main>
  );
};

export default WhiteboardCanvas;
