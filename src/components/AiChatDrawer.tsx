import React, { useEffect, useRef, useState } from 'react';
import type { AiAssistantConfig, AiChatMessage, AiProvider } from '../types';
import { CloseIcon, SettingsIcon, TrashIcon } from './Icons';

interface AiChatDrawerProps {
  open: boolean;
  aiConfig?: AiAssistantConfig;
  activeNoteTitle?: string;
  activeNoteText?: string;
  onSendChat: (
    messages: { role: 'user' | 'assistant'; content: string }[],
    includeNoteContext: boolean
  ) => Promise<{ ok: boolean; reply?: string; model?: string; error?: string }>;
  onInsertIntoNote?: (text: string) => void;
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

const QUICK_PROMPTS = [
  { label: 'SUMMARIZE NOTE', prompt: 'Summarize my open note into concise bullet points.' },
  { label: 'POLISH WRITING', prompt: 'Fix grammar and tighten the tone of my open note.' },
  { label: 'BRAINSTORM', prompt: 'Give me 5 fresh ideas and angles to expand on this topic.' },
  { label: 'ACTION ITEMS', prompt: 'Extract clear next steps and action items from this.' },
];

export const AiChatDrawer: React.FC<AiChatDrawerProps> = ({
  open,
  aiConfig,
  activeNoteTitle,
  activeNoteText,
  onSendChat,
  onInsertIntoNote,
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
  const [errorMsg, setErrorMsg] = useState('');
  const [attachNote, setAttachNote] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [insertedId, setInsertedId] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const provider: AiProvider = aiConfig?.provider || 'openai';
  const modelName = aiConfig?.model?.trim() || (
    provider === 'openai'
      ? 'gpt-4o-mini'
      : provider === 'claude'
      ? 'claude-3-5-sonnet-latest'
      : provider === 'gemini'
      ? 'gemini-2.0-flash'
      : provider === 'openrouter'
      ? 'openai/gpt-4o-mini'
      : 'llama3.2'
  );
  const hasKey = provider === 'custom' || Boolean(aiConfig?.keys?.[provider]?.trim());
  const hasNoteContext = Boolean(activeNoteTitle && activeNoteText && activeNoteText.trim().length > 0);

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
    setErrorMsg('');
    setBusy(true);

    try {
      const payload = nextHistory.slice(-16).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await onSendChat(payload, attachNote && hasNoteContext);
      if (!res.ok || !res.reply) {
        setErrorMsg(res.error || 'Assistant request failed.');
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            content: res.reply || '',
            model: res.model || modelName,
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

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
          <button
            type="button"
            className="potion-ai-setup-btn"
            onClick={onOpenAiSettings}
          >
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
              {hasNoteContext
                ? `CONTEXT LINKED · ${activeNoteTitle?.toUpperCase()}`
                : 'READY · MULTI-MODEL WORKSPACE ASSISTANT'}
            </div>
            <div className="potion-ai-chips">
              {QUICK_PROMPTS.map((q) => (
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
              <div className="potion-ai-msg-body">{msg.content}</div>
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
                </div>
              )}
            </div>
          ))
        )}

        {busy && (
          <div className="potion-ai-msg is-assistant is-thinking">
            <div className="potion-ai-msg-meta">
              <span className="potion-nothing-led is-blinking" />
              <span>THINKING...</span>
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
        {hasNoteContext && (
          <label className="potion-ai-context-toggle">
            <input
              type="checkbox"
              checked={attachNote}
              onChange={(e) => setAttachNote(e.target.checked)}
            />
            <span className="potion-ai-context-label">
              INCLUDE NOTE: <strong>{activeNoteTitle}</strong>
            </span>
          </label>
        )}
        <div className="potion-ai-input-row">
          <textarea
            ref={inputRef}
            className="potion-ai-textarea"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything… (Enter to send, Shift+Enter for newline)"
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
