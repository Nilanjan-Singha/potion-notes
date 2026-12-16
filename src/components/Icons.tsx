import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
  strokeWidth?: number;
}

const base = (size: number, strokeWidth = 1.65) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export const PotionLogo: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
    <defs>
      <linearGradient id="potionGrad" x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#818cf8" />
        <stop offset="55%" stopColor="#6366f1" />
        <stop offset="100%" stopColor="#38bdf8" />
      </linearGradient>
    </defs>
    <path
      d="M9 3h6M10 3v4.6L5.4 15.8A3.2 3.2 0 0 0 8.15 20.5h7.7a3.2 3.2 0 0 0 2.75-4.7L14 7.6V3"
      stroke="url(#potionGrad)"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7.2 14.5c2.2-1 4.2 1 6.4 0 1.3-.6 2.3-.5 3.2-.1l1.1 1.9a2.2 2.2 0 0 1-1.9 3.2H8a2.2 2.2 0 0 1-1.9-3.2l1.1-1.8Z"
      fill="url(#potionGrad)"
      fillOpacity="0.28"
    />
    <circle cx="10.5" cy="16.5" r="0.9" fill="url(#potionGrad)" />
    <circle cx="13.8" cy="15.2" r="0.65" fill="url(#potionGrad)" />
  </svg>
);

export const CalendarIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3.5" y="4.5" width="17" height="16" rx="3" />
    <path d="M8 2.8v3.2M16 2.8v3.2M3.5 9.5h17" />
    <circle cx="9.5" cy="14" r="1" fill="currentColor" stroke="none" />
  </svg>
);

export const BookmarkIcon: React.FC<IconProps & { filled?: boolean }> = ({
  size = 15,
  className,
  filled,
}) => (
  <svg {...base(size)} className={className} fill={filled ? 'currentColor' : 'none'}>
    <path d="M6.5 4.2A1.7 1.7 0 0 1 8.2 2.5h7.6a1.7 1.7 0 0 1 1.7 1.7v16.8l-5.5-3.6-5.5 3.6V4.2Z" />
  </svg>
);

export const SearchIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="11" cy="11" r="6.8" />
    <path d="m20 20-4.2-4.2" />
  </svg>
);

export const SidebarLeftIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <path d="M9 4v16" />
  </svg>
);

export const SidebarRightIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3" y="4" width="18" height="16" rx="2.5" />
    <path d="M15 4v16" />
  </svg>
);

export const FolderIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M3.5 6.5A2 2 0 0 1 5.5 4.5h3.7l2 2.2h7.3a2 2 0 0 1 2 2v8.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11Z" />
  </svg>
);

export const OutlineIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
  </svg>
);

export const NewNoteIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" />
    <path d="M18.5 3.5a2.12 2.12 0 1 1 3 3L12 16l-4 1 1-4 9.5-9.5Z" />
  </svg>
);

export const NewFolderIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M3.5 6.5A2 2 0 0 1 5.5 4.5h3.7l2 2.2h7.3a2 2 0 0 1 2 2v8.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11Z" />
    <path d="M12 10.5v5M9.5 13h5" />
  </svg>
);

export const SortIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M7 5v14M7 5l-3 3M7 5l3 3M17 19V5M17 19l-3-3M17 19l3-3" />
  </svg>
);

export const CollapseIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="m7 4 5 5 5-5M7 20l5-5 5 5" />
  </svg>
);

export const TargetIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="7" />
    <circle cx="12" cy="12" r="2.2" />
    <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5" />
  </svg>
);

export const EditPencilIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M16.86 3.49a2.1 2.1 0 0 1 2.97 2.97L8.2 18.1 4 19.3l1.2-4.2L16.86 3.49Z" />
    <path d="m14.2 6.1 3 3" />
  </svg>
);

export const PreviewEyeIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M2.4 12s3.5-6.5 9.6-6.5 9.6 6.5 9.6 6.5-3.5 6.5-9.6 6.5S2.4 12 2.4 12Z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);

