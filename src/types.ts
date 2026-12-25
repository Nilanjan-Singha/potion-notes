import type { EditorJSData } from 'nextgen-block-editor';

export type PotionTheme =
  | 'obsidian'
  | 'macos-dark'
  | 'macos-light'
  | 'catppuccin-mocha'
  | 'cloud'
  | 'parchment'
  | 'nord'
  | 'midnight';

export const DARK_THEMES: PotionTheme[] = [
  'obsidian',
  'macos-dark',
  'catppuccin-mocha',
  'nord',
  'midnight',
];

export function isDarkPotionTheme(theme: PotionTheme): boolean {
  return DARK_THEMES.includes(theme);
}
export type PotionFont = 'sans' | 'serif' | 'mono';
export type PotionMeasure = 'narrow' | 'standard' | 'wide';
export type GlassIntensity = 'low' | 'medium' | 'high' | 'off';
export type PotionLayoutMode = 'classic' | 'dock';
export type NoteViewMode = 'edit' | 'preview';
export type NoteKind = 'note' | 'whiteboard' | 'database' | 'moodboard' | 'reader' | 'kanban';

export type HighlightColor = 'amber' | 'emerald' | 'sky' | 'rose';

export interface ReaderBlock {
  id: string;
  tag: 'heading' | 'h1' | 'h2' | 'h3' | 'h4' | 'quote' | 'p' | 'code' | 'image' | 'list';
  text: string;
  src?: string;
  caption?: string;
  language?: string;
  items?: string[];
  ordered?: boolean;
}

export interface ReaderHighlight {
  id: string;
  text: string;
  note?: string;
  page?: string;
  color: HighlightColor;
  createdAt: number;
}

export interface ReaderArticleResult {
  url: string;
  title: string;
  author: string;
  siteName: string;
  favicon: string;
  blocks: ReaderBlock[];
}

export interface ReaderSceneData {
  sourceType: 'empty' | 'article' | 'pdf';
  url?: string;
  title?: string;
  author?: string;
  siteName?: string;
  favicon?: string;
  blocks?: ReaderBlock[];
  pdfName?: string;
  pdfDataUrl?: string;
  pdfStorageKey?: string;
  pdfLocalPath?: string;
  pdfPage?: number;
  articleScrollTop?: number;
  highlights: ReaderHighlight[];
}

export type StickyColor = 'yellow' | 'peach' | 'mint' | 'sky' | 'lavender' | 'rose';

export interface MoodboardCard {
  id: string;
  type: 'link' | 'image' | 'sticky';
  createdAt: number;
  // Link / social post fields
  url?: string;
  platform?: LinkMetadata['platform'];
  title?: string;
  description?: string;
  author?: string;
  image?: string;
  favicon?: string;
  siteName?: string;
  extra?: LinkMetadata['extra'];
  loading?: boolean;
  // Sticky note fields
  text?: string;
  color?: StickyColor;
  tilt?: number;
}

export interface MoodboardSceneData {
  cards: MoodboardCard[];
}
export type WorkspaceView =
  | 'all-docs'
  | 'curation'
  | 'tasks'
  | 'calendar'
  | 'reminders'
  | 'focus'
  | 'tracker'
  | 'connections'
  | 'archived'
  | 'deleted'
  | 'editor';

export type MoodId = 'radiant' | 'focused' | 'calm' | 'electric' | 'meh' | 'drained';

export interface MoodEntry {
  dateIso: string; // YYYY-MM-DD
  mood: MoodId;
  note?: string;
}

export interface CuratedPlaylist {
  id: string;
  spaceId: string;
  title: string;
  url: string;
  coverUrl?: string;
  vibe?: string;
  createdAt: number;
}

export interface WishlistItem {
  id: string;
  spaceId: string;
  title: string;
  url?: string;
  imageUrl?: string;
  price?: string;
  priority: 'must' | 'want' | 'someday';
  bought: boolean;
  createdAt: number;
}

export interface BucketListItem {
  id: string;
  spaceId: string;
  title: string;
  category: 'Travel' | 'Skill' | 'Creative' | 'Wild' | 'Life';
  targetYear?: string;
  imageUrl?: string;
  done: boolean;
  createdAt: number;
}

export interface PersonalGoal {
  id: string;
  spaceId: string;
  title: string;
  progress: number; // 0..100
  targetDate?: string;
  category?: string;
  imageUrl?: string;
  createdAt: number;
}

export interface CurationGalleryCard {
  id: string;
  spaceId: string;
  title: string;
  imageUrl?: string;
  linkedPath?: string;
  url?: string;
  createdAt: number;
}

export interface CuratedQuote {
  id: string;
  spaceId: string;
  text: string;
  author?: string;
  createdAt: number;
}

