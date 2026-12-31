import { afterEach, expect, it, vi } from 'vitest'
import { applyObjectTypography } from '../src/objectTypographyCss'
import { DEFAULT_SETTINGS, sanitizeSettings } from '../src/settings'
import type { WordFontMetric } from '../src/wordFontMetrics'

afterEach(() => document.documentElement.removeAttribute('style'))
const metric = (name: string, ratio: number): WordFontMetric => ({ kind: 'resolved', requestedFamily: name, family: name,
  postScriptName: name, singleLineEm: ratio, source: 'fontTables', cjkAdjusted: false })
const settings = sanitizeSettings({ ...DEFAULT_SETTINGS, objectTypography: { ...DEFAULT_SETTINGS.objectTypography,
  tableText: { ...DEFAULT_SETTINGS.objectTypography.tableText, chineseFontFamily: 'FangSong', westernFontFamily: 'Times New Roman', fontSizePt: 20, paragraphLineSpacing: { kind: 'oneAndHalf' }, paragraphAlignment: 'right', beforePt: 3.25, afterPt: 5.5 },
} })

it('projects canonical object points and isolated native natural metrics', async () => {
  const stop = applyObjectTypography(settings, async names => names.map(name => metric(name, name === 'FangSong' ? 1.3 : 1.15)))
  await vi.waitFor(() => expect(document.documentElement.getAttribute('data-table-text-line-metrics')).toBe('word'))
  const style = document.documentElement.style
  expect(style.getPropertyValue('--omd-table-text-natural-line-height')).toBe('26pt')
  expect(style.getPropertyValue('--omd-table-text-line-height')).toBe('calc(var(--omd-table-text-natural-line-height, 1em) * 1.5)')
  expect(style.getPropertyValue('--omd-table-text-before')).toBe('3.25pt')
  expect(style.getPropertyValue('--omd-table-text-after')).toBe('5.5pt')
  expect(document.documentElement.getAttribute('data-table-text-align-override')).toBe('true')
  expect(style.getPropertyValue('--omd-table-caption-font-size')).toBe('12pt')
  stop()
})

it('ignores stale object font results and exposes unavailable metrics', async () => {
  let finish: (metrics: WordFontMetric[]) => void = () => { throw new Error('Not started') }
  const stop = applyObjectTypography(settings, () => new Promise(resolve => { finish = resolve }))
  stop()
  const current = applyObjectTypography(settings, async names => names.map(name => ({ kind: 'unavailable', requestedFamily: name, reason: 'Unavailable test face' })))
  await vi.waitFor(() => expect(document.documentElement.getAttribute('data-table-text-line-metrics')).toBe('fallback'))
  document.documentElement.style.setProperty('--omd-table-text-natural-line-height', '25pt')
  finish([metric('FangSong', 4), metric('Times New Roman', 4)])
  await Promise.resolve()
  expect(document.documentElement.style.getPropertyValue('--omd-table-text-natural-line-height')).toBe('25pt')
  expect(document.documentElement.getAttribute('data-table-caption-line-metrics')).toBe('fixed')
  current()
})
