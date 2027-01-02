import type { LifecycleGroupActions } from '../lifecycle/useKeyLifecycle'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyboardLayout, KeyGroup, KeyTag } from '../../../core/model/layout'
import { isCanonicalColor } from '../../../core/validation/layout'
import { ColorPickerTrigger } from '../inspector/StudioColorPicker'
import type { ValidationIssue } from '../../../core/validation/layout'
import { acceptDraft, cancelDraft, createFieldDraft, failDraft, hasEditToCancel, typeInDraft } from '../inspector/draft'
import { assignGroup, createGroup, createTag, deleteGroup, deleteTag, memberKeyIds, nextGroupDraft,
  nextTagDraft, selectEntityMembers, setEntityColor, setEntityName, setTagMembership, tagMembershipState } from './entityOperations'
import type { EntityFocus, EntityKind } from './entityOperations'
import { entityWarnings, INITIAL_ENTITIES_STATE, openEntity, reconcileEntitiesState, visibleEntities,
  type EntitiesInspectorState, type EntityListOpen } from './entityInspectorState'
import { InspectorAccordion } from '../inspector/InspectorAccordion'
import { scrollItemToTop } from '../inspector/accordionScroll'
import { GROUP_COLOR_PRESETS } from './tokens'
import { groupMembershipLabel, missingGroupMembershipLabel } from './membershipPresentation'
import { layoutItems } from '../../../core/model/items'
import { countParts, itemIdsText } from '../../../shared/i18n/itemCount'
import { useTranslation } from 'react-i18next'
import { StudioIcon } from '../../../shared/ui/StudioIcon'
import '../../../shared/i18n/i18n'

type Commit = (operation: DocumentOperation) => DocumentTransactionStatus

function entityLabel(entity: KeyGroup | KeyTag, unnamed = '(unnamed)'): string {
  return entity.name === '' ? unnamed : entity.name
}

function EntityDraftField({ label, value, disabled, discardBlur, commit }: {
  label: string
  value: string
  disabled: boolean
  discardBlur: React.RefObject<boolean>
  commit: (value: string) => DocumentTransactionStatus
}) {
  const [draft, setDraft] = useState(() => createFieldDraft(value))
  const attempt = () => {
    if (!draft.dirty || disabled || discardBlur.current) return
    const status = commit(draft.value)
    if (status === 'rejected') setDraft(failDraft(draft, 'This value cannot be committed.'))
    else setDraft(status === 'noop' ? createFieldDraft(value) : acceptDraft(draft))
  }
  return <label className="inspector-field"><span>{label}</span><input aria-label={label} value={draft.value}
    disabled={disabled} aria-invalid={!!draft.error || undefined}
    onChange={event => setDraft(typeInDraft(draft, event.target.value))} onBlur={event => {
      if (event.relatedTarget instanceof Element && event.relatedTarget.closest('[data-inspector-navigation]')) return
      attempt()
    }}
    onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); attempt() }
      else if (event.key === 'Escape' && hasEditToCancel(draft)) { event.preventDefault(); setDraft(cancelDraft(draft)) }
    }} />{draft.error && <small className="inspector-field-error">{draft.error}</small>}</label>
}

function EntityColorField({ kind, id, value, disabled, discardBlur, commit }: {
  kind: EntityKind
  id: string
  value: string
  disabled: boolean
  discardBlur: React.RefObject<boolean>
  commit: Commit
}) {
  const { t } = useTranslation()
  const run = (color: string) => commit(setEntityColor(kind, id, color))
  return <div className="entity-color-editor">
    {kind === 'group' && <><div className="entity-color-presets" role="group" aria-label={t('entities.colorPresets')}>
      {GROUP_COLOR_PRESETS.map(preset => { const name = t(`entities.colors.${preset.id}`); return <button key={preset.id} type="button" aria-label={t('entities.setColorPreset', { name, color: preset.color })}
        title={`${name} ${preset.color}`} aria-pressed={value === preset.color} disabled={disabled} style={{ '--entity-color': preset.color } as React.CSSProperties}
        onClick={() => run(preset.color)}><span aria-hidden="true" /></button> })}</div>
      {!GROUP_COLOR_PRESETS.some(preset => preset.color === value) && <small className="entity-custom-color">
        {isCanonicalColor(value) ? t('entities.currentCustomColor') : t('entities.currentInvalidColor')}</small>}</>}
    <div className="inspector-color-field"><EntityDraftField key={`${kind}:${id}:${value}`} label={t('entities.color')} value={value}
      disabled={disabled} discardBlur={discardBlur} commit={run} />
      {isCanonicalColor(value) && <ColorPickerTrigger value={value} disabled={disabled}
        ariaLabel={t('entities.colorPicker', { kind: t(`entities.${kind}`) })} commit={run} />}</div>
  </div>
}

