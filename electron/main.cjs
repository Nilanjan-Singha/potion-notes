const { app, BrowserWindow, ipcMain, dialog, shell, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');

// Keep RAM usage ultra-low on Windows & allow YouTube Lofi Center audio playback
app.commandLine.appendSwitch(
  'disable-features',
  'CalculateNativeWinOcclusion,HardwareMediaKeyHandling,MediaRouter'
);
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256');
app.commandLine.appendSwitch('disk-cache-size', '20971520');
app.commandLine.appendSwitch('renderer-process-limit', '2');

const CONFIG_PATH = path.join(app.getPath('userData'), 'potion-config.json');

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {BrowserWindow | null} */
let ytAudioWindow = null;
let ytCurrentUrl = '';
let ytTargetVolume = 0.65;
let ytIdleDestroyTimer = null;
let ytSessionConfigured = false;

function readConfigSync() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch {
    // ignore corrupted config
  }
  return {
    vaultPath: null,
    recentVaults: [],
    onboarded: false,
    theme: 'obsidian',
    font: 'sans',
    measure: 'standard',
    glassIntensity: 'medium',
    bookmarks: [],
    windowBounds: { width: 1280, height: 820 },
  };
}

function writeConfigSync(patch) {
  const current = readConfigSync();
  const next = { ...current, ...patch };
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // ignore write errors
  }
  return next;
}

