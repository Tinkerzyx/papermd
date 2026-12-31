import { ParagraphGridSettings } from "./DocumentLineGridSettings"
import { resetTypographySpacing } from "./objectTypography"
import type { BodyTypographySettingsProps } from './BodyTypographySettings'
import { ElementSpacingReset, ElementSpacingRow } from './ElementSpacingSettings'
import { HEADING_SIZE_MIN_PT, HEADING_SIZE_MAX_PT, resolveHeadingTypography, type HeadingLevel } from './headingTypography'
import { TypographyFields } from './TypographyFields'
import { useT } from './i18n'

export function HeadingTypographySettings(props: BodyTypographySettingsProps & { level: HeadingLevel }) {
  const { settings, level, onUpdate } = props
  const t = useT()
  const value = { ...resolveHeadingTypography(settings, level), lineHeight: settings.lineHeight }
  return <>
    <h4 className="settings-subheading">{t(`settings.spacing.element.${level}`)}</h4>
    <div className="settings-card">
      <TypographyFields {...props} value={value} metricsTarget={level} minSize={HEADING_SIZE_MIN_PT} maxSize={HEADING_SIZE_MAX_PT}
        onChange={({ lineHeight: _legacyLineHeight, ...patch }) => onUpdate({ headingTypography: {
          ...settings.headingTypography, [level]: { ...settings.headingTypography[level], ...patch },
        } })} />
      <ParagraphGridSettings settings={props.settings} onUpdate={props.onUpdate} target={level} />
      <ElementSpacingRow kind={level} spacing={settings.elementSpacingPt} fontSizePt={settings.fontSizePt}
        onChange={elementSpacingPt => onUpdate({ elementSpacingPt })} />
    </div>
    <ElementSpacingReset onReset={() => onUpdate(resetTypographySpacing(settings))} onChange={elementSpacingPt => onUpdate({ elementSpacingPt })} />
  </>
}
