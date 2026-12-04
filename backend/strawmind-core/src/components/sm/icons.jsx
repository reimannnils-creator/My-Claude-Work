// Eigene Linien-Symbole im dünnen, runden Stil (24er-Raster). Keine Apple-Grafiken:
// die SF Symbols dürfen nur in Apps für Apple-Geräte verwendet werden.

const P = {
  chat: <path d="M5.5 5h13A2.5 2.5 0 0 1 21 7.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.2 3.2c-.4.3-.8 0-.8-.4V17h-.5A2.5 2.5 0 0 1 3 14.5v-7A2.5 2.5 0 0 1 5.5 5Z" />,
  agent: <><path d="m4 20 11-11" /><path d="m13.5 7.5 3 3" /><path d="M18 3.2v3M16.5 4.7h3" /><path d="M20.5 9.5v2M19.5 10.5h2" /><path d="M9 3.5v2M8 4.5h2" /></>,
  apps: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.8" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6" /><circle cx="12" cy="12" r="6.3" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  mic: <><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" /></>,
  micOff: <><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5M4 4l16 16" /></>,
  wave: <path d="M4 10v4M8 7v10M12 4.5v15M16 8v8M20 10.5v3" />,
  arrowUp: <path d="M12 19V5M6 11l6-6 6 6" />,
  stop: <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none" />,
  image: <><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="m4 17 4.5-4.5 3.5 3.5 2.5-2.5 5.5 5" /></>,
  film: <><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><path d="M7.5 5v14M16.5 5v14M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4" /></>,
  sparkle: <path d="M12 3.5c.6 4.4 2.1 5.9 6.5 6.5-4.4.6-5.9 2.1-6.5 6.5-.6-4.4-2.1-5.9-6.5-6.5 4.4-.6 5.9-2.1 6.5-6.5Z M18.5 15.5c.3 1.7.8 2.2 2.5 2.5-1.7.3-2.2.8-2.5 2.5-.3-1.7-.8-2.2-2.5-2.5 1.7-.3 2.2-.8 2.5-2.5Z" />,
  bolt: <path d="M13 3.5 6 13.5h5.5L10.5 20.5 18 10h-5.5L13 3.5Z" />,
  feather: <><path d="M19 5c-6 0-11 4-11 10v4M8 15h6" /><path d="M19 5c0 5-2.5 9-7 10" /></>,
  star: <path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4L4.2 9.7l5.4-.8L12 4Z" />,
  crown: <path d="M4.5 17.5h15M5 15l-1-8 4.5 3.5L12 5l3.5 5.5L20 7l-1 8H5Z" />,
  building: <><rect x="5" y="3.5" width="10" height="17" rx="1.5" /><path d="M15 9h3.5a.5.5 0 0 1 .5.5v11M8 7.5h1M11 7.5h1M8 11h1M11 11h1M8 14.5h1M11 14.5h1M9 20.5v-3h2v3" /></>,
  chevronDown: <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />,
  chevronUpDown: <path d="m8.5 9.5 3.5-3.5 3.5 3.5M8.5 14.5l3.5 3.5 3.5-3.5" />,
  chevronLeft: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  chevronRight: <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>,
  compose: <><path d="M19 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4.5" /><path d="m16.5 4.5 3 3L12 15l-3.8.8.8-3.8 7.5-7.5Z" /></>,
  sidebar: <><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><path d="M9.5 5v14M5.8 8.5h1.6M5.8 11h1.6" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  copy: <><rect x="8.5" y="8.5" width="11" height="11" rx="2.2" /><path d="M15.5 8.5V6.2a1.7 1.7 0 0 0-1.7-1.7H6.2a1.7 1.7 0 0 0-1.7 1.7v7.6a1.7 1.7 0 0 0 1.7 1.7h2.3" /></>,
  speaker: <><path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></>,
  refresh: <><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" /><path d="M19.5 4.5v4h-4" /></>,
  trash: <><path d="M4.5 7h15M9.5 7V5.2c0-.4.3-.7.7-.7h3.6c.4 0 .7.3.7.7V7" /><path d="M6.5 7 7.4 19a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5L17.5 7" /></>,
  pin: <><path d="M9 4.5h6M10 4.5l-.5 6-3 3h11l-3-3-.5-6" /><path d="M12 13.5v6" /></>,
  folder: <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  lock: <><rect x="5.5" y="10.5" width="13" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  clock: <><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></>,
  battery: <><rect x="3.5" y="8" width="15" height="8" rx="2" /><path d="M21 11v2" /><rect x="5.5" y="10" width="8" height="4" rx=".8" fill="currentColor" stroke="none" /></>,
  doc: <><path d="M6.5 3.5h7l4 4v12a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z" /><path d="M13.5 3.5v4h4M8.5 12h7M8.5 15.5h7" /></>,
  cloud: <path d="M7 18.5a4 4 0 0 1-.6-8 5.5 5.5 0 0 1 10.6-1.3 4.6 4.6 0 0 1 .4 9.3H7Z" />,
  note: <><rect x="5" y="3.5" width="14" height="17" rx="2.2" /><path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" /></>,
  calendar: <><rect x="4" y="5.5" width="16" height="14.5" rx="2.3" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  photos: <><rect x="6.5" y="6.5" width="14" height="13" rx="2.2" /><path d="M3.5 15.5v-9a3 3 0 0 1 3-3h10" /><path d="m7 17.5 4-4 3 3 2-2 4 4" /></>,
  widget: <><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><rect x="7" y="7" width="4" height="4" rx="1" /><rect x="13" y="7" width="4" height="4" rx="1" /><rect x="7" y="13" width="10" height="4" rx="1" /></>,
  person: <><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6" /></>,
  logout: <><path d="M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10" /><path d="M14.5 8 18.5 12l-4 4M18.5 12H9.5" /></>,
  shield: <path d="M12 3.5 5 6v5.5c0 4.3 3 7.6 7 9 4-1.4 7-4.7 7-9V6l-7-2.5Z" />,
  globe: <><circle cx="12" cy="12" r="8" /><path d="M4 12h16M12 4c2.2 2.3 3.3 5 3.3 8s-1.1 5.7-3.3 8c-2.2-2.3-3.3-5-3.3-8S9.8 6.3 12 4Z" /></>,
  play: <path d="M8 5.5v13l10.5-6.5L8 5.5Z" />,
  pause: <path d="M8.5 5.5v13M15.5 5.5v13" />,
  download: <><path d="M12 4.5v10.5M7.5 11l4.5 4.5 4.5-4.5" /><path d="M5 19.5h14" /></>,
  share: <><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M8.5 11.5H7a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4.5a2 2 0 0 0-2-2h-1.5" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7L11.8 6.5" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2" /></>,
  trophy: <><path d="M8 4.5h8v5a4 4 0 0 1-8 0v-5Z" /><path d="M8 6.5H5a3 3 0 0 0 3 4M16 6.5h3a3 3 0 0 1-3 4M12 13.5v3.5M8.5 20h7M9.5 17h5" /></>,
  qr: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 20h1M20 14v1" /></>,
  pencil: <><path d="m15.5 5 3.5 3.5L9 18.5l-4.5 1 1-4.5L15.5 5Z" /><path d="m13.5 7 3.5 3.5" /></>,
  table: <><rect x="3.5" y="5" width="17" height="14" rx="2.2" /><path d="M3.5 10h17M3.5 14.5h17M9.5 10v9" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></>,
  ellipsis: <path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="2.6" />,
  menu: <path d="M4.5 7h15M4.5 12h15M4.5 17h15" />,
  presentation: <><rect x="3.5" y="4.5" width="17" height="11.5" rx="2" /><path d="M12 16v3.5M8.5 20h7" /></>,
  app: <><rect x="4.5" y="4.5" width="15" height="15" rx="4" /><path d="M9 12h6M12 9v6" /></>,
  convert: <><path d="M5 9.5a7 7 0 0 1 12.3-3.2L19 8" /><path d="M19 4v4h-4" /><path d="M19 14.5a7 7 0 0 1-12.3 3.2L5 16" /><path d="M5 20v-4h4" /></>,
  survey: <><rect x="5.5" y="4.5" width="13" height="16" rx="2" /><path d="M9 4.5V3.5h6v1M8.5 10h1M11.5 10h4M8.5 14h1M11.5 14h4" /></>,
  livingdoc: <><path d="M6.5 3.5h7l4 4v4" /><path d="M5.5 4.5v15a1 1 0 0 0 1 1h5" /><circle cx="16" cy="16" r="3.5" /><path d="m18.5 18.5 2 2" /></>,
  bell: <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  heart: <path d="M12 19.5s-7.5-4.4-7.5-9.7A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6c0 5.3-7.5 9.7-7.5 9.7Z" />,
  brain: <><path d="M9.5 4.5a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 5 1.5V6a2.5 2.5 0 0 0-2-1.5Z" /><path d="M14.5 4.5a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-5 1.5V6a2.5 2.5 0 0 1 2-1.5Z" /></>,
  child: <><circle cx="12" cy="6.5" r="2.5" /><path d="M7 11.5h10M12 9v6.5M12 15.5l-3 4.5M12 15.5l3 4.5" /></>,
  gauge: <><path d="M4.5 16a7.5 7.5 0 1 1 15 0" /><path d="m12 16 3.5-4.5" /></>,
  text: <path d="M5 6.5h14M12 6.5V19M9 19h6" />,
  circleDot: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></>,
  keyboard: <><rect x="3" y="6.5" width="18" height="11" rx="2" /><path d="M6.5 10h1M10 10h1M13.5 10h1M17 10h.5M7.5 14h9" /></>,
  attach: <path d="m19 11.5-7.3 7.3a4.5 4.5 0 0 1-6.4-6.4l7.6-7.6a3 3 0 0 1 4.3 4.3l-7.5 7.5a1.5 1.5 0 0 1-2.1-2.1l6.9-6.9" />,
  info: <><circle cx="12" cy="12" r="8" /><path d="M12 11v5M12 8h.01" /></>,
};

export function Icon({ name, size = 22, stroke = 1.5, className = "", style }) {
  return (
    <svg
      className={"sm-icon " + className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
    >
      {P[name] || P.sparkle}
    </svg>
  );
}

/** Symbol je Modellstufe. */
export const TIER_ICON = { mini: "feather", go: "bolt", standard: "sparkle", pro: "star", ultra: "crown" };
