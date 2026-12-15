import type { EditorJSData } from 'nextgen-block-editor';
import type { CalendarEvent } from '../components/CalendarView';
import type { PotionReminder } from '../components/RemindersView';
import type { PotionTask } from '../components/TasksView';

export const JOURNAL_FOLDER_NAME = 'Journal';

const DAILY_QUOTES: { text: string; author: string }[] = [
  { text: 'How we spend our days is, of course, how we spend our lives.', author: 'Annie Dillard' },
  { text: 'Simplicity is about subtracting the obvious and adding the meaningful.', author: 'John Maeda' },
  { text: 'Focus is a matter of deciding what things you are not going to do.', author: 'John Carmack' },
  { text: 'Small daily improvements over time lead to stunning results.', author: 'Robin Sharma' },
  { text: 'Clarity precedes mastery.', author: 'Robin Sharma' },
  { text: 'Action cures fear. Momentum cures doubt.', author: 'Daily Note' },
  { text: 'Protect your attention like it is your scarcest resource — because it is.', author: 'Daily Note' },
  { text: 'Done with calm focus beats rushed perfection.', author: 'Daily Note' },
  { text: 'Write to think clearly. Reflect to grow intentionally.', author: 'Daily Note' },
  { text: 'One meaningful thing finished today is worth ten half-started.', author: 'Daily Note' },
];

export function getLocalDateIso(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isPermanentJournalFolder(
  folderName: string,
  relPath: string,
  spaceFolderName: string
): boolean {
  if (folderName !== JOURNAL_FOLDER_NAME) return false;
  const expectedRel = spaceFolderName
    ? `${spaceFolderName}/${JOURNAL_FOLDER_NAME}`
    : JOURNAL_FOLDER_NAME;
  return relPath.replace(/\\/g, '/') === expectedRel;
}

function parseIsoDate(dateIso: string): Date {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

function formatHour(h: number): string {
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  const suffix = whole >= 12 ? 'PM' : 'AM';
  const h12 = whole % 12 === 0 ? 12 : whole % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

export function buildDailyJournalNote(params: {
  dateIso: string;
  spaceId: string;
  tasks: PotionTask[];
  events: CalendarEvent[];
  reminders: PotionReminder[];
}): { tags: string[]; data: EditorJSData } {
  const { dateIso, spaceId, tasks, events, reminders } = params;
  const dateObj = parseIsoDate(dateIso);
  const fullDate = dateObj.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const monthTag = dateObj.toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
  });

  // Deterministic quote for this date
  const daySeed =
    dateObj.getFullYear() * 372 + dateObj.getMonth() * 31 + dateObj.getDate();
  const quote = DAILY_QUOTES[daySeed % DAILY_QUOTES.length];

  // Live-synced Calendar events & Reminders for this date
  const dayEvents = events
    .filter((ev) => ev.spaceId === spaceId && ev.date === dateIso)
    .sort((a, b) => a.startHour - b.startHour);

  const dayReminders = reminders.filter(
    (r) => r.spaceId === spaceId && !r.done && r.dueDate === dateIso
  );

  // Active tasks due today (or top active tasks in progress)
  const dayTasks = tasks.filter(
    (t) =>
      t.spaceId === spaceId &&
      t.column !== 'done' &&
      (t.dueDate === dateIso || t.column === 'in-progress')
  );

  const agendaItems = [
    ...dayEvents.map((ev) => ({
      content: `<b>${formatHour(ev.startHour)}</b> — ${ev.title}`,
      meta: {},
      items: [],
    })),
    ...dayReminders.map((r) => ({
      content: `<b>Reminder${r.dueTime ? ` (${r.dueTime})` : ''}</b> — ${r.title}`,
      meta: {},
      items: [],
    })),
  ];

  const priorityItems =
    dayTasks.length > 0
      ? [
          ...dayTasks.slice(0, 5).map((t) => ({
            content: t.title,
            meta: { checked: false },
            items: [],
          })),
          { content: '', meta: { checked: false }, items: [] },
        ]
      : [
          { content: 'Primary outcome for today', meta: { checked: false }, items: [] },
          { content: '', meta: { checked: false }, items: [] },
          { content: '', meta: { checked: false }, items: [] },
        ];

  const blocks: EditorJSData['blocks'] = [
    {
      type: 'header',
      data: { text: fullDate, level: 1 },
    },
    {
      type: 'quote',
      data: {
        text: quote.text,
        caption: quote.author,
        alignment: 'left',
      },
    },
    {
      type: 'header',
      data: { text: 'Top Priorities', level: 2 },
    },
    {
      type: 'list',
      data: { style: 'checklist', items: priorityItems },
    },
    {
      type: 'header',
      data: { text: 'Schedule & Reminders', level: 2 },
    },
    agendaItems.length > 0
      ? {
          type: 'list',
          data: { style: 'unordered', items: agendaItems },
        }
      : {
          type: 'paragraph',
          data: { text: 'Clear schedule — deep focus day.' },
        },
    {
      type: 'header',
      data: { text: 'Notes & Brain Dump', level: 2 },
    },
    {
      type: 'paragraph',
      data: { text: '' },
    },
    {
      type: 'delimiter',
      data: {},
    },
    {
      type: 'header',
      data: { text: 'Evening Wind-Down', level: 2 },
    },
    {
      type: 'list',
      data: {
        style: 'unordered',
        items: [
          { content: '<b>One win from today:</b> ', meta: {}, items: [] },
          { content: '<b>What energized or drained me:</b> ', meta: {}, items: [] },
          { content: '<b>Tomorrow’s #1 focus:</b> ', meta: {}, items: [] },
        ],
      },
    },
  ];

  return {
    tags: ['Journal', 'Daily', monthTag],
    data: { blocks },
  };
}
