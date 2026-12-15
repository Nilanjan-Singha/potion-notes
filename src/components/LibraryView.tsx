import React from 'react';
import type { LibraryItem } from '../types';
import { formatRelativeTime } from '../utils/noteCodec';
import { ArchiveIcon, FileTextIcon, TrashIcon } from './Icons';

interface LibraryViewProps {
  mode: 'archived' | 'deleted';
  items: LibraryItem[];
  onRestore: (path: string) => Promise<void>;
  onDeletePermanently: (path: string) => Promise<void>;
  onEmptyTrash?: () => Promise<void>;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  mode,
  items,
  onRestore,
  onDeletePermanently,
  onEmptyTrash,
}) => {
  const isTrash = mode === 'deleted';

  return (
    <main className="potion-workspace">
      <div className="potion-reminders-scroll">
        <div className="potion-reminders-inner">
          <div className="potion-reminders-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 className="potion-home-title">{isTrash ? 'Deleted' : 'Archived'}</h1>
              <span className="potion-doc-card-badge">{items.length}</span>
            </div>

            {isTrash && items.length > 0 && onEmptyTrash && (
              <button
                type="button"
                className="potion-btn-secondary"
                style={{ height: 32, fontSize: 12.5, color: 'var(--danger)' }}
                onClick={() => void onEmptyTrash()}
              >
                <TrashIcon size={13} /> Empty Trash
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="potion-rem-empty">
              {isTrash ? <TrashIcon size={24} /> : <ArchiveIcon size={24} />}
              <span>
                {isTrash
                  ? 'Trash is empty. Deleted items appear here before permanent removal.'
                  : 'No archived items yet. Right-click any note or folder to archive it.'}
              </span>
            </div>
          ) : (
            <div className="potion-rem-list">
              {items.map((item) => (
                <div key={item.path} className="potion-lib-row">
                  <FileTextIcon size={16} />
                  <div className="potion-rem-body">
                    <div className="potion-rem-title">{item.name}</div>
                    <div className="potion-rem-due">
                      {item.originalRelPath} · {isTrash ? 'Deleted' : 'Archived'}{' '}
                      {formatRelativeTime(item.timestampMs)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className="potion-btn-secondary"
                      style={{ height: 29, padding: '0 11px', fontSize: 12 }}
                      onClick={() => void onRestore(item.path)}
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      className="potion-btn-secondary"
                      style={{
                        height: 29,
                        padding: '0 10px',
                        fontSize: 12,
                        color: 'var(--danger)',
                      }}
                      onClick={() => void onDeletePermanently(item.path)}
                    >
                      Delete Forever
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
