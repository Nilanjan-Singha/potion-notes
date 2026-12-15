import React, { useEffect, useRef, useState } from 'react';
import { CloseIcon } from './Icons';

interface VoiceOrbProps {
  provider: 'browser' | 'elevenlabs';
  elevenLabsKey?: string;
  language?: string;
  hasActiveNote: boolean;
  aiOpen: boolean;
  onToggleAi: () => void;
  onDictatedText: (text: string) => void;
  onCreateVoiceNote: (text: string) => void;
  onOpenVoiceSettings: () => void;
}

type OrbState = 'idle' | 'listening' | 'transcribing';
type ActiveOrbMode = 'ai' | 'voice';

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onsoundstart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const VoiceOrb: React.FC<VoiceOrbProps> = ({
  provider,
  elevenLabsKey,
  language = 'en-US',
  hasActiveNote,
  aiOpen,
  onToggleAi,
  onDictatedText,
  onCreateVoiceNote,
  onOpenVoiceSettings,
}) => {
  const [activeOrb, setActiveOrb] = useState<ActiveOrbMode>('ai');
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [interimText, setInterimText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastClip, setLastClip] = useState('');

  const dragStartXRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
  const orbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioLevelRef = useRef(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const transcriptAccRef = useRef('');
  const latestFullRef = useRef('');
  const deliveredRef = useRef(false);

  // Render the Nothing OS halftone concentric dot-matrix orb on HiDPI canvas
  useEffect(() => {
    const canvas = orbCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 44;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let animId = 0;
    let phase = 0;

    const draw = () => {
      const level = audioLevelRef.current;
      phase += orbState === 'listening' ? 0.09 + level * 0.14 : orbState === 'transcribing' ? 0.11 : 0.025;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const maxR = size / 2 - 1.2;

      // Pure matte black circular background
      ctx.beginPath();
      ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
      ctx.fillStyle = '#050507';
      ctx.fill();

      // Halftone square-grid dots modulated by concentric Gaussian ring wave
      const step = 2.6;
      const baseRingR =
        orbState === 'listening'
          ? 0.42 + level * 0.2 + Math.sin(phase) * 0.05
          : orbState === 'transcribing'
          ? 0.25 + ((phase * 0.18) % 0.65)
          : 0.44 + Math.sin(phase) * 0.035;
      const ringWidth = orbState === 'listening' ? 0.14 + level * 0.06 : 0.13;

      for (let y = step / 2; y < size; y += step) {
        for (let x = step / 2; x < size; x += step) {
          const dist = Math.hypot(x - cx, y - cy);
          const norm = dist / maxR;
          if (norm > 0.96) continue;

          // Gaussian ring intensity (exact halftone wave falloff)
          const delta = norm - baseRingR;
          const ringGlow = Math.exp(-(delta * delta) / (2 * ringWidth * ringWidth));
          // Secondary subtle outer ripple
          const outerFalloff = Math.max(0, 1 - norm) * 0.28;
          const intensity = Math.min(1, ringGlow * 1.08 + outerFalloff * 0.55);

          if (intensity < 0.06) continue;
          const dotR = intensity * (step * 0.56);

          ctx.beginPath();
          ctx.arc(x, y, dotR, 0, Math.PI * 2);
          ctx.fillStyle =
            orbState === 'listening' && ringGlow > 0.72
              ? `rgba(255, ${Math.round(255 - level * 140)}, ${Math.round(255 - level * 140)}, ${0.4 + intensity * 0.6})`
              : `rgba(255, 255, 255, ${0.22 + intensity * 0.78})`;
          ctx.fill();
        }
      }

      // Centered core orb dot (soft neutral grey when idle, Nothing Red when recording)
      const coreR = orbState === 'listening' ? 3.4 + level * 1.7 : 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle =
        orbState === 'listening'
          ? '#ff2d2d'
          : orbState === 'transcribing'
          ? '#d9a441'
          : 'rgba(158, 162, 172, 0.82)';
      ctx.fill();

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animId);
  }, [orbState]);

  const cleanupAudioMeter = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    audioLevelRef.current = 0;
  };

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      cleanupAudioMeter();
    };
  }, []);

  const startAudioMeter = async (): Promise<MediaStream | null> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) sum += data[i];
          const avg = sum / data.length / 255;
          audioLevelRef.current = Math.min(1, avg * 2.4);
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }
      return stream;
    } catch {
      return null;
    }
  };

  const deliverTranscript = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (hasActiveNote) {
      onDictatedText(clean);
    } else {
      setLastClip(clean);
    }
  };

  const startBrowserDictation = async () => {
    const isElectron =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { potion?: { isElectron?: boolean } }).potion?.isElectron);

    // Electron's open-source Chromium lacks Google's Speech API key — route straight to ElevenLabs if configured
    if (isElectron && elevenLabsKey?.trim()) {
      void startElevenLabsDictation();
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setErrorMsg(
        isElectron
          ? 'Add an ElevenLabs key in Settings, or press Win+H for Windows Voice Typing.'
          : 'Browser speech recognition unavailable. Switch to ElevenLabs in Settings.'
      );
      return;
    }

    setErrorMsg('');
    setLastClip('');
    setInterimText('');
    transcriptAccRef.current = '';
    latestFullRef.current = '';
    deliveredRef.current = false;
    setElapsedSec(0);
    setOrbState('listening');
    audioLevelRef.current = 0.28;

    // Note: Do NOT call getUserMedia simultaneously with SpeechRecognition on Windows
    // (causes mic lock / audio-capture abort). Pulse orb organically on speech events instead.
    timerRef.current = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
      audioLevelRef.current = Math.max(0.18, audioLevelRef.current * 0.72);
    }, 1000);

    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = language;

    rec.onsoundstart = () => {
      audioLevelRef.current = 0.55;
    };
    rec.onspeechstart = () => {
      audioLevelRef.current = 0.85;
    };
    rec.onspeechend = () => {
      audioLevelRef.current = 0.25;
    };

    rec.onresult = (event) => {
      audioLevelRef.current = 0.92;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const text = res[0]?.transcript || '';
        if (res.isFinal) {
          transcriptAccRef.current = `${transcriptAccRef.current} ${text}`.trim();
        } else {
          interim += text;
        }
      }
      const combined = `${transcriptAccRef.current} ${interim}`.trim();
      latestFullRef.current = combined;
      setInterimText(combined);
    };

    rec.onerror = (ev) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;
      if (ev.error === 'network') {
        setErrorMsg(
          isElectron
            ? 'Desktop speech needs ElevenLabs API key in Settings (or press Win+H for Windows Voice Typing).'
            : 'Browser speech service blocked/offline. Use ElevenLabs in Settings or press Win+H.'
        );
      } else if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setErrorMsg('Microphone permission denied. Allow mic access in browser/OS settings.');
      } else {
        setErrorMsg(`Mic error: ${ev.error}`);
      }
    };

    rec.onend = () => {
      cleanupAudioMeter();
      setOrbState('idle');
      const finalStr = (transcriptAccRef.current || latestFullRef.current).trim();
      setInterimText('');
      if (finalStr && !deliveredRef.current) {
        deliveredRef.current = true;
        deliverTranscript(finalStr);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      cleanupAudioMeter();
      setOrbState('idle');
      setErrorMsg('Could not start microphone.');
    }
  };

  const startElevenLabsDictation = async () => {
    if (!elevenLabsKey?.trim()) {
      setErrorMsg('Add your ElevenLabs API key in Settings → API Integrations.');
      return;
    }
    setErrorMsg('');
    setLastClip('');
    setInterimText('');
    setElapsedSec(0);
    chunksRef.current = [];

    const stream = await startAudioMeter();
    if (!stream) {
      setErrorMsg('Microphone permission denied.');
      return;
    }

    setOrbState('listening');
    timerRef.current = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);

    const mimeType =
      typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
      cleanupAudioMeter();
      if (blob.size < 200) {
        setOrbState('idle');
        return;
      }
      setOrbState('transcribing');
      try {
        const fd = new FormData();
        fd.append('model_id', 'scribe_v1');
        const langCode = (language || 'en-US').split('-')[0];
        if (langCode) fd.append('language_code', langCode);
        fd.append('file', blob, 'dictation.webm');
        const resp = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
          method: 'POST',
          headers: { 'xi-api-key': elevenLabsKey.trim() },
          body: fd,
        });
        if (!resp.ok) {
          const detail = await resp.text();
          throw new Error(`ElevenLabs ${resp.status}: ${detail.slice(0, 90)}`);
        }
        const json = (await resp.json()) as { text?: string };
        const text = (json.text || '').trim();
        if (text) deliverTranscript(text);
        else setErrorMsg('No speech detected.');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'ElevenLabs transcription failed');
      } finally {
        setOrbState('idle');
      }
    };

    recorder.start(250);
  };

  const handleOrbClick = () => {
    if (orbState === 'transcribing') return;
    if (orbState === 'listening') {
      if (provider === 'browser') {
        recognitionRef.current?.stop();
      } else if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }
    if (provider === 'elevenlabs') {
      void startElevenLabsDictation();
    } else {
      void startBrowserDictation();
    }
  };

  const clockStr = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(
    elapsedSec % 60
  ).padStart(2, '0')}`;

  return (
    <div className="potion-voice-wrap">
      {/* Error Toast */}
      {errorMsg && (
        <div className="potion-voice-toast is-error">
          <span>{errorMsg}</span>
          {errorMsg.toLowerCase().includes('settings') && (
            <button
              type="button"
              className="potion-voice-toast-btn"
              onClick={() => {
                setErrorMsg('');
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
            onClick={() => setErrorMsg('')}
          >
            <CloseIcon size={10} />
          </button>
        </div>
      )}

      {/* Dictated Result Toast when no Note is open */}
      {lastClip && orbState === 'idle' && (
        <div className="potion-voice-toast">
          <div className="potion-voice-toast-text">{lastClip}</div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="potion-voice-toast-btn"
              onClick={() => {
                void navigator.clipboard?.writeText(lastClip);
                setLastClip('');
              }}
            >
              Copy
            </button>
            <button
              type="button"
              className="potion-voice-toast-btn is-primary"
              onClick={() => {
                onCreateVoiceNote(lastClip);
                setLastClip('');
              }}
            >
              New Note
            </button>
            <button
              type="button"
              className="potion-icon-btn"
              style={{ width: 20, height: 20 }}
              onClick={() => setLastClip('')}
            >
              <CloseIcon size={10} />
            </button>
          </div>
        </div>
      )}

      {/* Live Nothing Pixel Status Pill */}
      {orbState !== 'idle' && (
        <div className="potion-voice-pill">
          <span
            className={`potion-nothing-led${
              orbState === 'listening' ? ' is-blinking' : ' is-lit'
            }`}
          />
          <span className="potion-voice-pill-code">
            {orbState === 'transcribing'
              ? 'TRANSCRIBING...'
              : `REC ${clockStr} · ${provider === 'elevenlabs' ? '11LABS' : 'LIVE'}`}
          </span>
          {interimText && <span className="potion-voice-pill-live">{interimText}</span>}
        </div>
      )}

      {/* Compact Dual-Orb Slider (Default: AI Assistant Gradient Orb ↔ Voice Dictation Orb) */}
      <div
        className={`potion-orb-dock${aiOpen ? ' is-ai-open' : ''}`}
        onWheel={(e) => {
          if (orbState !== 'idle') return;
          if (Math.abs(e.deltaX) > 4 || Math.abs(e.deltaY) > 4) {
            const next: ActiveOrbMode = (e.deltaX || e.deltaY) > 0 ? 'voice' : 'ai';
            setActiveOrb(next);
          }
        }}
      >
        <div
          className="potion-orb-viewport"
          onPointerDown={(e) => {
            dragStartXRef.current = e.clientX;
            didSwipeRef.current = false;
          }}
          onPointerMove={(e) => {
            if (dragStartXRef.current === null || orbState !== 'idle') return;
            const dx = e.clientX - dragStartXRef.current;
            if (Math.abs(dx) > 16) {
              didSwipeRef.current = true;
              setActiveOrb(dx < 0 ? 'voice' : 'ai');
              dragStartXRef.current = null;
            }
          }}
          onPointerUp={() => {
            dragStartXRef.current = null;
          }}
          onPointerCancel={() => {
            dragStartXRef.current = null;
          }}
        >
          <div className={`potion-orb-track is-${orbState !== 'idle' ? 'voice' : activeOrb}`}>
            {/* Slide 1 (Default): Iridescent Gradient AI Assistant Orb */}
            <button
              type="button"
              className={`potion-ai-orb${aiOpen ? ' is-open' : ''}`}
              title="Potion AI Assistant (slide or click switcher for Voice)"
              aria-label="Potion AI Assistant Orb"
              onClick={() => {
                if (didSwipeRef.current) {
                  didSwipeRef.current = false;
                  return;
                }
                onToggleAi();
              }}
            >
              <span className="potion-ai-orb-mesh" aria-hidden="true" />
              <span className="potion-ai-orb-gloss" aria-hidden="true" />
            </button>

            {/* Slide 2: Nothing OS Halftone Voice Dictation Orb */}
            <button
              type="button"
              className={`potion-voice-orb is-${orbState}`}
              title={
                orbState === 'listening'
                  ? 'Click to stop & insert dictation'
                  : orbState === 'transcribing'
                  ? 'Transcribing audio…'
                  : `Voice Dictation (${provider === 'elevenlabs' ? 'ElevenLabs Scribe' : 'Browser / OS'})`
              }
              aria-label="Voice Dictation Orb"
              onClick={() => {
                if (didSwipeRef.current) {
                  didSwipeRef.current = false;
                  return;
                }
                handleOrbClick();
              }}
            >
              <canvas ref={orbCanvasRef} className="potion-voice-canvas" />
            </button>
          </div>
        </div>

        {/* Compact Slide Switcher Pill */}
        <div
          className="potion-orb-switch"
          role="tablist"
          aria-label="Switch between AI Assistant and Voice Dictation"
        >
          <button
            type="button"
            role="tab"
            aria-selected={(orbState !== 'idle' ? 'voice' : activeOrb) === 'ai'}
            className={`potion-orb-dot${(orbState !== 'idle' ? 'voice' : activeOrb) === 'ai' ? ' is-active' : ''}`}
            title="AI Assistant"
            disabled={orbState !== 'idle'}
            onClick={() => setActiveOrb('ai')}
          />
          <button
            type="button"
            role="tab"
            aria-selected={(orbState !== 'idle' ? 'voice' : activeOrb) === 'voice'}
            className={`potion-orb-dot${(orbState !== 'idle' ? 'voice' : activeOrb) === 'voice' ? ' is-active' : ''}`}
            title="Voice Dictation"
            onClick={() => setActiveOrb('voice')}
          />
        </div>
      </div>
    </div>
  );
};
