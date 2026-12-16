import React, { useMemo, useState } from 'react';
import {
  ALL_MANAGED_BLOCKS,
  BLOCK_CATALOG,
  ESSENTIAL_BLOCKS,
} from '../config/editorBlocks';
import type {
  AiAssistantConfig,
  AiProvider,
  CloudSyncConfig,
  CloudSyncProvider,
  GlassIntensity,
  NoteViewMode,
  PotionConfig,
  PotionFont,
  PotionMeasure,
  PotionTheme,
} from '../types';
import {
  SUPABASE_SETUP_SQL,
  testCloudConnection,
} from '../utils/cloudSyncEngine';
import { CloseIcon, FolderIcon } from './Icons';

interface SettingsModalProps {
  config: PotionConfig;
  isElectron: boolean;
  initialSection?: SettingsSection;
  onUpdate: (patch: Partial<PotionConfig>) => void;
  onChooseVault: () => void;
  onSwitchVault: (vaultPath: string) => void;
  onPushCloudSync?: () => Promise<{ ok: boolean; message: string }>;
  onPullCloudSync?: () => Promise<{ ok: boolean; message: string }>;
  onOpenTour: () => void;
  onClose: () => void;
}

export type SettingsSection =
  | 'general'
  | 'appearance'
  | 'blocks'
  | 'ai'
  | 'integrations'
  | 'storage'
  | 'hotkeys';

const AI_MODEL_PRESETS: Record<AiProvider, string[]> = {
  openai: ['gpt-4o-mini', 'gpt-4o', 'o3-mini', 'codex-mini-latest'],
  claude: ['claude-3-7-sonnet-latest', 'claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'],
  gemini: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
  openrouter: [
    'openai/gpt-4o-mini',
    'anthropic/claude-3.7-sonnet',
    'google/gemini-2.5-pro-exp-03-25',
    'deepseek/deepseek-r1',
  ],
  custom: ['llama3.2', 'qwen2.5-coder', 'mistral'],
};

const NAV_ITEMS: { id: SettingsSection; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'blocks', label: 'Editor' },
  { id: 'ai', label: 'AI & Voice' },
  { id: 'integrations', label: 'Media APIs' },
  { id: 'storage', label: 'Storage' },
  { id: 'hotkeys', label: 'Shortcuts' },
];

const SECTION_TITLE: Record<SettingsSection, string> = {
  general: 'General',
  appearance: 'Appearance',
  blocks: 'Editor',
  ai: 'AI & Voice',
  integrations: 'Media APIs',
  storage: 'Storage',
  hotkeys: 'Shortcuts',
};

