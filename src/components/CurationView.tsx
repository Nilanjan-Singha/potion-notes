import { TuckedFolderCollage } from './FolderTuckArt';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BucketListItem,
  CuratedPlace,
  CuratedPlaylist,
  CuratedQuote,
  CuratedSite,
  CurationProfile,
  CurationStore,
  CustomCurationFolder,
  FolderTableColumn,
  LinkMetadata,
  MediaTrackerItem,
  MoodId,
  PastelFolderTone,
  PersonalGoal,
  PotionSpace,
  WishlistItem,
  WorkspaceView,
} from '../types';
import type { PotionTask } from './TasksView';
import type { PotionReminder } from './RemindersView';
import type { CalendarEvent } from './CalendarView';
import { CurationFolderDbView } from './CurationFolderDbView';
import {
  BellIcon,
  CalendarIcon,
  CheckCircleIcon,
  CloseIcon,
  EditPencilIcon,
  HeadphonesIcon,
  ImageIcon,
  PlusIcon,
  PotionLogo,
  TrackerIcon,
  TrashIcon,
} from './Icons';

interface CurationViewProps {
  space: PotionSpace;
  curation: CurationStore;
  trackerItems: MediaTrackerItem[];
  tasks: PotionTask[];
  reminders: PotionReminder[];
  events: CalendarEvent[];
  availableNotes: { path: string; name: string }[];
  onChangeCuration: (next: CurationStore) => void;
  onOpenNote: (path: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleReminder: (remId: string) => void;
  onFetchMetadata: (url: string) => Promise<LinkMetadata>;
  onNavigateView: (view: WorkspaceView) => void;
  onOpenDailyNote: (dateIso: string) => void;
}

type CurationFolderId =
  | 'mood'
  | 'playlists'
  | 'wishlist'
  | 'bucket'
  | 'goals'
  | 'quotes-places'
  | `custom:${string}`;

const DEFAULT_DASHBOARD_COVER =
  'https://i.pinimg.com/originals/97/6c/9a/976c9a0d1a0d17d8bd4421e8884e8704.jpg';

interface PredefinedFolderTemplate {
  id: string;
  label: string;
  description: string;
  tone: PastelFolderTone;
  customColor: string;
  titleColumnLabel: string;
  columns: FolderTableColumn[];
  seedDefault?: boolean;
}

const PREDEFINED_FOLDER_TEMPLATES: PredefinedFolderTemplate[] = [
  {
    id: 'bookmarks',
    label: 'Bookmarks',
    description: 'Save web links, tools, and references by category.',
    tone: 'sky',
    customColor: '#a5b4fc',
    titleColumnLabel: 'Title',
    columns: [
      { id: 'link', name: 'URL', type: 'url' },
      { id: 'category', name: 'Category', type: 'text' },
      { id: 'notes', name: 'Notes', type: 'text' },
    ],
    seedDefault: true,
  },
  {
    id: 'travel-planner',
    label: 'Travel Planner',
    description: 'Plan destinations, trip dates, budgets, and bookings.',
    tone: 'sage',
    customColor: '#99f6e4',
    titleColumnLabel: 'Destination',
    columns: [
      { id: 'dates', name: 'Dates', type: 'date' },
      { id: 'budget', name: 'Budget', type: 'number' },
      { id: 'booked', name: 'Booked', type: 'checkbox' },
      { id: 'notes', name: 'Notes', type: 'text' },
    ],
    seedDefault: true,
  },
  {
    id: 'subscriptions',
    label: 'Subscriptions',
    description: 'Track recurring SaaS bills, monthly costs, and renewal dates.',
    tone: 'blush',
    customColor: '#fda4af',
    titleColumnLabel: 'Service',
    columns: [
      { id: 'cost', name: 'Cost / mo', type: 'number' },
      { id: 'renewal', name: 'Renewal', type: 'date' },
      { id: 'active', name: 'Active', type: 'checkbox' },
      { id: 'link', name: 'Link', type: 'url' },
    ],
    seedDefault: true,
  },
  {
    id: 'recipes-cafes',
    label: 'Recipes & Cafes',
    description: 'Collect recipes, coffee shops, and restaurants to try.',
    tone: 'peach',
    customColor: '#fdba74',
    titleColumnLabel: 'Name',
    columns: [
      { id: 'link', name: 'Location / Link', type: 'url' },
      { id: 'vibe', name: 'Cuisine / Vibe', type: 'text' },
      { id: 'tried', name: 'Tried', type: 'checkbox' },
    ],
    seedDefault: true,
  },
  {
    id: 'job-tracker',
    label: 'Job Tracker',
    description: 'Track applications, interview stages, listings, and follow-ups.',
    tone: 'lavender',
    customColor: '#c4b5fd',
    titleColumnLabel: 'Company / Role',
    columns: [
      { id: 'status', name: 'Stage', type: 'text' },
      { id: 'applied', name: 'Applied', type: 'date' },
      { id: 'link', name: 'Listing', type: 'url' },
      { id: 'followup', name: 'Followed Up', type: 'checkbox' },
    ],
  },
  {
    id: 'syllabus-tracker',
    label: 'Syllabus Tracker',
    description: 'Break down chapters, modules, target dates, and completion.',
    tone: 'sky',
    customColor: '#7dd3fc',
    titleColumnLabel: 'Topic / Module',
    columns: [
      { id: 'subject', name: 'Subject', type: 'text' },
      { id: 'target', name: 'Target Date', type: 'date' },
      { id: 'done', name: 'Completed', type: 'checkbox' },
      { id: 'notes', name: 'Notes', type: 'text' },
    ],
  },
  {
    id: 'course-tracker',
    label: 'Course Tracker',
    description: 'Organize online courses, platforms, links, and progress.',
    tone: 'sage',
    customColor: '#86efac',
    titleColumnLabel: 'Course',
    columns: [
      { id: 'link', name: 'Course Link', type: 'url' },
      { id: 'progress', name: 'Progress %', type: 'number' },
      { id: 'done', name: 'Finished', type: 'checkbox' },
      { id: 'notes', name: 'Takeaways', type: 'text' },
    ],
  },
  {
    id: 'exam-prep',
    label: 'Exam & Study Log',
    description: 'Log mock tests, exam dates, scores, and revision status.',
    tone: 'lavender',
    customColor: '#d8b4fe',
    titleColumnLabel: 'Exam / Paper',
    columns: [
      { id: 'date', name: 'Exam Date', type: 'date' },
      { id: 'score', name: 'Score', type: 'number' },
      { id: 'revised', name: 'Revised', type: 'checkbox' },
      { id: 'notes', name: 'Weak Areas', type: 'text' },
    ],
  },
  {
    id: 'expense-tracker',
    label: 'Budget Tracker',
    description: 'Track spending & budgets by category, amount, date, and payment status.',
    tone: 'peach',
    customColor: '#fca5a5',
    titleColumnLabel: 'Item / Expense',
    columns: [
      { id: 'amount', name: 'Amount', type: 'number' },
      { id: 'category', name: 'Category', type: 'text' },
      { id: 'date', name: 'Date', type: 'date' },
      { id: 'paid', name: 'Paid', type: 'checkbox' },
    ],
  },
  {
    id: 'project-milestones',
    label: 'Project Tracker',
    description: 'Track deliverables, status, deadlines, and spec links.',
    tone: 'sky',
    customColor: '#93c5fd',
    titleColumnLabel: 'Deliverable',
    columns: [
      { id: 'status', name: 'Status', type: 'text' },
      { id: 'due', name: 'Due Date', type: 'date' },
      { id: 'link', name: 'Link', type: 'url' },
      { id: 'shipped', name: 'Shipped', type: 'checkbox' },
    ],
  },
  {
    id: 'workout-log',
    label: 'Workout Tracker',
    description: 'Log training sessions, duration, dates, and PR notes.',
    tone: 'sage',
    customColor: '#6ee7b7',
    titleColumnLabel: 'Workout',
    columns: [
      { id: 'date', name: 'Date', type: 'date' },
      { id: 'mins', name: 'Minutes', type: 'number' },
      { id: 'done', name: 'Done', type: 'checkbox' },
      { id: 'notes', name: 'Notes', type: 'text' },
    ],
  },
  {
    id: 'gift-ideas',
    label: 'Gift Ideas',
    description: 'Keep gift ideas by person, budget, product link, and status.',
    tone: 'butter',
    customColor: '#fde68a',
    titleColumnLabel: 'Gift',
    columns: [
      { id: 'person', name: 'For Who', type: 'text' },
      { id: 'price', name: 'Budget', type: 'number' },
      { id: 'link', name: 'Link', type: 'url' },
      { id: 'bought', name: 'Bought', type: 'checkbox' },
    ],
  },
];

const PASTEL_TONES: { id: PastelFolderTone; label: string; hex: string }[] = [
  { id: 'blush', label: 'Blush', hex: '#f5b3c4' },
  { id: 'sage', label: 'Sage', hex: '#82ad9d' },
  { id: 'peach', label: 'Peach', hex: '#f8c486' },
  { id: 'butter', label: 'Butter', hex: '#f2d588' },
  { id: 'lavender', label: 'Lavender', hex: '#eeb2f5' },
  { id: 'sky', label: 'Sky', hex: '#b3e0f7' },
];

const REM_DOT_HEX: Record<string, string> = {
  amber: '#f59e0b',
  rose: '#f43f5e',
  sky: '#38bdf8',
  emerald: '#10b981',
  violet: '#a855f7',
};

const MOODS: { id: MoodId; label: string; color: string }[] = [
  { id: 'radiant', label: 'Radiant', color: '#f59e0b' },
  { id: 'focused', label: 'Focused', color: '#3b82f6' },
  { id: 'calm', label: 'Calm', color: '#10b981' },
  { id: 'electric', label: 'Electric', color: '#a855f7' },
  { id: 'meh', label: 'Meh', color: '#94a3b8' },
  { id: 'drained', label: 'Drained', color: '#f43f5e' },
];

const MOOD_HEX: Record<MoodId, string> = {
  radiant: '#f59e0b',
  focused: '#3b82f6',
  calm: '#10b981',
  electric: '#a855f7',
  meh: '#94a3b8',
  drained: '#f43f5e',
};

const BUCKET_CATS: BucketListItem['category'][] = ['Travel', 'Skill', 'Creative', 'Wild', 'Life'];

function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fileToDataUrl(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') {
        resolve(raw);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(raw);
        }
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

const DashboardClock: React.FC = React.memo(() => {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="potion-wf-datetime">
      <span className="potion-wf-clock">
        {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
      </span>
      <span className="potion-wf-dt-sep">·</span>
      <span>
        {now.toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })}
      </span>
    </div>
  );
});