export interface CuratedPlace {
  id: string;
  spaceId: string;
  name: string;
  city?: string;
  vibe?: string;
  imageUrl?: string;
  visited: boolean;
  createdAt: number;
}

export interface CurationProfile {
  title?: string;
  avatarUrl?: string;
  coverUrl?: string;
  mantra?: string;
  quote?: string;
  sectionTitle?: string;
  playlistEmbedUrl?: string;
  playlistTitle?: string;
  playlistArtist?: string;
  playlistCover?: string;
  sidePhotoUrl?: string;
}

export type PastelFolderTone = 'blush' | 'sage' | 'peach' | 'butter' | 'lavender' | 'sky';

export type FolderColumnType = 'text' | 'number' | 'date' | 'checkbox' | 'url';

export interface FolderTableColumn {
  id: string;
  name: string;
  type: FolderColumnType;
}

export interface CustomCurationItem {
  id: string;
  text: string;
  url?: string;
  imageUrl?: string;
  done?: boolean;
  fields?: Record<string, string | boolean>;
  createdAt: number;
}

export interface CustomCurationFolder {
  id: string;
  spaceId: string;
  label: string;
  tone: PastelFolderTone;
  customColor?: string;
  images?: string[];
  titleColumnLabel?: string;
  columns?: FolderTableColumn[];
  items: CustomCurationItem[];
  createdAt: number;
}

export interface FolderCustomization {
  label?: string;
  tone?: PastelFolderTone;
  customColor?: string;
  images?: string[];
}

export interface CuratedSite {
  id: string;
  spaceId: string;
  title: string;
  url: string;
  faviconUrl?: string;
  createdAt: number;
}

export interface CuratedHabit {
  id: string;
  spaceId: string;
  name: string;
  emoji: string;
  color: string;
  frequency: 'daily' | '5x-week' | '3x-week';
  completedDates: string[]; // YYYY-MM-DD[]
  createdAt: number;
}

export interface BuiltinFolderTableExtra {
  columns: FolderTableColumn[];
  values: Record<string, Record<string, string | boolean>>; // keyed by item.id -> col.id -> value
}

export interface CurationStore {
  profile?: Record<string, CurationProfile>; // keyed by spaceId
  galleryCards?: CurationGalleryCard[];
  moods: Record<string, MoodEntry>; // keyed by `${spaceId}::${dateIso}`
  habits?: CuratedHabit[];
  playlists: CuratedPlaylist[];
  wishlist: WishlistItem[];
  bucketList: BucketListItem[];
  goals: PersonalGoal[];
  quotes?: CuratedQuote[];
  places?: CuratedPlace[];
  sites?: CuratedSite[];
  customFolders?: CustomCurationFolder[];
  folderOverrides?: Record<string, FolderCustomization>; // keyed by `${spaceId}::${folderId}`
  folderTableExtras?: Record<string, BuiltinFolderTableExtra>; // keyed by `${spaceId}::${folderId}`
}

export type MediaCategory = 'movies-tv' | 'books' | 'games' | 'anime';
export type MediaStatus = 'in-progress' | 'completed' | 'planned' | 'dropped';

export type AiProvider = 'openai' | 'claude' | 'gemini' | 'openrouter' | 'custom';

export type AiAssistantIcon =
  | 'sapphire'
  | 'ruby'
  | 'emerald'
  | 'magenta'
  | 'amethyst'
  | 'amber'
  | 'orb';

export interface AiAssistantConfig {
  provider: AiProvider;
  model: string;
  customBaseUrl?: string;
  systemPrompt?: string;
  icon?: AiAssistantIcon;
  toolsEnabled?: boolean;
  disabledTools?: string[];
  keys: Partial<Record<AiProvider, string>>;
}

export type AiChatScope = 'canvas' | 'vault' | 'none';

export interface AiSourceRef {
  title: string;
  path: string;
  kind: 'note' | 'pdf' | 'reader' | 'database' | 'kanban' | 'moodboard';
  page?: number;
}

export interface AiToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface AiToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AiActionRecord {
  id: string;
  tool: string;
  label: string;
  detail?: string;
  entityType: 'task' | 'reminder' | 'event' | 'note' | 'curation' | 'watchlist' | 'canvas';
  entityId: string;
  undoSnapshot?: unknown;
  undone?: boolean;
}

export interface AiChatWireMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolCalls?: AiToolCall[];
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  sources?: AiSourceRef[];
  actions?: AiActionRecord[];
  needsConfirm?: boolean;
  createdAt: number;
}

export type CloudSyncProvider =
  | 'local'
  | 'gdrive'
  | 'onedrive'
  | 'turso'
  | 'appwrite'
  | 'firebase'
  | 'mongodb'
  | 'supabase';

export interface DetectedCloudFolders {
  onedrive: string | null;
  gdrive: string | null;
}

