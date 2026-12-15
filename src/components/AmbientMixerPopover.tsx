import React, { useState } from 'react';
import {
  AMBIENT_SCENES,
  parseYouTubeInput,
  type AmbientChannel,
  type AmbientMix,
  type AmbientScene,
  type YouTubeSource,
} from '../utils/ambientAudio';

interface AmbientMixerPopoverProps {
  playing: boolean;
  scene: AmbientScene;
  ytSource: YouTubeSource;
  volume: number;
  mix: AmbientMix;
  onTogglePlay: () => void;
  onSelectScene: (scene: AmbientScene) => void;
  onShuffleScene: () => void;
  onLoadYouTube: (source: YouTubeSource) => void;
  onChangeVolume: (vol: number) => void;
  onChangeChannel: (ch: AmbientChannel, val: number) => void;
  onResetMix: () => void;
}

const CHANNELS: { id: AmbientChannel; label: string; glyph: string }[] = [
  { id: 'rain', label: 'Rain', glyph: '🌧' },
  { id: 'fireplace', label: 'Fireplace', glyph: '🔥' },
  { id: 'wind', label: 'Wind', glyph: '🍃' },
  { id: 'waves', label: 'Waves', glyph: '🌊' },
  { id: 'river', label: 'River', glyph: '💧' },
  { id: 'noise', label: 'White Noise', glyph: '〰' },
];

export const AmbientMixerPopover: React.FC<AmbientMixerPopoverProps> = ({
  playing,
  scene,
  ytSource,
  volume,
  mix,
  onTogglePlay,
  onSelectScene,
  onShuffleScene,
  onLoadYouTube,
  onChangeVolume,
  onChangeChannel,
  onResetMix,
}) => {
  const [urlDraft, setUrlDraft] = useState('');
  const [urlErr, setUrlErr] = useState('');

  const handleLoadUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseYouTubeInput(urlDraft);
    if (!parsed) {
      setUrlErr('Paste a valid YouTube video or playlist link.');
      return;
    }
    setUrlErr('');
    setUrlDraft('');
    onLoadYouTube(parsed);
  };

  const heroThumb =
    ytSource.thumbnailUrl ||
    (ytSource.type === 'video'
      ? `https://i.ytimg.com/vi/${encodeURIComponent(ytSource.id)}/hqdefault.jpg`
      : undefined);

  return (
    <div className="potion-amb-popover" onClick={(e) => e.stopPropagation()}>
      {/* Top Hero Scene Banner with Real YouTube Thumbnail */}
      <div className="potion-amb-hero" style={{ background: scene.gradient }}>
        {heroThumb && (
          <img
            src={heroThumb}
            alt={ytSource.label}
            className="potion-amb-hero-img"
          />
        )}
        <div className="potion-amb-hero-scrim" />
        <div className="potion-amb-pill">
          <span className={`potion-amb-live-dot${playing ? ' is-on' : ''}`} />
          <span>{playing ? 'Now Playing' : 'Paused'}</span>
        </div>
        <span className="potion-amb-yt-chip">YouTube</span>
      </div>

      {/* Scene Title + Play Controls */}
      <div className="potion-amb-body">
        <div className="potion-amb-head-row">
          <div style={{ minWidth: 0 }}>
            <div className="potion-amb-title" title={ytSource.label}>
              {ytSource.label || scene.name}
            </div>
            <div className="potion-amb-sub">{ytSource.author || scene.subtitle}</div>
          </div>

          <div className="potion-amb-actions">
            <button
              type="button"
              className="potion-amb-round-btn"
              title="Shuffle Lofi Station"
              onClick={onShuffleScene}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="16 3 21 3 21 8" />
                <line x1="4" y1="20" x2="21" y2="3" />
                <polyline points="21 16 21 21 16 21" />
                <line x1="15" y1="15" x2="21" y2="21" />
                <line x1="4" y1="4" x2="9" y2="9" />
              </svg>
            </button>
            <button
              type="button"
              className={`potion-amb-play-btn${playing ? ' is-playing' : ''}`}
              title={playing ? 'Pause Lofi Center' : 'Play Lofi Center'}
              onClick={onTogglePlay}
            >
              {playing ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4.2" height="16" rx="1.2" />
                  <rect x="13.8" y="4" width="4.2" height="16" rx="1.2" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M7 4.5v15l12.5-7.5L7 4.5Z" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Custom YouTube Link or Playlist */}
        <form className="potion-amb-yt-form" onSubmit={handleLoadUrl}>
          <input
            type="text"
            className="potion-amb-yt-input"
            placeholder="Paste YouTube video or playlist URL…"
            value={urlDraft}
            onChange={(e) => {
              setUrlDraft(e.target.value);
              if (urlErr) setUrlErr('');
            }}
          />
          <button type="submit" className="potion-amb-yt-btn">
            Play
          </button>
        </form>
        {urlErr && <div className="potion-amb-yt-err">{urlErr}</div>}

        {/* Master Volume */}
        <div className="potion-amb-vol-row">
          <span className="potion-amb-label">Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            className="potion-amb-slider"
            value={volume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
          />
        </div>

        {/* Change Scene Strip */}
        <div className="potion-amb-sec-head">
          <span>Stations</span>
        </div>
        <div className="potion-amb-scenes">
          {AMBIENT_SCENES.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className={`potion-amb-scene-card${
                ytSource.id === sc.youtubeId ? ' is-active' : ''
              }`}
              style={{ background: sc.gradient }}
              onClick={() => onSelectScene(sc)}
            >
              <span>{sc.name}</span>
            </button>
          ))}
        </div>

        {/* Ambient Layer Mixer */}
        <div className="potion-amb-sec-head" style={{ marginTop: 13 }}>
          <span>Ambient Layers</span>
          <button type="button" className="potion-amb-reset" onClick={onResetMix}>
            Mute layers
          </button>
        </div>

        <div className="potion-amb-mixer">
          {CHANNELS.map((ch) => (
            <div key={ch.id} className="potion-amb-channel">
              <span className="potion-amb-ch-name">
                <span className="potion-amb-ch-glyph">{ch.glyph}</span>
                {ch.label}
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                className="potion-amb-slider"
                value={mix[ch.id]}
                onChange={(e) => onChangeChannel(ch.id, Number(e.target.value))}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
