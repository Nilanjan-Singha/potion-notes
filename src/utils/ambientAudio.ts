export type AmbientChannel = 'rain' | 'fireplace' | 'wind' | 'waves' | 'river' | 'noise';

export type AmbientMix = Record<AmbientChannel, number>; // 0..1

export interface AmbientScene {
  id: string;
  name: string;
  subtitle: string;
  youtubeId: string;
  gradient: string;
  accentTint: string;
  mix: AmbientMix;
}

export interface YouTubeSource {
  type: 'video' | 'playlist';
  id: string;
  label: string;
  author?: string;
  thumbnailUrl?: string;
}

export async function fetchYouTubeMeta(source: YouTubeSource): Promise<Partial<YouTubeSource>> {
  const targetUrl =
    source.type === 'playlist'
      ? `https://www.youtube.com/playlist?list=${encodeURIComponent(source.id)}`
      : `https://www.youtube.com/watch?v=${encodeURIComponent(source.id)}`;
  const fallbackThumb =
    source.type === 'video'
      ? `https://i.ytimg.com/vi/${encodeURIComponent(source.id)}/hqdefault.jpg`
      : undefined;

  try {
    const resp = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(targetUrl)}&format=json`
    );
    if (!resp.ok) return { thumbnailUrl: fallbackThumb };
    const data = (await resp.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    return {
      label: data.title || source.label,
      author: data.author_name || undefined,
      thumbnailUrl: data.thumbnail_url || fallbackThumb,
    };
  } catch {
    return { thumbnailUrl: fallbackThumb };
  }
}

export function parseYouTubeInput(raw: string): YouTubeSource | null {
  const s = raw.trim();
  if (!s) return null;
  try {
    const url = new URL(s.startsWith('http') ? s : `https://${s}`);
    const listId = url.searchParams.get('list');
    const vId = url.searchParams.get('v');
    if (listId && !vId) {
      return { type: 'playlist', id: listId, label: 'YouTube Playlist' };
    }
    if (vId) {
      return { type: 'video', id: vId, label: 'YouTube Stream' };
    }
    if (url.hostname.includes('youtu.be')) {
      const seg = url.pathname.split('/').filter(Boolean)[0];
      if (seg) return { type: 'video', id: seg, label: 'YouTube Stream' };
    }
    const parts = url.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'shorts') && parts[1]) {
      return { type: 'video', id: parts[1], label: 'YouTube Stream' };
    }
    if (listId) {
      return { type: 'playlist', id: listId, label: 'YouTube Playlist' };
    }
  } catch {
    // Allow raw 11-char YouTube ID
    if (/^[a-zA-Z0-9_-]{11}$/.test(s)) {
      return { type: 'video', id: s, label: 'YouTube Stream' };
    }
  }
  return null;
}

