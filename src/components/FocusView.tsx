import React from 'react';
import {
  formatClock,
  PRESET_MINUTES,
  type FocusMode,
  type FocusPreset,
  type FocusTimerState,
} from '../hooks/useFocusTimer';

interface FocusViewProps {
  timer: FocusTimerState;
}

const PRESETS: { id: FocusPreset; label: string }[] = [
  { id: 'short', label: 'Short' },
  { id: 'normal', label: 'Normal' },
  { id: 'long', label: 'Long' },
  { id: 'custom', label: 'Custom' },
];

export const FocusView: React.FC<FocusViewProps> = ({ timer }) => {
  const {
    mode,
    preset,
    status,
    customFocusMins,
    customBreakMins,
    totalSeconds,
    remainingSeconds,
    setMode,
    setPreset,
    setCustomMinutes,
    startOrResume,
    pause,
    reset,
    skip,
  } = timer;

  const isRunning = status === 'running';
  const isPaused = status === 'paused';
  const currentCustom = mode === 'focus' ? customFocusMins : customBreakMins;

  return (
    <main className="potion-workspace potion-focus-workspace">
      <div className="potion-focus-stage">
        {/* Top Mode Tabs: FOCUS / BREAK */}
        <div className="potion-nothing-tabs" role="tablist" aria-label="Timer mode">
          {(['focus', 'break'] as FocusMode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              className={`potion-nothing-tab${mode === m ? ' is-active' : ''}`}
              onClick={() => setMode(m)}
            >
              <span className={`potion-nothing-led${mode === m ? ' is-lit' : ''}`} />
              <span>{m === 'focus' ? 'FOCUS' : 'BREAK'}</span>
            </button>
          ))}
        </div>

        {/* Sub-Tabs for Active Mode: Short / Normal / Long / Custom */}
        <div className="potion-nothing-subtabs" role="tablist" aria-label="Duration preset">
          {PRESETS.map((p) => {
            const mins =
              p.id === 'custom' ? currentCustom : PRESET_MINUTES[mode][p.id];
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={preset === p.id}
                className={`potion-nothing-subtab${preset === p.id ? ' is-active' : ''}`}
                onClick={() => setPreset(p.id)}
              >
                <span>{p.label}</span>
                <span className="potion-nothing-submins">{mins}m</span>
              </button>
            );
          })}
        </div>

        {preset === 'custom' && (
          <div className="potion-nothing-custom-row">
            <span>MINUTES</span>
            <input
              type="number"
              min={1}
              max={180}
              className="potion-nothing-custom-input"
              value={currentCustom}
              onChange={(e) => setCustomMinutes(Number(e.target.value))}
            />
          </div>
        )}

        {/* Pure Minimalist Pixel Time + Red Blinking Indicator */}
        <div className="potion-nothing-clock-row">
          <span
            className={`potion-nothing-led is-lg${
              isRunning ? ' is-blinking' : ' is-lit'
            }`}
            aria-hidden="true"
          />
          <div className="potion-nothing-time">{formatClock(remainingSeconds)}</div>
        </div>

        {/* Controls */}
        <div className="potion-nothing-controls">
          <button
            type="button"
            className="potion-nothing-btn-sec"
            onClick={reset}
            disabled={status === 'idle' && remainingSeconds === totalSeconds}
          >
            RESET
          </button>

          {isRunning ? (
            <button
              type="button"
              className="potion-nothing-btn-main is-pause"
              onClick={pause}
            >
              PAUSE
            </button>
          ) : (
            <button
              type="button"
              className="potion-nothing-btn-main"
              onClick={startOrResume}
            >
              {isPaused ? 'RESUME' : 'PLAY'}
            </button>
          )}

          <button type="button" className="potion-nothing-btn-sec" onClick={skip}>
            SKIP
          </button>
        </div>
      </div>
    </main>
  );
};
