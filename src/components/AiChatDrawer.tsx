import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AiActionRecord,
  AiAssistantConfig,
  AiChatMessage,
  AiChatScope,
  AiProvider,
  AiSourceRef,
} from '../types';
import { ClockIcon, CloseIcon, PlusIcon, SettingsIcon, TrashIcon } from './Icons';

interface AiChatSession {
  id: string;
  title: string;
  messages: AiChatMessage[];
  updatedAt: number;
}

const SESSIONS_STORAGE_KEY = 'potion_ai_sessions_v1';
const LEGACY_CHAT_KEY = 'potion_ai_chat_v1';

function loadInitialSessions(): { sessions: AiChatSession[]; activeId: string | null } {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AiChatSession[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { sessions: parsed, activeId: parsed[0].id };
      }
    }
    const legacyRaw = localStorage.getItem(LEGACY_CHAT_KEY);
    if (legacyRaw) {
      const legacyMsgs = JSON.parse(legacyRaw) as AiChatMessage[];
      if (Array.isArray(legacyMsgs) && legacyMsgs.length > 0) {
        const firstUser = legacyMsgs.find((m) => m.role === 'user')?.content || 'Previous Chat';
        const migrated: AiChatSession = {
          id: `chat_${Date.now()}`,
          title: firstUser.trim().slice(0, 42),
          messages: legacyMsgs.slice(-40),
          updatedAt: legacyMsgs[legacyMsgs.length - 1]?.createdAt || Date.now(),
        };
        return { sessions: [migrated], activeId: migrated.id };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { sessions: [], activeId: null };
}

function formatSessionTime(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export interface AiVaultFileOption {
  path: string;
  name: string;
}

export interface AiSendResult {
  ok: boolean;
  reply?: string;
  model?: string;
  sources?: AiSourceRef[];
  actions?: AiActionRecord[];
  needsConfirm?: boolean;
  error?: string;
}

interface AiChatDrawerProps {
  open: boolean;
  aiConfig?: AiAssistantConfig;
  activeCanvasTitle?: string;
  activeCanvasKind?: 'note' | 'pdf' | 'reader' | 'database' | 'kanban' | 'moodboard';
  vaultFiles: AiVaultFileOption[];
  onSendChat: (
    messages: { role: 'user' | 'assistant'; content: string }[],
    options: {
      scope: AiChatScope;
      pinnedPaths: string[];
    }
  ) => Promise<AiSendResult>;
  onUndoAction: (action: AiActionRecord) => Promise<void> | void;
  onOpenSource: (source: AiSourceRef) => void;
  onInsertIntoNote?: (text: string) => void;
  onSaveAsNote: (title: string, content: string) => Promise<void> | void;
  onOpenAiSettings: () => void;
  onClose: () => void;
}

const PROVIDER_BADGE: Record<AiProvider, string> = {
  openai: 'OPENAI',
  claude: 'CLAUDE',
  gemini: 'GEMINI',
  openrouter: 'OPENROUTER',
  custom: 'CUSTOM',
};

const NOTE_PROMPTS = [
  { label: 'SUMMARIZE NOTE', prompt: 'Summarize my open note into concise bullet points.' },
  { label: 'ACTION ITEMS', prompt: 'Extract clear next steps and create tasks for any action items in this note.' },
  { label: 'POLISH WRITING', prompt: 'Fix grammar and tighten the tone of my open note.' },
  { label: 'FIND RELATED', prompt: 'What else in my vault connects to this note?' },
];

const PDF_PROMPTS = [
  { label: 'SUMMARIZE PDF', prompt: 'Summarize the key points and main conclusions of this document.' },
  { label: 'EXPLAIN THIS PAGE', prompt: 'Explain the page I am currently viewing in simple terms.' },
  { label: 'KEY TAKEAWAYS', prompt: 'List the 5 most important takeaways with page references.' },
  { label: 'SAVE SUMMARY NOTE', prompt: 'Create a structured summary note in my vault from this document.' },
];

const VAULT_PROMPTS = [
  { label: 'TODAY BRIEFING', prompt: 'Give me a quick briefing of my open tasks, active reminders, and calendar events.' },
  { label: 'SEARCH MY VAULT', prompt: 'What are the main themes and projects across my recent notes?' },
  { label: 'ADD REMINDER', prompt: 'Remind me tomorrow at 10:00 to review my weekly goals.' },
  { label: 'PLAN MY DAY', prompt: 'Look at my open tasks and calendar events and suggest a focused plan for today.' },
];

const SOURCE_BADGE: Record<AiSourceRef['kind'], string> = {
  note: 'NOTE',
  pdf: 'PDF',
  reader: 'READER',
  database: 'DB',
  kanban: 'BOARD',
  moodboard: 'MOOD',
};

export const AiChatDrawer: React.FC<AiChatDrawerProps> = ({
  open,
  aiConfig,
  activeCanvasTitle,
  activeCanvasKind,
  vaultFiles,
  onSendChat,
  onUndoAction,
  onOpenSource,
  onInsertIntoNote,
  onSaveAsNote,
  onOpenAiSettings,
  onClose,
}) => {
  const initialStore = useMemo(() => loadInitialSessions(), []);
  const [sessions, setSessions] = useState<AiChatSession[]>(initialStore.sessions);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(initialStore.activeId);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || null,
    [sessions, activeSessionId]
  );
  const messages = activeSession?.messages || [];

  const updateActiveMessages = (
    updater: (prev: AiChatMessage[]) => AiChatMessage[],
    fallbackTitle?: string
  ) => {
    const now = Date.now();
    if (activeSessionId) {
      setSessions((prev) => {
        const next = prev.map((s) =>
          s.id === activeSessionId
            ? { ...s, messages: updater(s.messages).slice(-40), updatedAt: now }
            : s
        );
        return next.sort((a, b) => b.updatedAt - a.updatedAt);
      });
    } else {
      const nextMsgs = updater([]).slice(-40);
      const firstUser =
        fallbackTitle ||
        nextMsgs.find((m) => m.role === 'user')?.content ||
        'New Chat';
      const newId = `chat_${now}`;
      const created: AiChatSession = {
        id: newId,
        title: firstUser.trim().slice(0, 42) || 'New Chat',
        messages: nextMsgs,
        updatedAt: now,
      };
      setSessions((prev) => [created, ...prev].slice(0, 30));
      setActiveSessionId(newId);
    }
  };

  const startNewChat = () => {
    setActiveSessionId(null);
    setErrorMsg('');
    setDraft('');
    setMentionQuery(null);
    if (!isFullscreen) setHistoryOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 40);
  };

  const selectSession = (id: string) => {
    setActiveSessionId(id);
    setErrorMsg('');
    if (!isFullscreen) setHistoryOpen(false);
  };

  const deleteSession = (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      setActiveSessionId(null);
    }
  };
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusLabel, setStatusLabel] = useState('THINKING...');
  const [errorMsg, setErrorMsg] = useState('');
  const [scope, setScope] = useState<AiChatScope>('canvas');
  const [pinnedPaths, setPinnedPaths] = useState<string[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [insertedId, setInsertedId] = useState<string | null>(null);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const hasCanvas = Boolean(activeCanvasTitle && activeCanvasKind);
  const effectiveScope: AiChatScope = scope === 'canvas' && !hasCanvas ? 'vault' : scope;

  const provider: AiProvider = aiConfig?.provider || 'openai';
  const modelName =
    aiConfig?.model?.trim() ||
    (provider === 'openai'
      ? 'gpt-4o-mini'
      : provider === 'claude'
      ? 'claude-3-5-sonnet-latest'
      : provider === 'gemini'
      ? 'gemini-2.5-flash'
      : provider === 'openrouter'
      ? 'openai/gpt-4o-mini'
      : 'llama3.2');
  const hasKey = provider === 'custom' || Boolean(aiConfig?.keys?.[provider]?.trim());

  const quickPrompts = useMemo(() => {
    if (effectiveScope === 'vault') return VAULT_PROMPTS;
    if (activeCanvasKind === 'pdf' || activeCanvasKind === 'reader') return PDF_PROMPTS;
    return NOTE_PROMPTS;
  }, [effectiveScope, activeCanvasKind]);

  const pinnedFiles = useMemo(
    () =>
      pinnedPaths
        .map((p) => vaultFiles.find((f) => f.path === p))
        .filter((f): f is AiVaultFileOption => Boolean(f)),
    [pinnedPaths, vaultFiles]
  );

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase().trim();
    return vaultFiles
      .filter((f) => !pinnedPaths.includes(f.path))
      .filter((f) => (!q ? true : f.name.toLowerCase().includes(q)))
      .slice(0, 6);
  }, [mentionQuery, vaultFiles, pinnedPaths]);

  useEffect(() => {
    try {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions.slice(0, 30)));
    } catch {
      // ignore
    }
  }, [sessions]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mentionQuery === null) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen, mentionQuery]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, busy, open]);

  if (!open) return null;

  const handleDraftChange = (val: string) => {
    setDraft(val);
    const match = val.match(/(?:^|\s)@([^\s@]*)$/);
    if (match) {
      setMentionQuery(match[1]);
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
    }
  };

  const selectMention = (file: AiVaultFileOption) => {
    setPinnedPaths((prev) => (prev.includes(file.path) ? prev : [...prev.slice(-2), file.path]));
    setDraft((prev) => prev.replace(/(?:^|\s)@([^\s@]*)$/, (m) => (m.startsWith(' ') ? ' ' : '')));
    setMentionQuery(null);
    inputRef.current?.focus();
  };

  const sendMessage = async (textOverride?: string) => {
    const clean = (textOverride ?? draft).trim();
    if (!clean || busy) return;

    const userMsg: AiChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: clean,
      createdAt: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    const targetSessionId = activeSessionId || `chat_${Date.now()}`;
    if (!activeSessionId) {
      const created: AiChatSession = {
        id: targetSessionId,
        title: clean.slice(0, 42) || 'New Chat',
        messages: nextHistory,
        updatedAt: Date.now(),
      };
      setSessions((prev) => [created, ...prev].slice(0, 30));
      setActiveSessionId(targetSessionId);
    } else {
      setSessions((prev) =>
        prev
          .map((s) =>
            s.id === targetSessionId
              ? { ...s, messages: nextHistory.slice(-40), updatedAt: Date.now() }
              : s
          )
          .sort((a, b) => b.updatedAt - a.updatedAt)
      );
    }
    if (!textOverride) setDraft('');
    setMentionQuery(null);
    setErrorMsg('');
    setBusy(true);
    setStatusLabel(
      effectiveScope === 'vault'
        ? 'SEARCHING VAULT...'
        : activeCanvasKind === 'pdf'
        ? 'READING PDF...'
        : 'THINKING...'
    );

    try {
      const payload = nextHistory.slice(-16).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await onSendChat(payload, {
        scope: effectiveScope,
        pinnedPaths,
      });
      if (!res.ok || (!res.reply && (!res.actions || res.actions.length === 0))) {
        setErrorMsg(res.error || 'Assistant request failed.');
      } else {
        const assistantMsg: AiChatMessage = {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.reply || 'Done.',
          model: res.model || modelName,
          sources: res.sources && res.sources.length > 0 ? res.sources : undefined,
          actions: res.actions && res.actions.length > 0 ? res.actions : undefined,
          needsConfirm: res.needsConfirm || undefined,
          createdAt: Date.now(),
        };
        setSessions((prev) =>
          prev.map((s) =>
            s.id === targetSessionId
              ? { ...s, messages: [...s.messages, assistantMsg].slice(-40), updatedAt: Date.now() }
              : s
          )
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUndoClick = async (msgId: string, action: AiActionRecord) => {
    if (action.undone) return;
    await onUndoAction(action);
    updateActiveMessages((prev) =>
      prev.map((m) =>
        m.id !== msgId
          ? m
          : {
              ...m,
              actions: m.actions?.map((a) => (a.id === action.id ? { ...a, undone: true } : a)),
            }
      )
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionQuery !== null && mentionCandidates.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((i) => (i + 1) % mentionCandidates.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        selectMention(mentionCandidates[mentionIndex] || mentionCandidates[0]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionQuery(null);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const canvasScopeLabel =
    activeCanvasKind === 'pdf'
      ? 'THIS PDF'
      : activeCanvasKind === 'reader'
      ? 'THIS READER'
      : activeCanvasKind === 'database'
      ? 'THIS DB'
      : activeCanvasKind === 'kanban'
      ? 'THIS BOARD'
      : 'THIS NOTE';

  return (
    <aside
      className={`potion-ai-drawer${isFullscreen ? ' is-fullscreen' : ''}`}
      aria-label="Potion AI Assistant"
    >
      {/* Nothing OS Pixel Header */}
      <div className="potion-ai-header">
        <div className="potion-ai-header-left">
          <span className={`potion-nothing-led${busy ? ' is-blinking' : ' is-lit'}`} />
          <div>
            <div className="potion-ai-title">POTION AI</div>
            <div className="potion-ai-sub">
              {PROVIDER_BADGE[provider]} · {modelName.toUpperCase()}
            </div>
          </div>
        </div>
        <div className="potion-ai-header-actions">
          <button
            type="button"
            className="potion-icon-btn"
            title="New Chat"
            aria-label="New Chat"
            onClick={startNewChat}
          >
            <PlusIcon size={14} />
          </button>
          <button
            type="button"
            className={`potion-icon-btn${historyOpen ? ' is-active' : ''}`}
            title={`Chat History (${sessions.length})`}
            aria-label="Chat History"
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <ClockIcon size={13} />
          </button>
          <button
            type="button"
            className={`potion-icon-btn${isFullscreen ? ' is-active' : ''}`}
            title={isFullscreen ? 'Exit Full Screen (Esc)' : 'Full Screen Mode'}
            aria-label={isFullscreen ? 'Exit Full Screen' : 'Full Screen Mode'}
            onClick={() => {
              setIsFullscreen((v) => {
                const next = !v;
                if (next && sessions.length > 0) setHistoryOpen(true);
                return next;
              });
            }}
          >
            {isFullscreen ? (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="4 14 10 14 10 20" />
                <polyline points="20 10 14 10 14 4" />
                <line x1="14" y1="10" x2="21" y2="3" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 3 21 3 21 9" />
                <polyline points="9 21 3 21 3 15" />
                <line x1="21" y1="3" x2="14" y2="10" />
                <line x1="3" y1="21" x2="10" y2="14" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className="potion-icon-btn"
            title="AI Assistant Settings"
            onClick={onOpenAiSettings}
          >
            <SettingsIcon size={14} />
          </button>
          <button
            type="button"
            className="potion-icon-btn"
            title="Close AI Assistant"
            onClick={() => {
              setIsFullscreen(false);
              onClose();
            }}
          >
            <CloseIcon size={12} />
          </button>
        </div>
      </div>

      {/* Main Split Container (History Rail + Conversation Column) */}
      <div className={`potion-ai-body-wrap${isFullscreen ? ' is-fullscreen' : ''}`}>
        {historyOpen && (
          <div className="potion-ai-history-panel" aria-label="Saved chats">
            <div className="potion-ai-history-head">
              <span>SAVED CHATS ({sessions.length})</span>
              <button
                type="button"
                className="potion-ai-history-new"
                onClick={startNewChat}
              >
                + NEW
              </button>
            </div>
            {sessions.length === 0 ? (
              <div className="potion-ai-history-empty">No saved conversations yet.</div>
            ) : (
              <div className="potion-ai-history-list">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`potion-ai-history-item${s.id === activeSessionId ? ' is-active' : ''}`}
                    onClick={() => selectSession(s.id)}
                  >
                    <div className="potion-ai-history-meta">
                      <span className="potion-ai-history-title">{s.title}</span>
                      <span className="potion-ai-history-sub">
                        {formatSessionTime(s.updatedAt)} · {s.messages.length} msgs
                      </span>
                    </div>
                    <button
                      type="button"
                      className="potion-ai-history-del"
                      title="Delete chat"
                      aria-label={`Delete ${s.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSession(s.id);
                      }}
                    >
                      <TrashIcon size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="potion-ai-convo-col">

      {/* Missing API Key Banner */}
      {!hasKey && (
        <div className="potion-ai-setup-banner">
          <div className="potion-ai-setup-head">NO API KEY CONFIGURED</div>
          <p className="potion-ai-setup-copy">
            Add your {PROVIDER_BADGE[provider]} key (or switch provider) in Settings to start chatting.
          </p>
          <button type="button" className="potion-ai-setup-btn" onClick={onOpenAiSettings}>
            OPEN AI SETTINGS
          </button>
        </div>
      )}

      {/* Message Stream */}
      <div ref={listRef} className="potion-ai-messages">
        {messages.length === 0 ? (
          <div className="potion-ai-empty">
            <div className="potion-ai-empty-orb" aria-hidden="true" />
            <div className="potion-ai-empty-title">ASK POTION AI</div>
            <div className="potion-ai-empty-sub">
              {effectiveScope === 'vault'
                ? 'VAULT MODE · NOTES, PDFS, TASKS & CALENDAR'
                : hasCanvas
                ? `LINKED · ${activeCanvasTitle?.toUpperCase()}`
                : 'READY · MULTI-MODEL WORKSPACE AGENT'}
            </div>
            <div className="potion-ai-chips">
              {quickPrompts.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  className="potion-ai-chip"
                  onClick={() => void sendMessage(q.prompt)}
                  disabled={busy}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`potion-ai-msg ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`}
            >
              <div className="potion-ai-msg-meta">
                <span>{msg.role === 'user' ? 'YOU' : 'AI'}</span>
                {msg.model && <span className="potion-ai-msg-model">{msg.model.toUpperCase()}</span>}
              </div>

              {/* Executed Tool Action Chips + Undo */}
              {msg.actions && msg.actions.length > 0 && (
                <div className="potion-ai-actions-strip">
                  {msg.actions.map((act) => (
                    <div
                      key={act.id}
                      className={`potion-ai-action-chip${act.undone ? ' is-undone' : ''}`}
                    >
                      <span className="potion-ai-action-check">{act.undone ? '↺' : '✓'}</span>
                      <span className="potion-ai-action-text">
                        <strong>{act.label}</strong>
                        {act.detail ? ` · ${act.detail}` : ''}
                      </span>
                      {!act.undone && (
                        <button
                          type="button"
                          className="potion-ai-action-undo"
                          onClick={() => void handleUndoClick(msg.id, act)}
                        >
                          UNDO
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="potion-ai-msg-body">{msg.content}</div>

              {/* Quick Yes / No Confirmation Pills for <75% Match Watchlist Gate */}
              {msg.needsConfirm && messages[messages.length - 1]?.id === msg.id && !busy && (
                <div className="potion-ai-msg-actions" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="potion-ai-act-btn"
                    style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                    onClick={() => void sendMessage('Yes, add it to my watchlist.')}
                  >
                    YES, ADD IT
                  </button>
                  <button
                    type="button"
                    className="potion-ai-act-btn"
                    onClick={() => void sendMessage('No, skip it.')}
                  >
                    NO
                  </button>
                </div>
              )}

              {/* Clickable Source Citations */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="potion-ai-sources">
                  {msg.sources.map((src, i) => (
                    <button
                      key={`${src.path}_${src.page ?? i}`}
                      type="button"
                      className="potion-ai-source-chip"
                      title={`Open ${src.title}`}
                      onClick={() => onOpenSource(src)}
                    >
                      <span className="potion-ai-source-kind">{SOURCE_BADGE[src.kind]}</span>
                      <span className="potion-ai-source-name">
                        {src.title}
                        {src.page ? ` · p.${src.page}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {msg.role === 'assistant' && (
                <div className="potion-ai-msg-actions">
                  <button
                    type="button"
                    className="potion-ai-act-btn"
                    onClick={() => {
                      void navigator.clipboard?.writeText(msg.content);
                      setCopiedId(msg.id);
                      window.setTimeout(() => setCopiedId((cur) => (cur === msg.id ? null : cur)), 1400);
                    }}
                  >
                    {copiedId === msg.id ? 'COPIED' : 'COPY'}
                  </button>
                  {onInsertIntoNote && (
                    <button
                      type="button"
                      className="potion-ai-act-btn"
                      onClick={() => {
                        onInsertIntoNote(msg.content);
                        setInsertedId(msg.id);
                        window.setTimeout(
                          () => setInsertedId((cur) => (cur === msg.id ? null : cur)),
                          1400
                        );
                      }}
                    >
                      {insertedId === msg.id ? 'INSERTED' : 'INSERT TO NOTE'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="potion-ai-act-btn"
                    onClick={() => {
                      const title = activeCanvasTitle
                        ? `AI Notes · ${activeCanvasTitle}`
                        : `AI Note ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }).replace(/:/g, '-')}`;
                      void onSaveAsNote(title, msg.content);
                      setSavedNoteId(msg.id);
                      window.setTimeout(
                        () => setSavedNoteId((cur) => (cur === msg.id ? null : cur)),
                        1400
                      );
                    }}
                  >
                    {savedNoteId === msg.id ? 'SAVED' : 'SAVE AS NOTE'}
                  </button>
                </div>
              )}
            </div>
          ))
        )}

        {busy && (
          <div className="potion-ai-msg is-assistant is-thinking">
            <div className="potion-ai-msg-meta">
              <span className="potion-nothing-led is-blinking" />
              <span>{statusLabel}</span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="potion-ai-error">
            <span>{errorMsg}</span>
            {errorMsg.toLowerCase().includes('key') && (
              <button type="button" className="potion-ai-act-btn" onClick={onOpenAiSettings}>
                SETTINGS
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bottom Composer */}
      <div className="potion-ai-composer">
        {/* @ Mention Popover */}
        {mentionQuery !== null && mentionCandidates.length > 0 && (
          <div className="potion-ai-mention-pop" role="listbox" aria-label="Attach vault file">
            <div className="potion-ai-mention-head">ATTACH TO CONTEXT</div>
            {mentionCandidates.map((file, idx) => (
              <button
                key={file.path}
                type="button"
                role="option"
                aria-selected={idx === mentionIndex}
                className={`potion-ai-mention-item${idx === mentionIndex ? ' is-active' : ''}`}
                onClick={() => selectMention(file)}
              >
                <span>@{file.name}</span>
              </button>
            ))}
          </div>
        )}

        {/* Scope Selector + Pinned @Files */}
        <div className="potion-ai-scope-bar">
          <div className="potion-ai-scope-pills" role="radiogroup" aria-label="AI context scope">
            {hasCanvas && (
              <button
                type="button"
                role="radio"
                aria-checked={effectiveScope === 'canvas'}
                className={`potion-ai-scope-pill${effectiveScope === 'canvas' ? ' is-active' : ''}`}
                onClick={() => setScope('canvas')}
                title={`Chat with ${activeCanvasTitle}`}
              >
                {canvasScopeLabel}
              </button>
            )}
            <button
              type="button"
              role="radio"
              aria-checked={effectiveScope === 'vault'}
              className={`potion-ai-scope-pill${effectiveScope === 'vault' ? ' is-active' : ''}`}
              onClick={() => setScope('vault')}
              title="Search across your notes, PDFs, tasks, reminders, and calendar"
            >
              VAULT
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={effectiveScope === 'none'}
              className={`potion-ai-scope-pill${effectiveScope === 'none' ? ' is-active' : ''}`}
              onClick={() => setScope('none')}
              title="Chat without workspace context"
            >
              OFF
            </button>
          </div>
          {vaultFiles.length > 0 && (
            <button
              type="button"
              className="potion-ai-at-btn"
              title="Mention a note or PDF (@)"
              onClick={() => {
                setDraft((d) => (d.endsWith(' ') || !d ? `${d}@` : `${d} @`));
                setMentionQuery('');
                inputRef.current?.focus();
              }}
            >
              @
            </button>
          )}
        </div>

        {pinnedFiles.length > 0 && (
          <div className="potion-ai-pinned-row">
            {pinnedFiles.map((f) => (
              <span key={f.path} className="potion-ai-pinned-chip">
                <span>@{f.name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setPinnedPaths((prev) => prev.filter((p) => p !== f.path))}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="potion-ai-input-row">
          <textarea
            ref={inputRef}
            className="potion-ai-textarea"
            rows={2}
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask, @mention a note/PDF, or say “remind me…”"
            disabled={busy}
          />
          <button
            type="button"
            className="potion-ai-send-btn"
            disabled={busy || !draft.trim()}
            onClick={() => void sendMessage()}
            title="Send message"
          >
            SEND
          </button>
        </div>
      </div>
        </div>
      </div>
    </aside>
  );
};
