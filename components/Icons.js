// Shared inline SVG icons. Sized at 1em and drawn with currentColor so they
// inherit the surrounding text's size and color, unlike emoji which render
// differently on every platform.
function SvgIcon({ children, className = '', style, ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={`svg-icon ${className}`.trim()}
      style={style}
      {...props}
    >
      {children}
    </svg>
  );
}

export function PlayIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M8 5v14l11-7z" />
    </SvgIcon>
  );
}

export function PauseIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
    </SvgIcon>
  );
}

export function PlayOutlineIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="M5 3v18l15-9z" />
    </OutlineIcon>
  );
}

export function MicIcon(props) {
  return (
    <OutlineIcon {...props}>
      <rect x="9" y="2" width="6" height="13" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6" />
    </OutlineIcon>
  );
}

export function CaptionsIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="M2 5h20v15H2zM6 12h2m4 0h6M6 16h7m3 0h2" />
    </OutlineIcon>
  );
}

export function SortIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="M3 5h18M3 12h12M3 19h5" />
    </OutlineIcon>
  );
}

export function FilterIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="M2 6h8m6 0h6M2 18h4m6 0h10" />
      <circle cx="13" cy="6" r="3" />
      <circle cx="9" cy="18" r="3" />
    </OutlineIcon>
  );
}

export function MoreIcon(props) {
  return (
    <SvgIcon {...props}>
      <circle cx="12" cy="5" r="1.9" />
      <circle cx="12" cy="12" r="1.9" />
      <circle cx="12" cy="19" r="1.9" />
    </SvgIcon>
  );
}

export function DownloadIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="M12 2v13m-5-5 5 5 5-5M4 15v5h16v-5" />
    </OutlineIcon>
  );
}

export function FileIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8m-8 4h5" />
    </OutlineIcon>
  );
}

export function ExternalLinkIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="M6 18 18 6M6 6h12v12" />
    </OutlineIcon>
  );
}

function OutlineIcon(props) {
  return (
    <SvgIcon
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    />
  );
}

export function ChevronIcon({ direction = 'right', ...props }) {
  return (
    <OutlineIcon {...props}>
      <path d={direction === 'left' ? 'm15 5-7 7 7 7' : 'm9 5 7 7-7 7'} />
    </OutlineIcon>
  );
}

export function HistoryIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="M3 4v5h5M3.5 9A9 9 0 1 1 3 14" />
      <path d="M12 7v5l3.5 2" />
    </OutlineIcon>
  );
}

export function ClockIcon(props) {
  return (
    <OutlineIcon {...props}>
      <circle cx="12" cy="12" r="9.25" />
      <path d="M12 6.5V12l3.75 2.25" />
    </OutlineIcon>
  );
}

export function DetailsIcon(props) {
  return (
    <OutlineIcon {...props}>
      <circle cx="12" cy="12" r="9.25" />
      <path d="M12 11v5m0-9v.2" />
    </OutlineIcon>
  );
}

export function LibraryIcon(props) {
  return (
    <OutlineIcon {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </OutlineIcon>
  );
}

export function SpotlightIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M10 2c1.35 7.5 2.5 8.65 10 10-7.5 1.35-8.65 2.5-10 10C8.65 14.5 7.5 13.35 0 12 7.5 10.65 8.65 9.5 10 2ZM19 0c.6 3.4 1.6 4.4 5 5-3.4.6-4.4 1.6-5 5-.6-3.4-1.6-4.4-5-5 3.4-.6 4.4-1.6 5-5Z" />
    </SvgIcon>
  );
}

export function SettingsIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="m10 2-.7 2.5-2.2 1.3-2.5-.6-2 3.6 1.9 1.9v2.6l-1.9 1.9 2 3.6 2.5-.6 2.2 1.3L10 22h4l.7-2.5 2.2-1.3 2.5.6 2-3.6-1.9-1.9v-2.6l1.9-1.9-2-3.6-2.5.6-2.2-1.3L14 2Z" />
      <circle cx="12" cy="12" r="3.5" />
    </OutlineIcon>
  );
}

export function StarIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
    </SvgIcon>
  );
}

export function FlameIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z" />
    </SvgIcon>
  );
}

export function SearchIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 5L20.49 19l-5-5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z" />
    </SvgIcon>
  );
}

export function MenuIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M4 7h16v2H4V7zm0 4h16v2H4v-2zm0 4h16v2H4v-2z" />
    </SvgIcon>
  );
}

export function CloseIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
    </SvgIcon>
  );
}

export function FilmIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z" />
    </SvgIcon>
  );
}

export function RefreshIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z" />
    </SvgIcon>
  );
}

export function InfoIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" />
    </SvgIcon>
  );
}

export function PlusIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
    </SvgIcon>
  );
}

export function ListIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z" />
    </SvgIcon>
  );
}

export function HourglassIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M6 2v6h.01L6 8.01 10 12l-4 4 .01.01H6V22h12v-5.99h-.01L18 16l-4-4 4-3.99-.01-.01H18V2H6zm10 14.5V20H8v-3.5l4-4 4 4zm-4-5l-4-4V4h8v3.5l-4 4z" />
    </SvgIcon>
  );
}

export function EditIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
    </SvgIcon>
  );
}

export function BookmarkIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M17 3H7c-1.1 0-2 .9-2 2v16l7-3 7 3V5c0-1.1-.9-2-2-2z" />
    </SvgIcon>
  );
}

export function HeartIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="M12 21S2 14.8 2 8.1C2 2.6 9.1 1.3 12 6c2.9-4.7 10-3.4 10 2.1C22 14.8 12 21 12 21Z" />
    </OutlineIcon>
  );
}

export function TrashIcon(props) {
  return (
    <OutlineIcon {...props}>
      <path d="M3 5h18M9 5V3h6v2M6 5v16h12V5M10 9v8M14 9v8" />
    </OutlineIcon>
  );
}

export function FolderIcon(props) {
  return (
    <SvgIcon {...props}>
      <path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" />
    </SvgIcon>
  );
}

export function CalendarIcon(props) {
  return (
    <SvgIcon
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="4" y="5" width="16" height="16" rx="1" />
      <path d="M8 3v4m8-4v4M4 10h16" />
    </SvgIcon>
  );
}
