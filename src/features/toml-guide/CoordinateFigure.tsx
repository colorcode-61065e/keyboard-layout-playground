import { useId } from 'react'
import { useTranslation } from 'react-i18next'

// One u on the figure. The figure is a fixed drawing, not a layout rendering.
const U = 60
const COLUMNS = 5
const ROWS = 3
const KEY = { x: 2 * U, y: 1 * U }

function Lines({ text, x, y, anchor, className }: { text: string; x: number; y: number; anchor: 'start' | 'middle' | 'end'; className?: string }) {
  return <text x={x} y={y} textAnchor={anchor} className={className}>
    {text.split('\n').map((line, index) => <tspan key={index} x={x} dy={index === 0 ? 0 : '1.25em'}>{line}</tspan>)}
  </text>
}

/** The KLP TOML coordinate system: origin top left, x right, y down, positions at the top-left corner, clockwise rotation. */
export function CoordinateFigure() {
  const { t } = useTranslation()
  const arrow = 'toml-guide-axis-arrow-' + useId().replace(/:/g, '')
  const turn = 'toml-guide-turn-arrow-' + useId().replace(/:/g, '')
  // The key turned 20 degrees clockwise around its top-left corner, the same pivot the previews mark
  // with a dot, and an arc just past its right edge showing the direction of positive angles.
  const turned = 20
  const radius = U + 18
  const point = (degrees: number) => ({ x: KEY.x + radius * Math.cos(degrees * Math.PI / 180), y: KEY.y + radius * Math.sin(degrees * Math.PI / 180) })
  const from = point(4)
  const to = point(32)
  return <figure className="toml-guide-coordinates">
    <svg viewBox="-62 -30 404 272" role="img" aria-label={t('tomlGuide.units.figure.label')}>
      <defs>
        <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" className="toml-guide-figure-axis-head" />
        </marker>
        <marker id={turn} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" className="toml-guide-figure-turn-head" />
        </marker>
      </defs>
      <g className="toml-guide-figure-grid">
        {Array.from({ length: COLUMNS + 1 }, (_, index) => <line key={'x' + index} x1={index * U} y1={0} x2={index * U} y2={ROWS * U} />)}
        {Array.from({ length: ROWS + 1 }, (_, index) => <line key={'y' + index} x1={0} y1={index * U} x2={COLUMNS * U} y2={index * U} />)}
      </g>
      <line className="toml-guide-figure-axis" x1={0} y1={0} x2={COLUMNS * U + 30} y2={0} markerEnd={`url(#${arrow})`} />
      <line className="toml-guide-figure-axis" x1={0} y1={0} x2={0} y2={ROWS * U + 36} markerEnd={`url(#${arrow})`} />
      <text className="toml-guide-figure-label toml-guide-figure-axis-label" x={COLUMNS * U + 30} y={-12} textAnchor="end">{t('tomlGuide.units.figure.x')}</text>
      <text className="toml-guide-figure-label toml-guide-figure-axis-label" x={8} y={ROWS * U + 32}>{t('tomlGuide.units.figure.y')}</text>
      <circle className="toml-guide-figure-origin" cx={0} cy={0} r={4} />
      <text className="toml-guide-figure-label toml-guide-figure-code" x={-8} y={-8} textAnchor="end">[0, 0]</text>

      <rect className="toml-guide-figure-key" x={KEY.x} y={KEY.y} width={U} height={U} rx={6} />
      <text className="toml-guide-figure-label toml-guide-figure-code" x={KEY.x - 8} y={KEY.y - 9} textAnchor="end">start = [2, 1]</text>

      <g className="toml-guide-figure-dimension">
        <line x1={KEY.x} y1={KEY.y + U + 30} x2={KEY.x + U} y2={KEY.y + U + 30} />
        <line x1={KEY.x} y1={KEY.y + U + 24} x2={KEY.x} y2={KEY.y + U + 36} />
        <line x1={KEY.x + U} y1={KEY.y + U + 24} x2={KEY.x + U} y2={KEY.y + U + 36} />
      </g>
      <text className="toml-guide-figure-label toml-guide-figure-code" x={KEY.x + U / 2} y={KEY.y + U + 52} textAnchor="middle">1u = 19.05mm</text>

      <rect className="toml-guide-figure-turned" x={KEY.x} y={KEY.y} width={U} height={U} rx={6}
        transform={`rotate(${turned} ${KEY.x} ${KEY.y})`} />
      <path className="toml-guide-figure-turn" d={`M ${from.x} ${from.y} A ${radius} ${radius} 0 0 1 ${to.x} ${to.y}`} markerEnd={`url(#${turn})`} />
      <Lines className="toml-guide-figure-label" text={t('tomlGuide.units.figure.rotation')} x={KEY.x + radius + 10} y={KEY.y + 40} anchor="start" />
      <circle className="toml-guide-figure-corner" cx={KEY.x} cy={KEY.y} r={5} />
    </svg>
    <figcaption className="toml-guide-figure-legend">
      <svg viewBox="0 0 28 8" width="28" height="8" aria-hidden="true" focusable="false">
        <line className="toml-guide-figure-turned" x1={1} y1={4} x2={27} y2={4} />
      </svg>
      {t('tomlGuide.units.figure.legend')}
    </figcaption>
  </figure>
}
