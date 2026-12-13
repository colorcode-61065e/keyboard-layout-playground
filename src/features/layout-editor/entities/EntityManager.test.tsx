/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { commitDocument } from '../../../core/editor/documentTransaction'
import { createHistory } from '../../../core/editor/history'
import { createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTag } from '../../../core/model/defaults'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { EntityManagerContent, MembershipSection } from './EntityManager'
import { INITIAL_ENTITIES_STATE, type EntitiesInspectorState } from './entityInspectorState'
import { assignGroup } from './entityOperations'
import { createMassMembershipShowcaseLayout } from './showcaseFixtures'


/** The old page names, as the open sections and items they now are. */
type View = { type: 'overview' } | { type: 'groups-list' } | { type: 'tags-list' } | { type: 'group-detail'; groupId: string }
  | { type: 'tag-detail'; tagId: string } | { type: 'group-create'; selected: boolean } | { type: 'tag-create' }
function stateOf(view: View): EntitiesInspectorState {
  switch (view.type) {
    case 'overview': return INITIAL_ENTITIES_STATE
    case 'groups-list': return { ...INITIAL_ENTITIES_STATE, section: 'group' }
    case 'tags-list': return { ...INITIAL_ENTITIES_STATE, section: 'tag' }
    case 'group-detail': return { ...INITIAL_ENTITIES_STATE, section: 'group', group: { type: 'item', id: view.groupId } }
    case 'tag-detail': return { ...INITIAL_ENTITIES_STATE, section: 'tag', tag: { type: 'item', id: view.tagId } }
    case 'group-create': return { ...INITIAL_ENTITIES_STATE, section: 'group', group: { type: 'create', selected: view.selected } }
    case 'tag-create': return { ...INITIAL_ENTITIES_STATE, section: 'tag', tag: { type: 'create', selected: false } }
  }
}

function fixture() {
  const layout = createDefaultLayout({ name: 'Entities UI' })
  layout.groups = [createDefaultGroup('group-thumb', 'Thumb Cluster'),
    { ...createDefaultGroup('group-bad', 'Imported Group'), color: 'bad' }]
  layout.tags = [createDefaultTag('tag-alpha', 'Alpha'), createDefaultTag('tag-home', 'Home Row')]
  layout.keys = [createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
  layout.keys[0].groupId = 'group-thumb'
  layout.keys[0].tagIds = ['tag-alpha']
  return layout
}

function render(view: View, groupQuery = '', tagQuery = '') {
  const layout = fixture()
  return renderToStaticMarkup(<EntityManagerContent layout={layout} selection={{ selectedKeyIds: [] }}
    issues={validateKeyboardLayout(layout)} disabled={false} commit={() => 'noop'} setSelection={() => undefined}
    state={stateOf(view)} setState={() => undefined} groupQuery={groupQuery} setGroupQuery={() => undefined}
    tagQuery={tagQuery} setTagQuery={() => undefined} draftContext={0} />)
}

describe('Entities Inspector hierarchy', () => {
  it('shows Groups and Tags as closed section headings with counts and the warning aggregate', () => {
    const html = render({ type: 'overview' })
    expect(html).toMatch(/aria-expanded="false" aria-controls="[^"]+"><strong>Groups<\/strong><span class="selection-row-summary">2<\/span>/)
    expect(html).toContain('Groups: 1 warning')
    expect(html).toMatch(/aria-expanded="false" aria-controls="[^"]+"><strong>Tags<\/strong>/)
    expect(html).not.toContain('Thumb Cluster')
    expect(html).not.toContain('New Group')
  })

  it('lists the create buttons, search and the closed items of an open section, with no Back button', () => {
    const html = render({ type: 'groups-list' })
    expect(html).not.toContain('Back to')
    expect(html).toContain('+ New group')
    expect(html).toContain('placeholder="Search Groups…"')
    expect(html.indexOf('Thumb Cluster')).toBeLessThan(html.indexOf('Imported Group'))
    expect(html).toContain('aria-label="1 member"')
    expect(html).toContain('aria-label="1 warning"')
    expect(html.indexOf('+ New group')).toBeLessThan(html.indexOf('class="inspector-accordion entity-accordion"'))
    // Items are headings that open in place, and do not stick inside the sticking section heading.
    expect(html).toContain('class="inspector-accordion entity-accordion" data-sticky="false"')
    expect(html.match(/aria-expanded="false" aria-controls="[^"]+"><span class="entity-dot entity-dot-group"/g)).toHaveLength(2)
  })

  it('filters Groups by name and id without sorting', () => {
    expect(render({ type: 'groups-list' }, 'THUMB')).toContain('Thumb Cluster')
    expect(render({ type: 'groups-list' }, 'THUMB')).not.toContain('Imported Group')
    expect(render({ type: 'groups-list' }, 'GROUP-BAD')).toContain('Imported Group')
    const clear = render({ type: 'groups-list' })
    expect(clear.indexOf('Thumb Cluster')).toBeLessThan(clear.indexOf('Imported Group'))
  })

  it('renders the Tags list, and an item open in place with its details', () => {
    const list = render({ type: 'tags-list' })
    expect(list).toContain('+ New tag')
    expect(list).toContain('placeholder="Search Tags…"')
    const group = render({ type: 'group-detail', groupId: 'group-thumb' })
    expect(group).not.toContain('Back to')
    expect(group.match(/aria-expanded="true" aria-controls="([^"]+)"><span class="entity-dot/g)).toHaveLength(1)
    expect(group).toContain('Thumb Cluster')
    // The ID cannot be edited: text paired with its label, not a field.
    expect(group).toContain('<dl class="inspector-readonly-field"><dt>ID</dt><dd>group-thumb</dd></dl>')
    expect(group).toContain('Select members')
    expect(group).toContain('Delete group')
  })

  it('opens the create card at the top of the list, as a named region', () => {
    const html = render({ type: 'group-create', selected: false })
    expect(html).toMatch(/class="entity-create-panel" role="region" aria-labelledby="([^"]+)"><strong id="\1">New group<\/strong>/)
    expect(html.indexOf('entity-create-panel')).toBeLessThan(html.indexOf('entity-accordion'))
    expect(html).toContain('aria-expanded="true">+ New group')
    expect(render({ type: 'tag-create' })).toContain('New tag')
  })

  it('says "Showing all" only to screen readers, and shows the match count while searching', () => {
    expect(render({ type: 'groups-list' })).toContain('<p class="entity-search-summary visually-hidden" aria-live="polite">Showing all</p>')
    expect(render({ type: 'groups-list' }, 'thumb')).toContain('<p class="entity-search-summary" aria-live="polite">1 matches</p>')
    expect(render({ type: 'groups-list' })).toContain('class="entity-search-icon" aria-hidden="true"')
  })

  it('keeps an open item listed, marked, when the search no longer matches it', () => {
    const html = render({ type: 'group-detail', groupId: 'group-thumb' }, 'imported')
    expect(html).toContain('Thumb Cluster')
    expect(html).toContain('Shown because it is open, though it does not match the search')
    expect(html).toContain('1 matches')
  })
})