function sanitizeName(name) {
  return String(name || '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .trim()
    .slice(0, 120);
}

function assertInsideVault(vaultPath, targetPath) {
  if (!vaultPath) throw new Error('No vault selected');
  const resolvedVault = path.resolve(vaultPath);
  const resolvedTarget = path.resolve(targetPath);
  if (
    resolvedTarget !== resolvedVault &&
    !resolvedTarget.startsWith(resolvedVault + path.sep)
  ) {
    throw new Error('Access outside vault is not permitted');
  }
  return resolvedTarget;
}

async function scanDirectory(dirPath, vaultRoot, depth = 0) {
  if (depth > 8) return [];
  let entries;
  try {
    entries = await fsp.readdir(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }

  const folders = [];
  const files = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const fullPath = path.join(dirPath, entry.name);
    const relPath = path.relative(vaultRoot, fullPath).replace(/\\/g, '/');

    if (entry.isDirectory()) {
      const children = await scanDirectory(fullPath, vaultRoot, depth + 1);
      folders.push({
        type: 'folder',
        name: entry.name,
        path: fullPath,
        relPath,
        children,
      });
    } else if (entry.isFile() && /\.(md|markdown|txt)$/i.test(entry.name)) {
      let mtimeMs = 0;
      let size = 0;
      try {
        const st = await fsp.stat(fullPath);
        mtimeMs = st.mtimeMs;
        size = st.size;
      } catch {
        // ignore
      }
      files.push({
        type: 'file',
        name: entry.name.replace(/\.(md|markdown|txt)$/i, ''),
        fileName: entry.name,
        path: fullPath,
        relPath,
        mtimeMs,
        size,
      });
    }
  }

  folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

  return [...folders, ...files];
}

async function seedStarterVault(vaultPath) {
  const existing = await fsp.readdir(vaultPath).catch(() => []);
  const hasNotes = existing.some((f) => !f.startsWith('.'));
  if (hasNotes) return;

  const folders = ['Journal', 'Projects', 'Reference'];
  for (const folder of folders) {
    await fsp.mkdir(path.join(vaultPath, folder), { recursive: true });
  }

  const today = new Date().toISOString().slice(0, 10);

  const welcomeMd = `# Welcome to Potion

Potion is a calm, liquid-glass notes workspace built on top of **nextgen-block-editor** — designed for speed, local-first privacy, and effortless focus on Windows.

## Edit & Preview in One Click

Use the **Edit** and **Preview** icons at the top-right of every note (or press \`Ctrl + E\`) to switch instantaneously between live block authoring and serene reading mode.

> Everything you write is saved directly to your chosen local folder as clean Markdown files, with full fidelity for rich blocks.

## Try Rich Blocks

- Press \`/\` on any empty line to open the slash command menu
- Press \`Ctrl + K\` to open the block command palette
- Drag the \`⋮⋮\` handle to reorder or transform blocks
- Create tables, checklists, code blocks, callouts, Mermaid diagrams, and KaTeX math

## Keyboard Shortcuts

- \`Ctrl + N\` — New note
- \`Ctrl + E\` — Toggle Edit / Preview mode
- \`Ctrl + F\` — Search vault
- \`Ctrl + \\\\\` — Toggle left sidebar
- \`Ctrl + W\` — Close active tab
`;

  const dailyMd = `# ${today}

## Focus for Today

- [x] Set up my local Potion vault
- [ ] Capture quick ideas in Journal
- [ ] Organize project notes in folders

## Notes

Start typing here or press \`/\` to insert a rich block.
`;

  const projectMd = `# Potion Workspace Ideas

A lightweight desktop environment where typography, subtle glass translucency, and local Markdown files work in harmony.

## Design Principles

1. **Zero bloat** — fast startup and minimal RAM footprint.
2. **Local-first** — your folder, your files, zero lock-in.
3. **Calm chrome** — frosted sidebars and crisp tabs that stay out of your way.
`;

  await fsp.writeFile(path.join(vaultPath, 'Welcome to Potion.md'), welcomeMd, 'utf8');
  await fsp.writeFile(path.join(vaultPath, 'Journal', `${today}.md`), dailyMd, 'utf8');
  await fsp.writeFile(path.join(vaultPath, 'Projects', 'Workspace Ideas.md'), projectMd, 'utf8');
}

function createWindow() {
  const cfg = readConfigSync();
  const bounds = cfg.windowBounds || { width: 1280, height: 820 };

  const isWin = process.platform === 'win32';
  const bg = cfg.theme === 'obsidian' ? '#0e1015' : cfg.theme === 'parchment' ? '#f6f2ea' : '#f4f6f9';

  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');

  mainWindow = new BrowserWindow({
    width: Math.max(900, bounds.width || 1280),
    height: Math.max(620, bounds.height || 820),
    minWidth: 820,
    minHeight: 540,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    frame: false,
    titleBarStyle: 'hidden',
    accentColor: false,
    roundedCorners: true,
    backgroundColor: isWin ? '#00000000' : bg,
    backgroundMaterial: isWin ? 'mica' : undefined,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      v8CacheOptions: 'code',
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  let saveBoundsTimer = null;
  const persistBounds = () => {
    if (!mainWindow || mainWindow.isMaximized() || mainWindow.isMinimized()) return;
    clearTimeout(saveBoundsTimer);
    saveBoundsTimer = setTimeout(() => {
      if (!mainWindow) return;
      writeConfigSync({ windowBounds: mainWindow.getBounds() });
    }, 400);
  };

  mainWindow.on('resize', persistBounds);
  mainWindow.on('move', persistBounds);
  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('potion:window-state', { maximized: true });
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('potion:window-state', { maximized: false });
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    if (ytAudioWindow && !ytAudioWindow.isDestroyed()) {
      ytAudioWindow.destroy();
      ytAudioWindow = null;
    }
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  // Grant microphone permissions for Voice Dictation Orb inside Electron desktop
  const allowedPerms = new Set(['media', 'audioCapture', 'microphone', 'clipboard-read', 'clipboard-sanitized-write']);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowedPerms.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return allowedPerms.has(permission);
  });

  // Inject valid HTTP Referer/Origin for YouTube embeds loaded from Electron file:// origin
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*', '*://*.googlevideo.com/*'] },
    (details, callback) => {
      const headers = { ...details.requestHeaders };
      if (!headers.Referer || headers.Referer.startsWith('file://')) {
        headers.Referer = 'https://www.youtube.com/';
      }
      if (!headers.Origin || headers.Origin === 'null' || headers.Origin.startsWith('file://')) {
        headers.Origin = 'https://www.youtube.com';
      }
      callback({ requestHeaders: headers });
    }
  );

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ─── IPC Handlers ───────────────────────────────────────────────

ipcMain.handle('potion:get-config', () => {
  return readConfigSync();
});

const YT_AD_BLOCK_RE =
  /doubleclick\.net|googlesyndication\.com|googleadservices\.com|adservice\.google\.|google-analytics\.com|\/pagead\/|\/api\/stats\/ads|\/ptracking|\/get_midroll_info|youtube\.com\/youtubei\/v1\/log_event/i;

// Lightweight, ad-blocked hidden Electron BrowserWindow for YouTube audio (160x90 forces 144p tiny decode)
function ensureYtWindow() {
  if (ytIdleDestroyTimer) {
    clearTimeout(ytIdleDestroyTimer);
    ytIdleDestroyTimer = null;
  }
  if (ytAudioWindow && !ytAudioWindow.isDestroyed()) return ytAudioWindow;

  const ytSess = session.fromPartition('yt-audio-lite');
  if (!ytSessionConfigured) {
    ytSessionConfigured = true;
    ytSess.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
      // Block ads/trackers AND block images/fonts (hidden audio window doesn't need thumbnails or fonts!)
      if (
        YT_AD_BLOCK_RE.test(details.url) ||
        details.resourceType === 'image' ||
        details.resourceType === 'font'
      ) {
        callback({ cancel: true });
        return;
      }
      callback({});
    });
  }

  ytAudioWindow = new BrowserWindow({
    width: 160,
    height: 90,
    show: false,
    skipTaskbar: true,
    webPreferences: {
      partition: 'yt-audio-lite',
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false,
      images: false,
    },
  });
  ytAudioWindow.webContents.setAudioMuted(false);
  ytAudioWindow.webContents.on('did-finish-load', () => {
    const vol = Math.max(0, Math.min(1, ytTargetVolume));
    ytAudioWindow?.webContents
      .executeJavaScript(
        `(() => {
          window.__potionTargetVol = ${vol};
          const handleAdsAndPlay = () => {
            const player = document.querySelector('.html5-video-player');
            const v = document.querySelector('video');
            const isAd = Boolean(
              player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting'))
            );
            if (isAd) {
              if (v) {
                v.muted = true;
                v.playbackRate = 16;
                if (Number.isFinite(v.duration) && v.duration > 0) {
                  try { v.currentTime = v.duration - 0.05; } catch {}
                }
              }
              const skip = document.querySelector(
                '.ytp-ad-skip-button, .ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button-container button'
              );
              if (skip) skip.click();
              return;
            }
            if (v) {
              if (v.playbackRate !== 1) v.playbackRate = 1;
              v.muted = false;
              v.volume = window.__potionTargetVol ?? ${vol};
            }
          };
          const kick = () => {
            handleAdsAndPlay();
            const v = document.querySelector('video');
            const player = document.querySelector('.html5-video-player');
            const isAd = Boolean(player && player.classList.contains('ad-showing'));
            if (v && !isAd && v.paused) {
              v.play().catch(() => {});
              const btn = document.querySelector('.ytp-large-play-button, .ytp-play-button');
              if (btn) btn.click();
            }
          };
          kick();
          setTimeout(kick, 700);
          setTimeout(kick, 1800);
          if (!window.__potionAdInterval) {
            window.__potionAdInterval = setInterval(handleAdsAndPlay, 450);
          }
        })();`
      )
      .catch(() => {});
  });
  ytAudioWindow.on('closed', () => {
    ytAudioWindow = null;
    ytCurrentUrl = '';
  });
  return ytAudioWindow;
}

