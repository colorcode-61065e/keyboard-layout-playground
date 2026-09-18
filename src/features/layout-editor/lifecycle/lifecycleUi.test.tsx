import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { createDefaultGroup, createDefaultKey, createDefaultLayout, createDefaultTag } from '../../../core/model/defaults'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { EntityManagerContent } from '../entities/EntityManager'
import type { EntitiesInspectorView } from '../entities/entityInspectorState'
import { KeyPalette } from '../palette/KeyPalette'
import { KEY_PALETTE_PRESETS, createKeyFromPalettePreset } from '../palette/presets'
import { PlacementPreview } from '../placement/PlacementPreview'
import { EditorViewport } from '../viewport/EditorViewport'
import type { LifecycleGroupActions } from './useKeyLifecycle'

function fixture() {
  const layout = createDefaultLayout({ name: 'Lifecycle UI' })
  layout.keys = [createDefaultKey({ id: 'key-1', position: { x: 0, y: 0 }, primary: { width: 1, height: 1 } })]
  layout.groups = [createDefaultGroup('group-1', 'Members'), createDefaultGroup('group-2', 'Empty')]
  layout.tags = [createDefaultTag('tag-1', 'Tag')]
  layout.keys[0].groupId = 'group-1'
  return layout
}
function button(markup: string, name: string): string {
  const match = markup.match(new RegExp(`<button[^>]*>(?:<span[^>]*></span>)?${name}</button>`))
  expect(match, `Expected semantic button ${name}`).not.toBeNull()
  return match![0]
}
function entities(view: EntitiesInspectorView, disabled = false, lifecycleGroups: LifecycleGroupActions | undefined = {
  nextGroupId: 'group-20', copyGroup: vi.fn(), duplicateGroup: vi.fn(),
}) {
  const layout = fixture()
  return renderToStaticMarkup(<EntityManagerContent layout={layout} selection={{ selectedKeyIds: [] }}
    issues={validateKeyboardLayout(layout)} disabled={disabled} commit={() => 'noop'} setSelection={() => undefined}
    view={view} navigate={() => undefined} groupQuery="" setGroupQuery={() => undefined} tagQuery="" setTagQuery={() => undefined}
    draftContext={0} lifecycleGroups={lifecycleGroups} />)
}

describe('Production Editor lifecycle entrances', () => {
  it('provides Add/Copy/Paste/Duplicate/Delete in an independent Canvas toolbar with empty-state guards', () => {
    const html = renderToStaticMarkup(<EditorViewport layout={createDefaultLayout({ name: 'Empty' })} showInspector />)
    expect(html).toContain('aria-label="Key lifecycle controls"')
    expect(button(html, 'Key Palette')).not.toContain('disabled')
    for (const name of ['Duplicate Keys', 'Copy Keys', 'Paste', 'Delete Keys']) expect(button(html, name)).toContain('disabled=""')
    expect(html).toContain('Internal clipboard: Empty')
    expect(html.match(/role="tab"/g)).toHaveLength(3)
    expect(html).not.toContain('role="alertdialog"')
    expect(html.indexOf('Key lifecycle controls')).toBeLessThan(html.indexOf('key-inspector'))
  })

  it('enables selection actions for a live selected Key and marks draft-discard navigation intent', () => {
    const layout = fixture()
    const html = renderToStaticMarkup(<EditorViewport layout={layout} showInspector
      initialSelection={{ selectedKeyIds: ['key-1'], activeKeyId: 'key-1' }} />)
    for (const name of ['Key Palette', 'Duplicate Keys', 'Copy Keys', 'Delete Keys']) {
      const tag = button(html, name)
      expect(tag).not.toContain('disabled')
      expect(tag).toContain('data-inspector-navigation')
      expect(tag).toContain('data-lifecycle-intent')
      expect(tag).toContain('type="button"')
    }
    expect(button(html, 'Paste')).toContain('disabled=""')
    expect(html).toContain('Ctrl/Cmd+C / V on canvas')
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
    expect((html.match(/Internal clipboard: Empty/g) ?? [])).toHaveLength(2)
  })
})

describe('Explicit Group copy entrances', () => {
  it.each(['group-1', 'group-2'])('offers separate Duplicate Group and Copy Group for members or empty Group %s', groupId => {
    const html = entities({ type: 'group-detail', groupId })
    for (const name of ['Duplicate Group', 'Copy Group']) {
      expect(button(html, name)).not.toContain('disabled')
      expect(button(html, name)).toContain('data-inspector-navigation')
      expect(button(html, name)).toContain('data-lifecycle-intent')
    }
    expect(html).toContain('Delete group')
    expect(html).not.toContain('Delete Keys')
  })

  it('disables Group Copy/Duplicate during competing gestures', () => {
    const html = entities({ type: 'group-detail', groupId: 'group-1' }, true)
    expect(button(html, 'Duplicate Group')).toContain('disabled=""')
    expect(button(html, 'Copy Group')).toContain('disabled=""')
  })

  it('keeps Group intent out of Tags, Entity overview, and ordinary selected-key toolbar', () => {
    for (const view of [{ type: 'overview' }, { type: 'groups-list' }, { type: 'tag-detail', tagId: 'tag-1' }] as const) {
      const html = entities(view)
      expect(html).not.toContain('Duplicate Group')
      expect(html).not.toContain('Copy Group')
    }
    const html = renderToStaticMarkup(<EditorViewport layout={fixture()} initialSelection={{ selectedKeyIds: ['key-1'] }} />)
    expect(html).toContain('Duplicate Keys')
    expect(html).not.toContain('Duplicate Group')
  })

  it('uses the session reservation for ordinary Group create without adding model counters', () => {
    const html = entities({ type: 'group-create', selected: false })
    expect(html).toContain('aria-label="New group ID" readOnly="" value="group-20"')
    expect(html).toContain('value="Group 20"')
    expect(fixture().groups.map(group => group.id)).toEqual(['group-1', 'group-2'])
  })
})
