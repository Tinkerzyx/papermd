import type { ResolveWordFonts, WordFontMetric } from './wordFontMetrics'
import { getGlobalLogger } from './logger'

/** Native Word-compatible metrics take precedence over the browser fallback. */
export function observeBodyNaturalLineHeight(fontFamily: string, fontSizePt: number, resolveWordFonts?: ResolveWordFonts, requested: string[] = [], options: { target?: 'body' | `h${1 | 2 | 3 | 4 | 5 | 6}` | 'table-text' | 'table-caption' | 'figure-caption'; fontWeight?: number; onNaturalHeight?: (pt: number) => void } = {}): () => void {
  const target = options.target ?? 'body'
  const property = `--omd-${target}-natural-line-height`
  const statusAttribute = `data-${target}-line-metrics`
  let active = true
  let nativeResolved = false
  const root = document.documentElement
  root.setAttribute(statusAttribute, resolveWordFonts && requested.length ? 'loading' : 'browser')
  const measure = () => {
    if (!active || nativeResolved) return
    const naturalPt = browserNaturalHeightPt(fontFamily, fontSizePt, options.fontWeight)
    if (naturalPt !== null) {
      document.documentElement.style.setProperty(property, `${naturalPt}pt`)
      options.onNaturalHeight?.(naturalPt)
    }
  }
  measure()
  if (resolveWordFonts && requested.length) {
    void resolveWordFonts(requested).then(outcomes => {
      if (!active) return
      const naturalPt = fontSizePt * resolvedLineEm(outcomes, requested)
      nativeResolved = true
      root.style.setProperty(property, `${naturalPt}pt`)
      options.onNaturalHeight?.(naturalPt)
      root.setAttribute(statusAttribute, 'word')
    }).catch((error: unknown) => {
      if (!active) return
      root.setAttribute(statusAttribute, 'fallback')
      getGlobalLogger().warn('typography', `Word font metrics unavailable: ${String(error)}`)
    })
  }
  const fonts = document.fonts
  if (fonts) {
    void fonts.ready.then(measure)
    fonts.addEventListener('loadingdone', measure)
  }
  return () => {
    active = false
    fonts?.removeEventListener('loadingdone', measure)
  }
}

export function resolvedLineEm(outcomes: WordFontMetric[], requested: string[]): number {
  const resolved = outcomes.filter(outcome => outcome.kind === 'resolved')
  if (resolved.length !== requested.length) {
    throw new Error(outcomes.filter(outcome => outcome.kind === 'unavailable').map(outcome => outcome.reason).join('; '))
  }
  return Math.max(...resolved.map(metric => metric.singleLineEm))
}

export function browserNaturalHeightPt(fontFamily: string, fontSizePt: number, fontWeight = 400): number | null {
  const probe = document.createElement('div')
  Object.assign(probe.style, {
    position: 'absolute', visibility: 'hidden', pointerEvents: 'none',
    whiteSpace: 'pre', lineHeight: 'normal', fontFamily,
    fontSize: `${fontSizePt}pt`, fontWeight: String(fontWeight), padding: '0', margin: '0', border: '0',
  })
  probe.textContent = '国Ag012\n国Ag012'
  document.body.appendChild(probe)
  const fontSizePx = parseFloat(getComputedStyle(probe).fontSize)
  const heightPx = probe.getBoundingClientRect().height / 2
  probe.remove()
  // Pixel measurements are used only to obtain a dimensionless font ratio;
  // the stored preference and the resulting layout length remain in points.
  return fontSizePx > 0 && heightPx > 0 ? fontSizePt * heightPx / fontSizePx : null
}