ipcMain.handle('potion:yt-control', async (_e, payload) => {
  const { action, url, volume } = payload || {};
  if (typeof volume === 'number') {
    ytTargetVolume = Math.max(0, Math.min(1, volume));
  }
  if (action === 'load' && url) {
    const win = ensureYtWindow();
    if (ytCurrentUrl !== url) {
      ytCurrentUrl = url;
      await win.loadURL(url, {
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      });
    } else {
      await win.webContents
        .executeJavaScript(
          `(() => { window.__potionTargetVol = ${ytTargetVolume}; const v = document.querySelector('video'); if (v) { v.muted = false; v.volume = ${ytTargetVolume}; v.play().catch(() => {}); } })();`
        )
        .catch(() => {});
    }
    return { ok: true };
  }
  if (!ytAudioWindow || ytAudioWindow.isDestroyed()) return { ok: true };
  if (action === 'play') {
    if (ytIdleDestroyTimer) {
      clearTimeout(ytIdleDestroyTimer);
      ytIdleDestroyTimer = null;
    }
    await ytAudioWindow.webContents
      .executeJavaScript(
        `(() => { window.__potionTargetVol = ${ytTargetVolume}; const v = document.querySelector('video'); if (v) { v.muted = false; v.volume = ${ytTargetVolume}; v.play().catch(() => {}); } })();`
      )
      .catch(() => {});
  } else if (action === 'pause') {
    await ytAudioWindow.webContents
      .executeJavaScript(
        `(() => { const v = document.querySelector('video'); if (v) v.pause(); })();`
      )
      .catch(() => {});
    // Reclaim YouTube renderer + GPU memory if paused for 90 seconds
    if (ytIdleDestroyTimer) clearTimeout(ytIdleDestroyTimer);
    ytIdleDestroyTimer = setTimeout(() => {
      ytIdleDestroyTimer = null;
      if (ytAudioWindow && !ytAudioWindow.isDestroyed()) {
        ytAudioWindow.destroy();
        ytAudioWindow = null;
        ytCurrentUrl = '';
      }
    }, 90_000);
  } else if (action === 'volume') {
    await ytAudioWindow.webContents
      .executeJavaScript(
        `(() => { window.__potionTargetVol = ${ytTargetVolume}; const v = document.querySelector('video'); if (v) v.volume = ${ytTargetVolume}; })();`
      )
      .catch(() => {});
  } else if (action === 'stop') {
    if (ytIdleDestroyTimer) {
      clearTimeout(ytIdleDestroyTimer);
      ytIdleDestroyTimer = null;
    }
    ytAudioWindow.destroy();
    ytAudioWindow = null;
    ytCurrentUrl = '';
  }
  return { ok: true };
});

