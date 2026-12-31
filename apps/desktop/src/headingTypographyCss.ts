import { gridHeightPublisher } from "./documentLineGrid"
import { chineseFontFaceCss, requestedFontFamilies } from './bodyTypography'
import { observeBodyNaturalLineHeight } from './bodyNaturalLineHeight'
import { HEADING_LEVELS, resolveHeadingTypography } from './headingTypography'
import { paragraphLineCss } from './paragraphLayout'
import type { UserSettings } from './settings'
import type { ResolveWordFonts } from './wordFontMetrics'

/** Per-level aliases keep CJK and Western choices independent without Markdown edits. */
export function applyHeadingTypography(settings: UserSettings, resolveWordFonts?: ResolveWordFonts): () => void {
  const root = document.documentElement
  let style = document.getElementById('omd-heading-font-faces')
  if (!style) { style = document.createElement('style'); style.id = 'omd-heading-font-faces'; document.head.appendChild(style) }
  style.textContent = HEADING_LEVELS.map(level => chineseFontFaceCss(resolveHeadingTypography(settings, level).chineseFontFamily, `OMDHeadingChinese${level}`)).join('\n')
  const stop = HEADING_LEVELS.map(level => {
    const value = resolveHeadingTypography(settings, level)
    const prefix = `--omd-${level}`
    const family = `OMDHeadingChinese${level},${value.westernFontFamily},${value.chineseFontFamily}`
    root.style.setProperty(`${prefix}-font-family`, family)
    root.style.setProperty(`${prefix}-font-size`, `${value.fontSizePt}pt`)
    root.style.setProperty(`${prefix}-align`, value.paragraphAlignment === 'distribute' ? 'justify' : value.paragraphAlignment)
    root.style.setProperty(`${prefix}-align-last`, value.paragraphAlignment === 'distribute' ? 'justify' : 'auto')
    root.style.setProperty(`${prefix}-indent`, `${value.paragraphIndent}ic`)
    root.style.setProperty(`${prefix}-line-height`, paragraphLineCss(value.paragraphLineSpacing, `var(${prefix}-natural-line-height, 1em)`))
    root.setAttribute(`data-${level}-exact-spacing`, String(value.paragraphLineSpacing.kind === 'exact'))
    if (value.paragraphLineSpacing.kind === 'exact') {
      root.setAttribute(`data-${level}-line-metrics`, 'fixed')
      return undefined
    }
    return observeBodyNaturalLineHeight(family, value.fontSizePt, resolveWordFonts, requestedFontFamilies(value), { target: level, fontWeight: 700, onNaturalHeight: gridHeightPublisher(level, settings.documentLineGrid, value.paragraphLineSpacing) })
  })
  return () => stop.forEach(cleanup => cleanup?.())
}
