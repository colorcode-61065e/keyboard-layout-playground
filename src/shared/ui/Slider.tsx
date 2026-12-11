import { useEffect, useRef, useState } from 'react'
import { mixedStartValue } from './mixedValues'
import './slider.css'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))


/**
 * A slider: a 4px line, coloured with the accent from `origin` (or `min`) to the thumb, a 20px thumb, and a
 * 48px touch height. With `ticks`, a mark sits under each step (for a few whole steps, such as 1–9).
 *
 * What takes input is a real `<input type="range">`, transparent over the drawn line, so every pointer,
 * keyboard and screen reader (swipes with VoiceOver and TalkBack included) moves it as a native slider.
 * Its `input` events go to `onInput` (a drag shows each position at once) and its `change` event to
 * `onCommit`: once when a drag ends, once per key press. Escape during a drag, or a lost pointer, cancels it
 * (`onCancel`).
 *
 * `value` places the drawn thumb and may be any number, even off the steps (3.5): it is shown as it is and
 * never rewritten until the person moves the slider. `inherited` draws an unset value: a hollow thumb at the
 * value that applies instead, and no colour on the line. `mixed` draws several values at once (a
 * multi-selection): no thumb and no colour, and a dot under the line at each value; moving starts from the
 * most common value.
 */
export function Slider({ label, labelledBy, min, max, step = 1, value, origin, inherited = false, mixed,
  ticks = false, disabled = false, valueText, onInput, onCommit, onCancel, trackBackground, thumbColor, className = '' }: {
  label?: string
  labelledBy?: string
  min: number
  max: number
  /** Arrow keys move one step; Page Up / Page Down follow the browser's own range step. */
  step?: number
  value: number
  origin?: number
  inherited?: boolean
  mixed?: readonly number[]
  ticks?: boolean
  disabled?: boolean
  valueText: (value: number | undefined) => string
  onInput?: (value: number) => void
  onCommit: (value: number) => void
  onCancel?: () => void
  /** Draws the whole line with this background (a colour gradient), with no accent part. */
  trackBackground?: string
  thumbColor?: string
  className?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [dragged, setDragged] = useState<number>()
  const dragging = useRef(false)
  const cancelled = useRef(false)
  const live = useRef({ value, inherited, mixed, onInput, onCommit, onCancel })
  useEffect(() => { live.current = { value, inherited, mixed, onInput, onCommit, onCancel } })
  const isMixed = mixed !== undefined && mixed.length > 0 && dragged === undefined
  const start = mixed !== undefined && mixed.length > 0 ? mixedStartValue(mixed) ?? value : value
  const shown = dragged ?? start
  const ratio = (number: number) => (clamp(number, min, max) - min) / (max - min)
  const from = ratio(origin ?? min)
  const to = ratio(shown)
  const filled = trackBackground === undefined && !isMixed && (!inherited || dragged !== undefined)

  useEffect(() => {
    const element = input.current
    if (!element) return
    const changed = () => {
      const next = Number(element.value)
      setDragged(undefined)
      if (cancelled.current) { cancelled.current = false; return }
      if (next !== live.current.value || live.current.inherited || live.current.mixed !== undefined) live.current.onCommit(next)
      else live.current.onCancel?.()
    }
    // React's onChange fires on every input event; the commit waits for the native change event.
    element.addEventListener('change', changed)
    return () => element.removeEventListener('change', changed)
  }, [])

  return <div className={`slider${inherited && dragged === undefined ? ' slider-inherited' : ''}${isMixed ? ' slider-mixed' : ''}${disabled ? ' slider-disabled' : ''} ${className}`.trim()}
    style={{ '--slider-from': `${Math.min(from, to) * 100}%`, '--slider-to': `${Math.max(from, to) * 100}%`,
      '--slider-thumb': `${to * 100}%`, ...(thumbColor ? { '--slider-thumb-color': thumbColor } : {}) } as React.CSSProperties}>
    <input ref={input} type="range" className="slider-input" min={min} max={max} step={step}
      value={String(shown)} disabled={disabled} aria-label={label} aria-labelledby={labelledBy}
      aria-valuetext={valueText(isMixed ? undefined : shown)}
      onChange={event => {
        // React calls this for the native change event too; that one commits, in the listener above.
        if (cancelled.current || event.nativeEvent.type === 'change') return
        const next = Number(event.currentTarget.value)
        setDragged(next)
        live.current.onInput?.(next)
      }}
      onPointerDown={() => { dragging.current = true; cancelled.current = false }}
      onPointerUp={() => { dragging.current = false }}
      onPointerCancel={() => {
        if (!dragging.current) return
        dragging.current = false
        cancelled.current = true
        setDragged(undefined)
        live.current.onCancel?.()
      }}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !dragging.current || dragged === undefined) return
        event.preventDefault()
        cancelled.current = true
        setDragged(undefined)
        live.current.onCancel?.()
      }} />
    <div className="slider-track" style={trackBackground ? { background: trackBackground } : undefined} aria-hidden="true">
      {filled && <span className="slider-fill" />}
      {ticks && <span className="slider-ticks">
        {Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) =>
          <i key={index} style={{ left: `${index / Math.round((max - min) / step) * 100}%` }} />)}</span>}
      {isMixed && <span className="slider-dots">
        {[...new Set(mixed)].map(item => <i key={item} style={{ left: `${ratio(item) * 100}%` }} />)}</span>}
      {!isMixed && <span className="slider-thumb" />}
    </div>
  </div>
}
