import { ParagraphGridSettings } from "./DocumentLineGridSettings"
import { ElementSpacingRow } from "./ElementSpacingSettings"
import { TypographyFields, type TypographyFontPickerProps } from "./TypographyFields"
import { FONT_SIZE_MIN, FONT_SIZE_MAX, type UserSettings } from "./settings"
import { useT } from "./i18n"

export interface BodyTypographySettingsProps extends TypographyFontPickerProps {
  settings: UserSettings
  onUpdate: (partial: Partial<UserSettings>) => void
}

export function BodyTypographySettings(props: BodyTypographySettingsProps) {
  const t = useT()
  return <>
    <h4 className="settings-subheading">{t("settings.editor.group.typography")}</h4>
    <div className="settings-card">
      <TypographyFields {...props} value={props.settings} onChange={props.onUpdate} minSize={FONT_SIZE_MIN} maxSize={FONT_SIZE_MAX} />
      <ParagraphGridSettings settings={props.settings} onUpdate={props.onUpdate} target={"body"} />
      <ElementSpacingRow kind="body" spacing={props.settings.elementSpacingPt} fontSizePt={props.settings.fontSizePt}
        onChange={elementSpacingPt => props.onUpdate({ elementSpacingPt })} />
    </div>
  </>
}
