import { expect, it } from 'vitest'
import { DEFAULT_SETTINGS, parseSettings, sanitizeSettings } from '../src/settings'
import { resetTypographySpacing, resolveObjectTypography } from '../src/objectTypography'
import { wordTypography } from '../src/wordTypography'

it('preserves legacy table and caption typography and existing outside gaps', () => {
  const settings = sanitizeSettings({ fontSizePt: 12, lineHeight: 1.8, chineseFontFamily: 'FangSong', westernFontFamily: 'Times New Roman', paragraphAlignment: 'right', paragraphIndent: 4 })
  expect(resolveObjectTypography(settings, 'tableText')).toMatchObject({ fontSizePt: 11.16, paragraphAlignment: 'left', paragraphIndent: 0, paragraphLineSpacing: { kind: 'atLeast', pt: 17.856 }, beforePt: 0, afterPt: 0 })
  for (const kind of ['tableCaption', 'figureCaption'] as const) {
    expect(resolveObjectTypography(settings, kind)).toMatchObject({ fontSizePt: 12, chineseFontFamily: 'FangSong', westernFontFamily: 'Times New Roman', paragraphAlignment: 'center', paragraphIndent: 0, paragraphLineSpacing: { kind: 'atLeast', pt: 21.6 } })
  }
})

it('roundtrips independent object typography and passes canonical values to Word', () => {
  const settings = sanitizeSettings({ ...DEFAULT_SETTINGS, objectTypography: { ...DEFAULT_SETTINGS.objectTypography,
    tableText: { ...DEFAULT_SETTINGS.objectTypography.tableText, fontSizePt: 13.5, paragraphAlignment: 'right', paragraphIndent: 2, paragraphLineSpacing: { kind: 'oneAndHalf' }, beforePt: 3.25, afterPt: 5.5 },
  } })
  expect(parseSettings(JSON.stringify(settings))).toEqual(settings)
  expect(wordTypography(settings).objects?.tableText).toMatchObject({ fontSizePt: 13.5, alignment: 'right', lineSpacing: { kind: 'oneAndHalf' }, indentChars: 2, beforePt: 3.25, afterPt: 5.5, documentAlignment: false })
  expect(settings.elementSpacingPt.table).toEqual(DEFAULT_SETTINGS.elementSpacingPt.table)
  expect(resolveObjectTypography(settings, 'tableCaption').paragraphAlignment).toBe('center')
})

it('bounds malformed overrides and resets every paragraph gap without changing typography', () => {
  const settings = parseSettings('{"objectTypography":{"tableText":{"fontSizePt":999,"paragraphAlignment":"bad","paragraphIndent":3,"paragraphLineSpacing":{"kind":"multiple","value":99},"beforePt":-8,"afterPt":999},"tableCaption":null}}')
  expect(settings.objectTypography.tableText).toMatchObject({ fontSizePt: 96, paragraphAlignment: null, paragraphIndent: 0,
    paragraphLineSpacing: { kind: 'multiple', value: 10 }, beforePt: 0, afterPt: 180 })
  const reset = sanitizeSettings({ ...settings, ...resetTypographySpacing(settings) })
  expect(reset.objectTypography.tableText).toEqual({ ...settings.objectTypography.tableText, beforePt: 0, afterPt: 0 })
  expect(reset.objectTypography.tableCaption).toEqual(settings.objectTypography.tableCaption)
  expect(reset.elementSpacingPt).toEqual(DEFAULT_SETTINGS.elementSpacingPt)
})
