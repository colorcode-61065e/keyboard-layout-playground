import type { LifecycleGroupActions } from '../lifecycle/useKeyLifecycle'
import { useRef, useState } from 'react'
import type { DocumentOperation, DocumentTransactionStatus } from '../../../core/editor/documentTransaction'
import type { SelectionState } from '../../../core/editor/selectionState'
import type { KeyboardLayout, KeyGroup, KeyTag } from '../../../core/model/layout'
import { isCanonicalColor } from '../../../core/validation/layout'
import type { ValidationIssue } from '../../../core/validation/layout'
import { acceptDraft, cancelDraft, createFieldDraft, failDraft, typeInDraft } from '../inspector/draft'
import { assignGroup, createGroup, createTag, deleteGroup, deleteTag, memberKeyIds, nextGroupDraft,
  nextTagDraft, selectEntityMembers, setEntityColor, setEntityName, setTagMembership, tagMembershipState } from './entityOperations'
import type { EntityFocus, EntityKind } from './entityOperations'
import { entityDetailView, entityFocusFromView, entityListView, entityWarnings, filterEntities,
  reconcileEntitiesView, type EntitiesInspectorView } from './entityInspectorState'
import { GROUP_COLOR_PRESETS } from './tokens'
import { groupMembershipLabel, missingGroupMembershipLabel } from './membershipPresentation'
import { useTranslation } from 'react-i18next'
import '../../../app/i18n/i18n'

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
      else if (event.key === 'Escape') { event.preventDefault(); setDraft(cancelDraft(draft)) }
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
      {isCanonicalColor(value) && <input className="inspector-color-picker" type="color" aria-label={t('entities.colorPicker', { kind: t(`entities.${kind}`) })}
        value={value.toLowerCase()} disabled={disabled} onChange={event => run(event.target.value.toUpperCase())} />}</div>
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
  const keys = layout.keys.filter(key => selected.has(key.id))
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
      <p className="membership-apply-target">{keys.length === 1 ? t('entities.appliesOne') : t('entities.appliesMany', { count: keys.length })}</p>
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
  return <div className="entity-create-panel"><strong>{t(kind === 'group' ? 'entities.newGroup' : 'entities.newTag')}</strong>
    <label className="inspector-field"><span>{t('entities.id')}</span><input aria-label={t('entities.newId', { kind: kindLabel })} value={draft.id} readOnly /></label>
    <label className="inspector-field"><span>{t('entities.name')}</span><input aria-label={t('entities.newName', { kind: kindLabel })} value={name} disabled={disabled}
      onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') close() }} /></label>
    <div className="inspector-color-field"><label className="inspector-field"><span>{t('entities.color')}</span>
      <input aria-label={t('entities.newColor', { kind: kindLabel })} value={color} disabled={disabled} onChange={event => setColor(event.target.value)} /></label>
      {isCanonicalColor(color) && <input className="inspector-color-picker" type="color" aria-label={t('entities.newColorPicker', { kind: kindLabel })}
        value={color.toLowerCase()} disabled={disabled} onChange={event => setColor(event.target.value.toUpperCase())} />}</div>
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
  const entityIssues = issues.filter(issue => issue.severity === 'warning' && issue.entityId === entity.id
    && issue.path.startsWith(focus.kind === 'group' ? 'groups[' : 'tags['))
  const runDelete = (withKeys = false) => {
    const status = commit(focus.kind === 'group' ? deleteGroup(entity.id, withKeys) : deleteTag(entity.id))
    if (status === 'committed') deleted()
  }
  return <div className="entity-details" key={`${focus.kind}:${entity.id}`}>
    <label className="inspector-field"><span>{t('entities.id')}</span><input aria-label={t('entities.entityId')} value={entity.id} readOnly /></label>
    <EntityDraftField key={`name:${entity.name}`} label={t('entities.name')} value={entity.name} disabled={disabled}
      discardBlur={discardBlur} commit={name => commit(setEntityName(focus.kind, entity.id, name))} />
    <EntityColorField kind={focus.kind} id={entity.id} value={entity.color} disabled={disabled}
      discardBlur={discardBlur} commit={commit} />
    <div className="entity-members"><span>{t('entities.members')}</span><strong>{t('common.keyCount', { count: members.length })}</strong></div>
    <button type="button" disabled={disabled} onClick={selectMembers}>{t('entities.selectMembers')}</button>
    {focus.kind === 'group' && lifecycleGroups && <div className="lifecycle-group-actions">
      <button type="button" data-inspector-navigation data-lifecycle-intent disabled={disabled}
        onClick={() => lifecycleGroups.duplicateGroup(entity.id)}>{t('entities.duplicateGroup')}</button>
      <button type="button" data-inspector-navigation data-lifecycle-intent disabled={disabled}
        onClick={() => lifecycleGroups.copyGroup(entity.id)}>{t('entities.copyGroup')}</button>
    </div>}
    <button className="entity-delete-button" type="button" disabled={disabled} onClick={() => setConfirming(true)}>
      {t(focus.kind === 'group' ? 'entities.deleteGroup' : 'entities.deleteTag')}</button>
    {confirming && <div className="entity-delete-confirm" role="alertdialog" aria-label={t('entities.deleteConfirm', { kind: t(`entities.${focus.kind}`) })}>
      <p>{t(focus.kind === 'group' ? 'entities.groupDeletePrompt' : 'entities.tagDeletePrompt', { count: members.length })}</p>
      {focus.kind === 'group' ? <>
        <button type="button" onClick={() => runDelete(false)}>{t('entities.deleteGroupOnly')}</button>
        <button type="button" onClick={() => runDelete(true)}>{t('entities.deleteGroupKeys')}</button></>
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
  view: EntitiesInspectorView
  navigate: (view: EntitiesInspectorView) => void
  groupQuery: string
  setGroupQuery: (query: string) => void
  tagQuery: string
  setTagQuery: (query: string) => void
  draftContext: number
  lifecycleGroups?: LifecycleGroupActions
}

function EntityBack({ label, destination, navigate }: {
  label: string
  destination: EntitiesInspectorView
  navigate: (view: EntitiesInspectorView) => void
}) {
  const { t } = useTranslation()
  return <div className="inspector-detail-heading"><button type="button" data-inspector-navigation
    aria-label={t('common.backTo', { target: label })} onClick={() => navigate(destination)}>‹ {label}</button></div>
}

export function EntityManagerContent({ layout, selection, issues, disabled, commit, setSelection, view, navigate,
  groupQuery, setGroupQuery, tagQuery, setTagQuery, draftContext, lifecycleGroups }: EntityManagerContentProps) {
  const { t } = useTranslation()
  const focusChanging = useRef(false)
  const choose = (next: Exclude<EntityFocus, undefined>) => {
    navigate(entityDetailView(next))
  }
  const startCreate = (kind: EntityKind, selected: boolean) => {
    navigate(kind === 'group' ? { type: 'group-create', selected } : { type: 'tag-create' })
  }
  const overviewRow = (kind: EntityKind, count: number) => {
    const label = t(kind === 'group' ? 'entities.groups' : 'entities.tags')
    const warnings = entityWarnings(issues, kind).length
    return <button type="button" className="entity-overview-row" data-inspector-navigation
      aria-label={t('entities.open', { target: label })} onClick={() => navigate(entityListView(kind))}>
      <strong>{label}</strong><span>{t(kind === 'group' ? 'common.groupCount' : 'common.tagCount', { count })}</span>
      {warnings > 0 && <small aria-label={`${label}: ${t('common.warningCount', { count: warnings })}`}>⚠ {warnings}</small>}
      <span aria-hidden="true">›</span></button>
  }
  const list = (kind: EntityKind, entities: readonly (KeyGroup | KeyTag)[], query: string,
    setQuery: (query: string) => void) => {
    const label = t(kind === 'group' ? 'entities.groups' : 'entities.tags')
    const singular = t(kind === 'group' ? 'entities.groupNoun' : 'entities.tagNoun')
    const filtered = filterEntities(entities, query)
    return <section className="entities-section entity-list-view">
      <EntityBack label={t('entities.title')} destination={{ type: 'overview' }} navigate={navigate} />
      <div className="entity-list-header"><div><h3>{label}</h3><p>{t(kind === 'group' ? 'common.groupCount' : 'common.tagCount', { count: entities.length })}</p></div>
        <button type="button" data-inspector-navigation disabled={disabled}
          onClick={() => startCreate(kind, false)}>{t('entities.newEntity', { kind: singular })}</button></div>
      {kind === 'group' && <button className="group-selected-button" type="button" data-inspector-navigation
        disabled={disabled || selection.selectedKeyIds.length === 0}
        onClick={() => startCreate('group', true)}>{t('entities.groupSelected')}</button>}
      <label className="entity-search"><span className="visually-hidden">{t('entities.search', { target: label })}</span>
        <input type="search" aria-label={t('entities.search', { target: label })} placeholder={t('entities.searchPlaceholder', { target: label })}
          value={query} onChange={event => setQuery(event.target.value)} /></label>
      <p className="entity-search-summary" aria-live="polite">{query.trim() === '' ? t('entities.showingAll') : t('entities.matches', { count: filtered.length })}</p>
      <div className="entity-list-scroll">{filtered.length === 0 ? <p className="entity-empty-state">{t('entities.noMatches', { target: label })}</p>
        : <div className="entity-list">{filtered.map((entity, index) => {
          const entityFocus = { kind, id: entity.id } as Exclude<EntityFocus, undefined>
          const members = memberKeyIds(layout, entityFocus).length
          const warnings = entityWarnings(issues, kind, entity.id).length
          return <button type="button" key={`${kind}:${entity.id}:${index}`} data-inspector-navigation disabled={disabled}
            onClick={() => choose(entityFocus)}>
            <span className={`entity-dot entity-dot-${kind}`} style={{ '--entity-color': isCanonicalColor(entity.color) ? entity.color : '#FFFFFF' } as React.CSSProperties} />
            <span className="entity-list-label"><strong>{entityLabel(entity, t('common.states.unnamed'))}</strong><small>{entity.id}</small></span>
            <span className="entity-member-count" aria-label={t('common.memberCount', { count: members })}>{members}</span>
            {warnings > 0 && <small className="entity-warning-count" aria-label={t('common.warningCount', { count: warnings })}>⚠ {warnings}</small>}
            <span aria-hidden="true">›</span></button>
        })}</div>}</div>
    </section>
  }

  if (view.type === 'overview') return <section className="entities-section entity-overview"><h3>{t('entities.title')}</h3>
    <div className="entity-overview-rows">{overviewRow('group', layout.groups.length)}{overviewRow('tag', layout.tags.length)}</div>
  </section>
  if (view.type === 'groups-list') return list('group', layout.groups, groupQuery, setGroupQuery)
  if (view.type === 'tags-list') return list('tag', layout.tags, tagQuery, setTagQuery)
  if (view.type === 'group-create' || view.type === 'tag-create') {
    const kind = view.type === 'group-create' ? 'group' : 'tag'
    const selected = view.type === 'group-create' && view.selected
    const listDestination = entityListView(kind)
    return <section className="entities-section"><EntityBack label={t(kind === 'group' ? 'entities.groups' : 'entities.tags')}
      destination={listDestination} navigate={navigate} /><h3>{t(kind === 'group' ? 'entities.newGroup' : 'entities.newTag')}</h3>
      <CreateEntityPanel key={`${draftContext}:${view.type}:${selected}:${kind === 'group' ? nextGroupDraft(layout, lifecycleGroups?.nextGroupId).id : nextTagDraft(layout).id}`}
        layout={layout} kind={kind} groupId={lifecycleGroups?.nextGroupId} selectedKeyIds={selected ? selection.selectedKeyIds : []} disabled={disabled}
        close={() => navigate(listDestination)} commit={commit} created={next => navigate(entityDetailView(next))} /></section>
  }
  const focus = entityFocusFromView(view)
  if (!focus) return null
  const entity = focus.kind === 'group' ? layout.groups.find(group => group.id === focus.id)
    : layout.tags.find(tag => tag.id === focus.id)
  if (!entity) return null
  return <section className="entities-section"><EntityBack label={t(focus.kind === 'group' ? 'entities.groups' : 'entities.tags')}
    destination={entityListView(focus.kind)} navigate={navigate} />
    <h3 className="entity-detail-title">{entityLabel(entity, t('common.states.unnamed'))}</h3>
    <EntityDetails key={`${draftContext}:${focus.kind}:${focus.id}`} layout={layout} focus={focus} issues={issues} disabled={disabled}
      discardBlur={focusChanging} commit={commit} lifecycleGroups={lifecycleGroups} selectMembers={() => setSelection(selectEntityMembers(layout, focus))}
      deleted={() => navigate(entityListView(focus.kind))} />
  </section>
}

export function EntityManager({ active = true, ...props }: Omit<EntityManagerContentProps,
  'view' | 'navigate' | 'groupQuery' | 'setGroupQuery' | 'tagQuery' | 'setTagQuery'> & { active?: boolean }) {
  const [storedView, navigate] = useState<EntitiesInspectorView>({ type: 'overview' })
  const [groupQuery, setGroupQuery] = useState('')
  const [tagQuery, setTagQuery] = useState('')
  const externalFocus = props.lifecycleGroups?.focus
  const [previousFocus, setPreviousFocus] = useState(externalFocus)
  if (externalFocus !== previousFocus) {
    setPreviousFocus(externalFocus)
    if (externalFocus) navigate(entityDetailView({ kind: 'group', id: externalFocus.id }))
  }
  const view = reconcileEntitiesView(storedView, props.layout.groups, props.layout.tags)
  if (!active) return null
  return <EntityManagerContent {...props} view={view} navigate={navigate} groupQuery={groupQuery}
    setGroupQuery={setGroupQuery} tagQuery={tagQuery} setTagQuery={setTagQuery} />
}
