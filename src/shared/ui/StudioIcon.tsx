export type StudioIconName = 'zoom-in' | 'zoom-out' | 'fit' | 'undo' | 'redo'
  | 'duplicate' | 'copy' | 'paste' | 'delete' | 'menu' | 'info' | 'close'
  | 'pointer' | 'multi-select' | 'pan' | 'more' | 'chevron-up' | 'chevron-down' | 'chevron-right'
  | 'keyboard' | 'book' | 'code' | 'file' | 'layers' | 'folder' | 'download' | 'help' | 'external'
  | 'plus' | 'minus' | 'reset' | 'tag' | 'sliders' | 'settings' | 'check-circle' | 'alert-circle' | 'list' | 'search' | 'back'

/**
 * Decorative Studio chrome icon; the containing control supplies its accessible name.
 * Every icon is drawn with a 2px line on a 24px grid. Icon-only buttons use 24px; icons beside text use 18–20px.
 */
export function StudioIcon({ name, size = 24 }: { name: StudioIconName; size?: 18 | 20 | 24 }) {
  // The stroke scales with the icon, so it is set in grid units to stay 2px on screen.
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} focusable="false"
    fill="none" stroke="currentColor" strokeWidth={2 * 24 / size} strokeLinecap="round" strokeLinejoin="round">
    {name === 'zoom-in' || name === 'zoom-out' ? <><circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5M7 10h6"/>{name === 'zoom-in' && <path d="M10 7v6"/>}</> : null}
    {name === 'fit' && <path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"/>}
    {name === 'undo' && <path d="M9 7 4 11l5 4M4 11h10a6 6 0 0 1 6 6"/>}
    {name === 'redo' && <path d="m15 7 5 4-5 4m5-4H10a6 6 0 0 0-6 6"/>}
    {name === 'copy' && <><rect x="8" y="7" width="12" height="13" rx="1"/><path d="M5 16H4V4h12v1"/></>}
    {name === 'duplicate' && <><rect x="8" y="7" width="12" height="13" rx="1"/><path d="M5 16H4V4h12v1M14 10.5v6m-3-3h6"/></>}
    {name === 'paste' && <><path d="M8 5H5v16h14V5h-3M9 3h6v4H9z"/><path d="M9 12h6m-6 4h5"/></>}
    {name === 'delete' && <><path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"/></>}
    {name === 'menu' && <path d="M4 6h16M4 12h16M4 18h16"/>}
    {name === 'info' && <><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></>}
    {name === 'close' && <path d="M6 6l12 12M18 6 6 18"/>}
    {name === 'back' && <path d="M20 12H4m7-7-7 7 7 7"/>}
    {name === 'pointer' && <path d="M5 4l5.5 15 2.3-6.2L19 10.5z"/>}
    {name === 'multi-select' && <path d="M4 7V4h3M11 4h2M17 4h3v3M20 11v2M20 17v3h-3M13 20h-2M7 20H4v-3M4 13v-2M12 9v6M9 12h6"/>}
    {name === 'pan' && <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>}
    {name === 'more' && <path d="M12 5h.01M12 12h.01M12 19h.01" strokeWidth={3 * 24 / size}/>}
    {name === 'chevron-up' && <path d="m6 15 6-6 6 6"/>}
    {name === 'chevron-down' && <path d="m6 9 6 6 6-6"/>}
    {name === 'chevron-right' && <path d="m9 6 6 6-6 6"/>}
    {name === 'keyboard' && <><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M17 10h.01M8 14h8"/></>}
    {name === 'book' && <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/>}
    {name === 'code' && <path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>}
    {name === 'file' && <path d="M14 3H6v18h12V7zM14 3v4h4"/>}
    {name === 'layers' && <path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5"/>}
    {name === 'folder' && <path d="M3 6.5V19h18V8.5h-9l-2-2z"/>}
    {name === 'download' && <path d="M12 4v11m-5-5 5 5 5-5M4 20h16"/>}
    {name === 'help' && <><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01"/></>}
    {name === 'external' && <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>}
    {name === 'plus' && <path d="M12 5v14M5 12h14"/>}
    {name === 'minus' && <path d="M5 12h14"/>}
    {name === 'reset' && <path d="M4 5v5h5M5.5 15a7 7 0 1 0 1.2-7.6L4 10"/>}
    {name === 'tag' && <><path d="M3 12V3h9l9 9-9 9z"/><path d="M7.5 7.5h.01"/></>}
    {name === 'settings' && <><path d="M9.87 5.02L10.35 2.64L13.65 2.64L14.13 5.02A7.3 7.3 0 0 1 15.43 5.55L17.45 4.22L19.78 6.55L18.45 8.57A7.3 7.3 0 0 1 18.98 9.87L21.36 10.35L21.36 13.65L18.98 14.13A7.3 7.3 0 0 1 18.45 15.43L19.78 17.45L17.45 19.78L15.43 18.45A7.3 7.3 0 0 1 14.13 18.98L13.65 21.36L10.35 21.36L9.87 18.98A7.3 7.3 0 0 1 8.57 18.45L6.55 19.78L4.22 17.45L5.55 15.43A7.3 7.3 0 0 1 5.02 14.13L2.64 13.65L2.64 10.35L5.02 9.87A7.3 7.3 0 0 1 5.55 8.57L4.22 6.55L6.55 4.22L8.57 5.55A7.3 7.3 0 0 1 9.87 5.02z"/><circle cx="12" cy="12" r="3"/></>}
    {name === 'check-circle' && <><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/></>}
    {name === 'alert-circle' && <><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></>}
    {name === 'search' && <><circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4.5 4.5"/></>}
    {name === 'list' && <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>}
    {name === 'sliders' && <path d="M4 6h9m4 0h3M4 12h3m4 0h9M4 18h11m4 0h1M15 4v4M9 10v4M17 16v4"/>}
  </svg>
}