function TriStateTag({ layout, selectedKeyIds, tag, disabled, commit }: {
  layout: KeyboardLayout
  selectedKeyIds: readonly string[]
  tag: KeyTag
  disabled: boolean
  commit: Commit
}) {
  const { t } = useTranslation()
  const state = tagMembershipState(layout, selectedKeyIds, tag.id)
  return <label className="membership-tag-row"><input type="checkbox" checked={state === 'checked'}
    aria-checked={state === 'mixed' ? 'mixed' : state === 'checked'} disabled={disabled}
    ref={element => { if (element) element.indeterminate = state === 'mixed' }}
    onChange={() => commit(setTagMembership(selectedKeyIds, tag.id, state !== 'checked'))} />
    <span className="entity-dot entity-dot-tag" style={{ '--entity-color': isCanonicalColor(tag.color) ? tag.color : '#FFFFFF' } as React.CSSProperties} />
    <span>{entityLabel(tag, t('common.states.unnamed'))}</span><small>{t(`entities.state.${state}`)}</small></label>
}

export function MembershipSection({ layout, selection, disabled, commit }: {
  layout: KeyboardLayout
  selection: SelectionState
  disabled: boolean
  commit: Commit
}) {
  const { t } = useTranslation()
  const selected = new Set(selection.selectedKeyIds)
  const keys = layoutItems(layout).filter(item => selected.has(item.id))
  const partCount = countParts(layout, selection.selectedKeyIds)
  const groupValues = [...new Set(keys.map(key => key.groupId))]
  const groupValue = keys.length === 0 ? '' : groupValues.length === 1 ? (groupValues[0] ?? '') : '__mixed__'
  const knownGroups = new Set(layout.groups.map(group => group.id))
  const missingGroup = keys.length === 1 && keys[0].groupId !== undefined && !knownGroups.has(keys[0].groupId)
    ? keys[0].groupId : undefined
  const knownTags = new Set(layout.tags.map(tag => tag.id))
  const missingTags = [...new Set(keys.flatMap(key => key.tagIds.filter(id => !knownTags.has(id))))]
  const duplicates = keys.flatMap(key => [...new Set(key.tagIds.filter((id, index) => key.tagIds.indexOf(id) !== index))]
    .map(id => ({ keyId: key.id, tagId: id })))
  const presentation = { unnamed: t('common.states.unnamed'), mixed: t('common.states.mixed'), none: t('common.states.none'), missingGroup: t('entities.missingGroupSummary') }
  return <section className="membership-section"><h3>{t('entities.membership')}</h3>{keys.length === 0
    ? <p className="entity-empty-state">{t('entities.noKey')}</p> : <>
      <p className="membership-apply-target">{partCount > 0 ? t('entities.appliesItems', { items: itemIdsText(t, layout, selection.selectedKeyIds) }) : keys.length === 1 ? t('entities.appliesOne') : t('entities.appliesMany', { count: keys.length })}</p>
      <label className="inspector-field"><span>{t('entities.group')}</span><select aria-label={t('entities.groupMembership')} value={missingGroup ?? groupValue}
        disabled={disabled} onChange={event => commit(assignGroup(selection.selectedKeyIds,
          event.target.value === '' ? undefined : event.target.value))}>
        {groupValue === '__mixed__' && <option value="__mixed__" disabled>{t('common.states.mixed')}</option>}
        {missingGroup !== undefined && <option value={missingGroup} disabled>{missingGroupMembershipLabel(missingGroup, t('entities.missingGroupSummary'))} ⚠</option>}
        <option value="">{t('common.states.none')}</option>
        {layout.groups.map(group => <option key={group.id} value={group.id}>{groupMembershipLabel(group, layout.groups, presentation)}</option>)}
      </select></label>
      <div className="membership-tags"><h4>{t('entities.tags')}</h4><div className="membership-tag-scroll" aria-label={t('entities.tagMemberships')}>
        {layout.tags.length === 0 ? <p className="entity-empty-state">{t('entities.noTags')}</p>
          : layout.tags.map(tag => <TriStateTag key={tag.id} layout={layout} selectedKeyIds={selection.selectedKeyIds}
            tag={tag} disabled={disabled} commit={commit} />)}
        {missingTags.length > 0 && <div className="membership-missing"><h4>{t('entities.missingTags')}</h4>{missingTags.map(id => <div key={id}>
          <span>{id} ⚠</span><button type="button" disabled={disabled}
            onClick={() => commit(setTagMembership(selection.selectedKeyIds, id, false))}>{t('entities.remove')}</button></div>)}</div>}
        {duplicates.length > 0 && <ul className="inspector-issues membership-duplicate-issues">{duplicates.map(item => <li key={`${item.keyId}:${item.tagId}`}>
          <span aria-hidden="true">⚠</span> {t('entities.duplicateTag', item)}</li>)}</ul>}
      </div></div>
    </>}</section>
}

