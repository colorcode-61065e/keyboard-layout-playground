import { describe, expect, it } from 'vitest'
import { createDefaultBoard, createDefaultEncoder, createDefaultLayout, createDefaultTrackball } from '../../model/defaults'
import type { Board, Trackball } from '../../model/layout'
import { mmToU, uToMm } from '../../units/measurement'
import { exportToml } from './export'
import { importToml } from './import'

const head = 'version = 1\n\n'
const read = (toml: string) => {
  const result = importToml(head + toml)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result.layout
}
const codes = (toml: string) => importToml(head + toml).issues.map(issue => [issue.code, issue.path])
const write = (layout: Parameters<typeof exportToml>[0]) => {
  const result = exportToml(layout)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result.text
}
const MEMBERS = '[[group]]\nid = "g"\nname = "G"\ncolor = "#C9B5DD"\n\n[[tag]]\nid = "t"\nname = "T"\ncolor = "#C9B5DD"\n\n'
const TRACKBALL = `[[trackball]]
id = "ball"
position = [12, -3]
size = [2, 1.25]
diameter = "19mm"
ball_offset = ["0mm", "3mm"]
color = "#AA2233"
base_color = "#F4F1E8"
rotation = 30
group = "g"
tags = ["t"]
`
const BOARD = `[[board]]
id = "mcu"
position = [6, 0]
size = ["18mm", "33mm"]
label = "Pro Micro"
rotation = 90
group = "g"
tags = ["t"]
`