describe('Membership presentation and bounded Tags', () => {
  const membership = (value = fixture(), selectedKeyIds = ['key-1']) => renderToStaticMarkup(
    <MembershipSection layout={value} selection={{ selectedKeyIds, activeKeyId: selectedKeyIds[0] }}
      disabled={false} commit={() => 'noop'} />)

  it('presents named and uniquely unnamed Groups without IDs, while retaining Missing, Mixed and None', () => {
    expect(membership()).toContain('<option value="group-thumb" selected="">Thumb Cluster</option>')
    expect(membership()).not.toContain('Thumb Cluster (group-thumb)')
    const unnamed = fixture()
    unnamed.groups.push(createDefaultGroup('group-empty', ''))
    unnamed.keys[0].groupId = 'group-empty'
    expect(membership(unnamed)).toContain('<option value="group-empty" selected="">(unnamed)</option>')
    const missing = fixture()
    missing.keys[0].groupId = 'unknown-group'
    expect(membership(missing)).toContain('Missing group (unknown-group) ⚠')
    const none = fixture()
    none.keys[0].groupId = undefined
    expect(membership(none)).toMatch(/<option value="" selected="">None<\/option>/)
    const mixed = fixture()
    const second = createDefaultKey({ id: 'key-2', position: { x: 1, y: 0 }, primary: { width: 1, height: 1 } })
    second.groupId = 'group-bad'
    mixed.keys.push(second)
    expect(membership(mixed, ['key-1', 'key-2'])).toContain('<option value="__mixed__" disabled="" selected="">Mixed values</option>')
  })

  it('disambiguates only exact duplicate names and commits membership by option ID', () => {
    const duplicate = fixture()
    duplicate.groups = [createDefaultGroup('group-2', 'Left Hand'), createDefaultGroup('group-7', 'Left Hand'),
      createDefaultGroup('group-case', 'left hand'), createDefaultGroup('group-space', 'Left Hand '),
      createDefaultGroup('group-right', 'Right Hand')]
    duplicate.keys[0].groupId = 'group-2'
    const html = membership(duplicate)
    expect(html).toContain('<option value="group-2" selected="">Left Hand (group-2)</option>')
    expect(html).toContain('<option value="group-7">Left Hand (group-7)</option>')
    expect(html).toContain('<option value="group-case">left hand</option>')
    expect(html).toContain('<option value="group-space">Left Hand </option>')
    expect(html).toContain('<option value="group-right">Right Hand</option>')
    const result = commitDocument(duplicate, createHistory(), assignGroup(['key-1'], 'group-7'))
    expect(result.status).toBe('committed')
    expect(result.layout.keys[0].groupId).toBe('group-7')
  })

  it('keeps 25 ordered tri-state rows plus Missing and duplicate warnings in one bounded scroll container', () => {
    const value = createMassMembershipShowcaseLayout()
    const html = membership(value, ['key-a1', 'key-a2', 'key-a3'])
    expect((html.match(/class="membership-tag-row"/g) ?? [])).toHaveLength(25)
    expect(html).toContain('class="membership-tag-scroll" aria-label="Tag memberships"')
    expect(html).toContain('aria-checked="true"')
    expect(html).toContain('aria-checked="mixed"')
    expect(html).toContain('Not selected')
    expect(html.indexOf('Tag 01')).toBeLessThan(html.indexOf('Tag 25'))
    expect(html.indexOf('Tag 25')).toBeLessThan(html.indexOf('Missing tags'))
    expect(html).toContain('unknown-tag ⚠')
    expect(html).toContain('Duplicate tag-2 on key-a1')
  })

  it('defines a responsive bounded internal scroll contract without a Membership search field', () => {
    const css = readFileSync(new URL('../viewport/viewport.css', import.meta.url), 'utf8')
    expect(css).toMatch(/\.membership-tag-scroll\s*\{[^}]*min-height:\s*0;[^}]*max-height:[^;]+;[^}]*overflow-y:\s*auto;/s)
    expect(css).toMatch(/@media \(max-width: 600px\)[\s\S]*\.membership-tag-scroll\s*\{[^}]*max-height:/)
    expect(membership(createMassMembershipShowcaseLayout(), ['key-a1'])).not.toContain('Search tags')
  })
})
