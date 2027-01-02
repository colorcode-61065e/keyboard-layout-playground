import { describe, expect, it } from 'vitest'
import { appI18n } from '../../../shared/i18n/i18n'
import { importKle } from '../../../core/io/kle/import'
import { importToml } from '../../../core/io/toml/import'
import { createDefaultLayout } from '../../../core/model/defaults'
import { validateKeyboardLayout } from '../../../core/validation/layout'
import { IMAGE_ISSUE_DESCRIPTORS, KLE_EXPORT_ISSUE_CODES, KLE_IMPORT_ISSUE_CODES,
  KNOWN_ISSUE_DESCRIPTORS, presentIssue, SEMANTIC_ISSUE_DESCRIPTORS,
  TOML_EXPORT_ISSUE_CODES, TOML_IMPORT_ISSUE_CODES } from './issuePresentation'

const completeValues = { trackballs: 2, boards: 1,
  id: '<entity-id>', minimum: 0, maximum: 9, width: 0.84, mount: 'mx', profile: 'DSA', row: 9,
  expected: 'string', allowed: 'grid, relative-grid, free', length: 2, supported: 1,
  kind: 'key', fallback: 'DSA', height: 2048, maxLongEdge: 4096, maxPixels: 16_000_000,
}

describe('known issue registry', () => {
  it('covers every typed Semantic and Image code and every explicit TOML and KLE code list', () => {
    const codes = [...Object.keys(SEMANTIC_ISSUE_DESCRIPTORS), ...TOML_IMPORT_ISSUE_CODES,
      ...TOML_EXPORT_ISSUE_CODES, ...KLE_IMPORT_ISSUE_CODES, ...KLE_EXPORT_ISSUE_CODES,
      ...Object.keys(IMAGE_ISSUE_DESCRIPTORS)]
    expect(new Set(codes).size).toBe(codes.length)
    expect(Object.keys(KNOWN_ISSUE_DESCRIPTORS).sort()).toEqual([...codes].sort())
  })

  it('renders every known code in ja and en without unresolved placeholders', async () => {
    for (const locale of ['ja', 'en'] as const) {
      await appI18n.changeLanguage(locale)
      // A syntax error is translated from the parser's sentence, tested on its own (tomlSyntaxPresentation).
      for (const code of Object.keys(KNOWN_ISSUE_DESCRIPTORS).filter(code => code !== 'toml.syntax')) {
        const result = presentIssue({ code, message: 'Original fallback.', entityId: '<key-1>', values: completeValues }, appI18n.t)
        expect(result.translated, code).toBe(true)
        expect(result.summary, code).not.toContain('{{')
        expect(result.summary, code).not.toBe('')
      }
    }
    await appI18n.changeLanguage('en')
  })

  it('falls back to the English original for unknown codes and missing required values', async () => {
    await appI18n.changeLanguage('ja')
    expect(presentIssue({ code: 'future.unknown', message: '<raw> stays literal' }, appI18n.t))
      .toEqual({ summary: '<raw> stays literal', translated: false })
    expect(presentIssue({ code: 'toml.enum', message: 'Expected one of: a, b.' }, appI18n.t))
      .toEqual({ summary: 'Expected one of: a, b.', translated: false })
    await appI18n.changeLanguage('en')
  })

  it('names no file format for image making failures that PNG and SVG share, keeping the English original as detail', async () => {
    const failures = [
      ['image.measurement_failed', 'An artwork element could not be measured safely.'],
      ['image.serialize_failed', 'SVG serialization failed: Unsafe or incomplete SVG output.'],
      ['image.decode_failed', 'The generated SVG could not be decoded as an independent image: blocked'],
    ] as const
    for (const [locale, summary] of [['ja', '画像を作れませんでした。'], ['en', 'The image could not be made.']] as const) {
      await appI18n.changeLanguage(locale)
      for (const [code, message] of failures) {
        expect(presentIssue({ code, message }, appI18n.t), `${locale} ${code}`)
          .toEqual({ summary, detail: message, translated: true })
      }
    }
    await appI18n.changeLanguage('en')
  })

  it('receives structured values directly from Semantic, TOML, and KLE producers', () => {
    const duplicateLayout = createDefaultLayout({ name: '' })
    duplicateLayout.keys = []
    const base = {
      id: 'key-1', position: { x: 0, y: 0 }, rotation: 0,
      shape: { primary: { width: 0.84, height: 1 }, stepped: false },
      keycapStyle: { profile: 'DSA' as const, color: '#FFFFFF' },
      legend: { text: {}, colors: {}, sizes: {} }, tagIds: [], switchMount: 'mx' as const,
    }
    duplicateLayout.keys = [base, structuredClone(base)]
    expect(validateKeyboardLayout(duplicateLayout).find(issue => issue.code === 'id.duplicate_key')?.values)
      .toEqual({ id: 'key-1' })

    const toml = importToml('version = 1\n[editor]\nsnap_mode = "other"')
    expect(toml.issues.find(issue => issue.code === 'toml.enum')?.values)
      .toEqual({ allowed: 'grid, relative-grid, free' })

    const kle = importKle(JSON.stringify([[{ p: 'unknown-profile', sm: 'unknown-mount' }, 'A']]))
    expect(kle.issues.find(issue => issue.code === 'kle.unknown_profile')?.values)
      .toEqual({ profile: 'unknown-profile', fallback: 'DSA' })
    expect(kle.issues.find(issue => issue.code === 'kle.unknown_switch_mount')?.values)
      .toEqual({ mount: 'unknown-mount', fallback: 'other' })
  })
})
