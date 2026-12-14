import React from 'react';
import type { GlassIntensity, PotionConfig, PotionFont, PotionMeasure, PotionTheme } from '../types';
import { CloseIcon, FolderIcon } from './Icons';

interface SettingsModalProps {
  config: PotionConfig;
  onUpdate: (patch: Partial<PotionConfig>) => void;
  onChooseVault: () => void;
  onSwitchVault: (vaultPath: string) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  config,
  onUpdate,
  onChooseVault,
  onSwitchVault,
  onClose,
}) => {
  return (
    <div
      className="potion-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Potion Settings"
      onClick={onClose}
    >
      <div className="potion-modal" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
        <div className="potion-modal-header">
          <div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Appearance & Vault</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Customize Liquid Glass surfaces, typography, and local storage
            </div>
          </div>
          <button type="button" className="potion-icon-btn" onClick={onClose} aria-label="Close">
            <CloseIcon size={14} />
          </button>
        </div>

        <div className="potion-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 650, color: 'var(--text-muted)', marginBottom: 8 }}>
              THEME
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {(
                [
                  { id: 'cloud' as PotionTheme, label: 'Cloud Glass' },
                  { id: 'obsidian' as PotionTheme, label: 'Obsidian Dark' },
                  { id: 'parchment' as PotionTheme, label: 'Parchment' },
                ]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={config.theme === t.id ? 'potion-btn-primary' : 'potion-btn-secondary'}
                  style={{ flex: 1, height: 34, fontSize: 12.5 }}
                  onClick={() => onUpdate({ theme: t.id })}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 650, color: 'var(--text-muted)', marginBottom: 8 }}>
                TYPOGRAPHY
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['sans', 'serif', 'mono'] as PotionFont[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={config.font === f ? 'potion-btn-primary' : 'potion-btn-secondary'}
                    style={{ flex: 1, height: 32, fontSize: 12, textTransform: 'capitalize' }}
                    onClick={() => onUpdate({ font: f })}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 11.5, fontWeight: 650, color: 'var(--text-muted)', marginBottom: 8 }}>
                LINE WIDTH
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['narrow', 'standard', 'wide'] as PotionMeasure[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={config.measure === m ? 'potion-btn-primary' : 'potion-btn-secondary'}
                    style={{ flex: 1, height: 32, fontSize: 12, textTransform: 'capitalize' }}
                    onClick={() => onUpdate({ measure: m })}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11.5, fontWeight: 650, color: 'var(--text-muted)', marginBottom: 8 }}>
              LIQUID GLASS BLUR (WINDOWS MICA / ACRYLIC)
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['off', 'low', 'medium', 'high'] as GlassIntensity[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  className={config.glassIntensity === g ? 'potion-btn-primary' : 'potion-btn-secondary'}
                  style={{ flex: 1, height: 32, fontSize: 12, textTransform: 'capitalize' }}
                  onClick={() => onUpdate({ glassIntensity: g })}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11.5, fontWeight: 650, color: 'var(--text-muted)', marginBottom: 8 }}>
              LOCAL VAULT FOLDER
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <span
                style={{
                  fontSize: 12.5,
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={config.vaultPath || ''}
              >
                {config.vaultPath || 'No folder selected'}
              </span>
              <button
                type="button"
                className="potion-btn-secondary"
                style={{ height: 30, fontSize: 12, flexShrink: 0 }}
                onClick={onChooseVault}
              >
                <FolderIcon size={13} /> Change…
              </button>
            </div>

            {config.recentVaults.length > 1 && (
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Recent folders</div>
                {config.recentVaults
                  .filter((p) => p !== config.vaultPath)
                  .map((p) => (
                    <button
                      key={p}
                      type="button"
                      className="potion-search-item"
                      onClick={() => onSwitchVault(p)}
                    >
                      <span className="potion-search-item-title">{p.split(/[\\/]/).pop()}</span>
                      <span className="potion-search-item-snippet">{p}</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>

        <div className="potion-modal-footer" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="potion-btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
