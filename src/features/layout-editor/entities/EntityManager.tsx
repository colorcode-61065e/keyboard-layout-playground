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

type Commit = (operation: DocumentOperation) => DocumentTransactionStatus

function entityLabel(entity: KeyGroup | KeyTag): string {
  return entity.name === '' ? '(unnamed)' : entity.name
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
  const run = (color: string) => commit(setEntityColor(kind, id, color))
  return <div className="entity-color-editor">
    {kind === 'group' && <><div className="entity-color-presets" role="group" aria-label="Group color presets">
      {GROUP_COLOR_PRESETS.map(preset => <button key={preset.id} type="button" aria-label={`Set Group color ${preset.name} ${preset.color}`}
        title={`${preset.name} ${preset.color}`} aria-pressed={value === preset.color} disabled={disabled} style={{ '--entity-color': preset.color } as React.CSSProperties}
        onClick={() => run(preset.color)}><span aria-hidden="true" /></button>)}</div>
      {!GROUP_COLOR_PRESETS.some(preset => preset.color === value) && <small className="entity-custom-color">
        {isCanonicalColor(value) ? 'Current custom color' : 'Current invalid color · preserved with warning'}</small>}</>}
    <div className="inspector-color-field"><EntityDraftField key={`${kind}:${id}:${value}`} label="Color" value={value}
      disabled={disabled} discardBlur={discardBlur} commit={run} />
      {isCanonicalColor(value) && <input className="inspector-color-picker" type="color" aria-label={`${kind} Color picker`}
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
  const state = tagMembershipState(layout, selectedKeyIds, tag.id)
  return <label className="membership-tag-row"><input type="checkbox" checked={state === 'checked'}
    aria-checked={state === 'mixed' ? 'mixed' : state === 'checked'} disabled={disabled}
    ref={element => { if (element) element.indeterminate = state === 'mixed' }}
    onChange={() => commit(setTagMembership(selectedKeyIds, tag.id, state !== 'checked'))} />
    <span className="entity-dot entity-dot-tag" style={{ '--entity-color': isCanonicalColor(tag.color) ? tag.color : '#FFFFFF' } as React.CSSProperties} />
    <span>{entityLabel(tag)}</span><small>{state}</small></label>
}

export function MembershipSection({ layout, selection, disabled, commit }: {
  layout: KeyboardLayout
  selection: SelectionState
  disabled: boolean
  commit: Commit
}) {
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
  return <section className="membership-section"><h3>Membership</h3>{keys.length === 0
    ? <p className="entity-empty-state">No key selected</p> : <>
      <p className="membership-apply-target">{keys.length === 1 ? 'Applies to the selected key.' : `Applies to all ${keys.length} selected keys.`}</p>
      <label className="inspector-field"><span>Group</span><select aria-label="Group membership" value={missingGroup ?? groupValue}
        disabled={disabled} onChange={event => commit(assignGroup(selection.selectedKeyIds,
          event.target.value === '' ? undefined : event.target.value))}>
        {groupValue === '__mixed__' && <option value="__mixed__" disabled>Mixed</option>}
        {missingGroup !== undefined && <option value={missingGroup} disabled>{missingGroupMembershipLabel(missingGroup)} ⚠</option>}
        <option value="">None</option>
        {layout.groups.map(group => <option key={group.id} value={group.id}>{groupMembershipLabel(group, layout.groups)}</option>)}
      </select></label>
      <div className="membership-tags"><h4>Tags</h4><div className="membership-tag-scroll" aria-label="Tag memberships">
        {layout.tags.length === 0 ? <p className="entity-empty-state">No Tags</p>
          : layout.tags.map(tag => <TriStateTag key={tag.id} layout={layout} selectedKeyIds={selection.selectedKeyIds}
            tag={tag} disabled={disabled} commit={commit} />)}
        {missingTags.length > 0 && <div className="membership-missing"><h4>Missing Tags</h4>{missingTags.map(id => <div key={id}>
          <span>{id} ⚠</span><button type="button" disabled={disabled}
            onClick={() => commit(setTagMembership(selection.selectedKeyIds, id, false))}>Remove</button></div>)}</div>}
        {duplicates.length > 0 && <ul className="inspector-issues membership-duplicate-issues">{duplicates.map(item => <li key={`${item.keyId}:${item.tagId}`}>
          <span aria-hidden="true">⚠</span> Duplicate {item.tagId} on {item.keyId}</li>)}</ul>}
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
  const draft = kind === 'group' ? nextGroupDraft(layout, groupId) : nextTagDraft(layout)
  const [name, setName] = useState(draft.values.name)
  const [color, setColor] = useState(draft.values.color)
  const create = () => {
    const status = commit(kind === 'group' ? createGroup({ name, color }, selectedKeyIds, draft.id) : createTag({ name, color }))
    if (status === 'committed') created({ kind, id: draft.id })
  }
  return <div className="entity-create-panel"><strong>{kind === 'group' ? 'New Group' : 'New Tag'}</strong>
    <label className="inspector-field"><span>ID</span><input aria-label={`New ${kind} ID`} value={draft.id} readOnly /></label>
    <label className="inspector-field"><span>Name</span><input aria-label={`New ${kind} Name`} value={name} disabled={disabled}
      onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') close() }} /></label>
    <div className="inspector-color-field"><label className="inspector-field"><span>Color</span>
      <input aria-label={`New ${kind} Color`} value={color} disabled={disabled} onChange={event => setColor(event.target.value)} /></label>
      {isCanonicalColor(color) && <input className="inspector-color-picker" type="color" aria-label={`New ${kind} Color picker`}
        value={color.toLowerCase()} disabled={disabled} onChange={event => setColor(event.target.value.toUpperCase())} />}</div>
    {!isCanonicalColor(color) && <small className="entity-custom-color">Invalid color will be preserved with a warning.</small>}
    <div className="entity-create-actions"><button type="button" disabled={disabled} onClick={create}>Create</button>
      <button type="button" onClick={close}>Cancel</button></div></div>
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
    <label className="inspector-field"><span>ID</span><input aria-label="Entity ID" value={entity.id} readOnly /></label>
    <EntityDraftField key={`name:${entity.name}`} label="Name" value={entity.name} disabled={disabled}
      discardBlur={discardBlur} commit={name => commit(setEntityName(focus.kind, entity.id, name))} />
    <EntityColorField kind={focus.kind} id={entity.id} value={entity.color} disabled={disabled}
      discardBlur={discardBlur} commit={commit} />
    <div className="entity-members"><span>Members</span><strong>{members.length} {members.length === 1 ? 'key' : 'keys'}</strong></div>
    <button type="button" disabled={disabled} onClick={selectMembers}>Select members</button>
    {focus.kind === 'group' && lifecycleGroups && <div className="lifecycle-group-actions">
      <button type="button" data-inspector-navigation data-lifecycle-intent disabled={disabled}
        onClick={() => lifecycleGroups.duplicateGroup(entity.id)}>Duplicate Group</button>
      <button type="button" data-inspector-navigation data-lifecycle-intent disabled={disabled}
        onClick={() => lifecycleGroups.copyGroup(entity.id)}>Copy Group</button>
    </div>}
    <button className="entity-delete-button" type="button" disabled={disabled} onClick={() => setConfirming(true)}>
      Delete {focus.kind}</button>
    {confirming && <div className="entity-delete-confirm" role="alertdialog" aria-label={`Delete ${focus.kind} confirmation`}>
      <p>{focus.kind === 'group' ? `This Group has ${members.length} member keys.`
        : `Remove this Tag from ${members.length} member keys?`}</p>
      {focus.kind === 'group' ? <>
        <button type="button" onClick={() => runDelete(false)}>Delete group only</button>
        <button type="button" onClick={() => runDelete(true)}>Delete group and member keys</button></>
        : <button type="button" onClick={() => runDelete(false)}>Delete tag</button>}
      <button type="button" onClick={() => setConfirming(false)}>Cancel</button></div>}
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
  return <div className="inspector-detail-heading"><button type="button" data-inspector-navigation
    aria-label={`Back to ${label}`} onClick={() => navigate(destination)}>‹ {label}</button></div>
}

export function EntityManagerContent({ layout, selection, issues, disabled, commit, setSelection, view, navigate,
  groupQuery, setGroupQuery, tagQuery, setTagQuery, draftContext, lifecycleGroups }: EntityManagerContentProps) {
  const focusChanging = useRef(false)
  const choose = (next: Exclude<EntityFocus, undefined>) => {
    navigate(entityDetailView(next))
  }
  const startCreate = (kind: EntityKind, selected: boolean) => {
    navigate(kind === 'group' ? { type: 'group-create', selected } : { type: 'tag-create' })
  }
  const overviewRow = (kind: EntityKind, count: number) => {
    const label = kind === 'group' ? 'Groups' : 'Tags'
    const warnings = entityWarnings(issues, kind).length
    return <button type="button" className="entity-overview-row" data-inspector-navigation
      aria-label={`Open ${label}`} onClick={() => navigate(entityListView(kind))}>
      <strong>{label}</strong><span>{count} {count === 1 ? label.slice(0, -1).toLowerCase() : label.toLowerCase()}</span>
      {warnings > 0 && <small aria-label={`${label}: ${warnings} warnings`}>⚠ {warnings}</small>}
      <span aria-hidden="true">›</span></button>
  }
  const list = (kind: EntityKind, entities: readonly (KeyGroup | KeyTag)[], query: string,
    setQuery: (query: string) => void) => {
    const label = kind === 'group' ? 'Groups' : 'Tags'
    const filtered = filterEntities(entities, query)
    return <section className="entities-section entity-list-view">
      <EntityBack label="Entities" destination={{ type: 'overview' }} navigate={navigate} />
      <div className="entity-list-header"><div><h3>{label}</h3><p>{entities.length} {entities.length === 1
        ? label.slice(0, -1).toLowerCase() : label.toLowerCase()}</p></div>
        <button type="button" data-inspector-navigation disabled={disabled}
          onClick={() => startCreate(kind, false)}>+ New {label.slice(0, -1)}</button></div>
      {kind === 'group' && <button className="group-selected-button" type="button" data-inspector-navigation
        disabled={disabled || selection.selectedKeyIds.length === 0}
        onClick={() => startCreate('group', true)}>Group selected</button>}
      <label className="entity-search"><span className="visually-hidden">Search {label.toLowerCase()}</span>
        <input type="search" aria-label={`Search ${label.toLowerCase()}`} placeholder={`Search ${label.toLowerCase()}...`}
          value={query} onChange={event => setQuery(event.target.value)} /></label>
      <p className="entity-search-summary" aria-live="polite">{query.trim() === '' ? 'Showing all' : `${filtered.length} matches`}</p>
      <div className="entity-list-scroll">{filtered.length === 0 ? <p className="entity-empty-state">No matching {label}</p>
        : <div className="entity-list">{filtered.map((entity, index) => {
          const entityFocus = { kind, id: entity.id } as Exclude<EntityFocus, undefined>
          const members = memberKeyIds(layout, entityFocus).length
          const warnings = entityWarnings(issues, kind, entity.id).length
          return <button type="button" key={`${kind}:${entity.id}:${index}`} data-inspector-navigation disabled={disabled}
            onClick={() => choose(entityFocus)}>
            <span className={`entity-dot entity-dot-${kind}`} style={{ '--entity-color': isCanonicalColor(entity.color) ? entity.color : '#FFFFFF' } as React.CSSProperties} />
            <span className="entity-list-label"><strong>{entityLabel(entity)}</strong><small>{entity.id}</small></span>
            <span className="entity-member-count" aria-label={`${members} members`}>{members}</span>
            {warnings > 0 && <small className="entity-warning-count" aria-label={`${warnings} warnings`}>⚠ {warnings}</small>}
            <span aria-hidden="true">›</span></button>
        })}</div>}</div>
    </section>
  }

  if (view.type === 'overview') return <section className="entities-section entity-overview"><h3>Entities</h3>
    <div className="entity-overview-rows">{overviewRow('group', layout.groups.length)}{overviewRow('tag', layout.tags.length)}</div>
  </section>
  if (view.type === 'groups-list') return list('group', layout.groups, groupQuery, setGroupQuery)
  if (view.type === 'tags-list') return list('tag', layout.tags, tagQuery, setTagQuery)
  if (view.type === 'group-create' || view.type === 'tag-create') {
    const kind = view.type === 'group-create' ? 'group' : 'tag'
    const selected = view.type === 'group-create' && view.selected
    const listDestination = entityListView(kind)
    return <section className="entities-section"><EntityBack label={kind === 'group' ? 'Groups' : 'Tags'}
      destination={listDestination} navigate={navigate} /><h3>New {kind === 'group' ? 'Group' : 'Tag'}</h3>
      <CreateEntityPanel key={`${draftContext}:${view.type}:${selected}:${kind === 'group' ? nextGroupDraft(layout, lifecycleGroups?.nextGroupId).id : nextTagDraft(layout).id}`}
        layout={layout} kind={kind} groupId={lifecycleGroups?.nextGroupId} selectedKeyIds={selected ? selection.selectedKeyIds : []} disabled={disabled}
        close={() => navigate(listDestination)} commit={commit} created={next => navigate(entityDetailView(next))} /></section>
  }
  const focus = entityFocusFromView(view)
  if (!focus) return null
  const entity = focus.kind === 'group' ? layout.groups.find(group => group.id === focus.id)
    : layout.tags.find(tag => tag.id === focus.id)
  if (!entity) return null
  return <section className="entities-section"><EntityBack label={focus.kind === 'group' ? 'Groups' : 'Tags'}
    destination={entityListView(focus.kind)} navigate={navigate} />
    <h3 className="entity-detail-title">{entityLabel(entity)}</h3>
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
