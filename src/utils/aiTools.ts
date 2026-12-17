/**
 * Shared JSON-Schema Workspace Tool Definitions for Potion AI (and future MCP Server).
 * Compatible with OpenAI, OpenRouter, Ollama, Anthropic Claude, and Google Gemini.
 */
import type { AiAssistantConfig, AiToolDefinition } from '../types';

export interface AiToolGroup {
  id: string;
  label: string;
  tip: string;
  tools: string[];
}

export const AI_TOOL_GROUPS: AiToolGroup[] = [
  {
    id: 'schedule',
    label: 'Tasks, Reminders & Calendar',
    tip: 'Create tasks, reminders, and scheduled calendar events from chat',
    tools: ['create_task', 'create_reminder', 'create_calendar_event'],
  },
  {
    id: 'canvases',
    label: 'Notes & Canvases',
    tip: 'Create Notes, Kanban boards, Databases, Moodboards, and add/remove items on any canvas',
    tools: ['create_note', 'create_canvas', 'modify_canvas'],
  },
  {
    id: 'curation',
    label: 'Dashboard, Mood & Habits',
    tip: 'Create dashboard folders, add/remove items in lists or playlists, log mood, and check in habits',
    tools: ['manage_dashboard_folder', 'track_mood_and_habit'],
  },
  {
    id: 'watchlist',
    label: 'Watchlist & Media Tracker',
    tip: 'Add, remove, or update Movies, TV, Books, Games, and Anime with automatic cover art',
    tools: ['manage_watchlist'],
  },
];

