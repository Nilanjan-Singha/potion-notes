import React from 'react';
import type { DictationState } from '../hooks/useVoiceDictation';
import type { AiAssistantIcon } from '../types';
import { CloseIcon } from './Icons';

interface VoiceOrbProps {
  aiOpen: boolean;
  aiIcon?: AiAssistantIcon;
  onToggleAi: () => void;
  dictationState: DictationState;
  dictationProvider: 'browser' | 'elevenlabs';
  dictationClock: string;
  dictationInterim: string;
  dictationError: string;
  dictationClip: string;
  onClearDictationError: () => void;
  onClearDictationClip: () => void;
  onStopDictation: () => void;
  onCreateVoiceNote: (text: string) => void;
  onOpenVoiceSettings: () => void;
}

export const VoiceOrb: React.FC<VoiceOrbProps> = ({
  aiOpen,
  aiIcon = 'sapphire',
  onToggleAi,
  dictationState,
  dictationProvider,
  dictationClock,
  dictationInterim,
  dictationError,
  dictationClip,
  onClearDictationError,
  onClearDictationClip,
  onStopDictation,
  onCreateVoiceNote,
  onOpenVoiceSettings,
}) => {
  return (
    <div className={`potion-voice-wrap${aiOpen ? ' is-ai-open' : ''}`}>
      {/* Dictation Error Toast */}
      {dictationError && (
        <div className="potion-voice-toast is-error">
          <span>{dictationError}</span>
          {dictationError.toLowerCase().includes('settings') && (
            <button
              type="button"
              className="potion-voice-toast-btn"
              onClick={() => {
                onClearDictationError();
                onOpenVoiceSettings();
              }}
            >
              Settings
            </button>
          )}
          <button
            type="button"
            className="potion-icon-btn"
            style={{ width: 20, height: 20 }}
            onClick={onClearDictationError}
          >
            <CloseIcon size={10} />
          </button>
        </div>
      )}

      {/* Dictated Result Toast when no Note is open */}
      {dictationClip && dictationState === 'idle' && (
        <div className="potion-voice-toast">
          <div className="potion-voice-toast-text">{dictationClip}</div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="potion-voice-toast-btn"
              onClick={() => {
                void navigator.clipboard?.writeText(dictationClip);
                onClearDictationClip();
              }}
            >
              Copy
            </button>
            <button
              type="button"
              className="potion-voice-toast-btn is-primary"
              onClick={() => {
                onCreateVoiceNote(dictationClip);
                onClearDictationClip();
              }}
            >
              New Note
            </button>
            <button
              type="button"
              className="potion-icon-btn"
              style={{ width: 20, height: 20 }}
              onClick={onClearDictationClip}
            >
              <CloseIcon size={10} />
            </button>
          </div>
        </div>
      )}

      {/* Live Nothing Pixel Dictation Status Pill (when mic recording from TopBar) */}
      {dictationState !== 'idle' && (
        <button
          type="button"
          className="potion-voice-pill"
          title="Click to stop dictation"
          onClick={onStopDictation}
        >
          <span
            className={`potion-nothing-led${
              dictationState === 'listening' ? ' is-blinking' : ' is-lit'
            }`}
          />
          <span className="potion-voice-pill-code">
            {dictationState === 'transcribing'
              ? 'TRANSCRIBING...'
              : `REC ${dictationClock} · ${dictationProvider === 'elevenlabs' ? '11LABS' : 'LIVE'}`}
          </span>
          {dictationInterim && <span className="potion-voice-pill-live">{dictationInterim}</span>}
        </button>
      )}

      {/* AI Assistant Trigger — Sapphire Potion (default) or selectable potion / gradient orb */}
      <button
        type="button"
        className={`potion-ai-orb${aiIcon !== 'orb' ? ' is-potion' : ''}${aiOpen ? ' is-open' : ''}`}
        title={aiOpen ? 'Close Potion AI Assistant' : 'Open Potion AI Assistant'}
        aria-label="Potion AI Assistant"
        onClick={onToggleAi}
      >
        {aiIcon === 'orb' ? (
          <>
            <span className="potion-ai-orb-mesh" aria-hidden="true" />
            <span className="potion-ai-orb-gloss" aria-hidden="true" />
          </>
        ) : (
          <img
            src={`./potions/${aiIcon}.png`}
            alt=""
            className="potion-ai-orb-img"
            draggable={false}
          />
        )}
      </button>
    </div>
  );
};
