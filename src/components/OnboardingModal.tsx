import React, { useState } from 'react';
import type { PotionFont, PotionTheme } from '../types';
import {
  CloseIcon,
  EditPencilIcon,
  FolderIcon,
  OutlineIcon,
  PotionLogo,
  SparklesIcon,
} from './Icons';

interface OnboardingModalProps {
  vaultPath: string | null;
  theme: PotionTheme;
  font: PotionFont;
  canDismiss: boolean;
  onSelectFolder: (seedStarter: boolean) => Promise<void>;
  onUseDefaultFolder: (seedStarter: boolean) => Promise<void>;
  onChangeTheme: (theme: PotionTheme) => void;
  onChangeFont: (font: PotionFont) => void;
  onFinish: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  vaultPath,
  theme,
  font,
  canDismiss,
  onSelectFolder,
  onUseDefaultFolder,
  onChangeTheme,
  onChangeFont,
  onFinish,
}) => {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [seedStarter, setSeedStarter] = useState(true);
  const [busy, setBusy] = useState(false);

  const handleChoose = async () => {
    setBusy(true);
    try {
      await onSelectFolder(seedStarter);
    } finally {
      setBusy(false);
    }
  };

  const handleDefault = async () => {
    setBusy(true);
    try {
      await onUseDefaultFolder(seedStarter);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="potion-modal-backdrop" role="dialog" aria-modal="true" aria-label="Welcome to Potion">
      <div className="potion-modal">
        <div className="potion-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <PotionLogo size={24} />
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.015em' }}>
                {step === 0
                  ? 'Welcome to Potion'
                  : step === 1
                  ? 'Choose Your Local Notes Folder'
                  : 'Craft Your Atmosphere'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {step === 0
                  ? 'A lightweight liquid-glass workspace built on nextgen-block-editor'
                  : step === 1
                  ? 'Your notes live as clean Markdown files directly on your PC'
                  : 'Tune glass translucency, color mood, and editorial typography'}
              </div>
            </div>
          </div>

          {canDismiss && (
            <button type="button" className="potion-icon-btn" onClick={onFinish} aria-label="Close">
              <CloseIcon size={14} />
            </button>
          )}
        </div>

        <div className="potion-modal-body">
          {step === 0 && (
            <div>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                Here is a quick tour of the four sections designed to keep your thoughts organized
                and effortless to read:
              </p>

              <div className="potion-tour-grid">
                <div className="potion-tour-card">
                  <div className="potion-tour-card-title">
                    <FolderIcon size={15} /> Vault & Sidebar
                  </div>
                  <div className="potion-tour-card-desc">
                    Browse nested folders, search across every local note, jump to Today’s Daily
                    Note, and pin bookmarks.
                  </div>
                </div>

                <div className="potion-tour-card">
                  <div className="potion-tour-card-title">
                    <EditPencilIcon size={15} /> Edit & Preview Modes
                  </div>
                  <div className="potion-tour-card-desc">
                    Switch any note between rich block authoring and distraction-free reading with
                    the top-right icons or <code>Ctrl+E</code>.
                  </div>
                </div>

                <div className="potion-tour-card">
                  <div className="potion-tour-card-title">
                    <SparklesIcon size={15} /> NextGen Block Canvas
                  </div>
                  <div className="potion-tour-card-desc">
                    Press <code>/</code> for callouts, checklists, tables, Mermaid diagrams, code
                    blocks, and KaTeX equations.
                  </div>
                </div>

                <div className="potion-tour-card">
                  <div className="potion-tour-card-title">
                    <OutlineIcon size={15} /> Tabs & Live Outline
                  </div>
                  <div className="potion-tour-card-desc">
                    Work across multiple pinned tabs with a collapsible right inspector showing
                    live headings and word stats.
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                  Selected Local Folder
                </div>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: vaultPath ? 'var(--text-primary)' : 'var(--text-muted)',
                    wordBreak: 'break-all',
                  }}
                >
                  {vaultPath || 'No folder chosen yet'}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="potion-btn-primary"
                  disabled={busy}
                  onClick={() => void handleChoose()}
                >
                  <FolderIcon size={15} />
                  {vaultPath ? 'Change Folder…' : 'Choose Folder…'}
                </button>
                <button
                  type="button"
                  className="potion-btn-secondary"
                  disabled={busy}
                  onClick={() => void handleDefault()}
                >
                  Use Documents/Potion Vault
                </button>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  marginTop: 4,
                }}
              >
                <input
                  type="checkbox"
                  checked={seedStarter}
                  onChange={(e) => setSeedStarter(e.target.checked)}
                />
                Create starter folders (Journal, Projects, Reference) & welcome note if folder is empty
              </label>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>
                  LIQUID GLASS THEME
                </div>
                <div className="potion-theme-grid">
                  {(
                    [
                      {
                        id: 'cloud' as PotionTheme,
                        label: 'Cloud Glass',
                        desc: 'Luminous light frost',
                        swatch: 'linear-gradient(135deg, #e7eefb 0%, #ffffff 60%, #edf1f7 100%)',
                      },
                      {
                        id: 'obsidian' as PotionTheme,
                        label: 'Obsidian Glass',
                        desc: 'Deep smoked glass',
                        swatch: 'linear-gradient(135deg, #1e2336 0%, #11131a 60%, #1b1e2b 100%)',
                      },
                      {
                        id: 'parchment' as PotionTheme,
                        label: 'Parchment',
                        desc: 'Warm editorial linen',
                        swatch: 'linear-gradient(135deg, #f3e5cf 0%, #fdfbf7 60%, #f4ede2 100%)',
                      },
                    ]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`potion-theme-card${theme === item.id ? ' is-selected' : ''}`}
                      onClick={() => onChangeTheme(item.id)}
                    >
                      <div className="potion-theme-swatch" style={{ background: item.swatch }} />
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                        {item.label}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{item.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8 }}>
                  TYPOGRAPHY
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(
                    [
                      { id: 'sans' as PotionFont, label: 'Editorial Sans' },
                      { id: 'serif' as PotionFont, label: 'Literary Serif' },
                      { id: 'mono' as PotionFont, label: 'Technical Mono' },
                    ]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={font === f.id ? 'potion-btn-primary' : 'potion-btn-secondary'}
                      style={{ flex: 1, height: 34, fontSize: 12.5 }}
                      onClick={() => onChangeFont(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="potion-modal-footer">
          <div className="potion-step-dots" aria-label={`Step ${step + 1} of 3`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`potion-step-dot${step === i ? ' is-active' : ''}`} />
            ))}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            {step > 0 && (
              <button
                type="button"
                className="potion-btn-secondary"
                onClick={() => setStep((s) => (s - 1) as 0 | 1 | 2)}
              >
                Back
              </button>
            )}

            {step < 2 ? (
              <button
                type="button"
                className="potion-btn-primary"
                disabled={step === 1 && !vaultPath}
                onClick={() => setStep((s) => (s + 1) as 0 | 1 | 2)}
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                className="potion-btn-primary"
                disabled={!vaultPath}
                onClick={onFinish}
              >
                Start Writing
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
