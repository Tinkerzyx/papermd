import { chineseFontFaceCss, requestedFontFamilies } from './bodyTypography'
import { observeBodyNaturalLineHeight } from './bodyNaturalLineHeight'
import { OBJECT_TEXT_KINDS, resolveObjectTypography } from './objectTypography'
import { paragraphLineCss } from './paragraphLayout'
import type { UserSettings } from './settings'
import type { ResolveWordFonts } from './wordFontMetrics'

export function applyObjectTypography(settings: UserSettings, resolveWordFonts?: ResolveWordFonts): () => void {
  const root = document.documentElement
  let style = document.getElementById('omd-object-font-faces')
  if (!style) { style = document.createElement('style'); style.id = 'omd-object-font-faces'; document.head.appendChild(style) }
  style.textContent = OBJECT_TEXT_KINDS.map(kind => chineseFontFaceCss(resolveObjectTypography(settings, kind).chineseFontFamily, `OMDObjectChinese${kind}`)).join('\n')
  const stops = OBJECT_TEXT_KINDS.map(kind => {
    const value = resolveObjectTypography(settings, kind)
    const target = kind === 'tableText' ? 'table-text' : kind === 'tableCaption' ? 'table-caption' : 'figure-caption'
    const prefix = `--omd-${target}`
    const preference = settings.objectTypography[kind]
    const family = preference.chineseFontFamily === null && preference.westernFontFamily === null
      ? `OMDBodyChinese,${value.westernFontFamily},${value.chineseFontFamily}`
      : `OMDObjectChinese${kind},${value.westernFontFamily},${value.chineseFontFamily}`
    root.style.setProperty(`${prefix}-font-family`, family)
    root.style.setProperty(`${prefix}-font-size`, `${value.fontSizePt}pt`)
    root.style.setProperty(`${prefix}-align`, value.paragraphAlignment === 'distribute' ? 'justify' : value.paragraphAlignment)
    root.style.setProperty(`${prefix}-align-last`, value.paragraphAlignment === 'distribute' ? 'justify' : 'auto')
    root.style.setProperty(`${prefix}-indent`, `${value.paragraphIndent}ic`)
    const spacing = value.paragraphLineSpacing
    root.style.setProperty(`${prefix}-line-height`, preference.paragraphLineSpacing === null && 'pt' in spacing
      ? `${spacing.pt}pt` : paragraphLineCss(spacing, `var(${prefix}-natural-line-height, 1em)`))
    root.setAttribute(`data-${target}-exact-spacing`, String(preference.paragraphLineSpacing?.kind === 'exact'))
    if (kind === 'tableText') {
      root.setAttribute('data-table-text-align-override', String(!value.documentAlignment))
      root.style.setProperty(`${prefix}-before`, `${value.beforePt}pt`)
      root.style.setProperty(`${prefix}-after`, `${value.afterPt}pt`)
    }
    if (preference.paragraphLineSpacing === null || value.paragraphLineSpacing.kind === 'exact') { root.setAttribute(`data-${target}-line-metrics`, 'fixed'); return undefined }
    return observeBodyNaturalLineHeight(family, value.fontSizePt, resolveWordFonts, requestedFontFamilies(value), { target })
  })
  return () => stops.forEach(stop => stop?.())
}
