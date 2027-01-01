import { resolveObjectTypography, type ObjectTextKind } from "./objectTypography"
import { resolveHeadingTypography, type HeadingLevel } from "./headingTypography"
import { WORD_SPACE_KINDS, type WordTypography } from '@omd/engine'
import { chineseFontNames, westernFontNames } from './bodyTypography'
import { resolveElementSpace } from './elementSpacing'
import { isMacOS } from './platform'
import { FONT_FAMILY_PRESETS, type UserSettings } from './settings'

/** Both the preview CSS and Word consume these canonical point/character values. */
export function wordTypography(settings: UserSettings): WordTypography {
  const space = (kind: typeof WORD_SPACE_KINDS[number]) => resolveElementSpace(settings.elementSpacingPt, kind, settings.fontSizePt)
  const systemFont = isMacOS() ? 'Helvetica Neue' : 'Segoe UI'
  const western = (stack: string) => stack === FONT_FAMILY_PRESETS[0].value ? systemFont : westernFontNames(stack)[0] ?? systemFont
  const chineseFont = chineseFontNames(settings.chineseFontFamily)[0] ?? (isMacOS() ? 'PingFang SC' : 'Microsoft YaHei')
  const westernFont = western(settings.westernFontFamily)
  const heading = (level: HeadingLevel) => {
    const value = resolveHeadingTypography(settings, level)
    return { fontSizePt: value.fontSizePt, chineseFont: chineseFontNames(value.chineseFontFamily)[0] ?? chineseFont,
      westernFont: western(value.westernFontFamily), alignment: value.paragraphAlignment,
      lineSpacing: value.paragraphLineSpacing, indentChars: value.paragraphIndent }
  }
  const object = (kind: ObjectTextKind) => {
    const value = resolveObjectTypography(settings, kind)
    return { fontSizePt: value.fontSizePt, chineseFont: chineseFontNames(value.chineseFontFamily)[0] ?? chineseFont,
      westernFont: western(value.westernFontFamily), alignment: value.paragraphAlignment, lineSpacing: value.paragraphLineSpacing,
      indentChars: value.paragraphIndent, beforePt: value.beforePt, afterPt: value.afterPt, documentAlignment: value.documentAlignment }
  }
  return {
    lineGrid: settings.documentLineGrid,
    objects: { tableText: object('tableText'), tableCaption: object('tableCaption'), figureCaption: object('figureCaption') },
    headings: { h1: heading('h1'), h2: heading('h2'), h3: heading('h3'), h4: heading('h4'), h5: heading('h5'), h6: heading('h6') },
    bodyParagraph: { alignment: settings.paragraphAlignment, lineSpacing: settings.paragraphLineSpacing },
    fontSizePt: settings.fontSizePt, chineseFont, westernFont,
    headingFont: western(settings.fontFamily),
    paragraphIndentChars: settings.paragraphIndent, lineHeight: settings.lineHeight,
    inlineFormulaSpace: { before: settings.elementSpacingPt.formula.before ?? 0, after: settings.elementSpacingPt.formula.after ?? 0 },
    spaces: { body: space('body'), h1: space('h1'), h2: space('h2'), h3: space('h3'), h4: space('h4'), h5: space('h5'), h6: space('h6'), formula: space('formula'), table: space('table'), image: space('image'), tableCaption: space('tableCaption'), figureCaption: space('figureCaption') },
  }
}