ipcMain.handle('potion:update-config', (_event, patch) => {
  const next = writeConfigSync(patch || {});
  if (mainWindow && process.platform === 'win32' && patch && patch.glassIntensity) {
    try {
      const material = patch.glassIntensity === 'high' ? 'acrylic' : patch.glassIntensity === 'off' ? 'none' : 'mica';
      mainWindow.setBackgroundMaterial(material);
    } catch {
      // ignore unsupported OS material
    }
  }
  return next;
});

ipcMain.handle('potion:select-vault', async (_event, options = {}) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose your Potion notes folder',
    defaultPath: options.defaultPath || path.join(os.homedir(), 'Documents'),
    properties: ['openDirectory', 'createDirectory'],
  });

  if (result.canceled || !result.filePaths.length) {
    return null;
  }

  const vaultPath = result.filePaths[0];
  const cfg = readConfigSync();
  const recent = [vaultPath, ...(cfg.recentVaults || []).filter((p) => p !== vaultPath)].slice(0, 6);
  const next = writeConfigSync({ vaultPath, recentVaults: recent });
  return { vaultPath, config: next };
});

ipcMain.handle('potion:use-default-vault', async () => {
  const vaultPath = path.join(os.homedir(), 'Documents', 'Potion Vault');
  await fsp.mkdir(vaultPath, { recursive: true });
  const cfg = readConfigSync();
  const recent = [vaultPath, ...(cfg.recentVaults || []).filter((p) => p !== vaultPath)].slice(0, 6);
  const next = writeConfigSync({ vaultPath, recentVaults: recent });
  return { vaultPath, config: next };
});

ipcMain.handle('potion:switch-vault', async (_event, vaultPath) => {
  if (!vaultPath || !fs.existsSync(vaultPath)) {
    throw new Error('Folder no longer exists');
  }
  const cfg = readConfigSync();
  const recent = [vaultPath, ...(cfg.recentVaults || []).filter((p) => p !== vaultPath)].slice(0, 6);
  const next = writeConfigSync({ vaultPath, recentVaults: recent });
  return { vaultPath, config: next };
});

function detectDesktopCloudFolders() {
  const home = os.homedir();
  const oneDriveCandidates = [
    process.env.OneDrive,
    process.env.OneDriveConsumer,
    process.env.OneDriveCommercial,
    path.join(home, 'OneDrive'),
  ].filter(Boolean);
  const onedrive = oneDriveCandidates.find((p) => fs.existsSync(p)) || null;

  const gdriveCandidates = [
    'G:\\My Drive',
    'H:\\My Drive',
    'I:\\My Drive',
    path.join(home, 'Google Drive', 'My Drive'),
    path.join(home, 'Google Drive'),
    path.join(home, 'My Drive'),
  ];
  const gdrive = gdriveCandidates.find((p) => fs.existsSync(p)) || null;
  return { onedrive, gdrive };
}

async function copyMissingFilesRecursive(srcDir, dstDir) {
  let copied = 0;
  if (!srcDir || !fs.existsSync(srcDir) || path.resolve(srcDir) === path.resolve(dstDir)) {
    return 0;
  }
  await fsp.mkdir(dstDir, { recursive: true });
  const entries = await fsp.readdir(srcDir, { withFileTypes: true });
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue;
    const srcPath = path.join(srcDir, ent.name);
    const dstPath = path.join(dstDir, ent.name);
    if (ent.isDirectory()) {
      copied += await copyMissingFilesRecursive(srcPath, dstPath);
    } else if (ent.isFile() && !fs.existsSync(dstPath)) {
      await fsp.copyFile(srcPath, dstPath);
      copied += 1;
    }
  }
  return copied;
}

ipcMain.handle('potion:detect-cloud-folders', async () => {
  return detectDesktopCloudFolders();
});

