import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTag } from '../../../core/model/defaults'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { EntityManagerContent } from '../entities/EntityManager'
import { INITIAL_ENTITIES_STATE, type EntitiesInspectorState } from '../entities/entityInspectorState'
import { KeyPalette } from '../palette/KeyPalette'
import { KEY_PALETTE_PRESETS, createKeyFromPalettePreset } from '../palette/presets'
import { PlacementPreview } from '../placement/PlacementPreview'
import { EditorViewport } from '../viewport/EditorViewport'
import type { LifecycleGroupActions } from './useKeyLifecycle'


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
  const layout = createDefaultLayout({ name: 'Lifecycle UI' })
  layout.keys = [createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
  layout.groups = [createDefaultGroup('group-1', 'Members'), createDefaultGroup('group-2', 'Empty')]
  layout.tags = [createDefaultTag('tag-1', 'Tag')]
  layout.keys[0].groupId = 'group-1'
  return layout
}
function button(markup: string, name: string): string {
  const match = Array.from(markup.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g), result => result[0])
    .find(item => item.includes(`aria-label="${name}"`) || item.includes(name))
  expect(match, `Expected semantic button ${name}`).toBeDefined()
  return match!
}
function entities(view: View, disabled = false, lifecycleGroups: LifecycleGroupActions | undefined = {
  nextGroupId: 'group-20', copyGroup: vi.fn(), duplicateGroup: vi.fn(),
}) {
  const layout = fixture()
  return renderToStaticMarkup(<EntityManagerContent layout={layout} selection={{ selectedKeyIds: [] }}
    issues={validateKeyboardLayout(layout)} disabled={disabled} commit={() => 'noop'} setSelection={() => undefined}
    state={stateOf(view)} setState={() => undefined} groupQuery="" setGroupQuery={() => undefined} tagQuery="" setTagQuery={() => undefined}
    draftContext={0} lifecycleGroups={lifecycleGroups} />)
}

describe('Production Editor lifecycle entrances', () => {
  it('provides Add on the canvas, Paste beside Undo and Redo, and Duplicate/Copy/Delete with a selection only', () => {
    const html = renderToStaticMarkup(<EditorViewport layout={createDefaultLayout({ name: 'Empty' })} showInspector />)
    expect(html).not.toContain('aria-label="Key lifecycle controls"')
    expect(button(html, 'Add key')).not.toContain('disabled')
    // Nothing copied yet: Paste shows, unavailable.
    expect(button(html, 'Paste')).toContain('disabled=""')
    for (const name of ['Duplicate keys', 'Copy keys', 'Delete keys']) expect(html).not.toContain(name)
    expect(html).not.toContain('Internal clipboard: Empty')
    expect(html.match(/role="tab"/g)).toHaveLength(3)
    expect(html).not.toContain('role="alertdialog"')
    expect(html.indexOf('editor-desk-canvas')).toBeLessThan(html.indexOf('key-inspector'))
  })

  it('enables selection actions for a live selected Key and marks draft-discard navigation intent', () => {
    const layout = fixture()
    const html = renderToStaticMarkup(<EditorViewport layout={layout} showInspector
      initialSelection={{ selectedKeyIds: ['key-1'], activeKeyId: 'key-1' }} />)
    for (const name of ['Add key', 'Duplicate keys', 'Copy keys', 'Delete keys']) {
      const tag = button(html, name)
      expect(tag).not.toContain('disabled')
      expect(tag).toContain('data-inspector-navigation')
      expect(tag).toContain('data-lifecycle-intent')
      expect(tag).toContain('type="button"')
    }
    expect(button(html, 'Paste')).toContain('disabled=""')
    expect(html).toContain('Copy / paste (on the canvas)')
  })

  it('keeps diagnostic IDs/Selection/runtime status behind the Showcase-only option', () => {
    const layout = fixture()
    const regular = renderToStaticMarkup(<EditorViewport layout={layout} />)
    const showcase = renderToStaticMarkup(<EditorViewport layout={layout} showLifecycleStatus />)
    expect(regular).not.toContain('Lifecycle diagnostics')
    expect(showcase).toContain('aria-label="Lifecycle diagnostics"')
    expect(showcase).toContain('Issued IDs: 1 keys / 2 groups')
    expect(showcase).toContain('Placement: idle')
    expect(showcase).toContain('Paste count: 0')
    expect(layout).toEqual(fixture())
  })

  it('gives multiple Editor, thumbnail and preview renderers disjoint SVG resource IDs', () => {
    const layout = fixture()
    layout.keys = Array.from({ length: 6 }, (_, index) => createDefaultKey({ id: 'resource-key-' + index,
      position: { x: index, y: 0 }, primary: { width: 1, height: 1 }, profile: 'JEWEL' }))
    const preset = KEY_PALETTE_PRESETS[2]
    const previewKey = createKeyFromPalettePreset(preset, 'preview', { x: 0, y: 0 })
    const html = renderToStaticMarkup(<>
      <EditorViewport layout={layout} showInspector /><EditorViewport layout={layout} showInspector />
      <KeyPalette beginPalettePointer={() => undefined} handlePresetClick={() => undefined} />
      <KeyPalette beginPalettePointer={() => undefined} handlePresetClick={() => undefined} />
      <svg><PlacementPreview previewKey={previewKey} resourceNamespace="preview-a" /></svg>
      <svg><PlacementPreview previewKey={previewKey} resourceNamespace="preview-b" /></svg>
    </>)
    const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), match => match[1])
    expect(ids.length).toBeGreaterThan(30)
    expect(new Set(ids).size).toBe(ids.length)
    for (const match of html.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(match[1])
    expect(html).not.toContain('Internal clipboard: Empty')
  })
})

describe('Explicit Group copy entrances', () => {
  it.each(['group-1', 'group-2'])('offers separate Duplicate Group and Copy Group for members or empty Group %s', groupId => {
    const html = entities({ type: 'group-detail', groupId })
    for (const name of ['Duplicate group', 'Copy group']) {
      expect(button(html, name)).not.toContain('disabled')
      expect(button(html, name)).toContain('data-inspector-navigation')
      expect(button(html, name)).toContain('data-lifecycle-intent')
    }
    expect(html).toContain('Delete group')
    expect(html).not.toContain('Delete keys')
  })

  it('disables Group Copy/Duplicate during competing gestures', () => {
    const html = entities({ type: 'group-detail', groupId: 'group-1' }, true)
    expect(button(html, 'Duplicate group')).toContain('disabled=""')
    expect(button(html, 'Copy group')).toContain('disabled=""')
  })

  it('keeps Group intent out of Tags, Entity overview, and ordinary selected-key toolbar', () => {
    for (const view of [{ type: 'overview' }, { type: 'groups-list' }, { type: 'tag-detail', tagId: 'tag-1' }] as const) {
      const html = entities(view)
      expect(html).not.toContain('Duplicate group')
      expect(html).not.toContain('Copy group')
    }
    const html = renderToStaticMarkup(<EditorViewport layout={fixture()} initialSelection={{ selectedKeyIds: ['key-1'] }} showInspector />)
    expect(html).toContain('Duplicate keys')
    expect(html).not.toContain('Duplicate group')
  })

  it('uses the session reservation for ordinary Group create without adding model counters', () => {
    const html = entities({ type: 'group-create', selected: false })
    expect(html).toContain('<dl class="inspector-readonly-field"><dt>New group ID</dt><dd>group-20</dd></dl>')
    expect(html).toContain('value="Group 20"')
    expect(fixture().groups.map(group => group.id)).toEqual(['group-1', 'group-2'])
  })
})
