import React from 'react';
import type { CurationFolderId } from './CurationFolderDbView';

interface TuckArtSpec {
  leftBg: string;
  centerBg: string;
  rightBg: string;
  leftSvg: React.ReactNode;
  centerSvg: React.ReactNode;
  rightSvg: React.ReactNode;
}

const svgBase = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.9,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function resolveFolderArt(id: CurationFolderId, label: string, accentColor: string): TuckArtSpec {
  const key = `${id} ${label}`.toLowerCase();

  if (id === 'mood' || /mood|habit|journal/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#fef3c7,#fcd34d)',
      centerBg: 'linear-gradient(135deg,#fbcfe8,#f472b6)',
      rightBg: 'linear-gradient(135deg,#d1fae5,#34d399)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#92400e' }}>
          <rect x="3" y="3" width="5" height="5" rx="1.2" fill="currentColor" opacity="0.85" />
          <rect x="10" y="3" width="5" height="5" rx="1.2" fill="currentColor" opacity="0.4" />
          <rect x="17" y="3" width="4" height="5" rx="1.2" fill="currentColor" opacity="0.7" />
          <rect x="3" y="10" width="5" height="5" rx="1.2" fill="currentColor" opacity="0.55" />
          <rect x="10" y="10" width="5" height="5" rx="1.2" fill="currentColor" opacity="0.95" />
          <rect x="17" y="10" width="4" height="5" rx="1.2" fill="currentColor" opacity="0.3" />
          <rect x="3" y="17" width="5" height="4" rx="1.2" fill="currentColor" opacity="0.8" />
          <rect x="10" y="17" width="5" height="4" rx="1.2" fill="currentColor" opacity="0.6" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#831843' }}>
          <circle cx="12" cy="12" r="4.5" fill="currentColor" opacity="0.22" />
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#065f46' }}>
          <path d="M12 3c.5 3-2 4.5-2 7.5a4 4 0 0 0 8 0c0-2.2-1.2-4-2.5-5.2-.2 1.4-1.1 2.2-2 2.2.4-1.8-.3-3.5-1.5-4.5Z" fill="currentColor" opacity="0.24" />
          <path d="M12 3c.5 3-2 4.5-2 7.5a4 4 0 0 0 8 0c0-2.2-1.2-4-2.5-5.2-.2 1.4-1.1 2.2-2 2.2.4-1.8-.3-3.5-1.5-4.5Z" />
          <path d="M8.5 18.5l2 2 5-4.5" />
        </svg>
      ),
    };
  }

  if (id === 'playlists' || /play|music|song|audio|vinyl/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#1f2937,#111827)',
      centerBg: 'linear-gradient(135deg,#fda4af,#fb7185)',
      rightBg: 'linear-gradient(135deg,#a7f3d0,#34d399)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#f8fafc' }}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4.5" opacity="0.45" />
          <circle cx="12" cy="12" r="1.8" fill="currentColor" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#881337' }}>
          <path d="M9 18V6l11-2v12" />
          <circle cx="6.5" cy="18" r="2.5" fill="currentColor" opacity="0.25" />
          <circle cx="6.5" cy="18" r="2.5" />
          <circle cx="17.5" cy="16" r="2.5" fill="currentColor" opacity="0.25" />
          <circle cx="17.5" cy="16" r="2.5" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#065f46' }}>
          <path d="M4 14v-4M8 17V7M12 19V5M16 16V8M20 13v-2" />
        </svg>
      ),
    };
  }

  if (id === 'wishlist' || /wish|shop|buy|cart/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#bfdbfe,#60a5fa)',
      centerBg: 'linear-gradient(135deg,#fed7aa,#fb923c)',
      rightBg: 'linear-gradient(135deg,#fde68a,#f59e0b)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#1e3a8a' }}>
          <path d="M6 8h12l-1 12H7L6 8Z" fill="currentColor" opacity="0.2" />
          <path d="M6 8h12l-1 12H7L6 8Z" />
          <path d="M9 8V6a3 3 0 0 1 6 0v2" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#7c2d12' }}>
          <path d="M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.3 6.7 19.1l1-5.8-4.2-4.1 5.9-.9L12 3Z" fill="currentColor" opacity="0.25" />
          <path d="M12 3l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.3 6.7 19.1l1-5.8-4.2-4.1 5.9-.9L12 3Z" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#78350f' }}>
          <path d="M20 12v8H4v-8M2 7h20v5H2V7Z" />
          <path d="M12 20V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7ZM12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7Z" />
        </svg>
      ),
    };
  }

  if (id === 'bucket' || /bucket|dream|adventure/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#bae6fd,#38bdf8)',
      centerBg: 'linear-gradient(135deg,#a7f3d0,#34d399)',
      rightBg: 'linear-gradient(135deg,#fef08a,#eab308)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#0c4a6e' }}>
          <path d="M21 3L10 14" />
          <path d="M21 3l-7 18-4-7-7-4 18-7Z" fill="currentColor" opacity="0.22" />
          <path d="M21 3l-7 18-4-7-7-4 18-7Z" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#064e3b' }}>
          <circle cx="12" cy="12" r="9" />
          <polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" fill="currentColor" opacity="0.28" />
          <polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#713f12' }}>
          <path d="M3 19l6-11 4 6 3-4 5 9H3Z" fill="currentColor" opacity="0.22" />
          <path d="M3 19l6-11 4 6 3-4 5 9H3Z" />
        </svg>
      ),
    };
  }

  if (id === 'goals' || /goal|milestone|target|okrs?/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#c7d2fe,#818cf8)',
      centerBg: 'linear-gradient(135deg,#e9d5ff,#c084fc)',
      rightBg: 'linear-gradient(135deg,#bbf7d0,#4ade80)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#312e81' }}>
          <path d="M5 19v-5M10 19V9M15 19v-7M20 19V5" strokeWidth="2.4" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#581c87' }}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.8" fill="currentColor" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#14532d' }}>
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="currentColor" opacity="0.22" />
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4ZM12 14v5M8 19h8M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" />
        </svg>
      ),
    };
  }

  if (id === 'quotes-places' || /quote|spot|place/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#e0e7ff,#a5b4fc)',
      centerBg: 'linear-gradient(135deg,#bae6fd,#38bdf8)',
      rightBg: 'linear-gradient(135deg,#fde68a,#f59e0b)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#312e81' }}>
          <path d="M10 11H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3v6a4 4 0 0 1-4 4M20 11h-4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3v6a4 4 0 0 1-4 4" fill="currentColor" opacity="0.2" />
          <path d="M10 11H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3v6a4 4 0 0 1-4 4M20 11h-4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h3v6a4 4 0 0 1-4 4" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#0c4a6e' }}>
          <path d="M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 1 1 13 0c0 5.6-6.5 11-6.5 11Z" fill="currentColor" opacity="0.22" />
          <path d="M12 21s-6.5-5.4-6.5-11a6.5 6.5 0 1 1 13 0c0 5.6-6.5 11-6.5 11Z" />
          <circle cx="12" cy="10" r="2.2" fill="currentColor" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#78350f' }}>
          <rect x="3" y="6" width="18" height="14" rx="2.5" />
          <circle cx="12" cy="13" r="3.2" fill="currentColor" opacity="0.25" />
          <circle cx="12" cy="13" r="3.2" />
          <path d="M8 6l1.5-2h5L16 6" />
        </svg>
      ),
    };
  }

  if (/bookmark|link|web|read|article/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#e0e7ff,#818cf8)',
      centerBg: 'linear-gradient(135deg,#c7d2fe,#6366f1)',
      rightBg: 'linear-gradient(135deg,#bae6fd,#38bdf8)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#1e1b4b' }}>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path d="M3 9h18M7 6.5h.01M10 6.5h.01" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#1e1b4b' }}>
          <path d="M6 4h12v17l-6-4.2L6 21V4Z" fill="currentColor" opacity="0.25" />
          <path d="M6 4h12v17l-6-4.2L6 21V4Z" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#0c4a6e' }}>
          <path d="M10 13a4 4 0 0 0 5.6.3l2.6-2.6a4 4 0 0 0-5.6-5.6L11 6.7" />
          <path d="M14 11a4 4 0 0 0-5.6-.3L5.8 13.3a4 4 0 1 0 5.6 5.6L13 17.3" />
        </svg>
      ),
    };
  }

  if (/travel|trip|flight|vacat|itinerar/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#ccfbf1,#2dd4bf)',
      centerBg: 'linear-gradient(135deg,#99f6e4,#14b8a6)',
      rightBg: 'linear-gradient(135deg,#bae6fd,#38bdf8)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#134e4a' }}>
          <rect x="4" y="6" width="16" height="12" rx="2" fill="currentColor" opacity="0.2" />
          <rect x="4" y="6" width="16" height="12" rx="2" />
          <path d="M9 6v12M13 10h4M13 14h3" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#134e4a' }}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#0c4a6e' }}>
          <rect x="6" y="7" width="12" height="13" rx="2" fill="currentColor" opacity="0.2" />
          <rect x="6" y="7" width="12" height="13" rx="2" />
          <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M10 12h4" />
        </svg>
      ),
    };
  }

  if (/sub|bill|financ|budget|money|expense/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#ffe4e6,#fda4af)',
      centerBg: 'linear-gradient(135deg,#fecdd3,#fb7185)',
      rightBg: 'linear-gradient(135deg,#fde68a,#f59e0b)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#881337' }}>
          <rect x="3" y="6" width="18" height="12" rx="2.5" fill="currentColor" opacity="0.2" />
          <rect x="3" y="6" width="18" height="12" rx="2.5" />
          <path d="M3 10h18M7 14h3" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#881337' }}>
          <path d="M20 11a8 8 0 0 0-14.5-4.6L4 8M4 13a8 8 0 0 0 14.5 4.6L20 16" />
          <path d="M4 4v4h4M20 20v-4h-4" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#78350f' }}>
          <rect x="4" y="5" width="16" height="15" rx="2.5" />
          <path d="M8 3v4M16 3v4M4 10h16M12 13v4M10 15h4" />
        </svg>
      ),
    };
  }

  if (/recipe|cafe|coffee|food|cook|eat|restaurant/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#ffedd5,#fdba74)',
      centerBg: 'linear-gradient(135deg,#fed7aa,#fb923c)',
      rightBg: 'linear-gradient(135deg,#fef3c7,#fbbf24)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#7c2d12' }}>
          <path d="M5 10h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-5Z" fill="currentColor" opacity="0.22" />
          <path d="M5 10h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-5ZM16 11h2a2 2 0 0 1 0 4h-2M8 6c0-1 .8-1.5.8-2.5M12 6c0-1 .8-1.5.8-2.5" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#7c2d12' }}>
          <path d="M4 17h16M5 17a7 7 0 0 1 14 0Z" fill="currentColor" opacity="0.22" />
          <path d="M4 17h16M5 17a7 7 0 0 1 14 0ZM12 7v3M10 7h4" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#78350f' }}>
          <path d="M7 4v7M5 4v4a2 2 0 0 0 4 0V4M7 11v9M16 4v16M16 4c2.5 0 3.5 2 3.5 5s-1 5-3.5 5" />
        </svg>
      ),
    };
  }

  if (/job|career|work|interview|hire/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#ede9fe,#c4b5fd)',
      centerBg: 'linear-gradient(135deg,#ddd6fe,#a78bfa)',
      rightBg: 'linear-gradient(135deg,#bfdbfe,#60a5fa)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#4c1d95' }}>
          <rect x="3" y="8" width="18" height="12" rx="2.5" fill="currentColor" opacity="0.2" />
          <rect x="3" y="8" width="18" height="12" rx="2.5" />
          <path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#4c1d95' }}>
          <path d="M6 3h9l4 4v14H6V3Z" fill="currentColor" opacity="0.2" />
          <path d="M6 3h9l4 4v14H6V3ZM9 12h6M9 16h4" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#1e3a8a' }}>
          <path d="M4 20l6-6M14 4h6v6M10 14l10-10" />
        </svg>
      ),
    };
  }

  if (/gift|present|birthday/.test(key)) {
    return {
      leftBg: 'linear-gradient(135deg,#fce7f3,#f472b6)',
      centerBg: 'linear-gradient(135deg,#fef08a,#facc15)',
      rightBg: 'linear-gradient(135deg,#fed7aa,#fb923c)',
      leftSvg: (
        <svg {...svgBase} style={{ color: '#831843' }}>
          <path d="M12 20s-7-4.5-7-10a4.2 4.2 0 0 1 7-3 4.2 4.2 0 0 1 7 3c0 5.5-7 10-7 10Z" fill="currentColor" opacity="0.25" />
          <path d="M12 20s-7-4.5-7-10a4.2 4.2 0 0 1 7-3 4.2 4.2 0 0 1 7 3c0 5.5-7 10-7 10Z" />
        </svg>
      ),
      centerSvg: (
        <svg {...svgBase} style={{ color: '#713f12' }}>
          <path d="M20 12v8H4v-8M2 7h20v5H2V7Z" fill="currentColor" opacity="0.2" />
          <path d="M20 12v8H4v-8M2 7h20v5H2V7ZM12 20V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7ZM12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7Z" />
        </svg>
      ),
      rightSvg: (
        <svg {...svgBase} style={{ color: '#7c2d12' }}>
          <path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4L12 3Z" fill="currentColor" opacity="0.28" />
          <path d="M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4L12 3Z" />
        </svg>
      ),
    };
  }

  return {
    leftBg: `linear-gradient(135deg, ${accentColor}44, ${accentColor}aa)`,
    centerBg: `linear-gradient(135deg, ${accentColor}66, ${accentColor})`,
    rightBg: 'linear-gradient(135deg,#e2e8f0,#cbd5e1)',
    leftSvg: (
      <svg {...svgBase} style={{ color: '#1e293b' }}>
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <path d="M8 9h8M8 13h6M8 17h4" />
      </svg>
    ),
    centerSvg: (
      <svg {...svgBase} style={{ color: '#0f172a' }}>
        <path d="M12 3l2 5.2L19 10l-5 1.8L12 17l-2-5.2L5 10l5-1.8L12 3Z" fill="currentColor" opacity="0.25" />
        <path d="M12 3l2 5.2L19 10l-5 1.8L12 17l-2-5.2L5 10l5-1.8L12 3Z" />
      </svg>
    ),
    rightSvg: (
      <svg {...svgBase} style={{ color: '#334155' }}>
        <circle cx="9" cy="9" r="3" />
        <path d="M15 9h5M4 17h16" />
      </svg>
    ),
  };
}