function CreateEntityPanel({ layout, kind, selectedKeyIds, disabled, close, commit, created, groupId }: {
  layout: KeyboardLayout
  kind: EntityKind
  selectedKeyIds: readonly string[]
  disabled: boolean
  close: () => void
  commit: Commit
  created: (focus: Exclude<EntityFocus, undefined>) => void
  groupId?: string
}) {
  const { t } = useTranslation()
  const draft = kind === 'group' ? nextGroupDraft(layout, groupId) : nextTagDraft(layout)
  const [name, setName] = useState(draft.values.name)
  const [color, setColor] = useState(draft.values.color)
  const create = () => {
    const status = commit(kind === 'group' ? createGroup({ name, color }, selectedKeyIds, draft.id) : createTag({ name, color }))
    if (status === 'committed') created({ kind, id: draft.id })
  }
  const kindLabel = t(kind === 'group' ? 'entities.groupNoun' : 'entities.tagNoun')
  const headingId = useId()
  return <div className="entity-create-panel" role="region" aria-labelledby={headingId} onKeyDown={event => {
    if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close() }
  }}><strong id={headingId}>{t(kind === 'group' ? 'entities.newGroup' : 'entities.newTag')}</strong>
    <dl className="inspector-readonly-field"><dt>{t('entities.newId', { kind: kindLabel })}</dt><dd>{draft.id}</dd></dl>
    <label className="inspector-field"><span>{t('entities.name')}</span><input aria-label={t('entities.newName', { kind: kindLabel })} value={name} disabled={disabled}
      onChange={event => setName(event.target.value)} /></label>
    <div className="inspector-color-field"><label className="inspector-field"><span>{t('entities.color')}</span>
      <input aria-label={t('entities.newColor', { kind: kindLabel })} value={color} disabled={disabled} onChange={event => setColor(event.target.value)} /></label>
      {isCanonicalColor(color) && <ColorPickerTrigger value={color} disabled={disabled}
        ariaLabel={t('entities.newColorPicker', { kind: kindLabel })} commit={setColor} />}</div>
    {!isCanonicalColor(color) && <small className="entity-custom-color">{t('entities.invalidColor')}</small>}
    <div className="entity-create-actions"><button type="button" disabled={disabled} onClick={create}>{t('common.actions.create')}</button>
      <button type="button" onClick={close}>{t('common.actions.cancel')}</button></div></div>
}