export const PinIcon: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M12 17v5M9 4h6l-1 5 3 3v1H7v-1l3-3-1-5Z" />
  </svg>
);

export const FileTextIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </svg>
);

export const ChevronRightIcon: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size)} className={className}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export const ChevronDownIcon: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg {...base(size)} className={className}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const ChevronsUpDownIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size)} className={className}>
    <path d="m7 15 5 5 5-5M7 9l5-5 5 5" />
  </svg>
);

export const PlusIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({ size = 12, className }) => (
  <svg {...base(size, 1.8)} className={className}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

export const HelpCircleIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.4 9.3a2.7 2.7 0 0 1 5.1 1c0 1.8-2.5 2.2-2.5 3.7" />
    <circle cx="12" cy="17.2" r="0.8" fill="currentColor" stroke="none" />
  </svg>
);

export const SettingsIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

export const SlidersIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M4 6h16M4 12h16M4 18h16" />
    <circle cx="9" cy="6" r="1.8" fill="currentColor" />
    <circle cx="15" cy="12" r="1.8" fill="currentColor" />
    <circle cx="11" cy="18" r="1.8" fill="currentColor" />
  </svg>
);

export const SparklesIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
    <path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" />
  </svg>
);

export const PlusCircleIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v8M8 12h8" />
  </svg>
);

export const ClockIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

export const TrashIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
  </svg>
);

export const StarIcon: React.FC<IconProps & { filled?: boolean }> = ({
  size = 15,
  className,
  filled,
}) => (
  <svg {...base(size)} className={className} fill={filled ? 'currentColor' : 'none'}>
    <path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 16.9 6.6 19.8l1-6.1-4.4-4.3 6.1-.9L12 3Z" />
  </svg>
);

export const ShareIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M15 5l5 5-5 5" />
    <path d="M4 19v-2a7 7 0 0 1 7-7h9" />
  </svg>
);

export const MoreHorizontalIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="6" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="18" cy="12" r="1.3" fill="currentColor" stroke="none" />
  </svg>
);

export const GridIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
  </svg>
);

export const ListViewIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
  </svg>
);

export const TableIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10" />
  </svg>
);

export const WhiteboardIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3" y="4" width="18" height="14" rx="2.2" />
    <path d="M7.5 13c1.5-3.2 3.2-3.2 4.5 0 1.1 2.4 2.5 2.4 4.5-2" />
    <path d="M9 21l3-3 3 3" />
  </svg>
);

export const HomeIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M4 10.5 12 4l8 6.5V19a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 19v-8.5Z" />
  </svg>
);

export const CheckCircleIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.8 12.2 2.2 2.2 4.4-4.6" />
  </svg>
);

export const BellIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M6.5 15.5h11l-1.4-2.3V10a4.1 4.1 0 1 0-8.2 0v3.2l-1.4 2.3Z" />
    <path d="M10 18.5a2 2 0 0 0 4 0" />
  </svg>
);

export const FocusTimerIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="13" r="7.5" />
    <path d="M12 9.5V13l2.5 1.5M9.5 3h5" />
  </svg>
);

export const ArchiveIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3.5" y="4.5" width="17" height="4.5" rx="1.2" />
    <path d="M5 9v9a1.8 1.8 0 0 0 1.8 1.8h10.4A1.8 1.8 0 0 0 19 18V9M10 13h4" />
  </svg>
);

export const SplitPaneIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="2.5" y="4" width="7.5" height="16" rx="2" />
    <rect x="14" y="4" width="7.5" height="16" rx="2" />
  </svg>
);

