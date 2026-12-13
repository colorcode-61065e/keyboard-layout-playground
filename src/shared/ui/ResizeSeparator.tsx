import { useRef } from 'react'
import type { SplitPosition } from './useSplitPosition'
import './resizeSeparator.css'

const STEP = .02
const PAGE_STEP = .1

/**
 * The grip between two panes (the APG window splitter): a focusable separator named after the primary pane
 * (`labelledBy`), whose value is that pane's share in percent. It moves by dragging, by the arrow keys
 * along its axis, by Page Up / Page Down in larger steps, and to either end with Home / End.
 */
export function ResizeSeparator({ split, labelledBy, controls, className = '' }: {
  split: SplitPosition
  labelledBy: string
  controls: string
  className?: string
}) {
  const drag = useRef<number | undefined>(undefined)
  const horizontal = split.orientation === 'horizontal'
  const keydown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const back = horizontal ? 'ArrowUp' : 'ArrowLeft'
    const forward = horizontal ? 'ArrowDown' : 'ArrowRight'
    const next = event.key === back ? split.fraction - STEP
      : event.key === forward ? split.fraction + STEP
        : event.key === 'PageUp' ? split.fraction - PAGE_STEP
          : event.key === 'PageDown' ? split.fraction + PAGE_STEP
            : event.key === 'Home' ? split.min
              : event.key === 'End' ? split.max : undefined
    if (next === undefined) return
    event.preventDefault()
    split.set(next)
  }
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current !== event.pointerId) return
    const next = split.fractionAt({ x: event.clientX, y: event.clientY })
    if (next !== undefined) split.set(next)
  }
  const end = (event: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current !== event.pointerId) return
    drag.current = undefined
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  return <div className={`resize-separator resize-separator-${split.orientation} ${className}`.trim()} role="separator"
    tabIndex={0} aria-orientation={split.orientation} aria-labelledby={labelledBy} aria-controls={controls}
    aria-valuenow={Math.round(split.fraction * 100)} aria-valuemin={Math.round(split.min * 100)} aria-valuemax={Math.round(split.max * 100)}
    onKeyDown={keydown}
    onPointerDown={event => {
      if (event.button !== 0) return
      drag.current = event.pointerId
      event.currentTarget.setPointerCapture?.(event.pointerId)
      event.preventDefault()
    }}
    onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
    <span className="resize-separator-handle" aria-hidden="true" />
  </div>
}
