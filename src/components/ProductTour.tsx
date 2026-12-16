import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './Icons';

interface TourStep {
  title: string;
  body: string;
  selector?: string;
  fallbackSelector?: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: 'Welcome to Potion',
    body: 'Your local-first workspace for notes, canvases, and personal curation. Everything saves as clean Markdown on your device.',
  },
  {
    title: 'Personal Dashboard',
    body: 'See live Tasks, Reminders, Calendar Events, Watchlist, Pinned Sites, and a Music Player that keeps playing across views.',
    selector: '.potion-wf-widgets-row',
  },
  {
    title: 'Curation Folders',
    body: 'Open Mood & Habits heatmaps, Playlists, Wishlists, Bucket Lists, and Goals — or customize and create your own folders.',
    selector: '.potion-wf-folders-grid',
  },
  {
    title: 'Spaces & Views',
    body: 'Switch Spaces and jump between All Docs, Daily Journal, Tasks, Calendar, Focus Timer, Media Tracker, and Connections Graph.',
    selector: '.potion-sidebar',
    fallbackSelector: '.potion-dock',
  },
  {
    title: 'Top Bar & Quick Tools',
    body: 'Use Ctrl+P for Command Palette, toggle Lofi soundscapes, start voice dictation with the mic, or create new canvases.',
    selector: '.potion-topbar',
  },
  {
    title: 'AI Assistant',
    body: 'Tap the orb anytime to chat with your own OpenAI, Claude, Gemini, or local Ollama model. Configure keys anytime in Settings.',
    selector: '.potion-ai-orb',
  },
];

interface ProductTourProps {
  onEnsureDashboard: () => void;
  onFinish: () => void;
}

interface SpotRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const ProductTour: React.FC<ProductTourProps> = ({
  onEnsureDashboard,
  onFinish,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<SpotRect | null>(null);

  const step = TOUR_STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  useEffect(() => {
    onEnsureDashboard();
  }, [onEnsureDashboard]);

  const measureTarget = useCallback(() => {
    if (!step.selector) {
      setRect(null);
      return;
    }
    const el =
      document.querySelector<HTMLElement>(step.selector) ||
      (step.fallbackSelector ? document.querySelector<HTMLElement>(step.fallbackSelector) : null);

    if (!el) {
      setRect(null);
      return;
    }

    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });

    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      setRect(null);
      return;
    }

    const pad = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const top = Math.max(4, r.top - pad);
    const left = Math.max(4, r.left - pad);
    const right = Math.min(vw - 4, r.right + pad);
    const bottom = Math.min(vh - 4, r.bottom + pad);
    setRect({
      top,
      left,
      width: Math.max(24, right - left),
      height: Math.max(24, bottom - top),
    });
  }, [step]);

  useLayoutEffect(() => {
    measureTarget();
    const t = window.setTimeout(measureTarget, 260);
    window.addEventListener('resize', measureTarget);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', measureTarget);
    };
  }, [measureTarget]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onFinish();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (isLast) onFinish();
        else setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isLast, onFinish]);

  // Compute smart popover coordinates so it never clips off-screen
  const cardW = 328;
  const cardH = 168;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  let cardStyle: React.CSSProperties;
  if (!rect) {
    cardStyle = {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
    };
  } else {
    const gap = 14;
    const spaceRight = vw - (rect.left + rect.width);
    const spaceLeft = rect.left;
    const spaceBottom = vh - (rect.top + rect.height);
    const spaceTop = rect.top;

    let top = rect.top + rect.height + gap;
    let left = rect.left + rect.width / 2 - cardW / 2;

    if (rect.height > vh * 0.55 && spaceRight >= cardW + gap + 12) {
      // Tall element like Sidebar → place to the right
      left = rect.left + rect.width + gap;
      top = Math.min(vh - cardH - 20, Math.max(64, rect.top + 80));
    } else if (spaceBottom >= cardH + gap + 12) {
      top = rect.top + rect.height + gap;
    } else if (spaceTop >= cardH + gap + 12) {
      top = rect.top - cardH - gap;
    } else if (spaceLeft >= cardW + gap + 12) {
      left = rect.left - cardW - gap;
      top = Math.min(vh - cardH - 20, Math.max(20, rect.top));
    } else {
      top = Math.max(20, vh / 2 - cardH / 2);
      left = Math.max(20, vw / 2 - cardW / 2);
    }

    left = Math.max(16, Math.min(vw - cardW - 16, left));
    top = Math.max(16, Math.min(vh - cardH - 16, top));
    cardStyle = { top, left };
  }

  return createPortal(
    <div className="potion-gtour-layer" role="dialog" aria-modal="true" aria-label="Product tour">
      {/* Clickable dimmer */}
      {!rect ? (
        <div className="potion-gtour-dim" onClick={onFinish} />
      ) : (
        <div
          className="potion-gtour-spot"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
        />
      )}

      {/* Floating Tour Card */}
      <div className="potion-gtour-card" style={cardStyle}>
        <div className="potion-gtour-head">
          <span className="potion-gtour-step">
            {stepIdx + 1} / {TOUR_STEPS.length}
          </span>
          <button
            type="button"
            className="potion-icon-btn"
            style={{ width: 24, height: 24 }}
            onClick={onFinish}
            aria-label="Close tour"
          >
            <CloseIcon size={12} />
          </button>
        </div>

        <h3 className="potion-gtour-title">{step.title}</h3>
        <p className="potion-gtour-body">{step.body}</p>

        <div className="potion-gtour-foot">
          <div className="potion-gtour-dots" aria-hidden="true">
            {TOUR_STEPS.map((_, idx) => (
              <span
                key={idx}
                className={`potion-gtour-dot${idx === stepIdx ? ' is-active' : ''}`}
              />
            ))}
          </div>

          <div className="potion-gtour-actions">
            {isFirst ? (
              <button type="button" className="potion-ev-cancel" onClick={onFinish}>
                Skip
              </button>
            ) : (
              <button
                type="button"
                className="potion-ev-cancel"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              >
                Back
              </button>
            )}
            <button
              type="button"
              className="potion-tasks-new-btn"
              style={{ height: 30, padding: '0 13px' }}
              onClick={() => {
                if (isLast) onFinish();
                else setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
              }}
            >
              {isLast ? 'Get Started' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
