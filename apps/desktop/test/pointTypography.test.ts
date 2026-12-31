import { afterEach, expect, it, vi } from 'vitest'
import { bodyTypographyCss, requestedFontFamilies } from '../src/bodyTypography'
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

afterEach(() => { vi.restoreAllMocks() })

it('keeps macOS Chinese preset families in the preview and Word', () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh)')
  expect(wordTypography(DEFAULT_SETTINGS).chineseFont).toBe('PingFang SC')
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

it('uses matching Windows families for preview, native metrics and DOCX presets', () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')
  const defaults = wordTypography(DEFAULT_SETTINGS)
  expect(defaults.headings?.h1.chineseFont).toBe('Microsoft YaHei')
  expect(defaults.objects?.tableCaption.chineseFont).toBe('Microsoft YaHei')
  for (const [stack, chinese, western] of [
    [FONT_FAMILY_PRESETS[0].value, 'Microsoft YaHei', 'Segoe UI'],
    [FONT_FAMILY_PRESETS[1].value, 'SimSun', 'Cascadia Mono'],
    [FONT_FAMILY_PRESETS[2].value, 'SimSun', 'Georgia'],
  ] as const) {
    const settings = { ...DEFAULT_SETTINGS, chineseFontFamily: stack, westernFontFamily: stack }
    expect(requestedFontFamilies(settings)).toEqual([chinese, western])
    expect(bodyTypographyCss(settings).split('local(')[1]).toContain(chinese)
    expect(wordTypography(settings)).toMatchObject({ chineseFont: chinese, westernFont: western })
  }
  const custom = { ...DEFAULT_SETTINGS, chineseFontFamily: 'FangSong', westernFontFamily: 'Times New Roman' }
  expect(requestedFontFamilies(custom)).toEqual(['FangSong', 'Times New Roman'])
  expect(wordTypography(custom)).toMatchObject({ chineseFont: 'FangSong', westernFont: 'Times New Roman' })
})
