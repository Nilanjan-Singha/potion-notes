import React, { useEffect, useRef, useState } from 'react';
import { CloseIcon } from './Icons';

interface VoiceOrbProps {
  provider: 'browser' | 'elevenlabs';
  elevenLabsKey?: string;
  language?: string;
  hasActiveNote: boolean;
  onDictatedText: (text: string) => void;
  onCreateVoiceNote: (text: string) => void;
  onOpenVoiceSettings: () => void;
}

type OrbState = 'idle' | 'listening' | 'transcribing';

// 5x5 Nothing dot-matrix coordinates (distance from center for audio-reactive ripple)
const MATRIX_DOTS = Array.from({ length: 25 }, (_, i) => {
  const row = Math.floor(i / 5);
  const col = i % 5;
  const dist = Math.hypot(row - 2, col - 2);
  // Subtle mic/orb glyph shape in idle state
  const isIdleCore =
    (col === 2 && row >= 1 && row <= 3) ||
    (row === 2 && (col === 1 || col === 3)) ||
    (row === 1 && (col === 1 || col === 3));
  return { i, row, col, dist, isIdleCore };
});

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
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
  onDictatedText,
  onCreateVoiceNote,
  onOpenVoiceSettings,
}) => {
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [interimText, setInterimText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastClip, setLastClip] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const transcriptAccRef = useRef('');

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
    setAudioLevel(0);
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
          setAudioLevel(Math.min(1, avg * 2.2));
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
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setErrorMsg('Browser speech recognition unavailable. Switch to ElevenLabs in Settings.');
      return;
    }

    setErrorMsg('');
    setLastClip('');
    setInterimText('');
    transcriptAccRef.current = '';
    setElapsedSec(0);
    setOrbState('listening');

    void startAudioMeter();
    timerRef.current = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);

    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = language;

    rec.onresult = (event) => {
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
      setInterimText(`${transcriptAccRef.current} ${interim}`.trim());
    };

    rec.onerror = (ev) => {
      if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setErrorMsg(`Mic error: ${ev.error}`);
      }
    };

    rec.onend = () => {
      cleanupAudioMeter();
      setOrbState('idle');
      const finalStr = transcriptAccRef.current.trim();
      setInterimText('');
      if (finalStr) deliverTranscript(finalStr);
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

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    const recorder = new MediaRecorder(stream, { mimeType });
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      cleanupAudioMeter();
      if (blob.size < 200) {
        setOrbState('idle');
        return;
      }
      setOrbState('transcribing');
      try {
        const fd = new FormData();
        fd.append('model_id', 'scribe_v1');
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

      {/* Nothing OS Pixel Dot-Matrix Voice Orb */}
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
        onClick={handleOrbClick}
      >
        <span className="potion-voice-ring" />
        <span className="potion-voice-matrix" aria-hidden="true">
          {MATRIX_DOTS.map((d) => {
            const activeThreshold = 2.9 - audioLevel * 2.6;
            const lit =
              orbState === 'listening'
                ? d.dist <= activeThreshold || (d.row === 2 && d.col === 2)
                : orbState === 'transcribing'
                ? (d.row + d.col) % 2 === 0
                : d.isIdleCore;
            return (
              <span
                key={d.i}
                className={`potion-voice-dot${lit ? ' is-lit' : ''}${
                  orbState === 'listening' && d.dist < 1.5 ? ' is-hot' : ''
                }`}
              />
            );
          })}
        </span>
      </button>
    </div>
  );
};
