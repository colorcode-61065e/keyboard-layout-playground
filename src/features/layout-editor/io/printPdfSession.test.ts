// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PrintLayout, PrintLayoutResult } from '../../../core/print/pageLayout'
import { createDefaultLayout } from '../../../core/model/defaults'
import { createInitialImageExportSettings } from '../../../core/rendering/imageExport'
import { resolveLegendFontPreset } from '../../../shared/legend-fonts/registry'
import type { CreatePrintPdfOptions, PrintArtwork } from './printPdf'
import { createPrintPdfSession, INITIAL_PRINT_OPTIONS, printPdfKey } from './printPdfSession'
import type { PrintPdfModule, PrintPdfRequest, PrintPdfState } from './printPdfSession'
import { ImageExportFailure } from './svgImageExport'

const layout = createDefaultLayout({ name: 'A' })
const settings = createInitialImageExportSettings(layout)
const request = (parts: Partial<PrintPdfRequest> = {}): PrintPdfRequest => ({ ...INITIAL_PRINT_OPTIONS, revision: 1, settings,
  fontPreset: resolveLegendFontPreset('neutral'), ...parts })
const snapshot = () => ({ layout, revision: 1 })
const flush = async () => { for (let index = 0; index < 20; index += 1) await Promise.resolve() }
const failure = (code: string) => new ImageExportFailure([{ severity: 'error', code, message: 'x', path: 'x' }])

/** The PDF module with every step under the test's control. */
function setup() {
  const states: PrintPdfState[] = []
  const makes: { options: CreatePrintPdfOptions; paper: string; finish: (blob?: Blob) => void; fail: (error: Error) => void }[] = []
  const artwork = { svg: new Blob(['svg']), bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 },
    content: { minX: 0, minY: 0, maxX: 10, maxY: 10 }, layoutName: '', issues: [] } satisfies PrintArtwork
  const module = {
    preparePrintArtwork: vi.fn<PrintPdfModule['preparePrintArtwork']>(async () => artwork),
    layoutPrintArtwork: vi.fn<PrintPdfModule['layoutPrintArtwork']>((_, { paper, orientation }): PrintLayoutResult => ({ status: 'ok',
      layout: { paper, orientation, rows: 1, columns: 2, pages: [{ name: 'A1' }, { name: 'A2' }] } as unknown as PrintLayout })),
    createPrintPdf: vi.fn<PrintPdfModule['createPrintPdf']>((_, { paper }, options = {}) => new Promise((resolve, reject) => {
      makes.push({ options, paper, finish: (blob = new Blob([paper])) => resolve(blob), fail: reject })
    })),
  }
  const load = vi.fn(async (): Promise<PrintPdfModule> => module)
  const session = createPrintPdfSession(state => states.push(state), load)
  return { states, makes, module, load, session, last: () => states.at(-1)! }
}
type Setup = ReturnType<typeof setup>
const ready = async ({ session, makes }: Setup, first = request()) => { session.update(first, snapshot); await flush(); makes.at(-1)!.finish(); await flush() }

beforeEach(() => {
  let count = 0
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => `blob:${++count}`), revokeObjectURL: vi.fn() }))
})