export interface CloudSyncConfig {
  provider: CloudSyncProvider;
  endpointUrl?: string;
  apiKey?: string;
  projectId?: string;
  databaseId?: string;
  collectionName?: string;
  autoSync?: boolean;
  lastSyncedAt?: number;
}

export interface MediaApiKeys {
  tmdbKey?: string;
  rawgKey?: string;
  googleBooksKey?: string;
  elevenLabsKey?: string;
}

export interface MediaSearchResult {
  externalId: string;
  category: MediaCategory;
  title: string;
  subtitle: string;
  year: string;
  coverUrl: string;
  description: string;
  totalUnits: number;
  unitLabel: string;
  ratingHint?: number;
  source: string;
}

export interface MediaTrackerItem {
  id: string;
  spaceId: string;
  category: MediaCategory;
  status: MediaStatus;
  title: string;
  subtitle?: string;
  year?: string;
  coverUrl?: string;
  description?: string;
  notes?: string;
  rating: number; // 0..10
  progress: number;
  totalUnits: number;
  unitLabel: string;
  createdAt: number;
  updatedAt: number;
}

export interface LinkMetadata {
  url: string;
  platform: 'web' | 'x' | 'youtube' | 'github' | 'reddit' | 'instagram' | 'linkedin' | 'figma' | 'image';
  title: string;
  description: string;
  author: string;
  image: string;
  favicon: string;
  siteName: string;
  extra?: {
    language?: string;
    stars?: number;
  };
}

export interface LibraryItem {
  path: string;
  name: string;
  originalRelPath: string;
  timestampMs: number;
}

export type DatabaseFieldType = 'text' | 'select' | 'number' | 'checkbox' | 'date';

export interface DatabaseColumn {
  id: string;
  name: string;
  type: DatabaseFieldType;
  hidden?: boolean;
}

export interface DatabaseRow {
  id: string;
  cover?: string;
  cells: Record<string, string | boolean>;
}

export interface DatabaseSceneData {
  columns: DatabaseColumn[];
  rows: DatabaseRow[];
  viewMode?: 'table' | 'gallery';
  rowHeight?: 'compact' | 'medium' | 'tall';
  striped?: boolean;
}

export interface WhiteboardSceneData {
  elements: readonly Record<string, unknown>[];
  appState?: Record<string, unknown>;
}

export interface KanbanCard {
  id: string;
  columnId: string;
  title: string;
  description?: string;
  priority?: 'low' | 'medium' | 'high';
  tags?: string[];
  dueDate?: string;
  checklist?: { id: string; text: string; done: boolean }[];
  createdAt: number;
}

export interface KanbanColumn {
  id: string;
  title: string;
  color: string;
}

export interface KanbanSceneData {
  columns: KanbanColumn[];
  cards: KanbanCard[];
}

export interface PotionSpace {
  id: string;
  name: string;
  color: string;
  folderName: string; // '' for root space, or folder name inside vault for isolated space
}

export interface PotionConfig {
  vaultPath: string | null;
  recentVaults: string[];
  onboarded: boolean;
  theme: PotionTheme;
  font: PotionFont;
  measure: PotionMeasure;
  glassIntensity: GlassIntensity;
  layoutMode?: PotionLayoutMode;
  trackerDefaultView?: 'shelf' | 'grid';
  accentColor?: string;
  voiceProvider?: 'browser' | 'elevenlabs';
  voiceLanguage?: string;
  aiAssistant?: AiAssistantConfig;
  cloudSync?: CloudSyncConfig;
  bookmarks: string[];
  spaces?: PotionSpace[];
  activeSpaceId?: string;
  apiKeys?: MediaApiKeys;
  enabledBlocks?: string[];
  spellcheck?: boolean;
  autoSaveMs?: number;
  defaultMode?: NoteViewMode;
  showStatusBar?: boolean;
  windowBounds?: { width: number; height: number; x?: number; y?: number };
}

export interface VaultFolderNode {
  type: 'folder';
  name: string;
  path: string;
  relPath: string;
  children: VaultNode[];
}

export interface VaultFileNode {
  type: 'file';
  name: string;
  fileName: string;
  path: string;
  relPath: string;
  mtimeMs: number;
  size?: number;
}

export type VaultNode = VaultFolderNode | VaultFileNode;

export interface SearchResult {
  path: string;
  name: string;
  relPath: string;
  snippet: string;
}

export interface NoteTab {
  path: string;
  name: string;
  relPath: string;
  kind: NoteKind;
  pinned: boolean;
  mode: NoteViewMode;
  tags: string[];
  data: EditorJSData;
  whiteboardData?: WhiteboardSceneData;
  databaseData?: DatabaseSceneData;
  moodboardData?: MoodboardSceneData;
  readerData?: ReaderSceneData;
  kanbanData?: KanbanSceneData;
  mtimeMs: number;
  birthtimeMs?: number;
  dirty?: boolean;
  dictationRev?: number;
  loaded: boolean;
}