export const AMBIENT_SCENES: AmbientScene[] = [
  {
    id: 'night-tokyo',
    name: 'Night Tokyo',
    subtitle: 'Lofi hip hop · beats to relax/study',
    youtubeId: 'jfKfPfyJRdk',
    gradient:
      'linear-gradient(160deg, #1b1145 0%, #5b247a 36%, #d96ba0 68%, #2a1f3d 100%)',
    accentTint: 'rgba(139, 92, 246, 0.22)',
    mix: { rain: 0.32, fireplace: 0, wind: 0, waves: 0, river: 0, noise: 0 },
  },
  {
    id: 'rainbound',
    name: 'Synthwave',
    subtitle: 'Midnight neon · chill synth beats',
    youtubeId: '4xDzrJKXOOY',
    gradient:
      'linear-gradient(160deg, #0b162c 0%, #1c355e 45%, #2b5876 80%, #121c2b 100%)',
    accentTint: 'rgba(56, 189, 248, 0.2)',
    mix: { rain: 0.45, fireplace: 0, wind: 0.12, waves: 0, river: 0, noise: 0 },
  },
  {
    id: 'zen-cafe',
    name: 'Zen Café',
    subtitle: 'Warm jazz & coffee shop lofi',
    youtubeId: 'HuFYqnbVbzY',
    gradient:
      'linear-gradient(160deg, #2d1e17 0%, #6f4e37 45%, #c19a6b 82%, #241914 100%)',
    accentTint: 'rgba(217, 164, 65, 0.22)',
    mix: { rain: 0.2, fireplace: 0.18, wind: 0, waves: 0, river: 0, noise: 0 },
  },
  {
    id: 'cozy-room',
    name: 'Cozy Room',
    subtitle: 'Quiet sleep & deep focus ambient',
    youtubeId: '28KRPhVzCus',
    gradient:
      'linear-gradient(160deg, #3b1d1a 0%, #8c3b2b 42%, #e09f5a 78%, #291614 100%)',
    accentTint: 'rgba(249, 115, 22, 0.22)',
    mix: { rain: 0.15, fireplace: 0.48, wind: 0, waves: 0, river: 0, noise: 0 },
  },
];

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private channelGains: Partial<Record<AmbientChannel, GainNode>> = {};
  private running = false;
  private mix: AmbientMix = { ...AMBIENT_SCENES[0].mix };
  private masterVolume = 0.65;

  private createNoiseBuffer(ctx: AudioContext, seconds = 4, type: 'white' | 'pink' | 'brown' = 'pink'): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let lastOut = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        if (type === 'white') {
          data[i] = white * 0.45;
        } else if (type === 'brown') {
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 3.2;
        } else {
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.969 * b2 + white * 0.153852;
          b3 = 0.8665 * b3 + white * 0.3104856;
          b4 = 0.55 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.016898;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
          b6 = white * 0.115926;
        }
      }
    }
    return buffer;
  }

  private createCrackleBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.015 * white) / 1.015;
        // Soft hearth rumble + occasional tiny crackle pop
        const pop = Math.random() > 0.9993 ? (Math.random() * 2 - 1) * 0.85 : 0;
        data[i] = lastOut * 2.6 + pop;
      }
    }
    return buffer;
  }

  private ensureContext() {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    const pinkBuf = this.createNoiseBuffer(ctx, 5, 'pink');
    const brownBuf = this.createNoiseBuffer(ctx, 5, 'brown');
    const crackleBuf = this.createCrackleBuffer(ctx);

    const makeLoop = (
      channel: AmbientChannel,
      buf: AudioBuffer,
      filterType: BiquadFilterType,
      freq: number,
      q: number,
      lfoHz?: number,
      lfoDepth?: number
    ) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;

      const gain = ctx.createGain();
      gain.gain.value = this.mix[channel] * 0.55;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);

      if (lfoHz && lfoDepth) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = lfoHz;
        lfoGain.gain.value = lfoDepth;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
      }

      src.start();
      this.channelGains[channel] = gain;
    };

    makeLoop('rain', pinkBuf, 'bandpass', 1150, 0.55);
    makeLoop('fireplace', crackleBuf, 'lowpass', 620, 0.7);
    makeLoop('wind', pinkBuf, 'bandpass', 420, 1.8, 0.14, 180);
    makeLoop('waves', brownBuf, 'lowpass', 480, 0.6, 0.11, 240);
    makeLoop('river', pinkBuf, 'bandpass', 1800, 0.9, 0.28, 260);
    makeLoop('noise', brownBuf, 'lowpass', 900, 0.5);
  }

  public start() {
    this.ensureContext();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.running = true;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.masterVolume, now, 0.12);
  }

  public pause() {
    if (!this.ctx || !this.masterGain) return;
    this.running = false;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0, now, 0.1);
  }

  public setMasterVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && this.running) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.05);
    }
  }

  public setChannel(channel: AmbientChannel, value: number) {
    const safe = Math.max(0, Math.min(1, value));
    this.mix[channel] = safe;
    const g = this.channelGains[channel];
    if (this.ctx && g) {
      g.gain.setTargetAtTime(safe * 0.55, this.ctx.currentTime, 0.06);
    }
  }

  public applyMix(next: AmbientMix) {
    (Object.keys(next) as AmbientChannel[]).forEach((ch) => {
      this.setChannel(ch, next[ch]);
    });
  }
}

export const ambientEngine = new AmbientAudioEngine();
