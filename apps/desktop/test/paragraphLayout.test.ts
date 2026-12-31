import { expect, it } from 'vitest'
import { parseSettings, sanitizeSettings } from '../src/settings'
import { applyBodyTypography } from '../src/bodyTypography'
import { wordTypography } from '../src/wordTypography'

it('migrates the existing multiplier once and preserves canonical settings', () => {
  const value = parseSettings('{"lineHeight":1.8}')
  expect(value.paragraphLineSpacing).toEqual({ kind: 'multiple', value: 1.8 })
  expect(parseSettings(JSON.stringify(value))).toEqual(value)
  expect(sanitizeSettings({ paragraphAlignment: 'right', paragraphLineSpacing: { kind: 'exact', pt: 24 } })).toMatchObject({ paragraphAlignment: 'right', paragraphLineSpacing: { kind: 'exact', pt: 24 } })
})

it('uses the identical point length for CSS and native Word layout', () => {
  const settings = sanitizeSettings({ paragraphAlignment: 'justify', paragraphLineSpacing: { kind: 'exact', pt: 24.5 } })
  applyBodyTypography(settings)
  expect(document.documentElement.style.getPropertyValue('--omd-body-line-height')).toBe('24.5pt')
  expect(document.documentElement.style.getPropertyValue('--omd-body-align')).toBe('justify')
  expect(wordTypography(settings).bodyParagraph).toEqual({ alignment: 'justify', lineSpacing: { kind: 'exact', pt: 24.5 } })
})

it('validates nonfinite values and limits without changing unrelated preferences', () => {
  expect(sanitizeSettings({ paragraphLineSpacing: { kind: 'exact', pt: Infinity } }).paragraphLineSpacing).toEqual({ kind: 'exact', pt: 18 })
  expect(sanitizeSettings({ paragraphLineSpacing: { kind: 'multiple', value: 99 } }).paragraphLineSpacing).toEqual({ kind: 'multiple', value: 10 })
})
