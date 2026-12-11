import { useRef, useState } from 'react'
import './slider.css'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/**
 * A slider: a 4px line, coloured with the accent from `origin` (or `min`) to the thumb, a 20px thumb, and a
 * 48px touch height. With `ticks`, a mark sits under each step (for a few whole steps, such as 1–9).
 *
 * `value` places the thumb and may be any number, even off the steps or outside the range (it is never
 * rewritten until the person moves the thumb). `inherited` draws an unset value: a hollow thumb at the
 * value that applies instead, and no colour on the line.
 *
 * Dragging calls `onInput` for each position, so the caller can show it at once, and `onCommit` once when
 * the pointer lifts: one change for the whole drag. Escape or a lost pointer cancels the drag
 * (`onCancel`). The arrow keys move one step and Page Up / Page Down `pageStep`; each key press commits.
 * Screen readers hear `valueText`, such as "-15°".
 */
export function Slider({ label, labelledBy, min, max, step = 1, pageStep = step * 10, value, origin, inherited = false,
  ticks = false, disabled = false, valueText, onInput, onCommit, onCancel, className = '' }: {
  label?: string
  labelledBy?: string
  min: number
  max: number
  step?: number
  pageStep?: number
  value: number
  origin?: number
  inherited?: boolean
  ticks?: boolean
  disabled?: boolean
  valueText: (value: number) => string
  onInput?: (value: number) => void
  onCommit: (value: number) => void
  onCancel?: () => void
  className?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const drag = useRef<number | undefined>(undefined)
  const [dragged, setDragged] = useState<number>()
  const shown = dragged ?? value
  const snap = (raw: number) => {
    const stepped = min + Math.round((raw - min) / step) * step
    // Steps like 0.1 leave float noise; keep as many decimals as the step has.
    const decimals = (String(step).split('.')[1] ?? '').length
    return clamp(Number(stepped.toFixed(decimals)), min, max)
  }
  const at = (clientX: number) => {
    const rect = track.current!.getBoundingClientRect()
    return snap(min + (rect.width > 0 ? (clientX - rect.left) / rect.width : 0) * (max - min))
  }
  const ratio = (number: number) => (clamp(number, min, max) - min) / (max - min)
  const from = ratio(origin ?? min)
  const to = ratio(shown)
  const filled = !inherited || dragged !== undefined
  const finish = (target: HTMLDivElement, pointerId: number) => {
    drag.current = undefined
    if (target.hasPointerCapture?.(pointerId)) target.releasePointerCapture(pointerId)
  }
  const keydown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && dragged !== undefined) {
      event.preventDefault()
      drag.current = undefined
      setDragged(undefined)
      onCancel?.()
      return
    }
    // From a value off the steps, the first step lands on the nearest step that way.
    const base = snap(shown)
    const next = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? (base > shown ? base : snap(base + step))
      : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? (base < shown ? base : snap(base - step))
        : event.key === 'PageUp' ? snap(shown + pageStep)
          : event.key === 'PageDown' ? snap(shown - pageStep)
            : event.key === 'Home' ? min : event.key === 'End' ? max : undefined
    if (next === undefined || disabled) return
    event.preventDefault()
    if (next !== value || inherited) onCommit(next)
  }
  return <div className={`slider${inherited && dragged === undefined ? ' slider-inherited' : ''}${disabled ? ' slider-disabled' : ''} ${className}`.trim()}
    role="slider" tabIndex={disabled ? -1 : 0} aria-label={label} aria-labelledby={labelledBy}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={shown} aria-valuetext={valueText(shown)} aria-disabled={disabled || undefined}
    style={{ '--slider-from': `${Math.min(from, to) * 100}%`, '--slider-to': `${Math.max(from, to) * 100}%`,
      '--slider-thumb': `${to * 100}%` } as React.CSSProperties}
    onKeyDown={keydown}
    onPointerDown={event => {
      if (disabled || event.button !== 0) return
      drag.current = event.pointerId
      event.currentTarget.setPointerCapture?.(event.pointerId)
      event.currentTarget.focus({ preventScroll: true })
      event.preventDefault()
      const next = at(event.clientX)
      setDragged(next)
      onInput?.(next)
    }}
    onPointerMove={event => {
      if (drag.current !== event.pointerId) return
      const next = at(event.clientX)
      if (next === dragged) return
      setDragged(next)
      onInput?.(next)
    }}
    onPointerUp={event => {
      if (drag.current !== event.pointerId) return
      const next = at(event.clientX)
      finish(event.currentTarget, event.pointerId)
      setDragged(undefined)
      if (next !== value || inherited) onCommit(next)
      else onCancel?.()
    }}
    onPointerCancel={event => {
      if (drag.current !== event.pointerId) return
      finish(event.currentTarget, event.pointerId)
      setDragged(undefined)
      onCancel?.()
    }}>
    <div ref={track} className="slider-track">
      {filled && <span className="slider-fill" aria-hidden="true" />}
      {ticks && <span className="slider-ticks" aria-hidden="true">
        {Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) =>
          <i key={index} style={{ left: `${index / Math.round((max - min) / step) * 100}%` }} />)}</span>}
      <span className="slider-thumb" aria-hidden="true" />
    </div>
  </div>
}
