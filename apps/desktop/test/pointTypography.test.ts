import { expect, it } from 'vitest'
import { DEFAULT_SETTINGS, FONT_FAMILY_PRESETS, parseSettings, sanitizeSettings } from '../src/settings'
import { applyElementSpacing } from '../src/elementSpacing'
import { wordTypography } from '../src/wordTypography'

it('migrates legacy pixels once and persists canonical point values without appearance rounding', () => {
  const migrated = parseSettings(JSON.stringify({ fontSize: 18, paragraphIndent: 2, elementSpacing: { body: { before: 3.1, after: 7.3 } } }))
  expect(migrated.fontSizePt).toBe(13.5)
  expect(migrated.elementSpacingPt.body).toEqual({ before: 2.325, after: 5.475 })
  expect(parseSettings(JSON.stringify(migrated))).toEqual(migrated)
  expect(JSON.stringify(migrated)).not.toMatch(/"fontSize"|"elementSpacing"/)
  expect(sanitizeSettings({ ...migrated, fontSizePt: 13.75 }).fontSizePt).toBe(13.75)
})

it('uses the same Chinese preset families as the preview', () => {
  expect(wordTypography(DEFAULT_SETTINGS).chineseFont).toMatch(/PingFang SC|Microsoft YaHei/)
  expect(wordTypography({ ...DEFAULT_SETTINGS, chineseFontFamily: FONT_FAMILY_PRESETS[2].value }).chineseFont).toBe('Songti SC')
})

it('renders point values and exports the identical canonical numbers', () => {
  const settings = sanitizeSettings({ ...DEFAULT_SETTINGS, fontSizePt: 13.5, chineseFontFamily: 'FangSong', westernFontFamily: 'Times New Roman',
    elementSpacingPt: { ...DEFAULT_SETTINGS.elementSpacingPt, body: { before: 3.25, after: 5.5 } } })
  applyElementSpacing(settings.elementSpacingPt, settings.fontSizePt)
  expect(document.documentElement.style.getPropertyValue('--omd-space-body-before')).toBe('3.25pt')
  const word = wordTypography(settings)
  expect(word.fontSizePt).toBe(13.5)
  expect(word.spaces.body).toEqual({ before: 3.25, after: 5.5 })
  expect(word.chineseFont).toBe('FangSong')
  expect(word.westernFont).toBe('Times New Roman')
})