ipcMain.handle('potion:connect-cloud-folder', async (_event, opts = {}) => {
  const provider = opts.provider === 'gdrive' ? 'gdrive' : 'onedrive';
  const detected = detectDesktopCloudFolders();
  let baseDir = opts.folderPath || (provider === 'gdrive' ? detected.gdrive : detected.onedrive);

  if (!baseDir || !fs.existsSync(baseDir)) {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: `Select your ${provider === 'gdrive' ? 'Google Drive' : 'OneDrive'} folder`,
      defaultPath: os.homedir(),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths.length) return null;
    baseDir = result.filePaths[0];
  }

  const targetVault = /potion$/i.test(baseDir.trim()) ? baseDir : path.join(baseDir, 'Potion');
  await fsp.mkdir(targetVault, { recursive: true });

  const cfg = readConfigSync();
  const copiedCount = await copyMissingFilesRecursive(cfg.vaultPath, targetVault);
  const recent = [targetVault, ...(cfg.recentVaults || []).filter((p) => p !== targetVault)].slice(0, 6);
  const next = writeConfigSync({ vaultPath: targetVault, recentVaults: recent });
  return { vaultPath: targetVault, config: next, copiedCount };
});

ipcMain.handle('potion:list-tree', async () => {
  const { vaultPath } = readConfigSync();
  if (!vaultPath || !fs.existsSync(vaultPath)) return [];
  return scanDirectory(vaultPath, vaultPath);
});

ipcMain.handle('potion:read-note', async (_event, filePath) => {
  const { vaultPath } = readConfigSync();
  const safePath = assertInsideVault(vaultPath, filePath);
  const content = await fsp.readFile(safePath, 'utf8');
  const stat = await fsp.stat(safePath);
  return {
    path: safePath,
    content,
    mtimeMs: stat.mtimeMs,
    birthtimeMs: stat.birthtimeMs,
  };
});

ipcMain.handle('potion:write-note', async (_event, { filePath, content }) => {
  const { vaultPath } = readConfigSync();
  const safePath = assertInsideVault(vaultPath, filePath);
  await fsp.mkdir(path.dirname(safePath), { recursive: true });
  await fsp.writeFile(safePath, content, 'utf8');
  const stat = await fsp.stat(safePath);
  return { ok: true, mtimeMs: stat.mtimeMs };
});

ipcMain.handle('potion:create-note', async (_event, { folderPath, title, initialContent = '' }) => {
  const { vaultPath } = readConfigSync();
  const targetDir = folderPath ? assertInsideVault(vaultPath, folderPath) : assertInsideVault(vaultPath, vaultPath);
  await fsp.mkdir(targetDir, { recursive: true });

  const baseName = sanitizeName(title) || 'Untitled';
  let candidate = path.join(targetDir, `${baseName}.md`);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(targetDir, `${baseName} ${counter}.md`);
    counter += 1;
  }

  await fsp.writeFile(candidate, initialContent, 'utf8');
  const name = path.basename(candidate, '.md');
  const relPath = path.relative(vaultPath, candidate).replace(/\\/g, '/');
  return {
    type: 'file',
    name,
    fileName: path.basename(candidate),
    path: candidate,
    relPath,
    mtimeMs: Date.now(),
  };
});

ipcMain.handle('potion:create-folder', async (_event, { parentPath, name }) => {
  const { vaultPath } = readConfigSync();
  const targetDir = parentPath ? assertInsideVault(vaultPath, parentPath) : assertInsideVault(vaultPath, vaultPath);
  const baseName = sanitizeName(name) || 'New Folder';
  let candidate = path.join(targetDir, baseName);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(targetDir, `${baseName} ${counter}`);
    counter += 1;
  }
  await fsp.mkdir(candidate, { recursive: true });
  return {
    type: 'folder',
    name: path.basename(candidate),
    path: candidate,
    relPath: path.relative(vaultPath, candidate).replace(/\\/g, '/'),
    children: [],
  };
});

ipcMain.handle('potion:rename-entry', async (_event, { targetPath, newName }) => {
  const { vaultPath } = readConfigSync();
  const safeOld = assertInsideVault(vaultPath, targetPath);
  const stat = await fsp.stat(safeOld);
  const clean = sanitizeName(newName);
  if (!clean) throw new Error('Invalid name');

  const ext = stat.isDirectory() ? '' : path.extname(safeOld) || '.md';
  const finalName = stat.isDirectory() ? clean : clean.endsWith(ext) ? clean : `${clean}${ext}`;
  const safeNew = assertInsideVault(vaultPath, path.join(path.dirname(safeOld), finalName));

  if (safeOld.toLowerCase() !== safeNew.toLowerCase() && fs.existsSync(safeNew)) {
    throw new Error('An item with that name already exists');
  }
  await fsp.rename(safeOld, safeNew);
  return {
    oldPath: safeOld,
    newPath: safeNew,
    name: stat.isDirectory() ? path.basename(safeNew) : path.basename(safeNew, ext),
    relPath: path.relative(vaultPath, safeNew).replace(/\\/g, '/'),
  };
});

