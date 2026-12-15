export interface BlockOption {
  id: string;
  label: string;
  description: string;
  essential?: boolean;
}

export interface BlockCategory {
  id: string;
  label: string;
  items: BlockOption[];
}

export const BLOCK_CATALOG: BlockCategory[] = [
  {
    id: 'core',
    label: 'Core Writing (Essential)',
    items: [
      { id: 'paragraph', label: 'Paragraph', description: 'Standard body text', essential: true },
      { id: 'h1', label: 'Heading 1', description: 'Primary section heading', essential: true },
      { id: 'h2', label: 'Heading 2', description: 'Secondary heading', essential: true },
      { id: 'h3', label: 'Heading 3', description: 'Sub-section heading', essential: true },
      { id: 'list', label: 'List', description: 'Bulleted and numbered lists', essential: true },
      { id: 'nestedlist', label: 'Nested List', description: 'Multi-level indented lists', essential: true },
      { id: 'checklist', label: 'Checklist', description: 'Interactive task checkboxes', essential: true },
      { id: 'quote', label: 'Quote', description: 'Highlighted editorial quote block', essential: true },
      { id: 'callout', label: 'Callout', description: 'Styled note & info callouts', essential: true },
      { id: 'delimiter', label: 'Divider', description: 'Horizontal section break', essential: true },
    ],
  },
  {
    id: 'knowledge',
    label: 'Knowledge & Media (Essential)',
    items: [
      { id: 'code', label: 'Code Block', description: 'Syntax-highlighted code snippets', essential: true },
      { id: 'table', label: 'Table', description: 'Structured rows and columns', essential: true },
      { id: 'image', label: 'Image', description: 'Embed local or remote images', essential: true },
      { id: 'bookmark', label: 'Link Bookmark', description: 'Rich URL preview card', essential: true },
      { id: 'toggleh1', label: 'Toggle Heading 1', description: 'Collapsible H1 section', essential: true },
      { id: 'toggleh2', label: 'Toggle Heading 2', description: 'Collapsible H2 section', essential: true },
      { id: 'toggleh3', label: 'Toggle Heading 3', description: 'Collapsible H3 section', essential: true },
      { id: 'collapsible', label: 'Collapsible Block', description: 'Foldable details container', essential: true },
      { id: 'toc', label: 'Table of Contents', description: 'Auto-generated heading links', essential: true },
      { id: 'latex', label: 'LaTeX Math', description: 'KaTeX equations and formulas', essential: true },
      { id: 'mermaid', label: 'Mermaid Diagram', description: 'Flowcharts, sequence & ER diagrams', essential: true },
      { id: 'excalidraw', label: 'Whiteboard (Excalidraw)', description: 'Freehand sketches and diagrams', essential: true },
      { id: 'footnotes', label: 'Footnotes', description: 'Reference notes at the bottom', essential: true },
    ],
  },
  {
    id: 'layout',
    label: 'Optional — Layout & Structure',
    items: [
      { id: 'alert', label: 'Alert Banner', description: 'Info, warning, and danger banners' },
      { id: 'pullquote', label: 'Pull Quote', description: 'Large editorial pull quote' },
      { id: 'tabs', label: 'Tabs', description: 'Tabbed content panels' },
      { id: 'accordion', label: 'Accordion', description: 'Expandable FAQ / accordion list' },
      { id: 'splitLayout', label: 'Split Layout', description: 'Two-column side-by-side layout' },
      { id: 'bento', label: 'Bento Grid', description: 'Multi-card bento grid' },
      { id: 'timeline', label: 'Timeline', description: 'Chronological milestone list' },
      { id: 'steps', label: 'Steps', description: 'Numbered step-by-step guide' },
      { id: 'proscons', label: 'Pros & Cons', description: 'Two-column comparison list' },
      { id: 'spoiler', label: 'Spoiler', description: 'Click-to-reveal hidden block' },
      { id: 'cover', label: 'Cover Banner', description: 'Hero cover image block' },
    ],
  },
  {
    id: 'engineering',
    label: 'Optional — Engineering & Docs',
    items: [
      { id: 'codeGroup', label: 'Code Group', description: 'Multi-language tabbed code blocks' },
      { id: 'terminal', label: 'Terminal', description: 'Shell command & output block' },
      { id: 'diff', label: 'Code Diff', description: 'Added/removed diff viewer' },
      { id: 'fileTree', label: 'File Tree', description: 'Directory hierarchy visualizer' },
      { id: 'apiEndpoint', label: 'API Endpoint', description: 'HTTP method & route doc card' },
      { id: 'changelog', label: 'Changelog', description: 'Version release notes block' },
    ],
  },
  {
    id: 'boards',
    label: 'Optional — Boards, Media & Study',
    items: [
      { id: 'kanban', label: 'Kanban Board', description: 'Column-based task board' },
      { id: 'todo', label: 'Task Tracker', description: 'Structured to-do list block' },
      { id: 'chart', label: 'Chart', description: 'Bar, line, and pie charts' },
      { id: 'gallery', label: 'Gallery', description: 'Multi-image grid gallery' },
      { id: 'video', label: 'Video', description: 'Embedded video player' },
      { id: 'audio', label: 'Audio', description: 'Audio clip player' },
      { id: 'embed', label: 'Web Embed', description: 'YouTube, Figma, CodePen embeds' },
      { id: 'flashcards', label: 'Flashcards', description: 'Interactive study flashcards' },
      { id: 'timer', label: 'Pomodoro Timer', description: 'Inline focus timer widget' },
      { id: 'slides', label: 'Slides', description: 'Inline presentation deck' },
    ],
  },
];

export const ESSENTIAL_BLOCKS: string[] = BLOCK_CATALOG.flatMap((c) =>
  c.items.filter((item) => item.essential).map((item) => item.id)
);

export const ALL_MANAGED_BLOCKS: string[] = BLOCK_CATALOG.flatMap((c) =>
  c.items.map((item) => item.id)
);