function EntityDetails({ layout, focus, issues, disabled, discardBlur, commit, selectMembers, deleted, lifecycleGroups }: {
  layout: KeyboardLayout
  focus: Exclude<EntityFocus, undefined>
  issues: readonly ValidationIssue[]
  disabled: boolean
  discardBlur: React.RefObject<boolean>
  commit: Commit
  selectMembers: () => void
  deleted: () => void
  lifecycleGroups?: LifecycleGroupActions
}) {
  const { t } = useTranslation()
  const entity = focus.kind === 'group' ? layout.groups.find(group => group.id === focus.id)
    : layout.tags.find(tag => tag.id === focus.id)
  const [confirming, setConfirming] = useState(false)
  if (!entity) return null
  const members = memberKeyIds(layout, focus)
  const memberText = itemIdsText(t, layout, members), withParts = countParts(layout, members) > 0
  const entityIssues = issues.filter(issue => issue.severity === 'warning' && issue.entityId === entity.id
    && issue.path.startsWith(focus.kind === 'group' ? 'groups[' : 'tags['))
  const runDelete = (withKeys = false) => {
    const status = commit(focus.kind === 'group' ? deleteGroup(entity.id, withKeys) : deleteTag(entity.id))
    if (status === 'committed') deleted()
  }
  return <div className="entity-details" key={`${focus.kind}:${entity.id}`}>
    <dl className="inspector-readonly-field"><dt>{t('entities.id')}</dt><dd>{entity.id}</dd></dl>
    <EntityDraftField key={`name:${entity.name}`} label={t('entities.name')} value={entity.name} disabled={disabled}
      discardBlur={discardBlur} commit={name => commit(setEntityName(focus.kind, entity.id, name))} />
    <EntityColorField kind={focus.kind} id={entity.id} value={entity.color} disabled={disabled}
      discardBlur={discardBlur} commit={commit} />
    <div className="entity-members"><span>{t('entities.members')}</span><strong>{memberText}</strong></div>
    <button type="button" className="entity-select-members-button" disabled={disabled} onClick={selectMembers}>{t('entities.selectMembers')}</button>
    {focus.kind === 'group' && lifecycleGroups && <div className="lifecycle-group-actions">
      <button type="button" data-inspector-navigation data-lifecycle-intent disabled={disabled}
        onClick={() => lifecycleGroups.duplicateGroup(entity.id)}>{t('entities.duplicateGroup')}</button>
      <button type="button" data-inspector-navigation data-lifecycle-intent disabled={disabled}
        onClick={() => lifecycleGroups.copyGroup(entity.id)}>{t('entities.copyGroup')}</button>
    </div>}
    <button className={`entity-delete-button${focus.kind === 'group' ? ' entity-group-delete-button' : ''}`} type="button" disabled={disabled} onClick={() => setConfirming(true)}>
      {t(focus.kind === 'group' ? 'entities.deleteGroup' : 'entities.deleteTag')}</button>
    {confirming && <div className="entity-delete-confirm" role="alertdialog" aria-label={t('entities.deleteConfirm', { kind: t(`entities.${focus.kind}`) })}>
      <p>{withParts ? t(focus.kind === 'group' ? 'entities.groupDeleteItemsPrompt' : 'entities.tagDeleteItemsPrompt', { items: memberText })
        : t(focus.kind === 'group' ? 'entities.groupDeletePrompt' : 'entities.tagDeletePrompt', { count: members.length })}</p>
      {focus.kind === 'group' ? <>
        <button type="button" onClick={() => runDelete(false)}>{t('entities.deleteGroupOnly')}</button>
        <button type="button" onClick={() => runDelete(true)}>{t(withParts ? 'entities.deleteGroupItems' : 'entities.deleteGroupKeys')}</button></>
        : <button type="button" onClick={() => runDelete(false)}>{t('entities.deleteTag')}</button>}
      <button type="button" onClick={() => setConfirming(false)}>{t('common.actions.cancel')}</button></div>}
    {entityIssues.length > 0 && <ul className="inspector-issues">{entityIssues.map(issue => <li key={issue.path}>
      <span aria-hidden="true">⚠</span> {issue.message}</li>)}</ul>}
  </div>
}