ipcMain.handle('potion:move-entry', async (_event, { sourcePath, targetFolderPath }) => {
  const { vaultPath } = readConfigSync();
  const safeSrc = assertInsideVault(vaultPath, sourcePath);
  const safeDestDir = targetFolderPath
    ? assertInsideVault(vaultPath, targetFolderPath)
    : assertInsideVault(vaultPath, vaultPath);

  if (safeSrc === safeDestDir || safeDestDir.startsWith(safeSrc + path.sep)) {
    throw new Error('Cannot move a folder into itself');
  }

  const baseName = path.basename(safeSrc);
  const safeNew = assertInsideVault(vaultPath, path.join(safeDestDir, baseName));

  if (safeSrc === safeNew) {
    return {
      oldPath: safeSrc,
      newPath: safeNew,
      relPath: path.relative(vaultPath, safeNew).replace(/\\/g, '/'),
    };
  }

  await fsp.mkdir(safeDestDir, { recursive: true });
  await fsp.rename(safeSrc, safeNew);
  return {
    oldPath: safeSrc,
    newPath: safeNew,
    relPath: path.relative(vaultPath, safeNew).replace(/\\/g, '/'),
  };
});

async function getLibraryMeta(bucketDir) {
  const metaPath = path.join(bucketDir, 'manifest.json');
  try {
    return JSON.parse(await fsp.readFile(metaPath, 'utf8'));
  } catch {
    return {};
  }
}

async function saveLibraryMeta(bucketDir, meta) {
  await fsp.mkdir(bucketDir, { recursive: true });
  await fsp.writeFile(path.join(bucketDir, 'manifest.json'), JSON.stringify(meta, null, 2), 'utf8');
}

async function moveToBucket(vaultPath, safePath, bucketName) {
  const bucketDir = path.join(vaultPath, bucketName);
  await fsp.mkdir(bucketDir, { recursive: true });
  const baseName = path.basename(safePath);
  const storedName = `${Date.now()}__${baseName}`;
  const destPath = path.join(bucketDir, storedName);
  const originalRelPath = path.relative(vaultPath, safePath).replace(/\\/g, '/');

  await fsp.rename(safePath, destPath);
  const meta = await getLibraryMeta(bucketDir);
  meta[storedName] = {
    name: baseName.replace(/\.(md|markdown|txt)$/i, ''),
    originalRelPath,
    timestampMs: Date.now(),
  };
  await saveLibraryMeta(bucketDir, meta);
  return { ok: true };
}

async function listBucket(vaultPath, bucketName) {
  if (!vaultPath) return [];
  const bucketDir = path.join(vaultPath, bucketName);
  if (!fs.existsSync(bucketDir)) return [];
  const meta = await getLibraryMeta(bucketDir);
  const entries = await fsp.readdir(bucketDir).catch(() => []);
  const items = [];
  for (const entryName of entries) {
    if (entryName === 'manifest.json') continue;
    const fullPath = path.join(bucketDir, entryName);
    const info = meta[entryName];
    items.push({
      path: fullPath,
      name: info?.name || entryName.replace(/^\d+__/, '').replace(/\.(md|markdown|txt)$/i, ''),
      originalRelPath: info?.originalRelPath || entryName.replace(/^\d+__/, ''),
      timestampMs: info?.timestampMs || Date.now(),
    });
  }
  items.sort((a, b) => b.timestampMs - a.timestampMs);
  return items;
}

async function restoreFromBucket(vaultPath, storedPath, bucketName) {
  const bucketDir = path.join(vaultPath, bucketName);
  const safeStored = assertInsideVault(bucketDir, storedPath);
  const storedName = path.basename(safeStored);
  const meta = await getLibraryMeta(bucketDir);
  const info = meta[storedName];
  const relTarget = info?.originalRelPath || storedName.replace(/^\d+__/, '');
  let destPath = assertInsideVault(vaultPath, path.join(vaultPath, relTarget));

  await fsp.mkdir(path.dirname(destPath), { recursive: true });
  if (fs.existsSync(destPath)) {
    const ext = path.extname(destPath);
    const stem = destPath.slice(0, destPath.length - ext.length);
    destPath = `${stem} (restored)${ext}`;
  }
  await fsp.rename(safeStored, destPath);
  delete meta[storedName];
  await saveLibraryMeta(bucketDir, meta);
  return { ok: true, restoredPath: destPath };
}

