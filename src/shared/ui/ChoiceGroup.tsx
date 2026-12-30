import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { mixedStartValue } from './mixedValues'
import './choiceGroup.css'

export interface Choice<T extends string> {
  readonly value: T
  /** What the option shows: a short name for a segment or a grid tile, the name of a card. */
  readonly label: ReactNode
  /** The accessible name when the shown label is a short form (such as "TL" for "Top left"). */
  readonly ariaLabel?: string
  /** A card's second line. */
  readonly description?: ReactNode
  readonly disabled?: boolean
}

export interface ChoiceSection<T extends string> {
  readonly label?: string
  readonly options: readonly Choice<T>[]
}

/**
 * One choice out of a few, as real radio buttons styled three ways:
 * - `segment`: a row of short options on a sunken base, the chosen one in the accent;
 * - `grid`: tiles in `columns` columns, in one or more labelled `sections` (such as top and front legend
 *   positions), the chosen one lavender with an accent edge;
 * - `cards`: a column of cards with a name and a description, chosen anywhere on the card.
 *
 * `mixed` lists the values a multi-selection holds when they differ: nothing is chosen, each held value
 * gets a dot, the group says "Mixed values", and the keyboard starts from the most common value.
 */
export function ChoiceGroup<T extends string>({ variant, label, hideLabel = false, value, options, sections, columns = 3,
  mixed, disabled = false, onChange, className = '' }: {
  variant: 'segment' | 'grid' | 'cards'
  label: string
  /** Keeps the legend for screen readers only, where a heading right above already says the same. */
  hideLabel?: boolean
  value: T | undefined
  options?: readonly Choice<T>[]
  sections?: readonly ChoiceSection<T>[]
  columns?: number
  mixed?: readonly T[]
  disabled?: boolean
  onChange: (value: T) => void
  className?: string
}) {
  const { t } = useTranslation()
  const name = useId()
  const mixedId = useId()
  const isMixed = mixed !== undefined && new Set(mixed).size > 1
  const start = isMixed ? mixedStartValue(mixed) : undefined
  const groups = sections ?? [{ options: options ?? [] }]
  const all = groups.flatMap(group => group.options)
  // With nothing chosen, Tab lands on the most common held value, and the arrow keys move from there.
  const tabStop = isMixed ? start : all.some(option => option.value === value) ? undefined : all[0]?.value
  return <fieldset className={`choice-group choice-group-${variant} ${className}`.trim()} disabled={disabled}
    data-mixed={isMixed || undefined} aria-describedby={isMixed ? mixedId : undefined}>
    <legend className={hideLabel ? 'choice-visually-hidden' : 'choice-group-label'}>{label}</legend>
    {groups.map((group, index) => <div key={index} className="choice-section">
      {group.label && <span className="choice-section-label" aria-hidden="true">{group.label}</span>}
      <div className="choice-options" style={variant === 'grid' ? { '--choice-columns': columns } as React.CSSProperties : undefined}>
        {group.options.map(option => {
          const held = isMixed && mixed.includes(option.value)
          return <label key={option.value} className="choice" data-held={held || undefined} data-disabled={option.disabled || undefined}>
            <input type="radio" name={name} value={option.value} checked={!isMixed && value === option.value} disabled={option.disabled}
              aria-label={option.ariaLabel} tabIndex={tabStop === undefined ? undefined : tabStop === option.value ? 0 : -1}
              onChange={() => onChange(option.value)} />
            <span className="choice-text"><span className="choice-name">{option.label}</span>
              {option.description && <small className="choice-description">{option.description}</small>}</span>
            {held && <i className="choice-dot" aria-hidden="true" />}
          </label>
        })}
      </div>
    </div>)}
    {isMixed && <span id={mixedId} className="choice-visually-hidden">{t('common.states.mixed')}</span>}
  </fieldset>
}