export const CurationView: React.FC<CurationViewProps> = React.memo(({
  space,
  curation,
  trackerItems,
  tasks,
  reminders,
  events,
  onChangeCuration,
  onToggleTask,
  onToggleReminder,
  onFetchMetadata,
  onNavigateView,
  onOpenDailyNote,
}) => {
  const todayIso = toLocalIso(new Date());
  const todayKey = `${space.id}::${todayIso}`;
  const todayMood = curation.moods[todayKey];
  const profile: CurationProfile = curation.profile?.[space.id] || {};

  const [openFolder, setOpenFolder] = useState<CurationFolderId | null>(null);
  const [folderLayout, setFolderLayout] = useState<'gallery' | 'table'>('gallery');

  // Folder Create / Customize Modal state
  const [folderModalMode, setFolderModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingFolderId, setEditingFolderId] = useState<CurationFolderId | null>(null);
  const [folderNameDraft, setFolderNameDraft] = useState('');
  const [folderToneDraft, setFolderToneDraft] = useState<PastelFolderTone>('sky');
  const [folderCustomColorDraft, setFolderCustomColorDraft] = useState('');
  const [folderImagesDraft, setFolderImagesDraft] = useState<string[]>([]);
  const [folderTemplateId, setFolderTemplateId] = useState<string | null>(null);
  const [templateBrowserOpen, setTemplateBrowserOpen] = useState(false);

  // Auto-seed predefined distinct-pastel Dashboard folders once per space
  useEffect(() => {
    const seedKey = `potion_predef_folders_v1_${space.id}`;
    try {
      if (localStorage.getItem(seedKey)) return;
      localStorage.setItem(seedKey, '1');
    } catch {
      // ignore
    }
    const existingLabels = new Set(
      (curation.customFolders || [])
        .filter((f) => f.spaceId === space.id)
        .map((f) => f.label.toLowerCase())
    );
    const toAdd: CustomCurationFolder[] = PREDEFINED_FOLDER_TEMPLATES.filter(
      (tpl) => tpl.seedDefault && !existingLabels.has(tpl.label.toLowerCase())
    ).map((tpl, idx) => ({
      id: `cf-predef-${tpl.id}-${space.id}`,
      spaceId: space.id,
      label: tpl.label,
      tone: tpl.tone,
      customColor: tpl.customColor,
      titleColumnLabel: tpl.titleColumnLabel,
      columns: tpl.columns.map((c) => ({ ...c })),
      items: [],
      createdAt: Date.now() + idx,
    }));
    if (toAdd.length > 0) {
      onChangeCuration({
        ...curation,
        customFolders: [...(curation.customFolders || []), ...toAdd],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [space.id]);

  // Custom Folder item drafts
  const [customItemText, setCustomItemText] = useState('');
  const [customItemUrl, setCustomItemUrl] = useState('');
  const [customItemBusy, setCustomItemBusy] = useState(false);

  // Website Favicon Strip Modal state
  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [siteUrlDraft, setSiteUrlDraft] = useState('');
  const [siteTitleDraft, setSiteTitleDraft] = useState('');
  const [siteBusy, setSiteBusy] = useState(false);

  const folderImgInputRef = useRef<HTMLInputElement>(null);

  // Cover & Avatar popovers
  const [editingCover, setEditingCover] = useState(false);
  const [coverUrlDraft, setCoverUrlDraft] = useState('');
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [avatarUrlDraft, setAvatarUrlDraft] = useState('');

  // Folder item drafts
  const [plUrl, setPlUrl] = useState('');
  const [plTitle, setPlTitle] = useState('');
  const [plVibe, setPlVibe] = useState('');
  const [plBusy, setPlBusy] = useState(false);

  const [wishTitle, setWishTitle] = useState('');
  const [wishUrl, setWishUrl] = useState('');
  const [wishPrice, setWishPrice] = useState('');
  const [wishPriority, setWishPriority] = useState<WishlistItem['priority']>('want');
  const [wishBusy, setWishBusy] = useState(false);

  const [bucketTitle, setBucketTitle] = useState('');
  const [bucketCat, setBucketCat] = useState<BucketListItem['category']>('Travel');
  const [bucketYear, setBucketYear] = useState('');

  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');

  const [quoteText, setQuoteText] = useState('');
  const [quoteAuthor, setQuoteAuthor] = useState('');
  const [placeName, setPlaceName] = useState('');
  const [placeCity, setPlaceCity] = useState('');

  const coverFileRef = useRef<HTMLInputElement>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const updateProfile = (patch: Partial<CurationProfile>) => {
    onChangeCuration({
      ...curation,
      profile: {
        ...(curation.profile || {}),
        [space.id]: { ...profile, ...patch },
      },
    });
  };

  // Space-scoped curation lists
  const playlists = useMemo(
    () => curation.playlists.filter((p) => p.spaceId === space.id),
    [curation.playlists, space.id]
  );
  const wishlist = useMemo(
    () => curation.wishlist.filter((w) => w.spaceId === space.id),
    [curation.wishlist, space.id]
  );
  const bucketList = useMemo(
    () => curation.bucketList.filter((b) => b.spaceId === space.id),
    [curation.bucketList, space.id]
  );
  const goals = useMemo(
    () => curation.goals.filter((g) => g.spaceId === space.id),
    [curation.goals, space.id]
  );
  const quotes = useMemo(
    () => (curation.quotes || []).filter((q) => q.spaceId === space.id),
    [curation.quotes, space.id]
  );
  const places = useMemo(
    () => (curation.places || []).filter((p) => p.spaceId === space.id),
    [curation.places, space.id]
  );
  const customFolders = useMemo(
    () => (curation.customFolders || []).filter((f) => f.spaceId === space.id),
    [curation.customFolders, space.id]
  );
  const sites = useMemo(
    () => (curation.sites || []).filter((s) => s.spaceId === space.id),
    [curation.sites, space.id]
  );

  const handleAddSite = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = siteUrlDraft.trim();
    if (!raw) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    let hostname = raw;
    try {
      hostname = new URL(normalized).hostname.replace(/^www\./i, '');
    } catch {
      // keep raw
    }

    const fallbackFavicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
      hostname
    )}&sz=64`;
    const newId = `site-${Date.now()}`;
    const initialTitle = siteTitleDraft.trim() || hostname.split('.')[0] || hostname;

    // Optimistically add immediately with high-res fallback favicon, then enrich BTS via metadata engine
    const created: CuratedSite = {
      id: newId,
      spaceId: space.id,
      title: initialTitle,
      url: normalized,
      faviconUrl: fallbackFavicon,
      createdAt: Date.now(),
    };
    const nextSites = [...(curation.sites || []), created];
    onChangeCuration({ ...curation, sites: nextSites });
    setSiteUrlDraft('');
    setSiteTitleDraft('');
    setSiteModalOpen(false);

    setSiteBusy(true);
    try {
      const meta = await onFetchMetadata(normalized);
      const betterFavicon = meta.favicon || fallbackFavicon;
      const betterTitle =
        siteTitleDraft.trim() ||
        meta.siteName ||
        meta.title?.split(/[|\-–—]/)[0]?.trim() ||
        initialTitle;
      onChangeCuration({
        ...curation,
        sites: nextSites.map((s) =>
          s.id === newId ? { ...s, title: betterTitle, faviconUrl: betterFavicon } : s
        ),
      });
    } catch {
      // fallback favicon already works
    } finally {
      setSiteBusy(false);
    }
  };

  // Live-synced from existing Potion views
  const watchlistMedia = useMemo(
    () =>
      trackerItems
        .filter((i) => i.spaceId === space.id && (i.status === 'in-progress' || i.status === 'planned'))
        .sort((a, b) => (a.status === 'in-progress' && b.status !== 'in-progress' ? -1 : 1))
        .slice(0, 4),
    [trackerItems, space.id]
  );

  const todayTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.spaceId === space.id && t.column !== 'done')
        .slice(0, 4),
    [tasks, space.id]
  );

  const activeReminders = useMemo(
    () =>
      reminders
        .filter((r) => r.spaceId === space.id && !r.done)
        .slice(0, 4),
    [reminders, space.id]
  );

  const upcomingEvents = useMemo(
    () =>
      events
        .filter((e) => e.spaceId === space.id && e.date >= todayIso)
        .sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.startHour - b.startHour))
        .slice(0, 4),
    [events, space.id, todayIso]
  );

  const baseFolders: {
    id: CurationFolderId;
    label: string;
    tone: PastelFolderTone;
    color: string;
    count: number;
    images?: string[];
  }[] = [
    {
      id: 'mood',
      label: 'Mood & Habits',
      tone: 'blush',
      color: '#f472b6',
      count:
        Object.keys(curation.moods).filter((k) => k.startsWith(`${space.id}::`)).length +
        (curation.habits || []).filter((h) => h.spaceId === space.id).length,
    },
    {
      id: 'playlists',
      label: 'Playlists',
      tone: 'sage',
      color: '#6b9b88',
      count: playlists.length,
      images: playlists.map((p) => p.coverUrl || '').filter(Boolean),
    },
    {
      id: 'wishlist',
      label: 'Wishlist',
      tone: 'peach',
      color: '#f59e0b',
      count: wishlist.filter((w) => !w.bought).length,
      images: wishlist.map((w) => w.imageUrl || '').filter(Boolean),
    },
    {
      id: 'bucket',
      label: 'Bucket List',
      tone: 'butter',
      color: '#eab308',
      count: bucketList.length,
      images: bucketList.map((b) => b.imageUrl || '').filter(Boolean),
    },
    {
      id: 'goals',
      label: 'Goals',
      tone: 'lavender',
      color: '#d946ef',
      count: goals.length,
      images: goals.map((g) => g.imageUrl || '').filter(Boolean),
    },
    {
      id: 'quotes-places',
      label: 'Quotes & Spots',
      tone: 'sky',
      color: '#38bdf8',
      count: quotes.length + places.length,
      images: places.map((p) => p.imageUrl || '').filter(Boolean),
    },
    ...customFolders.map((cf) => ({
      id: `custom:${cf.id}` as CurationFolderId,
      label: cf.label,
      tone: cf.tone,
      color: cf.customColor || PASTEL_TONES.find((t) => t.id === cf.tone)?.hex || '#38bdf8',
      count: cf.items.length,
      images:
        cf.images && cf.images.length > 0
          ? cf.images
          : cf.items.map((it) => it.imageUrl || '').filter(Boolean),
    })),
  ];

  // Apply user customizations (name, color, uploaded images) to ALL folders!
  const folders = baseFolders.map((f) => {
    const ov = curation.folderOverrides?.[`${space.id}::${f.id}`];
    const cf = f.id.startsWith('custom:')
      ? customFolders.find((x) => `custom:${x.id}` === f.id)
      : null;
    const tone = ov?.tone || cf?.tone || f.tone;
    const customColor = ov?.customColor ?? cf?.customColor;
    const images =
      ov?.images && ov.images.length > 0
        ? ov.images
        : cf?.images && cf.images.length > 0
        ? cf.images
        : f.images;
    return {
      ...f,
      label: ov?.label || f.label,
      tone,
      customColor,
      color: customColor || PASTEL_TONES.find((t) => t.id === tone)?.hex || f.color,
      images,
    };
  });

  const openCreateFolderModal = () => {
    setFolderModalMode('create');
    setEditingFolderId(null);
    setFolderNameDraft('');
    setFolderToneDraft('sky');
    setFolderCustomColorDraft('');
    setFolderImagesDraft([]);
    setFolderTemplateId(null);
  };

  const openCustomizeFolderModal = (folder: (typeof folders)[number]) => {
    setFolderModalMode('edit');
    setEditingFolderId(folder.id);
    setFolderNameDraft(folder.label);
    setFolderToneDraft(folder.tone);
    setFolderCustomColorDraft(folder.customColor || '');
    setFolderImagesDraft(folder.images || []);
  };

  const handleSaveFolderModal = (e: React.FormEvent) => {
    e.preventDefault();
    const label = folderNameDraft.trim();
    if (!label) return;

    if (folderModalMode === 'create') {
      const tpl = folderTemplateId
        ? PREDEFINED_FOLDER_TEMPLATES.find((t) => t.id === folderTemplateId)
        : undefined;
      const created: CustomCurationFolder = {
        id: `cf-${Date.now()}`,
        spaceId: space.id,
        label,
        tone: folderToneDraft,
        customColor: folderCustomColorDraft || undefined,
        images: folderImagesDraft.length > 0 ? folderImagesDraft : undefined,
        titleColumnLabel: tpl?.titleColumnLabel,
        columns: tpl ? tpl.columns.map((c) => ({ ...c })) : undefined,
        items: [],
        createdAt: Date.now(),
      };
      onChangeCuration({
        ...curation,
        customFolders: [...(curation.customFolders || []), created],
      });
    } else if (folderModalMode === 'edit' && editingFolderId) {
      if (editingFolderId.startsWith('custom:')) {
        const cfId = editingFolderId.slice('custom:'.length);
        onChangeCuration({
          ...curation,
          customFolders: (curation.customFolders || []).map((f) =>
            f.id === cfId
              ? {
                  ...f,
                  label,
                  tone: folderToneDraft,
                  customColor: folderCustomColorDraft || undefined,
                  images: folderImagesDraft.length > 0 ? folderImagesDraft : undefined,
                }
              : f
          ),
        });
      } else {
        const key = `${space.id}::${editingFolderId}`;
        onChangeCuration({
          ...curation,
          folderOverrides: {
            ...(curation.folderOverrides || {}),
            [key]: {
              label,
              tone: folderToneDraft,
              customColor: folderCustomColorDraft || undefined,
              images: folderImagesDraft.length > 0 ? folderImagesDraft : undefined,
            },
          },
        });
      }
    }
    setFolderModalMode(null);
    setEditingFolderId(null);
  };

  const handleAddCustomItem = async (folderId: string, e: React.FormEvent) => {
    e.preventDefault();
    const rawText = customItemText.trim();
    const rawUrl = customItemUrl.trim();
    if (!rawText && !rawUrl) return;
    setCustomItemBusy(true);
    let text = rawText;
    let imageUrl: string | undefined;
    try {
      if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
        const meta = await onFetchMetadata(rawUrl);
        if (!text && meta.title) text = meta.title;
        if (meta.image) imageUrl = meta.image;
      }
    } catch {
      // ignore
    } finally {
      setCustomItemBusy(false);
    }
    onChangeCuration({
      ...curation,
      customFolders: (curation.customFolders || []).map((f) =>
        f.id === folderId
          ? {
              ...f,
              items: [
                {
                  id: `ci-${Date.now()}`,
                  text: text || rawUrl,
                  url: rawUrl || undefined,
                  imageUrl,
                  done: false,
                  createdAt: Date.now(),
                },
                ...f.items,
              ],
            }
          : f
      ),
    });
    setCustomItemText('');
    setCustomItemUrl('');
  };

  // Handlers
  const setMoodForToday = (mood: MoodId) => {
    onChangeCuration({
      ...curation,
      moods: {
        ...curation.moods,
        [todayKey]: { dateIso: todayIso, mood, note: todayMood?.note || '' },
      },
    });
  };

  const setMoodNoteForToday = (note: string) => {
    onChangeCuration({
      ...curation,
      moods: {
        ...curation.moods,
        [todayKey]: { dateIso: todayIso, mood: todayMood?.mood || 'calm', note },
      },
    });
  };

  const handleAddPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = plUrl.trim();
    const rawTitle = plTitle.trim();
    if (!rawUrl && !rawTitle) return;
    setPlBusy(true);
    let title = rawTitle;
    let coverUrl: string | undefined;
    try {
      if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
        const meta = await onFetchMetadata(rawUrl);
        if (!title && meta.title) title = meta.title;
        if (meta.image) coverUrl = meta.image;
      }
    } catch {
      // ignore
    } finally {
      setPlBusy(false);
    }
    const item: CuratedPlaylist = {
      id: `pl-${Date.now()}`,
      spaceId: space.id,
      title: title || rawUrl,
      url: rawUrl,
      coverUrl,
      vibe: plVibe.trim() || undefined,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, playlists: [item, ...curation.playlists] });
    setPlUrl('');
    setPlTitle('');
    setPlVibe('');
  };

  const handleAddWish = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawUrl = wishUrl.trim();
    const rawTitle = wishTitle.trim();
    if (!rawTitle && !rawUrl) return;
    setWishBusy(true);
    let title = rawTitle;
    let imageUrl: string | undefined;
    try {
      if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
        const meta = await onFetchMetadata(rawUrl);
        if (!title && meta.title) title = meta.title;
        if (meta.image) imageUrl = meta.image;
      }
    } catch {
      // ignore
    } finally {
      setWishBusy(false);
    }
    const item: WishlistItem = {
      id: `wish-${Date.now()}`,
      spaceId: space.id,
      title: title || rawUrl,
      url: rawUrl || undefined,
      imageUrl,
      price: wishPrice.trim() || undefined,
      priority: wishPriority,
      bought: false,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, wishlist: [item, ...curation.wishlist] });
    setWishTitle('');
    setWishUrl('');
    setWishPrice('');
    setWishPriority('want');
  };

  const handleAddBucket = (e: React.FormEvent) => {
    e.preventDefault();
    const title = bucketTitle.trim();
    if (!title) return;
    const item: BucketListItem = {
      id: `bkt-${Date.now()}`,
      spaceId: space.id,
      title,
      category: bucketCat,
      targetYear: bucketYear.trim() || undefined,
      done: false,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, bucketList: [item, ...curation.bucketList] });
    setBucketTitle('');
    setBucketYear('');
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const title = goalTitle.trim();
    if (!title) return;
    const item: PersonalGoal = {
      id: `goal-${Date.now()}`,
      spaceId: space.id,
      title,
      progress: 0,
      targetDate: goalTarget.trim() || undefined,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, goals: [item, ...curation.goals] });
    setGoalTitle('');
    setGoalTarget('');
  };

  const handleAddQuote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = quoteText.trim();
    if (!text) return;
    const item: CuratedQuote = {
      id: `qt-${Date.now()}`,
      spaceId: space.id,
      text,
      author: quoteAuthor.trim() || undefined,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, quotes: [item, ...(curation.quotes || [])] });
    setQuoteText('');
    setQuoteAuthor('');
  };

  const handleAddPlace = (e: React.FormEvent) => {
    e.preventDefault();
    const name = placeName.trim();
    if (!name) return;
    const item: CuratedPlace = {
      id: `plc-${Date.now()}`,
      spaceId: space.id,
      name,
      city: placeCity.trim() || undefined,
      visited: false,
      createdAt: Date.now(),
    };
    onChangeCuration({ ...curation, places: [item, ...(curation.places || [])] });
    setPlaceName('');
    setPlaceCity('');
  };

  const activeFolderMeta = folders.find((f) => f.id === openFolder) || null;

  return (
    <main className="potion-workspace potion-wf-shell">
      <div className="potion-wf-scroll">
        {openFolder && activeFolderMeta ? (
          <CurationFolderDbView
            space={space}
            folderId={openFolder}
            folderLabel={activeFolderMeta.label}
            folderColor={activeFolderMeta.color}
            curation={curation}
            onChangeCuration={onChangeCuration}
            onFetchMetadata={onFetchMetadata}
            onOpenDailyNote={onOpenDailyNote}
            onCustomizeFolder={() => openCustomizeFolderModal(activeFolderMeta)}
            onBack={() => setOpenFolder(null)}
          />
        ) : (
        <>
        {/* 1. Full-Bleed Top Cover Banner */}
        <div
          className="potion-wf-cover"
          style={{
            backgroundImage: `url("${profile.coverUrl || DEFAULT_DASHBOARD_COVER}")`,
          }}
        >
          <div className="potion-hp-cover-actions">
            <button
              type="button"
              className="potion-hp-cover-btn"
              onClick={() => {
                setCoverUrlDraft(profile.coverUrl || '');
                setEditingCover((v) => !v);
              }}
            >
              <ImageIcon size={12} />
              <span>Change cover</span>
            </button>
            <input
              ref={coverFileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const dataUrl = await fileToDataUrl(f);
                updateProfile({ coverUrl: dataUrl });
                setEditingCover(false);
              }}
            />
          </div>

          {editingCover && (
            <div className="potion-hp-cover-popover" onClick={(e) => e.stopPropagation()}>
              <input
                type="url"
                className="potion-curate-inline-input"
                placeholder="Paste cover image URLâ€¦"
                value={coverUrlDraft}
                onChange={(e) => setCoverUrlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    updateProfile({ coverUrl: coverUrlDraft.trim() || undefined });
                    setEditingCover(false);
                  }
                }}
              />
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="potion-cal-today-btn"
                  style={{ flex: 1 }}
                  onClick={() => coverFileRef.current?.click()}
                >
                  Upload image
                </button>
                <button
                  type="button"
                  className="potion-tasks-new-btn"
                  style={{ height: 28 }}
                  onClick={() => {
                    updateProfile({ coverUrl: coverUrlDraft.trim() || undefined });
                    setEditingCover(false);
                  }}
                >
                  Save
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 2. Centered Overlapping Circular Avatar + Name Pill */}
        <div className="potion-wf-hero">
          <div className="potion-wf-avatar-wrap">
            <button
              type="button"
              className="potion-wf-avatar"
              title="Click to change profile photo"
              onClick={() => {
                setAvatarUrlDraft(profile.avatarUrl || '');
                setEditingAvatar((v) => !v);
              }}
            >
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt="Avatar" />
              ) : (
                <PotionLogo size={46} />
              )}
            </button>
            {todayMood && (
              <span
                className="potion-wf-avatar-mood"
                style={{ background: MOOD_HEX[todayMood.mood] }}
                title={`Feeling ${todayMood.mood} today`}
              />
            )}

            <input
              ref={avatarFileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const dataUrl = await fileToDataUrl(f, 360);
                updateProfile({ avatarUrl: dataUrl });
                setEditingAvatar(false);
              }}
            />

            {editingAvatar && (
              <div className="potion-wf-avatar-pop" onClick={(e) => e.stopPropagation()}>
                <input
                  type="url"
                  className="potion-curate-inline-input"
                  placeholder="Paste avatar URLâ€¦"
                  value={avatarUrlDraft}
                  onChange={(e) => setAvatarUrlDraft(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="potion-cal-today-btn"
                    style={{ flex: 1 }}
                    onClick={() => avatarFileRef.current?.click()}
                  >
                    Upload
                  </button>
                  <button
                    type="button"
                    className="potion-tasks-new-btn"
                    style={{ height: 28 }}
                    onClick={() => {
                      updateProfile({ avatarUrl: avatarUrlDraft.trim() || undefined });
                      setEditingAvatar(false);
                    }}
                  >
                    Save
                  </button>
                </div>
              </div>
            )}
          </div>

          <input
            type="text"
            className="potion-wf-name-input"
            value={profile.title ?? 'Potion'}
            placeholder="Potion"
            onChange={(e) => updateProfile({ title: e.target.value })}
          />
          <DashboardClock />

          {/* Editable Personal Quote / Subtitle */}
          <div className="potion-wf-quote-bar">
            <input
              type="text"
              className="potion-wf-quote-input"
              value={profile.mantra ?? 'No more chaotic notetaking'}
              placeholder="â€œWrite a quote, mantra, or intention for todayâ€¦â€"
              onChange={(e) => updateProfile({ mantra: e.target.value })}
            />
          </div>
        </div>

        {/* 4. Main Centered Body: Live Tasks / Reminders / Watchlist + Pastel Folders */}
        <div className="potion-wf-stage">
          {!openFolder ? (
            <>
              {/* Live Synced Overview 2-Column Grid: Tasks Â· Reminders Â· Calendar Events Â· Watchlist + Spotify Player */}
              <div className="potion-wf-widgets-row">
                {/* 1. Tasks Card */}
                <section className="potion-wf-widget">
                  <div className="potion-wf-widget-head">
                    <span className="potion-wf-widget-title">
                      <CheckCircleIcon size={13} />
                      Tasks
                    </span>
                    <button
                      type="button"
                      className="potion-cal-seeall"
                      onClick={() => onNavigateView('tasks')}
                    >
                      All
                    </button>
                  </div>
                  {todayTasks.length === 0 ? (
                    <div className="potion-wf-widget-empty">No open tasks</div>
                  ) : (
                    <div className="potion-wf-widget-list">
                      {todayTasks.map((t) => (
                        <div key={t.id} className="potion-wf-wrow">
                          <button
                            type="button"
                            className="potion-cal-task-chk"
                            aria-label={`Complete ${t.title}`}
                            onClick={() => onToggleTask(t.id)}
                          />
                          <span className="potion-wf-wtext">{t.title}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 2. Reminders Card */}
                <section className="potion-wf-widget">
                  <div className="potion-wf-widget-head">
                    <span className="potion-wf-widget-title">
                      <BellIcon size={13} />
                      Reminders
                    </span>
                    <button
                      type="button"
                      className="potion-cal-seeall"
                      onClick={() => onNavigateView('reminders')}
                    >
                      All
                    </button>
                  </div>
                  {activeReminders.length === 0 ? (
                    <div className="potion-wf-widget-empty">No active reminders</div>
                  ) : (
                    <div className="potion-wf-widget-list">
                      {activeReminders.map((r) => (
                        <div key={r.id} className="potion-wf-wrow">
                          <button
                            type="button"
                            className="potion-cal-task-chk"
                            style={{
                              borderColor: REM_DOT_HEX[r.color] || 'var(--border-strong)',
                            }}
                            aria-label={`Done ${r.title}`}
                            onClick={() => onToggleReminder(r.id)}
                          />
                          <span className="potion-wf-wtext">{r.title}</span>
                          {r.dueTime && <span className="potion-wf-wmeta">{r.dueTime}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 3. Calendar Events Card */}
                <section className="potion-wf-widget">
                  <div className="potion-wf-widget-head">
                    <span className="potion-wf-widget-title">
                      <CalendarIcon size={13} />
                      Calendar Events
                    </span>
                    <button
                      type="button"
                      className="potion-cal-seeall"
                      onClick={() => onNavigateView('calendar')}
                    >
                      Calendar
                    </button>
                  </div>
                  {upcomingEvents.length === 0 ? (
                    <div className="potion-wf-widget-empty">No upcoming events</div>
                  ) : (
                    <div className="potion-wf-widget-list">
                      {upcomingEvents.map((ev) => {
                        const whole = Math.floor(ev.startHour);
                        const mins = Math.round((ev.startHour - whole) * 60);
                        const ampm = whole >= 12 ? 'PM' : 'AM';
                        const h12 = whole % 12 || 12;
                        const timeLabel = `${h12}:${String(mins).padStart(2, '0')} ${ampm}`;
                        const evColors: Record<string, string> = {
                          orange: '#f97316',
                          emerald: '#10b981',
                          blue: '#3b82f6',
                          violet: '#8b5cf6',
                        };
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            className="potion-wf-ev-row"
                            onClick={() => onNavigateView('calendar')}
                          >
                            <span
                              className="potion-wf-ev-bar"
                              style={{ background: evColors[ev.color] || '#3b82f6' }}
                            />
                            <span className="potion-wf-wtext">{ev.title}</span>
                            <span className="potion-wf-wmeta">
                              {ev.date === todayIso ? timeLabel : ev.date.slice(5)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* 4. Watchlist Card (Live from Media Tracker) */}
                <section className="potion-wf-widget">
                  <div className="potion-wf-widget-head">
                    <span className="potion-wf-widget-title">
                      <TrackerIcon size={13} />
                      Watchlist
                    </span>
                    <button
                      type="button"
                      className="potion-cal-seeall"
                      onClick={() => onNavigateView('tracker')}
                    >
                      Tracker
                    </button>
                  </div>
                  {watchlistMedia.length === 0 ? (
                    <div className="potion-wf-widget-empty">Add items in Tracker</div>
                  ) : (
                    <div className="potion-wf-watch-grid">
                      {watchlistMedia.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className="potion-wf-watch-tile"
                          title={m.title}
                          onClick={() => onNavigateView('tracker')}
                        >
                          <div className="potion-wf-watch-poster">
                            {m.coverUrl ? (
                              <img src={m.coverUrl} alt={m.title} />
                            ) : (
                              <span>{m.title.slice(0, 2).toUpperCase()}</span>
                            )}
                          </div>
                          <span className="potion-wf-watch-name">{m.title}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* Website Favicon Quick Strip (above Spotify player, fetches favicons BTS) */}
                <div className="potion-wf-sites-strip" aria-label="Pinned websites">
                  {sites.map((site) => (
                    <div key={site.id} className="potion-wf-site-wrap">
                      <a
                        href={site.url}
                        target="_blank"
                        rel="noreferrer"
                        className="potion-wf-site-tile"
                        title={`${site.title} (${site.url})`}
                      >
                        {site.faviconUrl ? (
                          <img
                            src={site.faviconUrl}
                            alt={site.title}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <span>{site.title.slice(0, 1).toUpperCase()}</span>
                        )}
                      </a>
                      <button
                        type="button"
                        className="potion-wf-site-del"
                        title={`Remove ${site.title}`}
                        onClick={() =>
                          onChangeCuration({
                            ...curation,
                            sites: (curation.sites || []).filter((s) => s.id !== site.id),
                          })
                        }
                      >
                        <CloseIcon size={8} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="potion-wf-site-add"
                    title="Add website shortcut"
                    aria-label="Add website shortcut"
                    onClick={() => {
                      setSiteUrlDraft('');
                      setSiteTitleDraft('');
                      setSiteModalOpen(true);
                    }}
                  >
                    <PlusIcon size={14} />
                  </button>
                </div>
              </div>

              {/* Folders Header + Subtle Create Folder "+" Icon (opens modal) */}
              <div className="potion-wf-folders-bar">
                <span className="potion-wf-folders-heading">Folders</span>
                <button
                  type="button"
                  className="potion-wf-add-folder-btn"
                  title="Create new folder"
                  aria-label="Create new folder"
                  onClick={openCreateFolderModal}
                >
                  <PlusIcon size={13} />
                </button>
              </div>

              <div className="potion-wf-main-row">
                {/* Compact Customizable Matte Pastel Tucked-Collage Folders */}
                <section className="potion-wf-folders-grid" aria-label="Curation folders">
                  {folders.map((folder) => {
                    const customStyle = folder.customColor
                      ? ({
                          '--tuck-front': folder.customColor,
                          '--tuck-back': folder.customColor,
                        } as React.CSSProperties)
                      : undefined;
                    return (
                      <div
                        key={folder.id}
                        className={`potion-tuck-folder tone-${folder.tone}`}
                        style={customStyle}
                        role="button"
                        tabIndex={0}
                        onClick={() => setOpenFolder(folder.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setOpenFolder(folder.id);
                          }
                        }}
                      >
                        <div className="potion-tuck-visual">
                          <div className="potion-tuck-back" />
                          <TuckedFolderCollage
                            id={folder.id}
                            label={folder.label}
                            images={folder.images}
                            accentColor={folder.color}
                          />
                          <div className="potion-tuck-pocket">
                            <button
                              type="button"
                              className="potion-tuck-edit-btn"
                              title={`Customize ${folder.label}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                openCustomizeFolderModal(folder);
                              }}
                            >
                              <EditPencilIcon size={11} />
                            </button>
                            {folder.count > 0 && (
                              <span className="potion-tuck-count">{folder.count}</span>
                            )}
                          </div>
                        </div>
                        <span className="potion-tuck-label">{folder.label}</span>
                      </div>
                    );
                  })}
                </section>
              </div>
            </>
          ) : null}
        </div>
        </>
        )}
      </div>
      {/* Add Website Shortcut Modal */}
      {siteModalOpen && (
        <div className="potion-modal-backdrop" onClick={() => setSiteModalOpen(false)}>
          <div className="potion-ev-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={(e) => void handleAddSite(e)} className="potion-ev-form">
              <div className="potion-ev-head">
                <input
                  type="text"
                  autoFocus
                  required
                  className="potion-ev-title-input"
                  placeholder="Website URL (e.g. github.com, youtube.com)…"
                  value={siteUrlDraft}
                  onChange={(e) => setSiteUrlDraft(e.target.value)}
                />
                <button
                  type="button"
                  className="potion-icon-btn"
                  onClick={() => setSiteModalOpen(false)}
                >
                  <CloseIcon size={12} />
                </button>
              </div>
              <label className="potion-ev-field">
                <span className="potion-ev-label">Label (optional — auto-fetched BTS)</span>
                <input
                  type="text"
                  className="potion-ev-input"
                  placeholder="e.g. GitHub, Letterboxd, Pinterest"
                  value={siteTitleDraft}
                  onChange={(e) => setSiteTitleDraft(e.target.value)}
                />
              </label>
              <div className="potion-ev-footer">
                <button
                  type="button"
                  className="potion-ev-cancel"
                  onClick={() => setSiteModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="potion-tasks-new-btn"
                  disabled={siteBusy || !siteUrlDraft.trim()}
                >
                  {siteBusy ? 'Adding…' : 'Add Site'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Customize Folder Modal */}
      {folderModalMode && (
        <div
          className="potion-modal-backdrop"
          onClick={() => {
            setFolderModalMode(null);
            setEditingFolderId(null);
          }}
        >
          <div className="potion-ev-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSaveFolderModal} className="potion-ev-form">
              <div className="potion-ev-head">
                <span
                  className="potion-ev-dot"
                  style={{
                    background:
                      folderCustomColorDraft ||
                      PASTEL_TONES.find((t) => t.id === folderToneDraft)?.hex ||
                      '#b3e0f7',
                  }}
                />
                <input
                  type="text"
                  autoFocus
                  required
                  className="potion-ev-title-input"
                  placeholder="Folder nameâ€¦"
                  value={folderNameDraft}
                  onChange={(e) => setFolderNameDraft(e.target.value)}
                />
                <button
                  type="button"
                  className="potion-icon-btn"
                  onClick={() => {
                    setFolderModalMode(null);
                    setEditingFolderId(null);
                  }}
                >
                  <CloseIcon size={12} />
                </button>
              </div>

              {/* 1. Folder Color First (Pastel Presets + Custom Color Picker) */}
              <div className="potion-ev-section">
                <span className="potion-ev-label">Folder color</span>
                <div className="potion-ev-cat-pills">
                  {PASTEL_TONES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`potion-ev-cat-pill${
                        !folderCustomColorDraft && folderToneDraft === t.id ? ' is-active' : ''
                      }`}
                      onClick={() => {
                        setFolderToneDraft(t.id);
                        setFolderCustomColorDraft('');
                      }}
                    >
                      <span className="potion-ev-cat-dot" style={{ background: t.hex }} />
                      <span>{t.label}</span>
                    </button>
                  ))}
                  <label className="potion-ev-cat-pill" style={{ cursor: 'pointer' }}>
                    <input
                      type="color"
                      value={folderCustomColorDraft || '#b3e0f7'}
                      onChange={(e) => setFolderCustomColorDraft(e.target.value)}
                      style={{
                        width: 14,
                        height: 14,
                        padding: 0,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                      }}
                    />
                    <span>Custom</span>
                  </label>
                </div>
              </div>

              {/* 2. Choose Template + Browse Templates Modal Trigger */}
              {folderModalMode === 'create' && (
                <div className="potion-ev-section">
                  <div className="potion-ev-label-row">
                    <span className="potion-ev-label">Table template</span>
                    <button
                      type="button"
                      className="potion-cal-seeall"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      onClick={() => setTemplateBrowserOpen(true)}
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect x="3" y="3" width="7" height="7" rx="1.5" />
                        <rect x="14" y="3" width="7" height="7" rx="1.5" />
                        <rect x="3" y="14" width="7" height="7" rx="1.5" />
                        <rect x="14" y="14" width="7" height="7" rx="1.5" />
                      </svg>
                      <span>Browse templates</span>
                    </button>
                  </div>
                  {folderTemplateId ? (
                    (() => {
                      const activeTpl = PREDEFINED_FOLDER_TEMPLATES.find(
                        (t) => t.id === folderTemplateId
                      );
                      if (!activeTpl) return null;
                      return (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            padding: '8px 10px',
                            borderRadius: 9,
                            border: '1px solid var(--border-strong)',
                            background: 'var(--bg-surface)',
                            fontSize: 12,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <span
                              className="potion-ev-cat-dot"
                              style={{ background: activeTpl.customColor }}
                            />
                            <strong style={{ color: 'var(--text-primary)' }}>{activeTpl.label}</strong>
                            <span
                              style={{
                                color: 'var(--text-muted)',
                                fontSize: 11,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {activeTpl.columns.map((c) => c.name).join(' · ')}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="potion-icon-btn"
                            title="Clear template"
                            onClick={() => setFolderTemplateId(null)}
                          >
                            <CloseIcon size={10} />
                          </button>
                        </div>
                      );
                    })()
                  ) : (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      Blank table (Title · Link · Notes) — or browse Job, Syllabus, Course &amp; Expense trackers
                    </div>
                  )}
                </div>
              )}

              {/* Upload Tucked Cover Images / Icons (up to 3) */}
              <div className="potion-ev-section">
                <div className="potion-ev-label-row">
                  <span className="potion-ev-label">Folder images / stickers (up to 3)</span>
                  <button
                    type="button"
                    className="potion-cal-seeall"
                    onClick={() => folderImgInputRef.current?.click()}
                  >
                    + Upload image
                  </button>
                  <input
                    ref={folderImgInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []).slice(0, 3);
                      if (!files.length) return;
                      const urls = await Promise.all(files.map((f) => fileToDataUrl(f)));
                      setFolderImagesDraft((prev) => [...prev, ...urls].slice(0, 3));
                      e.target.value = '';
                    }}
                  />
                </div>
                {folderImagesDraft.length === 0 ? (
                  <div className="potion-curate-empty" style={{ padding: '4px 0' }}>
                    Upload up to 3 photos or icons to peek out of the top of this folder.
                  </div>
                ) : (
                  <div className="potion-wf-img-thumbs">
                    {folderImagesDraft.map((src, idx) => (
                      <div key={`${idx}-${src.slice(0, 24)}`} className="potion-wf-img-thumb">
                        <img src={src} alt="" />
                        <button
                          type="button"
                          onClick={() =>
                            setFolderImagesDraft((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <CloseIcon size={9} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="potion-ev-footer">
                {folderModalMode === 'edit' && editingFolderId?.startsWith('custom:') && (
                  <button
                    type="button"
                    className="potion-ev-cancel"
                    style={{ marginRight: 'auto', color: 'var(--danger)' }}
                    onClick={() => {
                      const cfId = editingFolderId.slice('custom:'.length);
                      onChangeCuration({
                        ...curation,
                        customFolders: (curation.customFolders || []).filter(
                          (f) => f.id !== cfId
                        ),
                      });
                      setFolderModalMode(null);
                      setEditingFolderId(null);
                    }}
                  >
                    Delete
                  </button>
                )}
                <button
                  type="button"
                  className="potion-ev-cancel"
                  onClick={() => {
                    setFolderModalMode(null);
                    setEditingFolderId(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="potion-tasks-new-btn"
                  disabled={!folderNameDraft.trim()}
                >
                  {folderModalMode === 'create' ? 'Create Folder' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Browse Folder Templates Modal */}
      {templateBrowserOpen && (
        <div
          className="potion-modal-backdrop"
          style={{ zIndex: 1120 }}
          onClick={() => setTemplateBrowserOpen(false)}
        >
          <div
            className="potion-ev-modal"
            style={{ maxWidth: 640, width: '92vw', maxHeight: '82vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="potion-ev-head"
              style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 15, fontWeight: 650, color: 'var(--text-primary)' }}>
                  Browse Folder Templates
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Each template creates its own folder with editable database columns
                </span>
              </div>
              <button
                type="button"
                className="potion-icon-btn"
                onClick={() => setTemplateBrowserOpen(false)}
              >
                <CloseIcon size={12} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 18 }}>
              {(
                [
                  {
                    heading: 'Trackers',
                    ids: [
                      'job-tracker',
                      'syllabus-tracker',
                      'course-tracker',
                      'expense-tracker',
                      'exam-prep',
                      'project-milestones',
                      'workout-log',
                    ],
                  },
                  {
                    heading: 'Planners & Lists',
                    ids: ['bookmarks', 'travel-planner', 'subscriptions', 'recipes-cafes', 'gift-ideas'],
                  },
                ] as const
              ).map((group) => (
                <div key={group.heading} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 650,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {group.heading}
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                      gap: 10,
                    }}
                  >
                    {group.ids
                      .map((id) => PREDEFINED_FOLDER_TEMPLATES.find((t) => t.id === id))
                      .filter((t): t is PredefinedFolderTemplate => Boolean(t))
                      .map((tpl) => {
                        const selected = folderTemplateId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              setFolderTemplateId(tpl.id);
                              if (!folderNameDraft.trim()) setFolderNameDraft(tpl.label);
                              if (!folderCustomColorDraft) {
                                setFolderToneDraft(tpl.tone);
                                setFolderCustomColorDraft(tpl.customColor);
                              }
                              setTemplateBrowserOpen(false);
                            }}
                            style={{
                              textAlign: 'left',
                              padding: '12px 13px',
                              borderRadius: 12,
                              border: `1px solid ${selected ? 'var(--accent)' : 'var(--border-subtle)'}`,
                              background: selected
                                ? 'color-mix(in srgb, var(--accent) 10%, var(--bg-surface))'
                                : 'var(--bg-surface)',
                              cursor: 'pointer',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 6,
                              transition: 'border-color 140ms ease, transform 140ms ease',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span
                                style={{
                                  width: 11,
                                  height: 11,
                                  borderRadius: '50%',
                                  background: tpl.customColor,
                                  flexShrink: 0,
                                }}
                              />
                              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                                {tpl.label}
                              </span>
                            </div>
                            <span style={{ fontSize: 11.5, lineHeight: 1.4, color: 'var(--text-muted)' }}>
                              {tpl.description}
                            </span>
                            <span
                              style={{
                                fontSize: 10.5,
                                color: 'var(--text-secondary)',
                                marginTop: 'auto',
                                paddingTop: 4,
                              }}
                            >
                              {tpl.titleColumnLabel} · {tpl.columns.map((c) => c.name).join(' · ')}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
});