ipcMain.handle('potion:delete-entry', async (_event, targetPath) => {
  const { vaultPath } = readConfigSync();
  const safePath = assertInsideVault(vaultPath, targetPath);
  if (safePath === path.resolve(vaultPath)) {
    throw new Error('Cannot delete vault root');
  }
  return moveToBucket(vaultPath, safePath, '.potion-trash');
});

ipcMain.handle('potion:archive-entry', async (_event, targetPath) => {
  const { vaultPath } = readConfigSync();
  const safePath = assertInsideVault(vaultPath, targetPath);
  if (safePath === path.resolve(vaultPath)) {
    throw new Error('Cannot archive vault root');
  }
  return moveToBucket(vaultPath, safePath, '.potion-archive');
});

ipcMain.handle('potion:list-archived', async () => {
  const { vaultPath } = readConfigSync();
  return listBucket(vaultPath, '.potion-archive');
});

ipcMain.handle('potion:restore-archived', async (_event, archivedPath) => {
  const { vaultPath } = readConfigSync();
  return restoreFromBucket(vaultPath, archivedPath, '.potion-archive');
});

ipcMain.handle('potion:list-trash', async () => {
  const { vaultPath } = readConfigSync();
  return listBucket(vaultPath, '.potion-trash');
});

ipcMain.handle('potion:restore-trash', async (_event, trashPath) => {
  const { vaultPath } = readConfigSync();
  return restoreFromBucket(vaultPath, trashPath, '.potion-trash');
});

ipcMain.handle('potion:delete-permanently', async (_event, targetPath) => {
  const { vaultPath } = readConfigSync();
  const safePath = assertInsideVault(vaultPath, targetPath);
  await fsp.rm(safePath, { recursive: true, force: true });
  for (const bucket of ['.potion-trash', '.potion-archive']) {
    const bucketDir = path.join(vaultPath, bucket);
    if (safePath.startsWith(bucketDir + path.sep)) {
      const meta = await getLibraryMeta(bucketDir);
      delete meta[path.basename(safePath)];
      await saveLibraryMeta(bucketDir, meta);
    }
  }
  return { ok: true };
});

ipcMain.handle('potion:empty-trash', async () => {
  const { vaultPath } = readConfigSync();
  if (!vaultPath) return { ok: true };
  const trashDir = path.join(vaultPath, '.potion-trash');
  await fsp.rm(trashDir, { recursive: true, force: true });
  return { ok: true };
});

ipcMain.handle('potion:search-vault', async (_event, { query, caseSensitive = false }) => {
  const { vaultPath } = readConfigSync();
  if (!vaultPath || !query || !query.trim()) return [];
  const needle = caseSensitive ? query.trim() : query.trim().toLowerCase();
  const results = [];

  async function walk(dir) {
    if (results.length >= 60) return;
    const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (results.length >= 60) return;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile() && /\.(md|markdown|txt)$/i.test(entry.name)) {
        const title = entry.name.replace(/\.(md|markdown|txt)$/i, '');
        const raw = await fsp.readFile(full, 'utf8').catch(() => '');
        // Strip hidden potion block trailer before searching
        const cleanText = raw.replace(/<!--\s*potion-blocks:[\s\S]*?-->\s*$/m, '');
        const hayTitle = caseSensitive ? title : title.toLowerCase();
        const hayBody = caseSensitive ? cleanText : cleanText.toLowerCase();

        const titleIdx = hayTitle.indexOf(needle);
        const bodyIdx = hayBody.indexOf(needle);
        if (titleIdx !== -1 || bodyIdx !== -1) {
          let snippet = '';
          if (bodyIdx !== -1) {
            const start = Math.max(0, bodyIdx - 38);
            const end = Math.min(cleanText.length, bodyIdx + needle.length + 68);
            snippet = cleanText.slice(start, end).replace(/\s+/g, ' ').trim();
            if (start > 0) snippet = '…' + snippet;
            if (end < cleanText.length) snippet = snippet + '…';
          }
          results.push({
            path: full,
            name: title,
            relPath: path.relative(vaultPath, full).replace(/\\/g, '/'),
            snippet,
          });
        }
      }
    }
  }

  await walk(vaultPath);
  return results;
});

ipcMain.handle('potion:reveal-in-explorer', (_event, targetPath) => {
  if (targetPath && fs.existsSync(targetPath)) {
    shell.showItemInFolder(targetPath);
  }
});

