import { useCallback, useEffect, useState } from 'react';

export type FocusMode = 'focus' | 'break';
export type FocusPreset = 'short' | 'normal' | 'long' | 'custom';
export type FocusStatus = 'idle' | 'running' | 'paused';

export const PRESET_MINUTES: Record<FocusMode, Record<Exclude<FocusPreset, 'custom'>, number>> = {
  focus: { short: 15, normal: 25, long: 50 },
  break: { short: 5, normal: 10, long: 15 },
};

export interface FocusTimerState {
  mode: FocusMode;
  preset: FocusPreset;
  status: FocusStatus;
  customFocusMins: number;
  customBreakMins: number;
  totalSeconds: number;
  remainingSeconds: number;
  sessionsCompleted: number;
  setMode: (mode: FocusMode) => void;
  setPreset: (preset: FocusPreset) => void;
  setCustomMinutes: (mins: number) => void;
  startOrResume: () => void;
  pause: () => void;
  reset: () => void;
  skip: () => void;
}

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.58);
  } catch {
    // ignore audio restrictions
  }
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function useFocusTimer(): FocusTimerState {
  const [mode, setModeState] = useState<FocusMode>('focus');
  const [preset, setPresetState] = useState<FocusPreset>('normal');
  const [status, setStatus] = useState<FocusStatus>('idle');
  const [customFocusMins, setCustomFocusMins] = useState(35);
  const [customBreakMins, setCustomBreakMins] = useState(8);
  const [sessionsCompleted, setSessionsCompleted] = useState(0);

  const getDurationSeconds = useCallback(
    (m: FocusMode, p: FocusPreset, cFocus = customFocusMins, cBreak = customBreakMins) => {
      if (p === 'custom') {
        const val = m === 'focus' ? cFocus : cBreak;
        return Math.max(1, Math.min(180, val)) * 60;
      }
      return PRESET_MINUTES[m][p] * 60;
    },
    [customFocusMins, customBreakMins]
  );

  const [totalSeconds, setTotalSeconds] = useState(() => getDurationSeconds('focus', 'normal'));
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    getDurationSeconds('focus', 'normal')
  );

  // Tick interval when running
  useEffect(() => {
    if (status !== 'running') return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          playSoftChime();
          setStatus('idle');
          if (mode === 'focus') {
            setSessionsCompleted((s) => s + 1);
            const nextSec = getDurationSeconds('break', preset);
            setModeState('break');
            setTotalSeconds(nextSec);
            return nextSec;
          } else {
            const nextSec = getDurationSeconds('focus', preset);
            setModeState('focus');
            setTotalSeconds(nextSec);
            return nextSec;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, mode, preset, getDurationSeconds]);

  const setMode = useCallback(
    (nextMode: FocusMode) => {
      setModeState(nextMode);
      setStatus('idle');
      const sec = getDurationSeconds(nextMode, preset);
      setTotalSeconds(sec);
      setRemainingSeconds(sec);
    },
    [preset, getDurationSeconds]
  );

  const setPreset = useCallback(
    (nextPreset: FocusPreset) => {
      setPresetState(nextPreset);
      setStatus('idle');
      const sec = getDurationSeconds(mode, nextPreset);
      setTotalSeconds(sec);
      setRemainingSeconds(sec);
    },
    [mode, getDurationSeconds]
  );

  const setCustomMinutes = useCallback(
    (mins: number) => {
      const clamped = Math.max(1, Math.min(180, Math.round(mins) || 1));
      if (mode === 'focus') setCustomFocusMins(clamped);
      else setCustomBreakMins(clamped);
      setPresetState('custom');
      setStatus('idle');
      const sec = clamped * 60;
      setTotalSeconds(sec);
      setRemainingSeconds(sec);
    },
    [mode]
  );

  const startOrResume = useCallback(() => {
    setStatus('running');
  }, []);

  const pause = useCallback(() => {
    setStatus('paused');
  }, []);

  const reset = useCallback(() => {
    setStatus('idle');
    setRemainingSeconds(totalSeconds);
  }, [totalSeconds]);

  const skip = useCallback(() => {
    const nextMode: FocusMode = mode === 'focus' ? 'break' : 'focus';
    setMode(nextMode);
  }, [mode, setMode]);

  return {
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
  };
}
