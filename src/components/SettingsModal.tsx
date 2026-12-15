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
import { CloseIcon, FolderIcon, PotionLogo } from './Icons';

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
  | 'hotkeys'
  | 'about';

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

const NAV_GROUPS: { group: string; items: { id: SettingsSection; label: string }[] }[] = [
  {
    group: 'Options',
    items: [
      { id: 'general', label: 'General' },
      { id: 'appearance', label: 'Appearance' },
      { id: 'blocks', label: 'Editor & Blocks' },
      { id: 'ai', label: 'AI Assistant' },
      { id: 'integrations', label: 'API Integrations' },
      { id: 'storage', label: 'Files & Cloud Storage' },
      { id: 'hotkeys', label: 'Hotkeys' },
    ],
  },
  {
    group: 'Application',
    items: [{ id: 'about', label: 'About Potion' }],
  },
];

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
      if (id === 'paragraph') return; // always keep paragraph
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
        {/* Left Navigation Rail (Obsidian style) */}
        <nav className="potion-settings-nav" aria-label="Settings sections">
          {NAV_GROUPS.map((g) => (
            <div key={g.group} className="potion-settings-nav-group">
              <div className="potion-settings-nav-heading">{g.group}</div>
              {g.items.map((item) => (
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
          ))}
        </nav>

        {/* Right Scrollable Settings Content */}
        <div className="potion-settings-content">
          <div className="potion-settings-topbar">
            <h2 className="potion-settings-title">
              {section === 'general' && 'General'}
              {section === 'appearance' && 'Appearance'}
              {section === 'blocks' && 'Editor & Blocks'}
              {section === 'integrations' && 'API Integrations'}
              {section === 'storage' && 'Files & Cloud Storage'}
              {section === 'hotkeys' && 'Hotkeys'}
              {section === 'about' && 'About Potion'}
            </h2>
            <button type="button" className="potion-icon-btn" onClick={onClose} aria-label="Close settings">
              <CloseIcon size={14} />
            </button>
          </div>

          <div className="potion-settings-scroll">
            {section === 'general' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Default note view</div>
                    <div className="potion-setting-desc">
                      Choose whether newly opened notes start in Editing or Preview mode.
                    </div>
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
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Auto-save delay</div>
                    <div className="potion-setting-desc">
                      How quickly changes write to your local Markdown file after typing pauses.
                    </div>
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
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Show bottom status bar</div>
                    <div className="potion-setting-desc">
                      Display save indicator, Edit/Preview toggle, and live word/character counts.
                    </div>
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
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Quick onboarding tour</div>
                    <div className="potion-setting-desc">
                      Re-open the welcome guide and workspace folder setup wizard.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="potion-btn-secondary"
                    style={{ height: 32, fontSize: 12.5 }}
                    onClick={() => {
                      onClose();
                      onOpenTour();
                    }}
                  >
                    Open Tour
                  </button>
                </div>
              </div>
            )}

            {section === 'appearance' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Potion Layout</div>
                    <div className="potion-setting-desc">
                      Choose between the Classic sidebar layout or a macOS-style floating liquid-glass Dock.
                    </div>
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

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Accent color</div>
                    <div className="potion-setting-desc">
                      Personalize buttons, active indicators, switches, and highlights across Potion.
                    </div>
                  </div>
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
                    <label
                      className="potion-accent-custom"
                      title="Pick any custom accent color"
                    >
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
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Color theme</div>
                    <div className="potion-setting-desc">
                      Pick from macOS Sequoia, Catppuccin Mocha, Obsidian Dark, Nord Frost, Midnight OLED, Cloud Glass, or Warm Parchment.
                    </div>
                  </div>
                  <select
                    className="potion-modal-select"
                    style={{ width: 210 }}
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

                <div className="potion-setting-row">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Liquid Glass blur</div>
                    <div className="potion-setting-desc">
                      Controls backdrop frost and Windows 11 Mica / Acrylic material intensity.
                    </div>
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
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Typography</div>
                    <div className="potion-setting-desc">
                      Primary font family used across the writing canvas and preview mode.
                    </div>
                  </div>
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
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Readable line length</div>
                    <div className="potion-setting-desc">
                      Maximum width of note text for comfortable long-form reading.
                    </div>
                  </div>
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

            {section === 'blocks' && (
              <div className="potion-settings-list">
                <div className="potion-blocks-toolbar">
                  <input
                    type="text"
                    className="potion-settings-search"
                    placeholder="Filter blocks (e.g. mermaid, kanban, code)..."
                    value={blockSearch}
                    onChange={(e) => setBlockSearch(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {enabledSet.size} / {ALL_MANAGED_BLOCKS.length} active
                    </span>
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
                      Enable All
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
                          <div className="potion-setting-info">
                            <div className="potion-setting-name">
                              {item.label}
                              {item.essential && <span className="potion-essential-pill">Essential</span>}
                            </div>
                            <div className="potion-setting-desc">{item.description}</div>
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

            {section === 'ai' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">
                      AI Provider
                      <span className="potion-essential-pill">Local Keys</span>
                    </div>
                    <div className="potion-setting-desc">
                      Configure the model behind Potion&apos;s AI Assistant orb and right-hand chat drawer.
                      API keys stay stored locally on your device.
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, width: '100%', marginTop: 4 }}>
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
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Model &amp; API Key</div>
                    <div className="potion-setting-desc">
                      Pick a preset model or type any custom model ID supported by your provider.
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
                    <div className="potion-field">
                      <label className="potion-field-label">Preset Model</label>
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
                        <option value="">Custom model ID…</option>
                        {AI_MODEL_PRESETS[aiCfg.provider].map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="potion-field">
                      <label className="potion-field-label">Active Model ID</label>
                      <input
                        type="text"
                        className="potion-modal-input"
                        placeholder="e.g. gpt-4o, claude-3-7-sonnet-latest…"
                        value={aiCfg.model || ''}
                        onChange={(e) => updateAi({ model: e.target.value })}
                      />
                    </div>
                  </div>

                  {aiCfg.provider === 'custom' && (
                    <div className="potion-field" style={{ width: '100%' }}>
                      <label className="potion-field-label">OpenAI-Compatible Base URL</label>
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
                    <label className="potion-field-label">
                      {aiCfg.provider === 'openai'
                        ? 'OpenAI / Codex API Key'
                        : aiCfg.provider === 'claude'
                        ? 'Anthropic Claude API Key'
                        : aiCfg.provider === 'gemini'
                        ? 'Google Gemini API Key'
                        : aiCfg.provider === 'openrouter'
                        ? 'OpenRouter API Key'
                        : 'API Key (optional for local Ollama)'}
                    </label>
                    <input
                      type="password"
                      className="potion-modal-input"
                      placeholder="sk-… / AIza…"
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
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">System Prompt</div>
                    <div className="potion-setting-desc">
                      Optional instructions shaping how the AI Assistant responds inside Potion.
                    </div>
                  </div>
                  <textarea
                    className="potion-reader-note-input"
                    style={{ width: '100%' }}
                    rows={3}
                    placeholder="You are Potion AI, a concise writing, research, and coding assistant…"
                    value={aiCfg.systemPrompt || ''}
                    onChange={(e) => updateAi({ systemPrompt: e.target.value })}
                  />
                </div>
              </div>
            )}

            {section === 'integrations' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row is-compact">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">
                      AniList GraphQL (Anime)
                      <span className="potion-essential-pill">Ready · No Key Needed</span>
                    </div>
                    <div className="potion-setting-desc">
                      Live anime search, high-res covers, episode counts, and scores via
                      graphql.anilist.co.
                    </div>
                  </div>
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">TMDB API Key (Movies &amp; TV)</div>
                    <div className="potion-setting-desc">
                      Paste your free TMDB v3 API key or Read Access Bearer token from
                      themoviedb.org/settings/api to fetch movie &amp; TV posters and metadata.
                    </div>
                  </div>
                  <input
                    type="password"
                    className="potion-modal-input"
                    placeholder="Enter TMDB API key or Bearer token…"
                    value={config.apiKeys?.tmdbKey || ''}
                    onChange={(e) =>
                      onUpdate({
                        apiKeys: { ...(config.apiKeys || {}), tmdbKey: e.target.value },
                      })
                    }
                  />
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">
                      RAWG API Key (Games)
                      <span className="potion-essential-pill">Steam Fallback Active</span>
                    </div>
                    <div className="potion-setting-desc">
                      Optional key from rawg.io/apidocs for rich multi-platform game metadata.
                      Without a key, Potion automatically falls back to Steam Store search.
                    </div>
                  </div>
                  <input
                    type="password"
                    className="potion-modal-input"
                    placeholder="Enter RAWG API key (optional)…"
                    value={config.apiKeys?.rawgKey || ''}
                    onChange={(e) =>
                      onUpdate({
                        apiKeys: { ...(config.apiKeys || {}), rawgKey: e.target.value },
                      })
                    }
                  />
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">
                      Google Books API Key (Books)
                      <span className="potion-essential-pill">OpenLibrary Active</span>
                    </div>
                    <div className="potion-setting-desc">
                      Optional Google Books key for richer book synopses. Without a key, Potion uses
                      OpenLibrary automatically with zero setup.
                    </div>
                  </div>
                  <input
                    type="password"
                    className="potion-modal-input"
                    placeholder="Enter Google Books API key (optional)…"
                    value={config.apiKeys?.googleBooksKey || ''}
                    onChange={(e) =>
                      onUpdate({
                        apiKeys: { ...(config.apiKeys || {}), googleBooksKey: e.target.value },
                      })
                    }
                  />
                </div>

                {/* Voice Dictation Engine & ElevenLabs API */}
                <div className="potion-setting-row">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Voice Dictation Engine</div>
                    <div className="potion-setting-desc">
                      Choose built-in Browser / Windows speech recognition or ElevenLabs Scribe API.
                    </div>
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

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">
                      ElevenLabs API Key (Speech-to-Text)
                      <span className="potion-essential-pill">scribe_v1</span>
                    </div>
                    <div className="potion-setting-desc">
                      Used when Voice Dictation Engine is set to ElevenLabs. Key is stored locally on your device.
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 10, width: '100%' }}>
                    <input
                      type="password"
                      className="potion-modal-input"
                      placeholder="Enter ElevenLabs xi-api-key…"
                      value={config.apiKeys?.elevenLabsKey || ''}
                      onChange={(e) =>
                        onUpdate({
                          apiKeys: { ...(config.apiKeys || {}), elevenLabsKey: e.target.value },
                        })
                      }
                    />
                    <select
                      className="potion-modal-select"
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
                </div>
              </div>
            )}

            {section === 'storage' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">Local Vault Folder</div>
                    <div className="potion-setting-desc">
                      All notes are stored as plain, future-proof Markdown files directly on disk.
                    </div>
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
                      <FolderIcon size={13} /> Change Folder…
                    </button>
                  </div>
                </div>

                {config.recentVaults.length > 1 && (
                  <div className="potion-setting-row is-stacked">
                    <div className="potion-setting-info">
                      <div className="potion-setting-name">Recent Folders</div>
                    </div>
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
                  <div className="potion-setting-info">
                    <div className="potion-setting-name">
                      Cloud Database Provider
                      <span className="potion-essential-pill">Zero-Bloat HTTP Sync</span>
                    </div>
                    <div className="potion-setting-desc">
                      Connect an always-on database to sync Spaces, Tasks, Calendar, Reminders, and
                      Media Tracker. <strong>Turso</strong>, <strong>Appwrite</strong>, and{' '}
                      <strong>Firebase</strong> never suspend free projects on inactivity.
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, width: '100%', marginTop: 4 }}>
                    {(
                      [
                        { id: 'local', label: 'Local Only' },
                        { id: 'turso', label: 'Turso (Recommended)' },
                        { id: 'appwrite', label: 'Appwrite' },
                        { id: 'firebase', label: 'Firebase' },
                        { id: 'mongodb', label: 'MongoDB / REST' },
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
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', marginTop: 8 }}>
                      {(cloudCfg.provider === 'turso' ||
                        cloudCfg.provider === 'supabase' ||
                        cloudCfg.provider === 'appwrite' ||
                        cloudCfg.provider === 'mongodb') && (
                        <div className="potion-field">
                          <label className="potion-field-label">
                            {cloudCfg.provider === 'turso'
                              ? 'Turso Database URL (libsql://… or https://…)'
                              : cloudCfg.provider === 'supabase'
                              ? 'Supabase Project URL (https://xxx.supabase.co)'
                              : cloudCfg.provider === 'appwrite'
                              ? 'Appwrite Endpoint URL'
                              : 'MongoDB Data API / Custom REST Endpoint URL'}
                          </label>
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
                            placeholder="Stored locally on this device…"
                            value={cloudCfg.apiKey || ''}
                            onChange={(e) => updateCloud({ apiKey: e.target.value })}
                          />
                        </div>
                        {cloudCfg.provider !== 'turso' && (
                          <div className="potion-field">
                            <label className="potion-field-label">
                              {cloudCfg.provider === 'supabase' ? 'Table Name' : 'Collection ID'}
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
                        <div className="potion-field">
                          <label className="potion-field-label">One-Time Supabase SQL Schema</label>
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
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                        <button
                          type="button"
                          className="potion-btn-secondary"
                          style={{ height: 32, fontSize: 12 }}
                          disabled={syncBusy}
                          onClick={async () => {
                            setSyncBusy(true);
                            setSyncStatus(null);
                            const res = await testCloudConnection(cloudCfg);
                            setSyncStatus(res);
                            setSyncBusy(false);
                          }}
                        >
                          {syncBusy ? 'Working…' : 'Test Connection'}
                        </button>
                        {onPushCloudSync && (
                          <button
                            type="button"
                            className="potion-btn-primary"
                            style={{ height: 32, fontSize: 12 }}
                            disabled={syncBusy}
                            onClick={async () => {
                              setSyncBusy(true);
                              setSyncStatus(null);
                              const res = await onPushCloudSync();
                              setSyncStatus(res);
                              setSyncBusy(false);
                            }}
                          >
                            Push to Cloud
                          </button>
                        )}
                        {onPullCloudSync && (
                          <button
                            type="button"
                            className="potion-btn-secondary"
                            style={{ height: 32, fontSize: 12 }}
                            disabled={syncBusy}
                            onClick={async () => {
                              setSyncBusy(true);
                              setSyncStatus(null);
                              const res = await onPullCloudSync();
                              setSyncStatus(res);
                              setSyncBusy(false);
                            }}
                          >
                            Pull from Cloud
                          </button>
                        )}
                      </div>

                      {syncStatus && (
                        <div
                          style={{
                            fontSize: 12,
                            color: syncStatus.ok ? '#34d399' : 'var(--danger)',
                          }}
                        >
                          {syncStatus.message}
                        </div>
                      )}

                      {cloudCfg.lastSyncedAt && (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          Last synced: {new Date(cloudCfg.lastSyncedAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {section === 'hotkeys' && (
              <div className="potion-settings-list">
                {[
                  ['New Note', 'Ctrl + N'],
                  ['Toggle Edit / Preview Mode', 'Ctrl + E'],
                  ['Search Workspace', 'Ctrl + F'],
                  ['Recent Notes', 'Ctrl + R'],
                  ['Toggle Left Sidebar', 'Ctrl + \\'],
                  ['Close Active Tab', 'Ctrl + W'],
                  ['Insert Block (Slash Menu)', '/'],
                  ['Block Command Palette', 'Ctrl + K'],
                ].map(([label, keys]) => (
                  <div key={label} className="potion-setting-row is-compact">
                    <div className="potion-setting-name">{label}</div>
                    <kbd className="potion-hotkey-chip">{keys}</kbd>
                  </div>
                ))}
              </div>
            )}

            {section === 'about' && (
              <div className="potion-settings-list">
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingBottom: 14, borderBottom: '1px solid var(--border-subtle)' }}>
                  <PotionLogo size={38} />
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 700 }}>Potion Notes</div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      Version 1.0.0 · Powered by nextgen-block-editor
                    </div>
                  </div>
                </div>
                <div className="potion-setting-row is-compact">
                  <div className="potion-setting-name">Runtime Mode</div>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {isElectron ? 'Windows Desktop (Electron)' : 'Webapp Preview (Browser)'}
                  </span>
                </div>
                <div className="potion-setting-row is-compact">
                  <div className="potion-setting-name">Storage Format</div>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Local-first Markdown (.md) + YAML Frontmatter
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