interface EntityManagerContentProps {
  layout: KeyboardLayout
  selection: SelectionState
  issues: readonly ValidationIssue[]
  disabled: boolean
  commit: Commit
  setSelection: (selection: SelectionState) => void
  state: EntitiesInspectorState
  setState: (update: (state: EntitiesInspectorState) => EntitiesInspectorState) => void
  groupQuery: string
  setGroupQuery: (query: string) => void
  tagQuery: string
  setTagQuery: (query: string) => void
  draftContext: number
  lifecycleGroups?: LifecycleGroupActions
}

/**
 * Groups and Tags as two sections that open in place, one at a time, like the other tabs. An open section lists
 * its create buttons, its search and its items; each item opens in place too, one per list, with its details.
 * A create button opens the create card at the top of the list instead of an item; creating closes it and opens
 * the new item. The headings are not marked as inspector navigation, so a half-typed name or color commits when
 * focus moves to one.
 */
export function EntityManagerContent({ layout, selection, issues, disabled, commit, setSelection, state, setState,
  groupQuery, setGroupQuery, tagQuery, setTagQuery, draftContext, lifecycleGroups }: EntityManagerContentProps) {
  const { t } = useTranslation()
  const focusChanging = useRef(false)
  const root = useRef<HTMLElement>(null)
  // An item opened from elsewhere (created, duplicated) comes into view, below its section's sticking heading.
  const revealed = useRef(state.reveal)
  useLayoutEffect(() => {
    if (revealed.current === state.reveal) return
    revealed.current = state.reveal
    const open = state.section && state[state.section]
    if (open?.type !== 'item') return
    const item = [...root.current?.querySelectorAll<HTMLElement>(`.entity-accordion > [data-section]`) ?? []]
      .find(element => element.dataset.section === open.id)
    if (item) scrollItemToTop(item)
  })
  const setListOpen = (kind: EntityKind, open: EntityListOpen) => setState(current => ({ ...current, [kind]: open }))
  const list = (kind: EntityKind) => {
    const entities: readonly (KeyGroup | KeyTag)[] = kind === 'group' ? layout.groups : layout.tags
    const query = kind === 'group' ? groupQuery : tagQuery
    const setQuery = kind === 'group' ? setGroupQuery : setTagQuery
    const label = t(kind === 'group' ? 'entities.groups' : 'entities.tags')
    const singular = t(kind === 'group' ? 'entities.groupNoun' : 'entities.tagNoun')
    const open = state[kind]
    const openId = open?.type === 'item' ? open.id : undefined
    const shown = visibleEntities(entities, query, openId)
    const matches = shown.filter(item => !item.outside).length
    return <div className="entities-section entity-list-section">
      <div className="entity-create-buttons">
        <button type="button" disabled={disabled} aria-expanded={open?.type === 'create' && !open.selected}
          onClick={() => setListOpen(kind, { type: 'create', selected: false })}>{t('entities.newEntity', { kind: singular })}</button>
        {kind === 'group' && <button className="group-selected-button" type="button" aria-expanded={open?.type === 'create' && open.selected}
          disabled={disabled || selection.selectedKeyIds.length === 0}
          onClick={() => setListOpen('group', { type: 'create', selected: true })}>{t('entities.groupSelected')}</button>}
      </div>
      <label className="entity-search"><span className="visually-hidden">{t('entities.search', { target: label })}</span>
        <span className="entity-search-icon" aria-hidden="true"><StudioIcon name="search" size={20} /></span>
        <input type="search" aria-label={t('entities.search', { target: label })} placeholder={t('entities.searchPlaceholder', { target: label })}
          value={query} onChange={event => setQuery(event.target.value)} /></label>
      {/* Not searching, the line is only for screen readers: shown, "Showing all" read like a button. */}
      <p className={query.trim() === '' ? 'entity-search-summary visually-hidden' : 'entity-search-summary'} aria-live="polite">
        {query.trim() === '' ? t('entities.showingAll') : t('entities.matches', { count: matches })}</p>
      {open?.type === 'create' && <CreateEntityPanel key={`${draftContext}:${kind}:${open.selected}:${kind === 'group' ? nextGroupDraft(layout, lifecycleGroups?.nextGroupId).id : nextTagDraft(layout).id}`}
        layout={layout} kind={kind} groupId={lifecycleGroups?.nextGroupId} selectedKeyIds={open.selected ? selection.selectedKeyIds : []} disabled={disabled}
        close={() => setListOpen(kind, undefined)} commit={commit} created={next => setState(current => openEntity(current, next))} />}
      {shown.length === 0 ? <p className="entity-empty-state">{t('entities.noMatches', { target: label })}</p>
        : <InspectorAccordion className="entity-accordion" sticky={false} open={openId}
          onOpenChange={next => setListOpen(kind, next === undefined ? undefined : { type: 'item', id: next })}
          items={shown.map(({ entity, outside }) => {
            const focus = { kind, id: entity.id } as Exclude<EntityFocus, undefined>
            const members = memberKeyIds(layout, focus).length
            const warnings = entityWarnings(issues, kind, entity.id).length
            return {
              id: entity.id, label: entityLabel(entity, t('common.states.unnamed')),
              headingContent: <>
                <span className={`entity-dot entity-dot-${kind}`} style={{ '--entity-color': isCanonicalColor(entity.color) ? entity.color : '#FFFFFF' } as React.CSSProperties} />
                <span className="entity-list-label"><strong>{entityLabel(entity, t('common.states.unnamed'))}</strong><small>{entity.id}</small>
                  {outside && <small className="entity-outside-search">{t('entities.outsideSearch')}</small>}</span>
                <span className="entity-member-count" aria-label={t('common.memberCount', { count: members })}>{members}</span>
              </>,
              warnings: warnings > 0 ? <small className="entity-warning-count" aria-label={t('common.warningCount', { count: warnings })}>⚠ {warnings}</small> : undefined,
              content: () => <EntityDetails key={`${draftContext}:${kind}:${entity.id}`} layout={layout} focus={focus} issues={issues} disabled={disabled}
                discardBlur={focusChanging} commit={commit} lifecycleGroups={lifecycleGroups} selectMembers={() => setSelection(selectEntityMembers(layout, focus))}
                deleted={() => setListOpen(kind, undefined)} />,
            }
          })} />}
    </div>
  }
  const section = (kind: EntityKind) => {
    const label = t(kind === 'group' ? 'entities.groups' : 'entities.tags')
    const count = (kind === 'group' ? layout.groups : layout.tags).length
    const warnings = entityWarnings(issues, kind).length
    return {
      id: kind, label, summary: t('entities.count', { count }),
      warnings: warnings > 0 ? <small className="selection-row-warning" aria-label={`${label}: ${t('common.warningCount', { count: warnings })}`}>⚠ {warnings}</small> : undefined,
      content: () => list(kind),
    }
  }
  return <section ref={root} className="entities-section entity-overview" aria-label={t('entities.title')}>
    <InspectorAccordion open={state.section} onOpenChange={next => setState(current => ({ ...current, section: next }))}
      items={[section('group'), section('tag')]} />
  </section>
}

export function EntityManager({ active = true, ...props }: Omit<EntityManagerContentProps,
  'state' | 'setState' | 'groupQuery' | 'setGroupQuery' | 'tagQuery' | 'setTagQuery'> & { active?: boolean }) {
  const [storedState, setState] = useState<EntitiesInspectorState>(INITIAL_ENTITIES_STATE)
  const [groupQuery, setGroupQuery] = useState('')
  const [tagQuery, setTagQuery] = useState('')
  const externalFocus = props.lifecycleGroups?.focus
  const [previousFocus, setPreviousFocus] = useState(externalFocus)
  if (externalFocus !== previousFocus) {
    setPreviousFocus(externalFocus)
    // A group just duplicated opens in place.
    if (externalFocus) setState(current => openEntity(current, { kind: 'group', id: externalFocus.id }))
  }
  const state = reconcileEntitiesState(storedState, props.layout.groups, props.layout.tags)
  if (!active) return null
  return <EntityManagerContent {...props} state={state} setState={setState} groupQuery={groupQuery}
    setGroupQuery={setGroupQuery} tagQuery={tagQuery} setTagQuery={setTagQuery} />
}
