import { expect, it } from 'vitest'
import { createDefaultBoard, createDefaultEncoder, createDefaultKey, createDefaultLayout, createDefaultTrackball } from '../../model/defaults'
import type { LayoutPart } from '../../model/layout'
import { exportKle } from './export'
import { importKle } from './import'

const at = (x: number) => ({ x, y: 0 })
const write = (parts: LayoutPart[]) => {
  const layout = { ...createDefaultLayout({ name: '' }), keys: [createDefaultKey({ id: 'k', position: at(0), primary: { width: 1, height: 1 } })], parts }
  const result = exportKle(layout)
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  return result
}
const knobs = [createDefaultEncoder({ id: 'e1', position: at(2) }), createDefaultEncoder({ id: 'e2', position: at(3) })]
const balls = [createDefaultTrackball({ id: 't1', position: at(5) }), createDefaultTrackball({ id: 't2', position: at(9) })]
const board = createDefaultBoard({ id: 'b1', position: at(12) })

it('leaves trackballs and boards out, and writes the keys and knobs as if they were not there', () => {
  const plain = write(knobs), all = write([balls[0], knobs[0], board, balls[1], knobs[1]])
  expect(all.text).toBe(plain.text)
  const back = importKle(all.text)
  if (!back.ok) throw new Error(JSON.stringify(back.issues))
  expect([back.layout.keys.length, back.layout.parts.map(part => part.kind)]).toEqual([1, ['encoder', 'encoder']])
})
it('tells how many were left out, and nothing where there are none', () => {
  const told = (parts: LayoutPart[]) => write(parts).issues.filter(issue => /trackball|board/.test(issue.code)).map(issue => [issue.severity, issue.code, issue.values])
  expect(told([...balls, board])).toEqual([['warning', 'kle.export.trackball_board_loss', { trackballs: 2, boards: 1 }]])
  expect(told(balls)).toEqual([['warning', 'kle.export.trackball_loss', { trackballs: 2, boards: 0 }]])
  expect(told([board])).toEqual([['warning', 'kle.export.board_loss', { trackballs: 0, boards: 1 }]])
  expect(told(knobs)).toEqual([])
})