describe('import', () => {
  it('reads every attribute of both', () => {
    const member = { groupId: 'g', tagIds: ['t'] }
    expect(read(MEMBERS + TRACKBALL + '\n' + BOARD).parts).toEqual([
      { kind: 'trackball', id: 'ball', position: { x: 12, y: -3 }, rotation: 30, shape: { primary: { width: 2, height: 1.25 }, stepped: false },
        circle: { diameter: mmToU(19), offset: { x: 0, y: mmToU(3) } }, color: '#AA2233', baseColor: '#F4F1E8', ...member },
      { kind: 'board', id: 'mcu', position: { x: 6, y: 0 }, rotation: 90, shape: { primary: { width: mmToU(18), height: mmToU(33) }, stepped: false },
        label: 'Pro Micro', ...member }])
  })
  it('needs nothing but a position: a 34mm ball without a base, and a board of 18 x 33mm without a name', () => {
    const [ball, board] = read('[[trackball]]\nposition = [0, 0]\n\n[[board]]\nposition = [0, 0]\n').parts as [Trackball, Board]
    expect(uToMm(ball.circle.diameter)).toBeCloseTo(34, 10)
    expect(ball.shape.primary).toEqual({ width: ball.circle.diameter, height: ball.circle.diameter })
    expect([ball.circle.offset, ball.color, ball.baseColor, ball.rotation, ball.tagIds]).toEqual([{ x: 0, y: 0 }, '#E9E9EC', '#A7ABB2', 0, []])
    expect([uToMm(board.shape.primary.width), uToMm(board.shape.primary.height)].map(mm => +mm.toFixed(9))).toEqual([18, 33])
    expect(board).not.toHaveProperty('label')
  })
  it('makes the base it leaves out as large as the ball it has', () => {
    const [ball] = read('[[trackball]]\nposition = [0, 0]\ndiameter = 1.5\n').parts
    expect(ball.shape.primary).toEqual({ width: 1.5, height: 1.5 })
  })
  it('takes every length in u and in mm', () => {
    const parts = read(`[[trackball]]\nposition = [0, 0]\nsize = [2, 1]\ndiameter = 1\nball_offset = [-0.5, 1]\n
[[trackball]]\nposition = [0, 0]\nsize = ["38.1mm", "19.05mm"]\ndiameter = "19.05mm"\nball_offset = ["-9.525mm", "19.05mm"]\n
[[board]]\nposition = [0, 0]\nsize = [2, 1]\n
[[board]]\nposition = [0, 0]\nsize = ["38.1mm", "19.05mm"]\n`).parts
    for (const [u, mm] of [[parts[0], parts[1]], [parts[2], parts[3]]]) {
      expect(mm.shape.primary.width).toBeCloseTo(u.shape.primary.width, 12)
      expect(mm.shape.primary.height).toBeCloseTo(u.shape.primary.height, 12)
    }
    expect(parts[1].circle!.diameter).toBeCloseTo(1, 12)
    expect([parts[0], parts[1]].map(part => [part.circle!.offset!.x, part.circle!.offset!.y].map(value => +value.toFixed(12)))).toEqual([[-.5, 1], [-.5, 1]])
  })
  it.each([['trackball', 'push = true'], ['trackball', 'legend = "A"'], ['trackball', 'label = "A"'], ['trackball', 'stepped = true'],
    ['board', 'color = "#000000"'], ['board', 'diameter = 1'], ['board', 'kind = "pico"'], ['board', 'ball_offset = [0, 0]'], ['encoder', 'ball_offset = [0, 0]']])(
    'refuses in [[%s]] %s', (table, attribute) => {
      expect(codes(`[[${table}]]\nposition = [0, 0]\n${attribute}\n`)).toEqual([['toml.unknown_field', `${table}[0].${attribute.split(' ')[0]}`]])
    })
  it('refuses one without a position', () => {
    expect(codes('[[trackball]]\ndiameter = 1\n\n[[board]]\nlabel = "A"\n')).toEqual([['toml.required', 'trackball[0].position'], ['toml.required', 'board[0].position']])
  })
  it('refuses an ID that a key or any other part has', () => {
    const tables = ['key', 'encoder', 'trackball', 'board'].map(table => `[[${table}]]\nid = "a"\nposition = [0, 0]\n`)
    for (const [i, first] of tables.entries()) for (const second of tables.slice(i + 1))
      expect(codes(first + '\n' + second).map(([code]) => code)).toContain('toml.duplicate_id')
  })
  it.each([['trackball', 'diameter = 0'], ['trackball', 'diameter = "-3mm"'], ['trackball', 'size = [0, 1]'], ['trackball', 'ball_offset = ["3cm", "0mm"]'],
    ['trackball', 'ball_offset = ["3mm", 0]'], ['board', 'size = ["0mm", "33mm"]'], ['board', 'size = [1, -1]'], ['board', 'label = 3']])('refuses in [[%s]] %s', (table, attribute) => {
    expect(importToml(head + `[[${table}]]\nposition = [0, 0]\n${attribute}\n`).ok).toBe(false)
  })
  it('refuses a base color that is no text, and warns of one that is not #RRGGBB', () => {
    expect(codes('[[trackball]]\nposition = [0, 0]\nsize = [2, 2]\nbase_color = 3\n')).toHaveLength(1)
    expect(codes('[[trackball]]\nposition = [0, 0]\nsize = [2, 2]\nbase_color = "grey"\n')).toEqual([['color.non_canonical', 'parts[0].baseColor']])
  })
  it('takes a base color without a base, and leaves it unused', () => {
    const toml = '[[trackball]]\nposition = [0, 0]\nbase_color = "#202024"\n'
    expect(codes(toml)).toEqual([])
    expect((read(toml).parts[0] as Trackball).baseColor).toBe('#A7ABB2')
  })
  it('has no defaults for parts', () => {
    expect(codes('[defaults]\ndiameter = 1\n')[0][0]).toBe('toml.unknown_field')
  })
})