describe('print PDF session', () => {
  it('prepares, shows the pages, reports progress and hands over the PDF of the request', async () => {
    const all = setup(), { session, makes, states, last } = all
    session.update(request(), snapshot)
    expect(last().phase).toBe('preparing')
    await flush()
    expect(last()).toMatchObject({ phase: 'making', progress: { page: 1, total: 2 }, preview: { artworkUrl: 'blob:1' } })
    makes[0].options.onProgress!(2, 2)
    expect(last().progress).toEqual({ page: 2, total: 2 })
    makes[0].finish()
    await flush()
    expect(last()).toMatchObject({ phase: 'ready', result: { key: printPdfKey(request()) } })
    expect(states.filter(state => state.result)).toHaveLength(1)
  })

  it('loads the module and starts work once for an unchanged request', async () => {
    const all = setup()
    await ready(all)
    all.session.update(request(), snapshot)
    // The padding, title and PNG background are not part of a print.
    all.session.update(request({ settings: { ...settings, padding: 9, showTitleInImage: true, background: 'transparent' } }), snapshot)
    await flush()
    expect(all.load).toHaveBeenCalledTimes(1)
    expect(all.makes).toHaveLength(1)
  })

  it.each([['paper', { paper: 'a3' }], ['orientation', { orientation: 'portrait' }]] as const)('only lays out again for another %s', async (_, change) => {
    const all = setup()
    await ready(all)
    all.session.update(request(change), snapshot)
    expect(all.last()).toMatchObject({ phase: 'making' })
    expect(all.last().result).toBeUndefined()
    await flush()
    expect(all.module.preparePrintArtwork).toHaveBeenCalledTimes(1)
    expect(all.makes).toHaveLength(2)
  })

  it.each([['background', { whiteBackground: false }], ['groups', { settings: { ...settings, showGroups: !settings.showGroups } }],
    ['legends', { settings: { ...settings, showLegends: false } }], ['layout', { revision: 2 }],
    ['legend font', { fontPreset: resolveLegendFontPreset('pixel') }]] as const)('prepares again for another %s, keeping the pages on screen', async (_, change) => {
    const all = setup()
    await ready(all)
    all.session.update(request(change), snapshot)
    expect(all.last()).toMatchObject({ phase: 'preparing', preview: { artworkUrl: 'blob:1' } })
    expect(all.last().result).toBeUndefined()
    await flush()
    expect(all.module.preparePrintArtwork).toHaveBeenCalledTimes(2)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1')
    expect(all.last()).toMatchObject({ phase: 'making', preview: { artworkUrl: 'blob:2' } })
  })

  it('turns "white background" into a transparent or a document background', async () => {
    const all = setup()
    await ready(all)
    await ready(all, request({ whiteBackground: false }))
    expect(all.module.preparePrintArtwork.mock.calls.map(call => call[1].background)).toEqual(['transparent', 'document'])
  })

  it('ends with the last of several quick changes, one PDF in the making at a time', async () => {
    const all = setup(), { session, makes, last } = all
    session.update(request(), snapshot)
    await flush()
    for (const paper of ['a3', 'letter', 'a4', 'letter'] as const) session.update(request({ paper }), snapshot)
    expect(makes[0].options.signal!.aborted).toBe(true)
    await flush()
    // The first has not let go of its canvas yet.
    expect(makes).toHaveLength(1)
    makes[0].fail(new DOMException('', 'AbortError'))
    await flush()
    expect(makes.map(make => make.paper)).toEqual(['a4', 'letter'])
    makes[1].finish()
    await flush()
    expect(last().result!.key).toBe(printPdfKey(request({ paper: 'letter' })))
  })

  it('ignores a PDF, progress and a failure that come after a change', async () => {
    const all = setup(), { session, makes, states } = all
    session.update(request(), snapshot)
    await flush()
    session.update(request({ paper: 'a3' }), snapshot)
    const count = states.length
    makes[0].options.onProgress!(2, 2)
    makes[0].finish()
    await flush()
    expect(states).toHaveLength(count)
  })

  it('uses the paper chosen while the artwork was being prepared', async () => {
    const all = setup()
    all.session.update(request(), snapshot)
    all.session.update(request({ paper: 'letter' }), snapshot)
    await flush()
    expect(all.module.preparePrintArtwork).toHaveBeenCalledTimes(1)
    expect(all.makes.map(make => make.paper)).toEqual(['letter'])
  })

  it('cancels, releases the artwork and stays quiet after stop, and can start again', async () => {
    const all = setup(), { session, makes, states } = all
    session.update(request(), snapshot)
    await flush()
    session.stop()
    expect(makes[0].options.signal!.aborted).toBe(true)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1')
    expect(states.at(-1)).toEqual({ phase: 'preparing' })
    const count = states.length
    makes[0].finish()
    await flush()
    expect(states).toHaveLength(count)
    await ready(all)
    expect(all.last().phase).toBe('ready')
  })

  it('releases nothing twice and makes nothing when stopped while preparing', async () => {
    const all = setup()
    all.session.update(request(), snapshot)
    all.session.stop()
    await flush()
    expect(all.makes).toHaveLength(0)
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('reports too many pages, and recovers with another paper without preparing again', async () => {
    const all = setup()
    all.module.layoutPrintArtwork.mockReturnValueOnce({ status: 'too-many-pages', pageCount: 51, maxPages: 50 })
    all.session.update(request(), snapshot)
    await flush()
    expect(all.last()).toEqual({ phase: 'failed', failure: { kind: 'too-many-pages', pageCount: 51, maxPages: 50 }, preview: undefined })
    all.session.update(request({ paper: 'a3' }), snapshot)
    await flush()
    expect(all.last().phase).toBe('making')
    expect(all.module.preparePrintArtwork).toHaveBeenCalledTimes(1)
  })

  it('tells a module that did not load from a failed PDF, and tries again only when asked', async () => {
    const all = setup()
    all.load.mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
    all.session.update(request(), snapshot)
    await flush()
    expect(all.last().failure).toEqual({ kind: 'load', detail: 'Failed to fetch dynamically imported module' })
    all.session.update(request(), snapshot)
    expect(all.load).toHaveBeenCalledTimes(1)
    all.session.retry()
    await flush()
    expect(all.last().phase).toBe('making')
    all.makes[0].fail(failure('image.canvas_unavailable'))
    await flush()
    expect(all.last()).toMatchObject({ phase: 'failed', failure: { kind: 'issues', issues: [{ code: 'image.canvas_unavailable' }] } })
  })

  it('passes on why the artwork could not be prepared', async () => {
    const all = setup()
    all.module.preparePrintArtwork.mockRejectedValueOnce(failure('image.empty')).mockRejectedValueOnce(new Error('odd'))
    all.session.update(request(), snapshot)
    await flush()
    expect(all.last().failure).toMatchObject({ kind: 'issues', issues: [{ code: 'image.empty' }] })
    all.session.retry()
    await flush()
    expect(all.last().failure).toMatchObject({ kind: 'issues', issues: [{ code: 'image.serialize_failed', message: 'PDF generation failed: odd' }] })
  })
})