export const SwapIcon: React.FC<IconProps> = ({ size = 14, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M7 8h10l-3-3M17 16H7l3 3" />
  </svg>
);

export const MoodboardIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3" y="3.5" width="7.5" height="9.5" rx="1.8" />
    <rect x="13.5" y="3.5" width="7.5" height="5.5" rx="1.8" />
    <rect x="3" y="15.5" width="7.5" height="5" rx="1.8" />
    <rect x="13.5" y="11.5" width="7.5" height="9" rx="1.8" />
  </svg>
);

export const ImageIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.2" />
    <circle cx="9" cy="9.5" r="1.4" />
    <path d="m20.5 15.5-4.5-4.5-6.5 6.5" />
  </svg>
);

export const StickyNoteIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M5 4h14a1.5 1.5 0 0 1 1.5 1.5V15l-5.5 5.5H5A1.5 1.5 0 0 1 3.5 19V5.5A1.5 1.5 0 0 1 5 4Z" />
    <path d="M15 20.5V15h5.5" />
  </svg>
);

export const BookOpenIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M12 6.5C10.5 5 8 4.2 4.5 4.2A1.5 1.5 0 0 0 3 5.7v11.6a1.5 1.5 0 0 0 1.5 1.5c3.5 0 6 .8 7.5 2.2 1.5-1.4 4-2.2 7.5-2.2a1.5 1.5 0 0 0 1.5-1.5V5.7a1.5 1.5 0 0 0-1.5-1.5C16 4.2 13.5 5 12 6.5Z" />
    <path d="M12 6.5v14.5" />
    <path d="M6.2 9.5h2.6M6.2 13h2.6M15.2 9.5h2.6M15.2 13h2.6" />
  </svg>
);

export const TrackerIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3" y="4.5" width="18" height="15" rx="2.4" />
    <path d="M7.5 4.5v15M16.5 4.5v15M3 9.5h4.5M16.5 9.5H21M3 14.5h4.5M16.5 14.5H21" />
  </svg>
);

export const KanbanIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="3" y="4" width="4.8" height="16" rx="1.4" />
    <rect x="9.6" y="4" width="4.8" height="11" rx="1.4" />
    <rect x="16.2" y="4" width="4.8" height="14" rx="1.4" />
  </svg>
);

export const HeadphonesIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <path d="M4 13v-1a8 8 0 0 1 16 0v1" />
    <rect x="3" y="13" width="4" height="7" rx="1.6" />
    <rect x="17" y="13" width="4" height="7" rx="1.6" />
  </svg>
);

export const MicIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <rect x="9" y="2.5" width="6" height="11" rx="3" />
    <path d="M5.5 10.5a6.5 6.5 0 0 0 13 0" />
    <path d="M12 17v4M9 21h6" />
  </svg>
);

export const NetworkGraphIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="5.5" r="2.2" />
    <circle cx="5.5" cy="17.5" r="2.2" />
    <circle cx="18.5" cy="17.5" r="2.2" />
    <path d="M10.8 7.4 6.7 15.6M13.2 7.4l4.1 8.2M7.7 17.5h8.6" />
  </svg>
);

export const WinMinimizeIcon: React.FC<IconProps> = ({ size = 11 }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none">
    <path d="M2 6h8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
);

export const WinMaximizeIcon: React.FC<IconProps> = ({ size = 11 }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none">
    <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" stroke="currentColor" strokeWidth="1.15" />
  </svg>
);

export const WinRestoreIcon: React.FC<IconProps> = ({ size = 11 }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none">
    <rect x="2" y="3.5" width="6.5" height="6.5" rx="1" stroke="currentColor" strokeWidth="1.15" />
    <path d="M4 3.5V2.6A.9.9 0 0 1 4.9 1.7h4.5a.9.9 0 0 1 .9.9v4.5a.9.9 0 0 1-.9.9h-.9" stroke="currentColor" strokeWidth="1.15" />
  </svg>
);

export const WinCloseIcon: React.FC<IconProps> = ({ size = 11 }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none">
    <path d="M2.5 2.5 9.5 9.5M9.5 2.5 2.5 9.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
  </svg>
);
