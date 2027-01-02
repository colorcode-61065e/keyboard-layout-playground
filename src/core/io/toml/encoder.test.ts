import { describe, expect, it } from 'vitest'
import { createDefaultEncoder, createDefaultKey, createDefaultLayout } from '../../model/defaults'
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
const ALL = `[[group]]
id = "g"
name = "G"
color = "#C9B5DD"

[[tag]]
id = "t"
name = "T"
color = "#C9B5DD"

[[encoder]]
id = "volume"
position = [1.5, -2]
size = [1.5, 1]
diameter = "19mm"
push = true
color = "#3A3A3C"
rotation = 30
group = "g"
tags = ["t"]
`

describe('[[encoder]] import', () => {
  it('reads every attribute', () => {
    expect(read(ALL).parts).toEqual([{ kind: 'encoder', id: 'volume', position: { x: 1.5, y: -2 }, rotation: 30,
      shape: { primary: { width: 1.5, height: 1 }, stepped: false }, circle: { diameter: mmToU(19) }, push: true, color: '#3A3A3C',
      groupId: 'g', tagIds: ['t'] }])
  })
  it('needs nothing but a position', () => {
    const layout = read('[[encoder]]\nposition = [0, 0]\n')
    expect(layout.parts).toEqual([createDefaultEncoder({ id: layout.parts[0].id, position: { x: 0, y: 0 } })])
    expect(uToMm(layout.parts[0].circle!.diameter)).toBeCloseTo(15, 10)
    expect(layout.keys).toEqual([])
  })
  it('takes sizes in u and in mm', () => {
    const [u, mm] = read('[[encoder]]\nposition = [0, 0]\ndiameter = 1\n\n[[encoder]]\nposition = [2, 0]\ndiameter = "19.05mm"\n').parts
    expect(u.circle!.diameter).toBe(1)
    expect(mm.circle!.diameter).toBeCloseTo(1, 12)
  })
  it.each(['legend = "A"', 'profile = "DSA"', 'switch_mount = "mx"', 'legend_color = "#000000"', 'stepped = true', 'offset = [0, 0]'])(
    'refuses %s, which is for keys', attribute => {
      expect(codes(`[[encoder]]\nposition = [0, 0]\n${attribute}\n`)).toEqual([['toml.unknown_field', `encoder[0].${attribute.split(' ')[0]}`]])
    })
  it('refuses one without a position, and an ID a key has', () => {
    expect(codes('[[encoder]]\npush = true\n')).toEqual([['toml.required', 'encoder[0].position']])
    expect(importToml(head + '[[key]]\nid = "a"\nposition = [0, 0]\nswitch_mount = "mx"\n\n[[encoder]]\nid = "a"\nposition = [1, 0]\n').ok).toBe(false)
  })
  it.each(['diameter = 0', 'diameter = -1', 'diameter = "0mm"', 'size = [0, 1]', 'size = [1, "-3mm"]', 'diameter = "15cm"'])('refuses %s', attribute => {
    expect(importToml(head + `[[encoder]]\nposition = [0, 0]\n${attribute}\n`).ok).toBe(false)
  })
})

describe('[[encoder]] export', () => {
  it('gives the same parts back, and the same text the second time', () => {
    const layout = read(ALL), text = write(layout), again = read(text.slice(head.length))
    expect(again.parts).toEqual(layout.parts)
    expect(write(again)).toBe(text)
  })
  it('writes only what is not a default, and always the diameter, in mm', () => {
    const layout = { ...createDefaultLayout({ name: '' }), parts: [createDefaultEncoder({ id: 'encoder-1', position: { x: 1, y: 0 } })] }
    expect(write(layout)).toMatch(/\[\[encoder\]\]\nid = "encoder-1"\nposition = \[1(\.0)?, 0(\.0)?\]\ndiameter = "15mm"\n$/)
  })
  it('keeps a diameter in mm as it was written', () => {
    for (const mm of ['12', '15', '19', '25', '16.5', '0.1', '33.333']) {
      const once = write(read(`[[encoder]]\nposition = [0, 0]\ndiameter = "${mm}mm"\n`))
      expect(once).toContain(`diameter = "${mm}mm"`)
      expect(write(read(once.slice(head.length)))).toBe(once)
    }
  })
  it('comes after the runs and the keys, and never goes into a run', () => {
    const layout = createDefaultLayout({ name: '' })
    layout.keys = [0, 1, 2, 4, 5, 6].map((x, index) => createDefaultKey({ id: `key-${index + 1}`, position: { x, y: 0 }, primary: { width: 1, height: 1 } }))
    layout.keys.push({ ...createDefaultKey({ id: 'key-7', position: { x: 9, y: 3 }, primary: { width: 1, height: 1 } }), rotation: 10 })
    layout.parts = [createDefaultEncoder({ id: 'encoder-1', position: { x: 3, y: 0 } })]
    const text = write(layout), tables = [...text.matchAll(/^\[\[(\w+)\]\]/gm)].map(match => match[1])
    expect(tables).toEqual([...tables.filter(name => name !== 'encoder'), 'encoder'])
    expect(tables).toContain('key')
    expect(text.slice(0, text.indexOf('[[encoder]]'))).not.toContain('encoder-1')
    const without = write({ ...layout, parts: [] })
    expect(text.startsWith(without.trimEnd())).toBe(true)
  })
})
