import { createHash } from 'node:crypto'
import { expect, it } from 'vitest'
import { exportToml } from '../../../core/io/toml/export'
import { templateLayout } from './templateFixture'

// Written before trackballs and controller boards were added: number of characters and the start of the SHA-256.
it.each([
  ['hhkb-ansi', '1u', 4708, '8d53154339db'],
  ['hhkb-jis', '1u', 5661, 'd33efa52ef44'],
  ['lofree-flow-lite2-84-ansi', '1u', 6472, '3b4d66c088b4'],
  ['lofree-flow-lite2-84-jis', '1u', 6917, 'a4be75cdb280'],
  ['lofree-flow-lite2-100-ansi', '1u', 7504, 'f5884e061f9d'],
  ['lofree-flow-lite2-100-jis', '1u', 7851, '8534b8e16579'],
  ['jiffy75-lp', '1u', 7060, 'e84de26fbc77'],
  ['cornix-lp', '1u', 5479, '2913057cdfb4'],
  ['hhkb-ansi', '17mm', 5198, '184c45fee7fc'],
  ['hhkb-jis', '17mm', 6276, '333a380e5c0a'],
  ['lofree-flow-lite2-84-ansi', '17mm', 7190, '1b2d8a63bf06'],
  ['lofree-flow-lite2-84-jis', '17mm', 7593, '2fda8599ffa2'],
  ['lofree-flow-lite2-100-ansi', '17mm', 8352, '4f58757fbd6a'],
  ['lofree-flow-lite2-100-jis', '17mm', 8593, '455211f5ef2a'],
  ['jiffy75-lp', '17mm', 7909, 'df2132727e99'],
  ['cornix-lp', '17mm', 5889, '8545b47a1912'],
  ['hhkb-ansi', '16mm', 5002, '027b64f886db'],
  ['hhkb-jis', '16mm', 6036, '217f88421c43'],
  ['lofree-flow-lite2-84-ansi', '16mm', 6902, '4873168d689e'],
  ['lofree-flow-lite2-84-jis', '16mm', 7327, '641b885a9a3a'],
  ['lofree-flow-lite2-100-ansi', '16mm', 8012, 'cbc3815f5990'],
  ['lofree-flow-lite2-100-jis', '16mm', 8299, '48ad0206bccb'],
  ['jiffy75-lp', '16mm', 7579, 'd7f059b6d922'],
  ['cornix-lp', '16mm', 5747, '79df4746d985'],
] as const)('writes the product template %s at %s to the byte as before', (id, pitch, length, hash) => {
  const result = exportToml(templateLayout(id, pitch))
  if (!result.ok) throw new Error(JSON.stringify(result.issues))
  expect([result.text.length, createHash('sha256').update(result.text).digest('hex').slice(0, 12)]).toEqual([length, hash])
})