describe('export', () => {
  it('gives the same parts back, and the same text the second time', () => {
    const layout = read(MEMBERS + TRACKBALL + '\n' + BOARD), text = write(layout), again = read(text.slice(head.length))
    expect(again.parts).toEqual(layout.parts)
    expect(write(again)).toBe(text)
    for (const literal of ['size = [2, 1.25]', 'diameter = "19mm"', 'ball_offset = ["0mm", "3mm"]', 'color = "#AA2233"\nbase_color = "#F4F1E8"\n', 'size = ["18mm", "33mm"]', 'label = "Pro Micro"'])
      expect(text.replace(/(\d)\.0\b/g, '$1')).toContain(literal)
  })
  it('always writes the sizes of bases and boards, and the offset only where there is one', () => {
    const layout = { ...createDefaultLayout({ name: '' }), parts: [createDefaultTrackball({ id: 'ball', position: { x: 0, y: 0 } }), createDefaultBoard({ id: 'mcu', position: { x: 4, y: 0 } })] }
    const text = write(layout).replace(/(\d)\.0\b/g, '$1')
    expect(text).toContain('[[trackball]]\nid = "ball"\nposition = [0, 0]\nsize = [2.5, 2.5]\ndiameter = "34mm"\n\n[[board]]')
    expect(text).toMatch(/\[\[board\]\]\nid = "mcu"\nposition = \[4, 0\]\nsize = \["18mm", "33mm"\]\nlabel = "Pro Micro"\n$/)
  })
  it('writes the base color only where there is a base of another color than the default', () => {
    const ball = createDefaultTrackball({ id: 'ball', position: { x: 0, y: 0 } }), side = ball.circle.diameter
    const text = (change: Partial<Trackball>) => write({ ...createDefaultLayout({ name: '' }), parts: [{ ...ball, ...change }] })
    for (const baseColor of ['#A7ABB2', '#a7abb2']) expect(text({ baseColor })).not.toContain('base_color')
    expect(text({ baseColor: '#202024' })).toContain('base_color = "#202024"')
    const without = text({ baseColor: '#202024', shape: { primary: { width: side, height: side }, stepped: false } })
    expect(without).not.toMatch(/size|base_color/)
    expect(write(read(without.slice(head.length)))).toBe(without)
  })
  it('keeps millimetres as they were written', () => {
    for (const mm of ['10', '18', '19', '23.5', '33', '51', '0.1', '33.333']) {
      const once = write(read(`[[trackball]]\nposition = [0, 0]\ndiameter = "${mm}mm"\nball_offset = ["-${mm}mm", "3mm"]\n\n[[board]]\nposition = [0, 0]\nsize = ["${mm}mm", "33mm"]\n`))
      for (const literal of [`diameter = "${mm}mm"`, `ball_offset = ["-${mm}mm", "3mm"]`, `size = ["${mm}mm", "33mm"]`]) expect(once).toContain(literal)
      expect(write(read(once.slice(head.length)))).toBe(once)
    }
  })
  it('keeps a ball without a base without one', () => {
    const text = write(read('[[trackball]]\nposition = [0, 0]\ndiameter = "19mm"\n'))
    expect(text).not.toContain('size')
    expect(write(read(text.slice(head.length)))).toBe(text)
  })
  it('leaves out a size that is the one of the ball but for a rounding error', () => {
    for (const mm of [34, 33.333, 10]) for (const error of [0, 4e-5, -4e-5]) {
      const ball = createDefaultTrackball({ id: 'ball', position: { x: 0, y: 0 } }), side = mm / 19.05 + error
      ball.circle.diameter = mm / 19.05
      ball.shape.primary = { width: side, height: side }
      const text = write({ ...createDefaultLayout({ name: '' }), parts: [ball] })
      expect(text).not.toContain('size')
      expect(write(read(text.slice(head.length)))).toBe(text)
    }
  })
  it('writes knobs, trackballs and boards in this order, each kind as placed', () => {
    const at = { x: 0, y: 0 }
    const layout = { ...createDefaultLayout({ name: '' }), parts: [createDefaultBoard({ id: 'b2', position: at }), createDefaultTrackball({ id: 't2', position: at }),
      createDefaultEncoder({ id: 'e1', position: at }), createDefaultBoard({ id: 'b1', position: at }), createDefaultTrackball({ id: 't1', position: at })] }
    const text = write(layout)
    expect([...text.matchAll(/id = "(\w+)"/g)].map(match => match[1])).toEqual(['e1', 't2', 't1', 'b2', 'b1'])
    expect(write(read(text.slice(head.length)))).toBe(text)
  })
})