export const POTION_AI_TOOLS: AiToolDefinition[] = [
  {
    name: 'create_task',
    description:
      'Create a new task in Potion Tasks. Use when the user asks to add a task, to-do, or action item.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short, clear task title.' },
        note: { type: 'string', description: 'Optional extra details or notes for the task.' },
        dueDate: { type: 'string', description: 'Optional due date in YYYY-MM-DD format.' },
        dueTime: { type: 'string', description: 'Optional due time in 24-hour HH:mm format.' },
        category: { type: 'string', description: 'Optional short category label (e.g. Work, Personal).' },
        column: {
          type: 'string',
          enum: ['todo', 'in-progress', 'in-review', 'done'],
          description: 'Target column (default: todo).',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'create_reminder',
    description:
      'Create a new reminder in Potion Reminders. Use when the user says "remind me to..." or wants a time-based nudge.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'What to be reminded about.' },
        dueDate: { type: 'string', description: 'Optional date in YYYY-MM-DD format (defaults to today).' },
        dueTime: { type: 'string', description: 'Optional time in 24-hour HH:mm format (e.g. 17:00).' },
        color: {
          type: 'string',
          enum: ['rose', 'amber', 'blue', 'emerald', 'violet'],
          description: 'rose (Urgent), amber (Work), blue (Personal), emerald (Health), violet (Idea).',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'create_calendar_event',
    description:
      'Schedule a new event on the Potion Calendar. Use for meetings, calls, classes, or time-blocked sessions.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Event title.' },
        date: { type: 'string', description: 'Event date in YYYY-MM-DD format.' },
        startHour: {
          type: 'number',
          description: 'Start hour in 24h decimal format between 7 and 22 (e.g. 14.5 for 2:30 PM).',
        },
        durationHours: {
          type: 'number',
          description: 'Duration in hours between 0.5 and 4 (default: 1).',
        },
        category: {
          type: 'string',
          enum: ['work', 'focus', 'personal', 'meetings'],
          description: 'Event category (default: meetings).',
        },
        location: { type: 'string', description: 'Optional location or meeting link.' },
        notes: { type: 'string', description: 'Optional agenda or notes.' },
      },
      required: ['title', 'date', 'startHour'],
    },
  },
  {
    name: 'create_note',
    description:
      'Create a new Markdown note in the user’s Potion vault. Use when asked to draft or save a new note.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Title of the new note.' },
        content: {
          type: 'string',
          description: 'Body content of the note (paragraphs separated by blank lines).',
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional short tags without #.',
        },
      },
      required: ['title', 'content'],
    },
  },
  {
    name: 'create_canvas',
    description:
      'Create a structured visual canvas: a Kanban board with columns & cards, a Database table with columns & rows, or a Moodboard with sticky notes & links.',
    parameters: {
      type: 'object',
      properties: {
        kind: {
          type: 'string',
          enum: ['kanban', 'database', 'moodboard'],
          description: 'Type of visual canvas to create.',
        },
        title: { type: 'string', description: 'Title of the canvas.' },
        columns: {
          type: 'array',
          items: { type: 'string' },
          description: 'For kanban: column names (e.g. Backlog, In Progress, Done). For database: column headers.',
        },
        cards: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              column: { type: 'string', description: 'Kanban column name.' },
              description: { type: 'string' },
              priority: { type: 'string', enum: ['low', 'medium', 'high'] },
              url: { type: 'string', description: 'Optional URL for moodboard link card.' },
            },
          },
          description: 'For kanban or moodboard: initial cards/stickies to populate.',
        },
        rows: {
          type: 'array',
          items: {
            type: 'array',
            items: { type: 'string' },
          },
          description: 'For database: array of rows, each row is an array of string cell values matching columns order.',
        },
      },
      required: ['kind', 'title'],
    },
  },
  {
    name: 'modify_canvas',
    description:
      'Add, remove, or move items inside an existing open or named Note, Kanban board, Database table, or Moodboard canvas.',
    parameters: {
      type: 'object',
      properties: {
        canvasName: {
          type: 'string',
          description: 'Optional name of the target canvas (defaults to the currently active canvas if omitted).',
        },
        operation: {
          type: 'string',
          enum: ['add', 'remove', 'move'],
          description: 'Whether to add a new item, remove a matching item, or move a Kanban card.',
        },
        text: {
          type: 'string',
          description: 'Item title, note text, sticky text, or keyword to match when removing/moving.',
        },
        column: {
          type: 'string',
          description: 'For Kanban: target column name (e.g. "In Progress", "Done").',
        },
        description: { type: 'string', description: 'Optional description or URL.' },
        rowValues: {
          type: 'array',
          items: { type: 'string' },
          description: 'For Database add: ordered cell values matching the database columns.',
        },
        priority: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: 'For Kanban card add.',
        },
      },
      required: ['operation'],
    },
  },
  {
    name: 'manage_dashboard_folder',
    description:
      'Create a new Curation Dashboard folder, OR add/remove an item in any built-in list (wishlist, bucketList, goals, playlists/songs, quotes, places, sites) or any custom dashboard folder.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['create_folder', 'add_item', 'remove_item'],
          description: 'Action to perform on the Dashboard.',
        },
        folder: {
          type: 'string',
          description:
            'Target folder: "wishlist", "bucketList", "goals", "playlists", "quotes", "places", "sites", or any custom folder name (e.g. "Coffee Spots").',
        },
        tone: {
          type: 'string',
          enum: ['blush', 'sage', 'peach', 'butter', 'lavender', 'sky'],
          description: 'Pastel folder color when creating a new folder.',
        },
        title: {
          type: 'string',
          description: 'Item text, song/playlist title, wishlist item, quote text, place name, or goal title.',
        },
        url: { type: 'string', description: 'Optional URL (Spotify/YouTube link, product link, website URL).' },
        extra: {
          type: 'string',
          description: 'Optional extra field: price (wishlist), author (quote), city/vibe (place/playlist), targetYear (bucketList), or progress 0-100 (goal).',
        },
      },
      required: ['action', 'folder'],
    },
  },
  {
    name: 'track_mood_and_habit',
    description:
      'Log the user’s mood on the Mood emoji heatmap, check in a habit on the Habit heatmap, or create a new habit.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['log_mood', 'check_in_habit', 'create_habit'],
          description: 'Mood/habit action to perform.',
        },
        mood: {
          type: 'string',
          enum: ['radiant', 'focused', 'calm', 'electric', 'meh', 'drained'],
          description: 'Mood ID: radiant (happy/great), focused, calm, electric (energetic/hyped), meh, drained (tired/sad).',
        },
        note: { type: 'string', description: 'Optional short mood note.' },
        habitName: { type: 'string', description: 'Habit name to check in or create (e.g. "Reading", "Gym").' },
        emoji: { type: 'string', description: 'Emoji for a newly created habit (e.g. "📚").' },
        date: { type: 'string', description: 'Optional YYYY-MM-DD date (defaults to today).' },
      },
      required: ['action'],
    },
  },
  {
    name: 'manage_watchlist',
    description:
      'Add, remove, or update an item in the user’s Media Tracker / Watchlist (movies-tv, books, games, anime). Fetches from TMDB/RAWG/AniList/Books APIs and picks the top match. If the tool returns needsConfirmation: true (probability score < 75%), present the candidate Name, Description, and Type and ask Yes/No. If the user says Yes, call again with confirmed: true.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['add', 'remove', 'update_status'],
        },
        title: { type: 'string', description: 'Title of the movie, show, book, game, or anime.' },
        category: {
          type: 'string',
          enum: ['movies-tv', 'books', 'games', 'anime'],
          description: 'Media category (default: movies-tv).',
        },
        status: {
          type: 'string',
          enum: ['planned', 'in-progress', 'completed', 'dropped'],
          description: 'Watchlist status (default: planned).',
        },
        confirmed: {
          type: 'boolean',
          description: 'Set true ONLY after the user explicitly confirms adding a low-confidence (<75%) match.',
        },
      },
      required: ['action', 'title'],
    },
  },
];

function normalizeTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/^(the|a|an)\s+/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function diceBigramScore(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const bigrams = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i += 1) {
    const bg = a.slice(i, i + 2);
    bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
  }
  let matches = 0;
  for (let i = 0; i < b.length - 1; i += 1) {
    const bg = b.slice(i, i + 2);
    const count = bigrams.get(bg) || 0;
    if (count > 0) {
      bigrams.set(bg, count - 1);
      matches += 1;
    }
  }
  return (2 * matches) / (a.length - 1 + (b.length - 1));
}

/**
 * Computes a 0..100 match probability score between a user's requested media title
 * and the top API search result title.
 */
export function computeTitleMatchScore(query: string, candidate: string): number {
  const q = normalizeTitle(query);
  const c = normalizeTitle(candidate);
  if (!q || !c) return 0;
  if (q === c) return 100;

  const qWords = q.split(' ').filter(Boolean);
  const cWords = c.split(' ').filter(Boolean);
  const cWordSet = new Set(cWords);
  const overlapCount = qWords.filter((w) => cWordSet.has(w)).length;
  const wordRecall = qWords.length ? overlapCount / qWords.length : 0;
  const wordPrecision = cWords.length ? overlapCount / cWords.length : 0;
  const wordF1 =
    wordRecall + wordPrecision > 0
      ? (2 * wordRecall * wordPrecision) / (wordRecall + wordPrecision)
      : 0;

  const dice = diceBigramScore(q, c);
  let score = (wordF1 * 0.55 + dice * 0.45) * 100;

  if (c.startsWith(q) && q.length >= 3) {
    score = Math.max(score, 76 + Math.min(20, (q.length / c.length) * 20));
  } else if (c.includes(q) && q.length >= 4) {
    score = Math.max(score, 72 + Math.min(20, (q.length / c.length) * 20));
  }

  return Math.round(Math.min(100, Math.max(0, score)));
}

export function getActiveAiTools(aiConfig?: AiAssistantConfig): AiToolDefinition[] {
  if (aiConfig?.toolsEnabled === false) return [];
  const disabled = new Set(aiConfig?.disabledTools || []);
  if (disabled.size === 0) return POTION_AI_TOOLS;
  return POTION_AI_TOOLS.filter((t) => !disabled.has(t.name));
}
