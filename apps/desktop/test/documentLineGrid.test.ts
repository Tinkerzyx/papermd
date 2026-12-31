import { sanitizeHeadingTypography } from '../src/headingTypography'
import { afterEach, expect, it, vi } from 'vitest'
import { gridLineHeightPt, sanitizeDocumentLineGrid } from '../src/documentLineGrid'
import { sanitizeSettings, parseSettings } from '../src/settings'
import { applyBodyTypography } from '../src/bodyTypography'
import { applyHeadingTypography } from '../src/headingTypographyCss'
import { wordTypography } from '../src/wordTypography'
import type { WordFontMetric } from '../src/wordFontMetrics'

const resolver = async (families: string[]): Promise<WordFontMetric[]> => families.map(requestedFamily => ({ kind: 'resolved', requestedFamily, family: requestedFamily,
  postScriptName: requestedFamily, source: 'fontTables', singleLineEm: requestedFamily === 'Times New Roman' ? 1.15 : 1.3, cjkAdjusted: requestedFamily !== 'Times New Roman' }))
afterEach(() => { document.documentElement.removeAttribute('style'); vi.restoreAllMocks() })
it('migrates disabled, validates canonical twips and persists independent targets', () => {
  expect(sanitizeSettings({}).documentLineGrid).toEqual(sanitizeDocumentLineGrid(undefined))
  expect(sanitizeDocumentLineGrid({ enabled: 1, pitchPt: NaN, body: false, headings: { h1: false } })).toMatchObject({ enabled: false, pitchPt: 15.6, body: false, headings: { h1: false, h2: true } })
  expect(sanitizeDocumentLineGrid({ pitchPt: 999 }).pitchPt).toBe(240)
  expect(sanitizeDocumentLineGrid({ pitchPt: -10 }).pitchPt).toBe(1)
  expect(sanitizeDocumentLineGrid({ pitchPt: 15.61 }).pitchPt).toBe(15.6)
  const settings = sanitizeSettings({ documentLineGrid: sanitizeDocumentLineGrid({ enabled: true, pitchPt: 15.6, headings: { h2: false } }) })
  expect(parseSettings(JSON.stringify(settings))).toEqual(settings)
  expect(wordTypography(settings).lineGrid).toEqual(settings.documentLineGrid)
})
it('rounds the single baseline before multiplying and bypasses fixed spacing on macOS', () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh)')
  expect(gridLineHeightPt(15.600000001, { kind: 'single' }, 15.6)).toBeCloseTo(15.6)
  for (const natural of [18.2, 19.5]) expect(gridLineHeightPt(natural, { kind: 'single' }, 15.6)).toBeCloseTo(31.2)
  expect(gridLineHeightPt(15.6, { kind: 'oneAndHalf' }, 15.6)).toBeCloseTo(23.4)
  expect(gridLineHeightPt(19.5, { kind: 'double' }, 15.6)).toBeCloseTo(62.4)
  expect(gridLineHeightPt(19.5, { kind: 'multiple', value: 1.25 }, 15.6)).toBeCloseTo(39)
  expect(gridLineHeightPt(19.5, { kind: 'atLeast', pt: 35 }, 15.6)).toBe(35)
  expect(gridLineHeightPt(19.5, { kind: 'exact', pt: 18 }, 15.6)).toBe(18)
})
it('changes preview grid geometry without changing natural metrics, rejects stale resolutions, and restores unsnapped layout', async () => {
  const settings = sanitizeSettings({ chineseFontFamily: 'FangSong', westernFontFamily: 'Times New Roman', fontSizePt: 12,
    paragraphLineSpacing: { kind: 'oneAndHalf' }, documentLineGrid: sanitizeDocumentLineGrid({ enabled: true, pitchPt: 15.6, headings: { h2: false } }),
    headingTypography: sanitizeHeadingTypography({ h1: { chineseFontFamily: 'FangSong', westernFontFamily: 'Times New Roman', fontSizePt: 15, paragraphLineSpacing: { kind: 'single' } }, h2: { chineseFontFamily: 'FangSong', fontSizePt: 14, paragraphLineSpacing: { kind: 'single' } } }) })
  const bodyStop = applyBodyTypography(settings, resolver), headingsStop = applyHeadingTypography(settings, resolver)
  await vi.waitFor(() => expect(document.documentElement.style.getPropertyValue('--omd-h1-line-height')).toBe('31.2pt'))
  expect(parseFloat(document.documentElement.style.getPropertyValue('--omd-body-natural-line-height'))).toBeCloseTo(15.6)
  expect(parseFloat(document.documentElement.style.getPropertyValue('--omd-body-line-height'))).toBeCloseTo(23.4)
  expect(document.documentElement.style.getPropertyValue('--omd-h2-line-height')).toContain('calc(')
  bodyStop(); headingsStop()
  let finish: (values: WordFontMetric[]) => void = () => { throw new Error('not requested') }
  const stale = applyBodyTypography(settings, () => new Promise(resolve => { finish = resolve })); stale()
  const current = applyBodyTypography({ ...settings, documentLineGrid: { ...settings.documentLineGrid, enabled: false } }, resolver)
  await Promise.resolve(); finish(await resolver(['FangSong', 'Times New Roman'])); await Promise.resolve()
  expect(document.documentElement.style.getPropertyValue('--omd-body-line-height')).toContain('calc(')
  current()
})

it('keeps Windows Word grid multiples independent of the slots needed for larger faces', () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')
  for (const natural of [16.1, 18.2, 19.5]) {
    expect(gridLineHeightPt(natural, { kind: 'single' }, 15.6)).toBeCloseTo(31.2)
    expect(gridLineHeightPt(natural, { kind: 'oneAndHalf' }, 15.6)).toBeCloseTo(31.2)
    expect(gridLineHeightPt(natural, { kind: 'double' }, 15.6)).toBeCloseTo(31.2)
  }
  expect(gridLineHeightPt(15.6, { kind: 'oneAndHalf' }, 15.6)).toBeCloseTo(23.4)
  expect(gridLineHeightPt(19.5, { kind: 'exact', pt: 18 }, 15.6)).toBe(18)
  expect(gridLineHeightPt(19.5, { kind: 'atLeast', pt: 35 }, 15.6)).toBe(35)
})
