import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  ready: boolean;
  status?: string;
}

// 8-pixel clockwise diamond ring coordinates on a 5x5 pixel grid (matches reference loader)
const DIAMOND_PIXELS: { col: number; row: number; step: number }[] = [
  { col: 2, row: 0, step: 0 }, // top
  { col: 3, row: 1, step: 1 }, // top-right
  { col: 4, row: 2, step: 2 }, // right
  { col: 3, row: 3, step: 3 }, // bottom-right
  { col: 2, row: 4, step: 4 }, // bottom
  { col: 1, row: 3, step: 5 }, // bottom-left
  { col: 0, row: 2, step: 6 }, // left
  { col: 1, row: 1, step: 7 }, // top-left
];

export const SplashScreen: React.FC<SplashScreenProps> = ({ ready, status }) => {
  const [minElapsed, setMinElapsed] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setMinElapsed(true), 2600);
    return () => window.clearTimeout(t);
  }, []);

  const hiding = ready && minElapsed;

  useEffect(() => {
    if (!hiding) return;
    const t = window.setTimeout(() => setUnmounted(true), 450);
    return () => window.clearTimeout(t);
  }, [hiding]);

  if (unmounted) return null;

  return (
    <div
      className={`potion-splash${hiding ? ' is-hiding' : ''}`}
      role="status"
      aria-label="Loading Potion"
    >
      <div className="potion-splash-inner">
        <div className="potion-splash-wordmark">Potion</div>
        <div className="potion-pixel-diamond" aria-hidden="true">
          {DIAMOND_PIXELS.map((p) => (
            <span
              key={p.step}
              className="potion-pixel-sq"
              style={{
                gridColumn: p.col + 1,
                gridRow: p.row + 1,
                animationDelay: `${-(7 - p.step) * 95}ms`,
              }}
            />
          ))}
        </div>
        {status && <div className="potion-splash-status">{status}</div>}
      </div>
    </div>
  );
};
