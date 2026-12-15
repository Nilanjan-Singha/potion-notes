import { useEffect, useRef, useState } from 'react';

export type DictationState = 'idle' | 'listening' | 'transcribing';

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

interface UseVoiceDictationOptions {
  provider: 'browser' | 'elevenlabs';
  elevenLabsKey?: string;
  language?: string;
  hasActiveNote: boolean;
  onDictatedText: (text: string) => void;
}

export function useVoiceDictation({
  provider,
  elevenLabsKey,
  language = 'en-US',
  hasActiveNote,
  onDictatedText,
}: UseVoiceDictationOptions) {
  const [state, setState] = useState<DictationState>('idle');
  const [interimText, setInterimText] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastClip, setLastClip] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const transcriptAccRef = useRef('');
  const latestFullRef = useRef('');
  const deliveredRef = useRef(false);

  const cleanup = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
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
      cleanup();
    };
  }, []);

  const deliverTranscript = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (hasActiveNote) {
      onDictatedText(clean);
    } else {
      setLastClip(clean);
    }
  };

  const startElevenLabs = async () => {
    if (!elevenLabsKey?.trim()) {
      setErrorMsg('Add your ElevenLabs API key in Settings → API Integrations.');
      return;
    }
    setErrorMsg('');
    setLastClip('');
    setInterimText('');
    setElapsedSec(0);
    chunksRef.current = [];

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
    } catch {
      setErrorMsg('Microphone permission denied.');
      return;
    }

    setState('listening');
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
      cleanup();
      if (blob.size < 200) {
        setState('idle');
        return;
      }
      setState('transcribing');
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
        setState('idle');
      }
    };

    recorder.start(250);
  };

  const startBrowser = async () => {
    const isElectron =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { potion?: { isElectron?: boolean } }).potion?.isElectron);

    if (isElectron && elevenLabsKey?.trim()) {
      void startElevenLabs();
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
    setState('listening');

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
      cleanup();
      setState('idle');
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
      cleanup();
      setState('idle');
      setErrorMsg('Could not start microphone.');
    }
  };

  const toggle = () => {
    if (state === 'transcribing') return;
    if (state === 'listening') {
      if (provider === 'browser') {
        recognitionRef.current?.stop();
      } else if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }
    if (provider === 'elevenlabs') {
      void startElevenLabs();
    } else {
      void startBrowser();
    }
  };

  const clockStr = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(
    elapsedSec % 60
  ).padStart(2, '0')}`;

  return {
    state,
    interimText,
    clockStr,
    errorMsg,
    lastClip,
    toggle,
    clearError: () => setErrorMsg(''),
    clearClip: () => setLastClip(''),
  };
}
