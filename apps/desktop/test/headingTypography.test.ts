import { expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, parseSettings, sanitizeSettings } from '../src/settings'
import { resolveHeadingTypography } from '../src/headingTypography'
import { applyHeadingTypography } from '../src/headingTypographyCss'
import { wordTypography } from '../src/wordTypography'
import type { WordFontMetric } from '../src/wordFontMetrics'

it('preserves legacy heading sizes, fonts and line boxes without inheriting body paragraph changes', () => {
  const settings = sanitizeSettings({ fontSizePt: 12, lineHeight: 1.8, fontFamily: 'Helvetica Neue', chineseFontFamily: 'FangSong', paragraphAlignment: 'center', paragraphIndent: 4 })
  for (const [level, scale] of [['h1', 1.8], ['h2', 1.5], ['h3', 1.25], ['h4', 1.125], ['h5', 1], ['h6', 0.875]] as const) {
    const heading = resolveHeadingTypography(settings, level)
    expect(heading).toMatchObject({ fontSizePt: 12 * scale, chineseFontFamily: 'Helvetica Neue', westernFontFamily: 'Helvetica Neue', paragraphIndent: 0, paragraphAlignment: 'left', paragraphLineSpacing: { kind: 'exact', pt: 12 * scale * 1.8 } })
  }
})

it('isolates native heading metrics, exposes failure and ignores stale completions', async () => {
  const metric = (name: string, ratio: number): WordFontMetric => ({ kind: 'resolved', requestedFamily: name, family: name,
    postScriptName: name, singleLineEm: ratio, source: 'fontTables', cjkAdjusted: false })
  const settings = sanitizeSettings({ ...DEFAULT_SETTINGS, fontFamily: 'Shared', headingTypography: {
    ...DEFAULT_SETTINGS.headingTypography,
    h1: { ...DEFAULT_SETTINGS.headingTypography.h1, paragraphLineSpacing: { kind: 'single' } },
    h2: { ...DEFAULT_SETTINGS.headingTypography.h2, fontSizePt: 20, chineseFontFamily: 'FangSong', westernFontFamily: 'Times New Roman', paragraphLineSpacing: { kind: 'oneAndHalf' } },
  } })
  let finish: (values: WordFontMetric[]) => void = () => { throw new Error('Missing request') }
  const stopOld = applyHeadingTypography(settings, () => new Promise(resolve => { finish = resolve }))
  stopOld()
  document.documentElement.style.setProperty('--omd-body-natural-line-height', '15pt')
  const stopNew = applyHeadingTypography(settings, async names => names.map(name => name === 'Shared'
    ? { kind: 'unavailable', requestedFamily: name, reason: 'Unavailable test family' } : metric(name, name === 'FangSong' ? 1.3 : 1.15)))
  await vi.waitFor(() => expect(document.documentElement.getAttribute('data-h2-line-metrics')).toBe('word'))
  expect(document.documentElement.style.getPropertyValue('--omd-h2-natural-line-height')).toBe('26pt')
  expect(document.documentElement.style.getPropertyValue('--omd-h2-line-height')).toBe('calc(var(--omd-h2-natural-line-height, 1em) * 1.5)')
  await vi.waitFor(() => expect(document.documentElement.getAttribute('data-h1-line-metrics')).toBe('fallback'))
  finish([metric('Shared', 4)])
  await Promise.resolve()
  expect(document.documentElement.style.getPropertyValue('--omd-h2-natural-line-height')).toBe('26pt')
  expect(document.documentElement.style.getPropertyValue('--omd-body-natural-line-height')).toBe('15pt')
  stopNew()
})

it('retains independent canonical heading preferences across persistence, CSS and Word', () => {
  const headings = { ...DEFAULT_SETTINGS.headingTypography, h2: { fontSizePt: 23.5, chineseFontFamily: 'FangSong', westernFontFamily: 'Times New Roman', paragraphAlignment: 'center' as const, paragraphIndent: 2 as const, paragraphLineSpacing: { kind: 'exact' as const, pt: 32.5 } } }
  const settings = sanitizeSettings({ ...DEFAULT_SETTINGS, headingTypography: headings })
  expect(parseSettings(JSON.stringify(settings))).toEqual(settings)
  const stop = applyHeadingTypography(settings)
  expect(document.documentElement.style.getPropertyValue('--omd-h2-font-size')).toBe('23.5pt')
  expect(document.documentElement.style.getPropertyValue('--omd-h2-line-height')).toBe('32.5pt')
  expect(wordTypography(settings).headings?.h2).toMatchObject({ fontSizePt: 23.5, chineseFont: 'FangSong', westernFont: 'Times New Roman', alignment: 'center', indentChars: 2, lineSpacing: { kind: 'exact', pt: 32.5 } })
  expect(resolveHeadingTypography(settings, 'h1').fontSizePt).toBe(21.6)
  stop()
})

it('bounds malformed heading data independently and leaves paragraph gaps intact', () => {
  const settings = parseSettings('{"headingTypography":{"h1":{"fontSizePt":999,"paragraphIndent":3,"paragraphAlignment":"bad","paragraphLineSpacing":{"kind":"multiple","value":999}},"h2":null},"elementSpacingPt":{"h1":{"before":7,"after":9}}}')
  expect(resolveHeadingTypography(settings, 'h1')).toMatchObject({ fontSizePt: 96, paragraphIndent: 0, paragraphAlignment: 'left', paragraphLineSpacing: { kind: 'multiple', value: 10 } })
  expect(settings.elementSpacingPt.h1).toEqual({ before: 7, after: 9 })
  expect(resolveHeadingTypography(settings, 'h2').fontSizePt).toBe(18)
})
