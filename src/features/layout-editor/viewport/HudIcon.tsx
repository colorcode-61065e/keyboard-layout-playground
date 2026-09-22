import { StudioIcon, type StudioIconName } from '../../../shared/ui/StudioIcon'

export { StudioIcon as HudIcon } from '../../../shared/ui/StudioIcon'

export function HudIconButton({ label, icon, ...props }: {
  label: string; icon: StudioIconName
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <span className="hud-icon-slot"><button type="button" aria-label={label} {...props}>
    <StudioIcon name={icon}/></button><span className="hud-tooltip" aria-hidden="true">{label}</span></span>
}