ipcMain.handle('potion:fetch-metadata', async (_event, rawUrl) => {
  const { fetchLinkMetadata } = await import('../server/metadataEngine.mjs');
  return fetchLinkMetadata(rawUrl);
});

ipcMain.handle('potion:fetch-article', async (_event, rawUrl) => {
  const { fetchArticleContent } = await import('../server/metadataEngine.mjs');
  return fetchArticleContent(rawUrl);
});

ipcMain.handle('potion:search-media', async (_event, { category, query, apiKeys }) => {
  const { searchMediaCatalog } = await import('../server/mediaEngine.mjs');
  return searchMediaCatalog({ category, query, apiKeys });
});

ipcMain.handle('potion:ai-chat', async (_event, payload) => {
  const { runAiChat } = await import('../server/aiEngine.mjs');
  return runAiChat(payload);
});

const GITHUB_OWNER = 'Nilanjan-Singha';
const GITHUB_REPO = 'potion-notes';

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

ipcMain.handle('potion:check-updates', async () => {
  const currentVersion = app.getVersion() || '1.0.0';
  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `Potion/${currentVersion}`,
        },
      }
    );
    if (res.status === 404) {
      return {
        ok: true,
        currentVersion,
        latestVersion: currentVersion,
        updateAvailable: false,
        noReleases: true,
        releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`,
      };
    }
    if (!res.ok) {
      return { ok: false, currentVersion, error: `GitHub returned HTTP ${res.status}` };
    }
    const rel = await res.json();
    const latestVersion = String(rel.tag_name || rel.name || currentVersion).replace(/^v/i, '');
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const bestAsset =
      assets.find((a) => /setup\.exe$/i.test(a.name || '')) ||
      assets.find((a) => /portable\.exe$/i.test(a.name || '')) ||
      assets.find((a) => /\.exe$/i.test(a.name || '')) ||
      assets[0];
    return {
      ok: true,
      currentVersion,
      latestVersion,
      updateAvailable: compareSemver(latestVersion, currentVersion) > 0,
      releaseNotes: typeof rel.body === 'string' ? rel.body.slice(0, 400) : '',
      assetName: bestAsset?.name || '',
      downloadUrl: bestAsset?.browser_download_url || '',
      releaseUrl: rel.html_url || `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`,
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion,
      error: err instanceof Error ? err.message : 'Network error checking updates',
    };
  }
});

ipcMain.handle('potion:download-update', async (_event, payload) => {
  const { downloadUrl, assetName } = payload || {};
  if (!downloadUrl || !/^https?:\/\//i.test(downloadUrl)) {
    return { ok: false, error: 'Missing download URL' };
  }
  try {
    const safeName = (assetName || 'Potion-Update.exe').replace(/[<>:"/\\|?*]/g, '_');
    const destPath = path.join(app.getPath('downloads'), safeName);
    const res = await fetch(downloadUrl, {
      redirect: 'follow',
      headers: { 'User-Agent': `Potion/${app.getVersion() || '1.0.0'}` },
    });
    if (!res.ok || !res.body) {
      return { ok: false, error: `Download failed (HTTP ${res.status})` };
    }
    const totalBytes = Number(res.headers.get('content-length')) || 0;
    let receivedBytes = 0;
    const outStream = fs.createWriteStream(destPath);
    const reader = res.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      outStream.write(Buffer.from(value));
      receivedBytes += value.byteLength;
      if (mainWindow && !mainWindow.isDestroyed()) {
        const percent = totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : 0;
        mainWindow.webContents.send('potion:update-progress', {
          percent,
          receivedBytes,
          totalBytes,
        });
      }
    }
    await new Promise((resolve, reject) => {
      outStream.on('finish', resolve);
      outStream.on('error', reject);
      outStream.end();
    });
    return { ok: true, filePath: destPath };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Download failed' };
  }
});

ipcMain.handle('potion:install-update', async (_event, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) {
    return { ok: false, error: 'Downloaded installer not found' };
  }
  const errStr = await shell.openPath(filePath);
  if (errStr) return { ok: false, error: errStr };
  setTimeout(() => app.quit(), 400);
  return { ok: true };
});

ipcMain.handle('potion:window-control', (_event, action) => {
  if (!mainWindow) return { maximized: false };
  if (action === 'minimize') mainWindow.minimize();
  else if (action === 'maximize') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  } else if (action === 'close') {
    mainWindow.close();
  }
  return { maximized: mainWindow?.isMaximized() || false };
});