export interface OutlineItem {
  id: string;
  level: number;
  text: string;
  index: number;
}

export interface PotionAPI {
  getConfig: () => Promise<PotionConfig>;
  updateConfig: (patch: Partial<PotionConfig>) => Promise<PotionConfig>;
  selectVault: (options?: { defaultPath?: string; seedStarter?: boolean }) => Promise<{
    vaultPath: string;
    config: PotionConfig;
  } | null>;
  useDefaultVault: (options?: { seedStarter?: boolean }) => Promise<{
    vaultPath: string;
    config: PotionConfig;
  }>;
  switchVault: (vaultPath: string) => Promise<{
    vaultPath: string;
    config: PotionConfig;
  }>;
  detectCloudFolders?: () => Promise<DetectedCloudFolders>;
  connectCloudFolder?: (opts: {
    provider: 'onedrive' | 'gdrive';
    folderPath?: string;
  }) => Promise<{ vaultPath: string; config: PotionConfig; copiedCount: number } | null>;
  checkUpdates?: () => Promise<{
    ok: boolean;
    currentVersion: string;
    latestVersion?: string;
    updateAvailable?: boolean;
    noReleases?: boolean;
    releaseNotes?: string;
    assetName?: string;
    downloadUrl?: string;
    releaseUrl?: string;
    error?: string;
  }>;
  downloadUpdate?: (payload: {
    downloadUrl: string;
    assetName?: string;
  }) => Promise<{ ok: boolean; filePath?: string; error?: string }>;
  installUpdate?: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateProgress?: (
    cb: (info: { percent: number; receivedBytes: number; totalBytes: number }) => void
  ) => () => void;
  listTree: () => Promise<VaultNode[]>;
  readNote: (filePath: string) => Promise<{
    path: string;
    content: string;
    mtimeMs: number;
    birthtimeMs: number;
  }>;
  writeNote: (filePath: string, content: string) => Promise<{ ok: boolean; mtimeMs: number }>;
  createNote: (opts: {
    folderPath?: string | null;
    title?: string;
    initialContent?: string;
  }) => Promise<VaultFileNode>;
  createFolder: (opts: {
    parentPath?: string | null;
    name?: string;
  }) => Promise<VaultFolderNode>;
  renameEntry: (
    targetPath: string,
    newName: string
  ) => Promise<{ oldPath: string; newPath: string; name: string; relPath: string }>;
  moveEntry: (
    sourcePath: string,
    targetFolderPath: string | null
  ) => Promise<{ oldPath: string; newPath: string; relPath: string }>;
  deleteEntry: (targetPath: string) => Promise<{ ok: boolean }>;
  archiveEntry: (targetPath: string) => Promise<{ ok: boolean }>;
  listArchived: () => Promise<LibraryItem[]>;
  restoreArchived: (archivedPath: string) => Promise<{ ok: boolean; restoredPath: string }>;
  listTrash: () => Promise<LibraryItem[]>;
  restoreTrash: (trashPath: string) => Promise<{ ok: boolean; restoredPath: string }>;
  deletePermanently: (targetPath: string) => Promise<{ ok: boolean }>;
  emptyTrash: () => Promise<{ ok: boolean }>;
  searchVault: (query: string, caseSensitive?: boolean) => Promise<SearchResult[]>;
  revealInExplorer: (targetPath: string) => Promise<void>;
  fetchMetadata: (url: string) => Promise<LinkMetadata>;
  getMetadataEndpoint?: () => Promise<string>;
  fetchArticle: (url: string) => Promise<ReaderArticleResult>;
  searchMedia: (params: {
    category: MediaCategory;
    query: string;
    apiKeys?: MediaApiKeys;
  }) => Promise<MediaSearchResult[]>;
  aiChat: (payload: {
    provider: AiProvider;
    apiKey?: string;
    model?: string;
    baseUrl?: string;
    systemPrompt?: string;
    messages: AiChatWireMessage[];
    tools?: AiToolDefinition[];
  }) => Promise<{ reply: string; model: string; toolCalls?: AiToolCall[] }>;
  ytControl?: (payload: {
    action: 'load' | 'play' | 'pause' | 'volume' | 'stop';
    url?: string;
    volume?: number;
  }) => Promise<{ ok: boolean }>;
  windowControl: (action: 'minimize' | 'maximize' | 'close') => Promise<{ maximized: boolean }>;
  onWindowState: (callback: (state: { maximized: boolean }) => void) => () => void;
}

declare global {
  interface Window {
    potion?: PotionAPI;
  }
}