export const TuckedFolderCollage: React.FC<{
  id: CurationFolderId;
  label: string;
  images?: string[];
  accentColor: string;
}> = ({ id, label, images = [], accentColor }) => {
  const validImgs = images.filter(Boolean).slice(0, 3);

  // If user uploaded custom collage images for ANY folder, render them cleanly as tucked polaroids!
  if (validImgs.length > 0 && id !== 'playlists' && id !== 'wishlist') {
    return (
      <div className="potion-tuck-items" aria-hidden="true">
        {validImgs[1] && (
          <div className="potion-tuck-piece p-left is-polaroid">
            <img src={validImgs[1]} alt="" />
          </div>
        )}
        <div className="potion-tuck-piece p-center is-polaroid">
          <img src={validImgs[0]} alt="" />
        </div>
        {validImgs[2] && (
          <div className="potion-tuck-piece p-right is-polaroid">
            <img src={validImgs[2]} alt="" />
          </div>
        )}
      </div>
    );
  }

  const art = resolveFolderArt(id, label, accentColor);

  return (
    <div className="potion-tuck-items" aria-hidden="true">
      <div className="potion-tuck-piece p-left is-polaroid">
        {validImgs[1] ? (
          <img src={validImgs[1]} alt="" />
        ) : (
          <div className="potion-tuck-mini-art" style={{ background: art.leftBg }}>
            {art.leftSvg}
          </div>
        )}
      </div>
      <div className="potion-tuck-piece p-center is-polaroid">
        {validImgs[0] ? (
          <img src={validImgs[0]} alt="" />
        ) : (
          <div className="potion-tuck-mini-art" style={{ background: art.centerBg }}>
            {art.centerSvg}
          </div>
        )}
      </div>
      <div className="potion-tuck-piece p-right is-polaroid">
        {validImgs[2] ? (
          <img src={validImgs[2]} alt="" />
        ) : (
          <div className="potion-tuck-mini-art" style={{ background: art.rightBg }}>
            {art.rightSvg}
          </div>
        )}
      </div>
    </div>
  );
};
