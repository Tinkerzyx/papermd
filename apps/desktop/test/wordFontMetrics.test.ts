import { afterEach, expect, it, vi } from 'vitest'
import { observeBodyNaturalLineHeight } from '../src/bodyNaturalLineHeight'
import { parseWordFontMetrics, type WordFontMetric } from '../src/wordFontMetrics'

const metric = (requestedFamily: string, singleLineEm: number): WordFontMetric => ({
  kind: 'resolved', requestedFamily, family: requestedFamily, postScriptName: requestedFamily,
  singleLineEm, source: 'fontTables', cjkAdjusted: false,
})
afterEach(() => { vi.restoreAllMocks(); document.documentElement.removeAttribute('style') })

it('uses native point metrics and preserves the larger configured bilingual line box', async () => {
  const resolver = vi.fn(async () => [metric('FangSong', 1.3), metric('Times New Roman', 1.14990234375)])
  const stop = observeBodyNaturalLineHeight('serif', 12, resolver, ['FangSong', 'Times New Roman'])
  await vi.waitFor(() => expect(document.documentElement.dataset.bodyLineMetrics).toBe('word'))
  expect(parseFloat(document.documentElement.style.getPropertyValue('--omd-body-natural-line-height'))).toBeCloseTo(15.6, 6)
  expect(resolver).toHaveBeenCalledOnce()
  stop()
})

it('ignores stale font resolutions after settings change or the effect is disposed', async () => {
  let finish: (values: WordFontMetric[]) => void = () => { throw new Error('not started') }
  const old = observeBodyNaturalLineHeight('serif', 12, () => new Promise(resolve => { finish = resolve }), ['old'])
  old()
  const current = observeBodyNaturalLineHeight('serif', 18, async () => [metric('new', 1.15)], ['new'])
  await vi.waitFor(() => expect(document.documentElement.dataset.bodyLineMetrics).toBe('word'))
  finish([metric('old', 2)])
  await Promise.resolve()
  expect(document.documentElement.style.getPropertyValue('--omd-body-natural-line-height')).toBe('20.7pt')
  current()
})

it('exposes unavailable or failed native metrics instead of claiming Word parity', async () => {
  const stop = observeBodyNaturalLineHeight('serif', 12, async () => [{ kind: 'unavailable', requestedFamily: 'missing', reason: 'not found' }], ['missing'])
  await vi.waitFor(() => expect(document.documentElement.dataset.bodyLineMetrics).toBe('fallback'))
  stop()
  const fail = observeBodyNaturalLineHeight('serif', 12, async () => { throw new Error('IPC failed') }, ['missing'])
  await vi.waitFor(() => expect(document.documentElement.dataset.bodyLineMetrics).toBe('fallback'))
  fail()
})

it('validates IPC identities, finite ranges and mutually exclusive outcomes', () => {
  expect(parseWordFontMetrics([metric('Times New Roman', 1.15)], ['Times New Roman'])).toHaveLength(1)
  for (const invalid of [[], [metric('other', 1.15)], [metric('x', Infinity)], [{ ...metric('x', 1.15), source: 'wordMacCalibration' }]]) {
    expect(() => parseWordFontMetrics(invalid, ['x'])).toThrow()
  }
})
