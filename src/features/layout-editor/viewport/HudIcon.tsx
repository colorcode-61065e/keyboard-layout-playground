type IconName = 'zoom-in' | 'zoom-out' | 'fit' | 'undo' | 'redo' | 'duplicate' | 'copy' | 'paste' | 'delete'

export function HudIcon({ name }: { name: IconName }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" {...common}>
    {name === 'zoom-in' || name === 'zoom-out' ? <><circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5M7 10h6"/>{name === 'zoom-in' && <path d="M10 7v6"/>}</> : null}
    {name === 'fit' && <path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"/>}
    {name === 'undo' && <path d="M9 7 4 11l5 4M4 11h10a6 6 0 0 1 6 6"/>}
    {name === 'redo' && <path d="m15 7 5 4-5 4m5-4H10a6 6 0 0 0-6 6"/>}
    {name === 'copy' && <><rect x="8" y="7" width="12" height="13" rx="1"/><path d="M5 16H4V4h12v1"/></>}
    {name === 'duplicate' && <><rect x="8" y="7" width="12" height="13" rx="1"/><path d="M5 16H4V4h12v1M14 9v6m-3-3h6"/></>}
    {name === 'paste' && <><path d="M8 5H5v16h14V5h-3M9 3h6v4H9z"/><path d="M9 12h6m-6 4h5"/></>}
    {name === 'delete' && <><path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"/></>}
  </svg>
}

export function HudIconButton({ label, icon, ...props }: {
  label: string; icon: IconName
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <span className="hud-icon-slot"><button type="button" aria-label={label} {...props}>
    <HudIcon name={icon}/></button><span className="hud-tooltip" aria-hidden="true">{label}</span></span>
}