const InfoTip: React.FC<{ text: string }> = ({ text }) => (
  <span className="potion-setting-tip" data-tip={text} aria-label={text}>
    ?
  </span>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  config,
  isElectron,
  initialSection = 'general',
  onUpdate,
  onChooseVault,
  onSwitchVault,
  onPushCloudSync,
  onPullCloudSync,
  onOpenTour,
  onClose,
}) => {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [blockSearch, setBlockSearch] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ ok: boolean; message: string } | null>(null);

  const cloudCfg: CloudSyncConfig = config.cloudSync || { provider: 'local' };
  const updateCloud = (patch: Partial<CloudSyncConfig>) => {
    setSyncStatus(null);
    onUpdate({ cloudSync: { ...cloudCfg, ...patch } });
  };

  const aiCfg: AiAssistantConfig = config.aiAssistant || {
    provider: 'openai',
    model: 'gpt-4o-mini',
    keys: {},
  };
  const updateAi = (patch: Partial<AiAssistantConfig>) => {
    onUpdate({ aiAssistant: { ...aiCfg, ...patch } });
  };

  const enabledSet = useMemo(
    () => new Set(config.enabledBlocks?.length ? config.enabledBlocks : ESSENTIAL_BLOCKS),
    [config.enabledBlocks]
  );

  const toggleBlock = (id: string) => {
    const next = new Set(enabledSet);
    if (next.has(id)) {
      if (id === 'paragraph') return;
      next.delete(id);
    } else {
      next.add(id);
    }
    onUpdate({ enabledBlocks: Array.from(next) });
  };

  const filteredCatalog = useMemo(() => {
    const q = blockSearch.trim().toLowerCase();
    if (!q) return BLOCK_CATALOG;
    return BLOCK_CATALOG.map((cat) => ({
      ...cat,
      items: cat.items.filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.id.toLowerCase().includes(q)
      ),
    })).filter((c) => c.items.length > 0);
  }, [blockSearch]);

  return (
    <div
      className="potion-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Potion Settings"
      onClick={onClose}
    >
      <div className="potion-settings-modal" onClick={(e) => e.stopPropagation()}>
        {/* Clean Left Navigation Rail */}
        <nav className="potion-settings-nav" aria-label="Settings sections">
          <div className="potion-settings-nav-group">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`potion-settings-nav-item${section === item.id ? ' is-active' : ''}`}
                onClick={() => setSection(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div
            className="potion-settings-nav-foot"
            title={`Potion v1.0.0 · ${isElectron ? 'Windows Desktop' : 'Browser Preview'} · Local Markdown (.md)`}
          >
            Potion 1.0 · {isElectron ? 'Desktop' : 'Web'}
          </div>
        </nav>

        {/* Right Content Pane */}
        <div className="potion-settings-content">
          <div className="potion-settings-topbar">
            <h2 className="potion-settings-title">{SECTION_TITLE[section]}</h2>
            <button
              type="button"
              className="potion-icon-btn"
              onClick={onClose}
              aria-label="Close settings"
            >
              <CloseIcon size={14} />
            </button>
          </div>

          <div className="potion-settings-scroll">
            {/* ── GENERAL ── */}
            {section === 'general' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row">
                  <div className="potion-setting-name">
                    Default note mode
                    <InfoTip text="Start newly opened notes in Editing or Preview mode" />
                  </div>
                  <div className="potion-segmented">
                    {(['edit', 'preview'] as NoteViewMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={(config.defaultMode || 'edit') === m ? 'is-active' : ''}
                        onClick={() => onUpdate({ defaultMode: m })}
                      >
                        {m === 'edit' ? 'Edit' : 'Preview'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">
                    Auto-save
                    <InfoTip text="Delay before writing note edits to disk" />
                  </div>
                  <div className="potion-segmented">
                    {[
                      { ms: 300, label: 'Fast' },
                      { ms: 600, label: 'Balanced' },
                      { ms: 1500, label: 'Relaxed' },
                    ].map((opt) => (
                      <button
                        key={opt.ms}
                        type="button"
                        className={(config.autoSaveMs || 400) === opt.ms ? 'is-active' : ''}
                        onClick={() => onUpdate({ autoSaveMs: opt.ms })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">
                    Status bar
                    <InfoTip text="Show save state, mode toggle, and word count at bottom" />
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.showStatusBar !== false}
                    className={`potion-switch${config.showStatusBar !== false ? ' is-on' : ''}`}
                    onClick={() => onUpdate({ showStatusBar: config.showStatusBar === false })}
                  />
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Onboarding tour</div>
                  <button
                    type="button"
                    className="potion-btn-secondary"
                    style={{ height: 30, fontSize: 12 }}
                    onClick={() => {
                      onClose();
                      onOpenTour();
                    }}
                  >
                    Open
                  </button>
                </div>
              </div>
            )}

            {/* ── APPEARANCE ── */}
            {section === 'appearance' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row">
                  <div className="potion-setting-name">
                    Layout
                    <InfoTip text="Classic sidebar or floating macOS-style bottom Dock" />
                  </div>
                  <div className="potion-segmented">
                    <button
                      type="button"
                      className={(config.layoutMode || 'classic') === 'classic' ? 'is-active' : ''}
                      onClick={() => onUpdate({ layoutMode: 'classic' })}
                    >
                      Classic
                    </button>
                    <button
                      type="button"
                      className={config.layoutMode === 'dock' ? 'is-active' : ''}
                      onClick={() => onUpdate({ layoutMode: 'dock' })}
                    >
                      Dock
                    </button>
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Theme</div>
                  <select
                    className="potion-modal-select"
                    style={{ width: 200 }}
                    value={config.theme}
                    onChange={(e) => onUpdate({ theme: e.target.value as PotionTheme })}
                    aria-label="Select color theme"
                  >
                    <option value="obsidian">Obsidian Dark</option>
                    <option value="macos-dark">macOS Sequoia Dark</option>
                    <option value="macos-light">macOS Sequoia Light</option>
                    <option value="catppuccin-mocha">Catppuccin Mocha</option>
                    <option value="nord">Nord Frost</option>
                    <option value="midnight">Midnight OLED</option>
                    <option value="cloud">Cloud Glass</option>
                    <option value="parchment">Warm Parchment</option>
                  </select>
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">Accent</div>
                  <div className="potion-accent-swatches">
                    {[
                      { hex: '#d9a441', name: 'Amber' },
                      { hex: '#3b82f6', name: 'Sapphire' },
                      { hex: '#10b981', name: 'Emerald' },
                      { hex: '#8b5cf6', name: 'Violet' },
                      { hex: '#f43f5e', name: 'Rose' },
                      { hex: '#f97316', name: 'Coral' },
                      { hex: '#06b6d4', name: 'Cyan' },
                      { hex: '#84cc16', name: 'Lime' },
                      { hex: '#e5e7eb', name: 'Silver' },
                    ].map((sw) => {
                      const active = (config.accentColor || '#d9a441').toLowerCase() === sw.hex;
                      return (
                        <button
                          key={sw.hex}
                          type="button"
                          className={`potion-accent-swatch${active ? ' is-active' : ''}`}
                          style={{ background: sw.hex }}
                          title={sw.name}
                          aria-label={`Accent ${sw.name}`}
                          onClick={() => onUpdate({ accentColor: sw.hex })}
                        />
                      );
                    })}
                    <label className="potion-accent-custom" title="Custom hex color">
                      <input
                        type="color"
                        value={config.accentColor || '#d9a441'}
                        onChange={(e) => onUpdate({ accentColor: e.target.value })}
                      />
                      <span>Custom</span>
                    </label>
                    {config.accentColor && (
                      <button
                        type="button"
                        className="potion-btn-secondary"
                        style={{ height: 28, fontSize: 11.5, padding: '0 9px' }}
                        onClick={() => onUpdate({ accentColor: '' })}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">
                    Glass blur
                    <InfoTip text="Frost intensity on modals and floating panels" />
                  </div>
                  <div className="potion-segmented">
                    {(['off', 'low', 'medium', 'high'] as GlassIntensity[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        className={config.glassIntensity === g ? 'is-active' : ''}
                        onClick={() => onUpdate({ glassIntensity: g })}
                      >
                        {g[0].toUpperCase() + g.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Font</div>
                  <div className="potion-segmented">
                    {(['sans', 'serif', 'mono'] as PotionFont[]).map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={config.font === f ? 'is-active' : ''}
                        onClick={() => onUpdate({ font: f })}
                      >
                        {f[0].toUpperCase() + f.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Line width</div>
                  <div className="potion-segmented">
                    {(['narrow', 'standard', 'wide'] as PotionMeasure[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={config.measure === m ? 'is-active' : ''}
                        onClick={() => onUpdate({ measure: m })}
                      >
                        {m[0].toUpperCase() + m.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── EDITOR & BLOCKS ── */}
            {section === 'blocks' && (
              <div className="potion-settings-list">
                <div className="potion-blocks-toolbar">
                  <input
                    type="text"
                    className="potion-settings-search"
                    placeholder="Filter blocks…"
                    value={blockSearch}
                    onChange={(e) => setBlockSearch(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <button
                      type="button"
                      className="potion-btn-secondary"
                      style={{ height: 30, fontSize: 12, padding: '0 10px' }}
                      onClick={() => onUpdate({ enabledBlocks: ESSENTIAL_BLOCKS })}
                    >
                      Essentials
                    </button>
                    <button
                      type="button"
                      className="potion-btn-secondary"
                      style={{ height: 30, fontSize: 12, padding: '0 10px' }}
                      onClick={() => onUpdate({ enabledBlocks: ALL_MANAGED_BLOCKS })}
                    >
                      All
                    </button>
                  </div>
                </div>

                {filteredCatalog.map((cat) => (
                  <div key={cat.id} className="potion-block-group">
                    <div className="potion-block-group-title">{cat.label}</div>
                    {cat.items.map((item) => {
                      const active = enabledSet.has(item.id);
                      return (
                        <div key={item.id} className="potion-setting-row is-compact">
                          <div className="potion-setting-name">
                            {item.label}
                            <InfoTip text={item.description} />
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={active}
                            disabled={item.id === 'paragraph'}
                            className={`potion-switch${active ? ' is-on' : ''}`}
                            onClick={() => toggleBlock(item.id)}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            {/* ── AI & VOICE ── */}
            {section === 'ai' && (
              <div className="potion-settings-list">
                <div className="potion-setting-section-label">AI Assistant</div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    Provider
                    <InfoTip text="API keys stay stored locally on your device" />
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, width: '100%' }}>
                    {(
                      [
                        { id: 'openai', label: 'OpenAI / Codex' },
                        { id: 'claude', label: 'Claude' },
                        { id: 'gemini', label: 'Gemini' },
                        { id: 'openrouter', label: 'OpenRouter' },
                        { id: 'custom', label: 'Custom / Local' },
                      ] as { id: AiProvider; label: string }[]
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`potion-filter-pill${aiCfg.provider === p.id ? ' is-active' : ''}`}
                        onClick={() =>
                          updateAi({
                            provider: p.id,
                            model: AI_MODEL_PRESETS[p.id][0],
                          })
                        }
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="potion-setting-row is-stacked">
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
                    <div className="potion-field">
                      <label className="potion-field-label">Preset</label>
                      <select
                        className="potion-modal-select"
                        value={
                          AI_MODEL_PRESETS[aiCfg.provider].includes(aiCfg.model)
                            ? aiCfg.model
                            : ''
                        }
                        onChange={(e) => {
                          if (e.target.value) updateAi({ model: e.target.value });
                        }}
                      >
                        <option value="">Custom…</option>
                        {AI_MODEL_PRESETS[aiCfg.provider].map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="potion-field">
                      <label className="potion-field-label">Model ID</label>
                      <input
                        type="text"
                        className="potion-modal-input"
                        placeholder="gpt-4o, claude-3-7-sonnet-latest…"
                        value={aiCfg.model || ''}
                        onChange={(e) => updateAi({ model: e.target.value })}
                      />
                    </div>
                  </div>

                  {aiCfg.provider === 'custom' && (
                    <div className="potion-field" style={{ width: '100%' }}>
                      <label className="potion-field-label">Base URL</label>
                      <input
                        type="text"
                        className="potion-modal-input"
                        placeholder="http://localhost:11434/v1"
                        value={aiCfg.customBaseUrl || ''}
                        onChange={(e) => updateAi({ customBaseUrl: e.target.value })}
                      />
                    </div>
                  )}

                  <div className="potion-field" style={{ width: '100%' }}>
                    <label className="potion-field-label">API Key</label>
                    <input
                      type="password"
                      className="potion-modal-input"
                      placeholder={
                        aiCfg.provider === 'custom'
                          ? 'Optional for local Ollama…'
                          : 'Paste API key…'
                      }
                      value={aiCfg.keys?.[aiCfg.provider] || ''}
                      onChange={(e) =>
                        updateAi({
                          keys: { ...(aiCfg.keys || {}), [aiCfg.provider]: e.target.value },
                        })
                      }
                    />
                  </div>
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    System prompt
                    <InfoTip text="Optional instructions shaping AI responses" />
                  </div>
                  <textarea
                    className="potion-reader-note-input"
                    style={{ width: '100%' }}
                    rows={2}
                    placeholder="Optional custom instructions…"
                    value={aiCfg.systemPrompt || ''}
                    onChange={(e) => updateAi({ systemPrompt: e.target.value })}
                  />
                </div>

                <div className="potion-setting-section-label" style={{ marginTop: 6 }}>
                  Voice Dictation
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">
                    Engine
                    <InfoTip text="Built-in Browser/OS speech or ElevenLabs Scribe" />
                  </div>
                  <div className="potion-segmented">
                    <button
                      type="button"
                      className={(config.voiceProvider || 'browser') === 'browser' ? 'is-active' : ''}
                      onClick={() => onUpdate({ voiceProvider: 'browser' })}
                    >
                      Browser / OS
                    </button>
                    <button
                      type="button"
                      className={config.voiceProvider === 'elevenlabs' ? 'is-active' : ''}
                      onClick={() => onUpdate({ voiceProvider: 'elevenlabs' })}
                    >
                      ElevenLabs
                    </button>
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Language</div>
                  <select
                    className="potion-modal-select"
                    style={{ width: 170 }}
                    value={config.voiceLanguage || 'en-US'}
                    onChange={(e) => onUpdate({ voiceLanguage: e.target.value })}
                    aria-label="Dictation language"
                  >
                    <option value="en-US">English (US)</option>
                    <option value="en-IN">English (IN)</option>
                    <option value="en-GB">English (UK)</option>
                    <option value="hi-IN">Hindi</option>
                    <option value="es-ES">Spanish</option>
                    <option value="fr-FR">French</option>
                    <option value="de-DE">German</option>
                    <option value="ja-JP">Japanese</option>
                  </select>
                </div>

                {config.voiceProvider === 'elevenlabs' && (
                  <div className="potion-setting-row is-stacked">
                    <div className="potion-setting-name">
                      ElevenLabs Key
                      <InfoTip text="Uses scribe_v1; stored locally on your device" />
                    </div>
                    <input
                      type="password"
                      className="potion-modal-input"
                      placeholder="xi-api-key…"
                      value={config.apiKeys?.elevenLabsKey || ''}
                      onChange={(e) =>
                        onUpdate({
                          apiKeys: { ...(config.apiKeys || {}), elevenLabsKey: e.target.value },
                        })
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {/* ── MEDIA APIs ── */}
            {section === 'integrations' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    TMDB · Movies &amp; TV
                    <InfoTip text="Free v3 API key or Read Access token from themoviedb.org" />
                  </div>
                  <input
                    type="password"
                    className="potion-modal-input"
                    placeholder="TMDB API key or Bearer token…"
                    value={config.apiKeys?.tmdbKey || ''}
                    onChange={(e) =>
                      onUpdate({
                        apiKeys: { ...(config.apiKeys || {}), tmdbKey: e.target.value },
                      })
                    }
                  />
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    RAWG · Games
                    <InfoTip text="Optional — Steam Store search works automatically without a key" />
                  </div>
                  <input
                    type="password"
                    className="potion-modal-input"
                    placeholder="Optional RAWG key…"
                    value={config.apiKeys?.rawgKey || ''}
                    onChange={(e) =>
                      onUpdate({
                        apiKeys: { ...(config.apiKeys || {}), rawgKey: e.target.value },
                      })
                    }
                  />
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    Google Books · Books
                    <InfoTip text="Optional — OpenLibrary works automatically without a key" />
                  </div>
                  <input
                    type="password"
                    className="potion-modal-input"
                    placeholder="Optional Google Books key…"
                    value={config.apiKeys?.googleBooksKey || ''}
                    onChange={(e) =>
                      onUpdate({
                        apiKeys: { ...(config.apiKeys || {}), googleBooksKey: e.target.value },
                      })
                    }
                  />
                </div>

                <div className="potion-setting-row is-compact">
                  <div className="potion-setting-name">
                    AniList · Anime
                    <InfoTip text="Uses public AniList GraphQL — no API key required" />
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Built-in</span>
                </div>
              </div>
            )}

            {/* ── STORAGE & SYNC ── */}
            {section === 'storage' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    Local vault
                    <InfoTip text="Notes save directly as plain Markdown (.md) files on disk" />
                  </div>
                  <div className="potion-vault-path-box">
                    <span title={config.vaultPath || ''}>
                      {config.vaultPath || 'No local folder selected'}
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
                </div>

                {config.recentVaults.length > 1 && (
                  <div className="potion-setting-row is-stacked">
                    <div className="potion-setting-name">Recent vaults</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}>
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
                  </div>
                )}

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    Cloud sync
                    <InfoTip text="Turso, Appwrite & Firebase stay always-on without free-tier pauses" />
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, width: '100%' }}>
                    {(
                      [
                        { id: 'local', label: 'Local Only' },
                        { id: 'turso', label: 'Turso' },
                        { id: 'appwrite', label: 'Appwrite' },
                        { id: 'firebase', label: 'Firebase' },
                        { id: 'mongodb', label: 'MongoDB' },
                        { id: 'supabase', label: 'Supabase' },
                      ] as { id: CloudSyncProvider; label: string }[]
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`potion-filter-pill${cloudCfg.provider === p.id ? ' is-active' : ''}`}
                        onClick={() => updateCloud({ provider: p.id })}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {cloudCfg.provider !== 'local' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', marginTop: 6 }}>
                      {(cloudCfg.provider === 'turso' ||
                        cloudCfg.provider === 'supabase' ||
                        cloudCfg.provider === 'appwrite' ||
                        cloudCfg.provider === 'mongodb') && (
                        <div className="potion-field">
                          <label className="potion-field-label">Endpoint URL</label>
                          <input
                            type="text"
                            className="potion-modal-input"
                            placeholder={
                              cloudCfg.provider === 'turso'
                                ? 'libsql://potion-yourname.turso.io'
                                : cloudCfg.provider === 'appwrite'
                                ? 'https://cloud.appwrite.io/v1'
                                : 'https://…'
                            }
                            value={cloudCfg.endpointUrl || ''}
                            onChange={(e) => updateCloud({ endpointUrl: e.target.value })}
                          />
                        </div>
                      )}

                      {(cloudCfg.provider === 'appwrite' || cloudCfg.provider === 'firebase') && (
                        <div style={{ display: 'grid', gridTemplateColumns: cloudCfg.provider === 'appwrite' ? '1fr 1fr' : '1fr', gap: 10 }}>
                          <div className="potion-field">
                            <label className="potion-field-label">Project ID</label>
                            <input
                              type="text"
                              className="potion-modal-input"
                              placeholder="your-project-id"
                              value={cloudCfg.projectId || ''}
                              onChange={(e) => updateCloud({ projectId: e.target.value })}
                            />
                          </div>
                          {cloudCfg.provider === 'appwrite' && (
                            <div className="potion-field">
                              <label className="potion-field-label">Database ID</label>
                              <input
                                type="text"
                                className="potion-modal-input"
                                placeholder="potion-db"
                                value={cloudCfg.databaseId || ''}
                                onChange={(e) => updateCloud({ databaseId: e.target.value })}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      <div style={{ display: 'grid', gridTemplateColumns: cloudCfg.provider === 'turso' ? '1fr' : '2fr 1fr', gap: 10 }}>
                        <div className="potion-field">
                          <label className="potion-field-label">
                            {cloudCfg.provider === 'turso' ? 'Auth Token' : 'API Key'}
                          </label>
                          <input
                            type="password"
                            className="potion-modal-input"
                            placeholder="Stored locally…"
                            value={cloudCfg.apiKey || ''}
                            onChange={(e) => updateCloud({ apiKey: e.target.value })}
                          />
                        </div>
                        {cloudCfg.provider !== 'turso' && (
                          <div className="potion-field">
                            <label className="potion-field-label">
                              {cloudCfg.provider === 'supabase' ? 'Table' : 'Collection'}
                            </label>
                            <input
                              type="text"
                              className="potion-modal-input"
                              placeholder="potion_sync"
                              value={cloudCfg.collectionName || ''}
                              onChange={(e) => updateCloud({ collectionName: e.target.value })}
                            />
                          </div>
                        )}
                      </div>

                      {cloudCfg.provider === 'supabase' && (
                        <pre
                          style={{
                            margin: 0,
                            padding: '8px 10px',
                            borderRadius: 8,
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: 11,
                            fontFamily: 'var(--font-mono)',
                            color: 'var(--text-secondary)',
                            overflowX: 'auto',
                          }}
                        >
                          {SUPABASE_SETUP_SQL}
                        </pre>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="potion-btn-secondary"
                          style={{ height: 30, fontSize: 12 }}
                          disabled={syncBusy}
                          onClick={async () => {
                            setSyncBusy(true);
                            setSyncStatus(null);
                            const res = await testCloudConnection(cloudCfg);
                            setSyncStatus(res);
                            setSyncBusy(false);
                          }}
                        >
                          {syncBusy ? 'Testing…' : 'Test'}
                        </button>
                        {onPushCloudSync && (
                          <button
                            type="button"
                            className="potion-btn-primary"
                            style={{ height: 30, fontSize: 12 }}
                            disabled={syncBusy}
                            onClick={async () => {
                              setSyncBusy(true);
                              setSyncStatus(null);
                              const res = await onPushCloudSync();
                              setSyncStatus(res);
                              setSyncBusy(false);
                            }}
                          >
                            Push
                          </button>
                        )}
                        {onPullCloudSync && (
                          <button
                            type="button"
                            className="potion-btn-secondary"
                            style={{ height: 30, fontSize: 12 }}
                            disabled={syncBusy}
                            onClick={async () => {
                              setSyncBusy(true);
                              setSyncStatus(null);
                              const res = await onPullCloudSync();
                              setSyncStatus(res);
                              setSyncBusy(false);
                            }}
                          >
                            Pull
                          </button>
                        )}
                      </div>

                      {syncStatus && (
                        <div style={{ fontSize: 12, color: syncStatus.ok ? '#34d399' : 'var(--danger)' }}>
                          {syncStatus.message}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── SHORTCUTS ── */}
            {section === 'hotkeys' && (
              <div className="potion-settings-list">
                {[
                  ['Command Palette', 'Ctrl + P'],
                  ['New Note', 'Ctrl + N'],
                  ['Edit / Preview', 'Ctrl + E'],
                  ['Search Workspace', 'Ctrl + F'],
                  ['Recent Notes', 'Ctrl + R'],
                  ['Toggle Sidebar', 'Ctrl + \\'],
                  ['Close Tab', 'Ctrl + W'],
                  ['Slash Menu', '/'],
                  ['Block Palette', 'Ctrl + K'],
                ].map(([label, keys]) => (
                  <div key={label} className="potion-setting-row is-compact">
                    <div className="potion-setting-name">{label}</div>
                    <kbd className="potion-hotkey-chip">{keys}</kbd>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
