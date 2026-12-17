/**
 * Shared JSON-Schema Workspace Tool Definitions for Potion AI (and future MCP Server).
 * Compatible with OpenAI, OpenRouter, Ollama, Anthropic Claude, and Google Gemini.
 */
import type { AiToolDefinition } from '../types';

export const POTION_AI_TOOLS: AiToolDefinition[] = [
  {
    name: 'create_task',
    description:
      'Create a new task in the user’s Potion Tasks board. Use when the user asks to add a task, to-do, or action item.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short, clear task title.' },
        note: { type: 'string', description: 'Optional extra details or notes for the task.' },
        dueDate: {
          type: 'string',
          description: 'Optional due date in YYYY-MM-DD format.',
        },
        dueTime: {
          type: 'string',
          description: 'Optional due time in 24-hour HH:mm format.',
        },
        category: {
          type: 'string',
          description: 'Optional short category label (e.g. Work, Personal, Study).',
        },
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
        dueDate: {
          type: 'string',
          description: 'Optional date in YYYY-MM-DD format (defaults to today if omitted).',
        },
        dueTime: {
          type: 'string',
          description: 'Optional time in 24-hour HH:mm format (e.g. 17:00).',
        },
        color: {
          type: 'string',
          enum: ['rose', 'amber', 'blue', 'emerald', 'violet'],
          description: 'Color category: rose (Urgent), amber (Work), blue (Personal), emerald (Health), violet (Idea).',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'create_calendar_event',
    description:
      'Schedule a new event on the user’s Potion Calendar. Use for meetings, calls, classes, or time-blocked sessions.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Event title.' },
        date: {
          type: 'string',
          description: 'Event date in YYYY-MM-DD format.',
        },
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
      'Create a new Markdown note in the user’s Potion vault. Use when the user asks to create, draft, or save a new note or summary.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Title of the new note.' },
        content: {
          type: 'string',
          description: 'Body content of the note (plain text or clean paragraphs separated by blank lines).',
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
];
