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
    sessionsCompleted,
    setMode,
    setPreset,
    setCustomMinutes,
    startOrResume,
    pause,
    reset,
    skip,
  } = timer;

  const progress = totalSeconds > 0 ? (totalSeconds - remainingSeconds) / totalSeconds : 0;
  const radius = 128;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  // Orbiting LED dot angle around the circle
  const angleRad = progress * 2 * Math.PI - Math.PI / 2;
  const dotX = 156 + radius * Math.cos(angleRad);
  const dotY = 156 + radius * Math.sin(angleRad);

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

        {/* Inline Custom Minutes Input when Custom is selected */}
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

        {/* Centered Nothing Phone Dot-Matrix Circular Dial */}
        <div className={`potion-nothing-dial${isRunning ? ' is-running' : ''}`}>
          <svg
            className="potion-nothing-svg"
            viewBox="0 0 312 312"
            width="312"
            height="312"
            aria-hidden="true"
          >
            {/* 60 subtle dot-matrix ticks around outer perimeter */}
            {Array.from({ length: 60 }, (_, i) => {
              const a = (i / 60) * 2 * Math.PI - Math.PI / 2;
              const rTick = 144;
              const cx = 156 + rTick * Math.cos(a);
              const cy = 156 + rTick * Math.sin(a);
              const isMajor = i % 5 === 0;
              const isPassed = i / 60 <= progress;
              return (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={isMajor ? 2 : 1.15}
                  className={`potion-nothing-tick${isPassed && progress > 0 ? ' is-passed' : ''}`}
                />
              );
            })}

            {/* Track circle */}
            <circle
              cx="156"
              cy="156"
              r={radius}
              className="potion-nothing-track"
            />

            {/* Animated progress arc */}
            <circle
              cx="156"
              cy="156"
              r={radius}
              className={`potion-nothing-arc${mode === 'break' ? ' is-break' : ''}`}
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 156 156)"
            />

            {/* Orbiting glowing dot indicator */}
            {(isRunning || progress > 0) && (
              <circle
                cx={dotX}
                cy={dotY}
                r={isRunning ? 5.2 : 4}
                className={`potion-nothing-orb${mode === 'break' ? ' is-break' : ''}`}
              />
            )}
          </svg>

          {/* Center Pixel Time Readout */}
          <div className="potion-nothing-center">
            <div className="potion-nothing-status">
              <span
                className={`potion-nothing-led${isRunning ? ' is-blinking' : isPaused ? ' is-lit' : ''}`}
              />
              <span>
                {isRunning
                  ? mode === 'focus'
                    ? 'FOCUSING'
                    : 'ON BREAK'
                  : isPaused
                  ? 'PAUSED'
                  : 'READY'}
              </span>
            </div>

            <div className="potion-nothing-time">{formatClock(remainingSeconds)}</div>

            <div className="potion-nothing-sessions">
              {Array.from({ length: 4 }, (_, i) => (
                <span
                  key={i}
                  className={`potion-session-pip${i < sessionsCompleted % 4 || (sessionsCompleted > 0 && sessionsCompleted % 4 === 0) ? ' is-done' : ''}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Tactile Controls: Play / Pause / Resume, Reset, Skip */}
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
