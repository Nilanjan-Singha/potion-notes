import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ALL_MANAGED_BLOCKS,
  BLOCK_CATALOG,
  ESSENTIAL_BLOCKS,
} from '../config/editorBlocks';
import type {
  AiAssistantConfig,
  AiAssistantIcon,
  AiProvider,
  CloudSyncConfig,
  CloudSyncProvider,
  DetectedCloudFolders,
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
import { AI_TOOL_GROUPS } from '../utils/aiTools';

interface SettingsModalProps {
  config: PotionConfig;
  isElectron: boolean;
  initialSection?: SettingsSection;
  onUpdate: (patch: Partial<PotionConfig>) => void;
  onChooseVault: () => void;
  onSwitchVault: (vaultPath: string) => void;
  onDetectCloudFolders?: () => Promise<DetectedCloudFolders>;
  onConnectCloudFolder?: (
    provider: 'onedrive' | 'gdrive'
  ) => Promise<{ ok: boolean; message: string }>;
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

const SECTION_TITLE: Record<SettingsSection, string> = {
  general: 'General',
  appearance: 'Appearance',
  blocks: 'Editor & Blocks',
  ai: 'AI Assistant',
  integrations: 'API Integrations',
  storage: 'Files & Cloud Storage',
  hotkeys: 'Hotkeys',
  about: 'About Potion',
};

const InfoTip: React.FC<{ text: string }> = ({ text }) => {
  const [pos, setPos] = useState<{ x: number; y: number; below: boolean } | null>(null);
  return (
    <span
      className="potion-setting-tip"
      aria-label={text}
      onMouseEnter={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const below = rect.top < 90;
        setPos({
          x: rect.right,
          y: below ? rect.bottom + 7 : rect.top - 7,
          below,
        });
      }}
      onMouseLeave={() => setPos(null)}
    >
      ?
      {pos &&
        createPortal(
          <div
            className="potion-setting-tip-portal"
            style={{
              left: pos.x,
              top: pos.y,
              transform: pos.below ? 'translate(-100%, 0)' : 'translate(-100%, -100%)',
            }}
          >
            {text}
          </div>,
          document.body
        )}
    </span>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  config,
  isElectron,
  initialSection = 'general',
  onUpdate,
  onChooseVault,
  onSwitchVault,
  onDetectCloudFolders,
  onConnectCloudFolder,
  onPushCloudSync,
  onPullCloudSync,
  onOpenTour,
  onClose,
}) => {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [blockSearch, setBlockSearch] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [detectedCloud, setDetectedCloud] = useState<DetectedCloudFolders>({
    onedrive: null,
    gdrive: null,
  });
  const [folderSyncStatus, setFolderSyncStatus] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateDownloading, setUpdateDownloading] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number>(0);
  const [downloadedPath, setDownloadedPath] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<{
    ok: boolean;
    currentVersion: string;
    latestVersion?: string;
    updateAvailable?: boolean;
    noReleases?: boolean;
    assetName?: string;
    downloadUrl?: string;
    releaseUrl?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    const sub = window.potion?.onUpdateProgress?.((info) => {
      setUpdateProgress(info.percent);
    });
    return () => {
      if (sub) sub();
    };
  }, []);

  const handleCheckUpdates = async () => {
    setUpdateChecking(true);
    setDownloadedPath(null);
    setUpdateProgress(0);
    try {
      if (isElectron && window.potion?.checkUpdates) {
        const res = await window.potion.checkUpdates();
        setUpdateInfo(res);
      } else {
        const res = await fetch(
          'https://api.github.com/repos/Nilanjan-Singha/potion-notes/releases/latest',
          { headers: { Accept: 'application/vnd.github+json' } }
        );
        if (res.status === 404) {
          setUpdateInfo({
            ok: true,
            currentVersion: '1.0.0',
            latestVersion: '1.0.0',
            updateAvailable: false,
            noReleases: true,
            releaseUrl: 'https://github.com/Nilanjan-Singha/potion-notes/releases',
          });
        } else if (!res.ok) {
          setUpdateInfo({ ok: false, currentVersion: '1.0.0', error: `GitHub HTTP ${res.status}` });
        } else {
          const rel = (await res.json()) as {
            tag_name?: string;
            name?: string;
            html_url?: string;
            assets?: { name?: string; browser_download_url?: string }[];
          };
          const latest = String(rel.tag_name || rel.name || '1.0.0').replace(/^v/i, '');
          const assets = Array.isArray(rel.assets) ? rel.assets : [];
          const best =
            assets.find((a) => /setup\.exe$/i.test(a.name || '')) ||
            assets.find((a) => /\.exe$/i.test(a.name || '')) ||
            assets[0];
          const curParts = [1, 0, 0];
          const latParts = latest.split('.').map((n) => parseInt(n, 10) || 0);
          const isNewer =
            (latParts[0] || 0) > curParts[0] ||
            ((latParts[0] || 0) === curParts[0] && (latParts[1] || 0) > curParts[1]) ||
            ((latParts[0] || 0) === curParts[0] &&
              (latParts[1] || 0) === curParts[1] &&
              (latParts[2] || 0) > curParts[2]);
          setUpdateInfo({
            ok: true,
            currentVersion: '1.0.0',
            latestVersion: latest,
            updateAvailable: isNewer,
            assetName: best?.name || '',
            downloadUrl: best?.browser_download_url || '',
            releaseUrl: rel.html_url || 'https://github.com/Nilanjan-Singha/potion-notes/releases',
          });
        }
      }
    } catch (err) {
      setUpdateInfo({
        ok: false,
        currentVersion: '1.0.0',
        error: err instanceof Error ? err.message : 'Failed to check updates',
      });
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleDownloadUpdate = async () => {
    if (!updateInfo?.downloadUrl) {
      if (updateInfo?.releaseUrl) window.open(updateInfo.releaseUrl, '_blank', 'noreferrer');
      return;
    }
    if (isElectron && window.potion?.downloadUpdate) {
      setUpdateDownloading(true);
      setUpdateProgress(0);
      const res = await window.potion.downloadUpdate({
        downloadUrl: updateInfo.downloadUrl,
        assetName: updateInfo.assetName,
      });
      setUpdateDownloading(false);
      if (res.ok && res.filePath) {
        setDownloadedPath(res.filePath);
        setUpdateProgress(100);
      } else {
        setUpdateInfo((prev) =>
          prev ? { ...prev, ok: false, error: res.error || 'Download failed' } : prev
        );
      }
    } else {
      window.open(updateInfo.downloadUrl, '_blank', 'noreferrer');
    }
  };

  useEffect(() => {
    if (section !== 'storage' || !onDetectCloudFolders) return;
    void onDetectCloudFolders()
      .then((res) => setDetectedCloud(res))
      .catch(() => {});
  }, [section, onDetectCloudFolders]);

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
        {/* Left Navigation Rail */}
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
                  <div className="potion-setting-name">Default note view</div>
                  <div className="potion-setting-end">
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
                    <InfoTip text="Start newly opened notes in Editing or Preview mode" />
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Auto-save delay</div>
                  <div className="potion-setting-end">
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
                    <InfoTip text="How quickly changes write to local Markdown after typing pauses" />
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Show bottom status bar</div>
                  <div className="potion-setting-end">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.showStatusBar !== false}
                      className={`potion-switch${config.showStatusBar !== false ? ' is-on' : ''}`}
                      onClick={() => onUpdate({ showStatusBar: config.showStatusBar === false })}
                    />
                    <InfoTip text="Save indicator, Edit/Preview toggle, and live word count" />
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Guided product tour</div>
                  <div className="potion-setting-end">
                    <button
                      type="button"
                      className="potion-btn-secondary"
                      style={{ height: 30, fontSize: 12 }}
                      onClick={() => {
                        onClose();
                        onOpenTour();
                      }}
                    >
                      Start Tour
                    </button>
                    <InfoTip text="Walk through Potion's dashboard, folders, views, and tools" />
                  </div>
                </div>
              </div>
            )}

            {/* ── APPEARANCE ── */}
            {section === 'appearance' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row">
                  <div className="potion-setting-name">Potion layout</div>
                  <div className="potion-setting-end">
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
                    <InfoTip text="Classic sidebar or floating bottom Dock" />
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Tracker default view</div>
                  <div className="potion-setting-end">
                    <div className="potion-segmented">
                      <button
                        type="button"
                        className={(config.trackerDefaultView || 'shelf') === 'shelf' ? 'is-active' : ''}
                        onClick={() => onUpdate({ trackerDefaultView: 'shelf' })}
                      >
                        Shelf
                      </button>
                      <button
                        type="button"
                        className={config.trackerDefaultView === 'grid' ? 'is-active' : ''}
                        onClick={() => onUpdate({ trackerDefaultView: 'grid' })}
                      >
                        Grid
                      </button>
                    </div>
                    <InfoTip text="Default layout when opening Media Tracker (3D Cover Flow Shelf or Poster Grid)" />
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Color theme</div>
                  <select
                    className="potion-modal-select"
                    style={{ width: 205 }}
                    value={config.theme}
                    onChange={(e) => onUpdate({ theme: e.target.value as PotionTheme })}
                    aria-label="Select color theme"
                  >
                    <option value="obsidian">Obsidian</option>
                    <option value="macos-dark">Sequoia Dark</option>
                    <option value="macos-light">Sequoia Light</option>
                    <option value="catppuccin-mocha">Catppuccin Mocha</option>
                    <option value="nord">Nord</option>
                    <option value="midnight">Midnight</option>
                    <option value="cloud">Cloud</option>
                    <option value="parchment">Parchment</option>
                  </select>
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">Accent color</div>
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
                    <label className="potion-accent-custom" title="Pick custom hex color">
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
                  <div className="potion-setting-name">Liquid Glass blur</div>
                  <div className="potion-setting-end">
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
                    <InfoTip text="Backdrop frost intensity on modals and floating panels" />
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Typography</div>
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
                  <div className="potion-setting-name">Readable line length</div>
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
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {enabledSet.size}/{ALL_MANAGED_BLOCKS.length}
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
                          <div className="potion-setting-name">{item.label}</div>
                          <div className="potion-setting-end">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={active}
                              disabled={item.id === 'paragraph'}
                              className={`potion-switch${active ? ' is-on' : ''}`}
                              onClick={() => toggleBlock(item.id)}
                            />
                            <InfoTip
                              text={
                                item.essential
                                  ? `Essential · ${item.description}`
                                  : item.description
                              }
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            {/* ── AI ASSISTANT ── */}
            {section === 'ai' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    AI Provider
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
                        <option value="">Custom…</option>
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
                    <InfoTip text="Optional instructions shaping AI Assistant responses" />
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

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    Assistant icon
                    <InfoTip text="Choose the floating AI Assistant launcher icon" />
                  </div>
                  <div className="potion-ai-icon-grid" role="radiogroup" aria-label="AI Assistant icon">
                    {(
                      [
                        { id: 'sapphire', label: 'Sapphire' },
                        { id: 'ruby', label: 'Ruby' },
                        { id: 'emerald', label: 'Emerald' },
                        { id: 'magenta', label: 'Magenta' },
                        { id: 'amethyst', label: 'Amethyst' },
                        { id: 'amber', label: 'Amber' },
                        { id: 'orb', label: 'Orb' },
                      ] as { id: AiAssistantIcon; label: string }[]
                    ).map((opt) => {
                      const active = (aiCfg.icon || 'sapphire') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`potion-ai-icon-opt${active ? ' is-active' : ''}`}
                          onClick={() => updateAi({ icon: opt.id })}
                          title={opt.label}
                        >
                          {opt.id === 'orb' ? (
                            <span className="potion-ai-icon-orb-dot" aria-hidden="true" />
                          ) : (
                            <img
                              src={`./potions/${opt.id}.png`}
                              alt={opt.label}
                              className="potion-ai-icon-thumb"
                              draggable={false}
                            />
                          )}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Tool calling</div>
                  <div className="potion-setting-end">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={aiCfg.toolsEnabled !== false}
                      className={`potion-switch${aiCfg.toolsEnabled !== false ? ' is-on' : ''}`}
                      onClick={() => updateAi({ toolsEnabled: aiCfg.toolsEnabled === false })}
                    />
                    <InfoTip text="Let Potion AI create tasks, reminders, events, canvases, dashboard folders, moods, habits, and watchlist items with Undo" />
                  </div>
                </div>

                {aiCfg.toolsEnabled !== false && (
                  <div className="potion-setting-row is-stacked">
                    <div className="potion-setting-name">
                      Enabled capabilities
                      <InfoTip text="Choose which workspace areas Potion AI can modify" />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
                      {AI_TOOL_GROUPS.map((grp) => {
                        const disabledSet = new Set(aiCfg.disabledTools || []);
                        const enabled = grp.tools.some((t) => !disabledSet.has(t));
                        return (
                          <div
                            key={grp.id}
                            className="potion-setting-row is-compact"
                            style={{ padding: '6px 0', borderBottom: 'none' }}
                          >
                            <div className="potion-setting-name" style={{ fontSize: 12.5, fontWeight: 450 }}>
                              {grp.label}
                            </div>
                            <div className="potion-setting-end">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={enabled}
                                className={`potion-switch${enabled ? ' is-on' : ''}`}
                                onClick={() => {
                                  const next = new Set(aiCfg.disabledTools || []);
                                  if (enabled) {
                                    grp.tools.forEach((t) => next.add(t));
                                  } else {
                                    grp.tools.forEach((t) => next.delete(t));
                                  }
                                  updateAi({ disabledTools: Array.from(next) });
                                }}
                              />
                              <InfoTip text={grp.tip} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── API INTEGRATIONS ── */}
            {section === 'integrations' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row is-compact">
                  <div className="potion-setting-name">AniList · Anime</div>
                  <div className="potion-setting-end">
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Built-in</span>
                    <InfoTip text="Ready out of the box via public AniList GraphQL — no key needed" />
                  </div>
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    TMDB · Movies &amp; TV
                    <InfoTip text="Free v3 API key or Bearer token from themoviedb.org/settings/api" />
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
                    <InfoTip text="Optional — Steam Store fallback is active automatically" />
                  </div>
                  <input
                    type="password"
                    className="potion-modal-input"
                    placeholder="Optional RAWG API key…"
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
                    <InfoTip text="Optional — OpenLibrary fallback is active automatically" />
                  </div>
                  <input
                    type="password"
                    className="potion-modal-input"
                    placeholder="Optional Google Books API key…"
                    value={config.apiKeys?.googleBooksKey || ''}
                    onChange={(e) =>
                      onUpdate({
                        apiKeys: { ...(config.apiKeys || {}), googleBooksKey: e.target.value },
                      })
                    }
                  />
                </div>

                <div className="potion-setting-row">
                  <div className="potion-setting-name">Voice Dictation</div>
                  <div className="potion-setting-end">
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
                    <InfoTip text="Built-in Browser/OS speech recognition or ElevenLabs Scribe" />
                  </div>
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    ElevenLabs Key &amp; Language
                    <InfoTip text="Uses scribe_v1 · Stored locally on your device" />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 10, width: '100%' }}>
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

            {/* ── FILES & CLOUD STORAGE ── */}
            {section === 'storage' && (
              <div className="potion-settings-list">
                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    Local vault folder
                    <InfoTip text="All notes are saved as plain Markdown (.md) files on disk" />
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
                    <div className="potion-setting-name">Recent folders</div>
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
                    Desktop folder sync
                    <InfoTip text="1-click native sync via your Windows OneDrive or Google Drive folder — zero logins or tokens" />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', width: '100%' }}>
                    <button
                      type="button"
                      className={`potion-filter-pill${
                        config.vaultPath && /onedrive/i.test(config.vaultPath) ? ' is-active' : ''
                      }`}
                      disabled={syncBusy}
                      title={
                        detectedCloud.onedrive
                          ? `Detected: ${detectedCloud.onedrive}`
                          : 'Pick your OneDrive folder'
                      }
                      onClick={async () => {
                        if (!onConnectCloudFolder) return;
                        setSyncBusy(true);
                        setFolderSyncStatus(null);
                        const res = await onConnectCloudFolder('onedrive');
                        setFolderSyncStatus(res);
                        setSyncBusy(false);
                      }}
                    >
                      OneDrive{detectedCloud.onedrive ? ' · Ready' : ''}
                    </button>
                    <button
                      type="button"
                      className={`potion-filter-pill${
                        config.vaultPath && /google drive|my drive/i.test(config.vaultPath)
                          ? ' is-active'
                          : ''
                      }`}
                      disabled={syncBusy}
                      title={
                        detectedCloud.gdrive
                          ? `Detected: ${detectedCloud.gdrive}`
                          : 'Pick your Google Drive folder'
                      }
                      onClick={async () => {
                        if (!onConnectCloudFolder) return;
                        setSyncBusy(true);
                        setFolderSyncStatus(null);
                        const res = await onConnectCloudFolder('gdrive');
                        setFolderSyncStatus(res);
                        setSyncBusy(false);
                      }}
                    >
                      Google Drive{detectedCloud.gdrive ? ' · Ready' : ''}
                    </button>
                  </div>
                  {folderSyncStatus && (
                    <div
                      style={{
                        fontSize: 12,
                        color: folderSyncStatus.ok ? '#34d399' : 'var(--danger)',
                      }}
                    >
                      {folderSyncStatus.message}
                    </div>
                  )}
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    Cloud API sync (fallback)
                    <InfoTip text="Direct REST sync when desktop folder sync isn't available" />
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, width: '100%' }}>
                    {(
                      [
                        { id: 'local', label: 'Off' },
                        { id: 'gdrive', label: 'Google Drive API' },
                        { id: 'onedrive', label: 'OneDrive API' },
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
                            {cloudCfg.provider === 'turso'
                              ? 'Auth Token'
                              : cloudCfg.provider === 'gdrive' || cloudCfg.provider === 'onedrive'
                              ? 'OAuth Access Token'
                              : 'API Key'}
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
                              {cloudCfg.provider === 'gdrive' || cloudCfg.provider === 'onedrive'
                                ? 'File Name'
                                : cloudCfg.provider === 'supabase'
                                ? 'Table'
                                : 'Collection'}
                            </label>
                            <input
                              type="text"
                              className="potion-modal-input"
                              placeholder={
                                cloudCfg.provider === 'gdrive' || cloudCfg.provider === 'onedrive'
                                  ? 'potion-sync.json'
                                  : 'potion_sync'
                              }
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

            {/* ── HOTKEYS ── */}
            {section === 'hotkeys' && (
              <div className="potion-settings-list">
                {[
                  ['Command Palette', 'Ctrl + P'],
                  ['New Note', 'Ctrl + N'],
                  ['Toggle Edit / Preview', 'Ctrl + E'],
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

            {/* ── ABOUT POTION ── */}
            {section === 'about' && (
              <div className="potion-settings-list">
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingBottom: 14, borderBottom: '1px solid var(--border-subtle)' }}>
                  <PotionLogo size={36} />
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
                      Potion
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      v1.0.0 · Local-first notes &amp; personal curation
                    </div>
                  </div>
                </div>

                <div className="potion-setting-row is-compact">
                  <div className="potion-setting-name">Developer</div>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                    nilanjan29
                  </span>
                </div>

                <div className="potion-setting-row is-compact">
                  <div className="potion-setting-name">Studio</div>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Kraftware India
                  </span>
                </div>

                <div className="potion-setting-row is-compact">
                  <div className="potion-setting-name">Runtime</div>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {isElectron ? 'Windows Desktop (Electron)' : 'Browser Preview'}
                  </span>
                </div>

                <div className="potion-setting-row is-compact">
                  <div className="potion-setting-name">Format</div>
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    Markdown (.md) + YAML Frontmatter
                  </span>
                </div>

                <div className="potion-setting-row is-stacked">
                  <div className="potion-setting-name">
                    Updates
                    <div className="potion-setting-end">
                      {downloadedPath && isElectron ? (
                        <button
                          type="button"
                          className="potion-btn-primary"
                          style={{ height: 30, fontSize: 12 }}
                          onClick={() => void window.potion?.installUpdate?.(downloadedPath)}
                        >
                          Install &amp; Restart
                        </button>
                      ) : updateInfo?.updateAvailable ? (
                        <button
                          type="button"
                          className="potion-btn-primary"
                          style={{ height: 30, fontSize: 12 }}
                          disabled={updateDownloading}
                          onClick={() => void handleDownloadUpdate()}
                        >
                          {updateDownloading
                            ? `Downloading ${updateProgress}%…`
                            : `Download v${updateInfo.latestVersion}`}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="potion-btn-secondary"
                          style={{ height: 30, fontSize: 12 }}
                          disabled={updateChecking}
                          onClick={() => void handleCheckUpdates()}
                        >
                          {updateChecking ? 'Checking…' : 'Check for Updates'}
                        </button>
                      )}
                      <InfoTip text="Checks GitHub Releases (Nilanjan-Singha/potion-notes) for a newer Windows build" />
                    </div>
                  </div>
                  {updateInfo && (
                    <div
                      style={{
                        fontSize: 12,
                        color: !updateInfo.ok
                          ? 'var(--danger)'
                          : updateInfo.updateAvailable
                          ? 'var(--accent)'
                          : '#34d399',
                      }}
                    >
                      {!updateInfo.ok
                        ? updateInfo.error
                        : downloadedPath
                        ? `Downloaded to ${downloadedPath}`
                        : updateInfo.updateAvailable
                        ? `v${updateInfo.latestVersion} available${
                            updateInfo.assetName ? ` · ${updateInfo.assetName}` : ''
                          }`
                        : updateInfo.noReleases
                        ? `v${updateInfo.currentVersion} · No GitHub releases published yet`
                        : `You’re up to date (v${updateInfo.currentVersion})`}
                    </div>
                  )}
                </div>

                <div className="potion-setting-row is-compact">
                  <div className="potion-setting-name">Source &amp; Support</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <a
                      href="https://github.com/Nilanjan-Singha/potion-notes"
                      target="_blank"
                      rel="noreferrer"
                      className="potion-about-link"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
                      </svg>
                      <span>GitHub</span>
                    </a>
                    <a
                      href="https://buymeacoffee.com"
                      target="_blank"
                      rel="noreferrer"
                      className="potion-about-link is-coffee"
                    >
                      <span aria-hidden="true">☕</span>
                      <span>Buy Me a Coffee</span>
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
