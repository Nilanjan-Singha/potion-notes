import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AiActionRecord,
  AiAssistantConfig,
  AiChatMessage,
  AiChatScope,
  AiProvider,
  AiSourceRef,
} from '../types';
import { CloseIcon, SettingsIcon, TrashIcon } from './Icons';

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
  const [messages, setMessages] = useState<AiChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem('potion_ai_chat_v1');
      if (raw) return JSON.parse(raw) as AiChatMessage[];
    } catch {
      // ignore
    }
    return [];
  });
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
      localStorage.setItem('potion_ai_chat_v1', JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
  }, [messages]);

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
    setMessages(nextHistory);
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
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            content: res.reply || 'Done.',
            model: res.model || modelName,
            sources: res.sources && res.sources.length > 0 ? res.sources : undefined,
            actions: res.actions && res.actions.length > 0 ? res.actions : undefined,
            createdAt: Date.now(),
          },
        ]);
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
    setMessages((prev) =>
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
    <aside className="potion-ai-drawer" aria-label="Potion AI Assistant">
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
          {messages.length > 0 && (
            <button
              type="button"
              className="potion-icon-btn"
              title="Clear conversation"
              onClick={() => {
                setMessages([]);
                setErrorMsg('');
              }}
            >
              <TrashIcon size={13} />
            </button>
          )}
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
            onClick={onClose}
          >
            <CloseIcon size={12} />
          </button>
        </div>
      </div>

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
    </aside>
  );
};
