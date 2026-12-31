import { ParagraphLayoutSettings, type ParagraphLayoutValue } from "./ParagraphLayoutSettings"
import { FontFamilyPicker } from "./FontFamilyPicker"
import { TypographyNumber } from "./TypographyNumber"
import { SettingsRow, SettingsSegmented } from "./SettingsControls"
import type { UserSettings } from "./settings"
import { useT } from "./i18n"

export type TypographyFieldsValue = ParagraphLayoutValue & Pick<UserSettings, "chineseFontFamily" | "westernFontFamily" | "paragraphIndent">
export interface TypographyFontPickerProps {
  fontFamilies: string[] | null
  fontFamiliesLoading: boolean
  onFontPickerOpen: () => void
}

export function TypographyFields({ value: settings, onChange: update, fontFamilies, fontFamiliesLoading, onFontPickerOpen: handleFontPickerOpen, minSize, maxSize, metricsTarget = "body", idPrefix = "setting", documentAlignment }: TypographyFontPickerProps & {
  value: TypographyFieldsValue
  onChange: (patch: Partial<TypographyFieldsValue>) => void
  minSize: number
  maxSize: number
  metricsTarget?: string
  idPrefix?: string
  documentAlignment?: { enabled: boolean; onChange: (follow: boolean) => void }
}) {
  const t = useT()
  const paragraphIndentOptions = [
    { value: 0 as const, label: t("settings.indent.none") },
    { value: 2 as const, label: t("settings.indent.two") },
    { value: 4 as const, label: t("settings.indent.four") },
  ]
  return <>
    <SettingsRow
      htmlFor={`${idPrefix}-chinese-font`}
      label={t("settings.label.chineseFont")}
      control={(
        <FontFamilyPicker
          id={`${idPrefix}-chinese-font`}
          ariaLabel={t("settings.label.chineseFont")}
          value={settings.chineseFontFamily}
          families={fontFamilies}
          loading={fontFamiliesLoading}
          onOpen={handleFontPickerOpen}
          onSelect={chineseFontFamily => update({ chineseFontFamily })}
        />
      )}
    />
    <SettingsRow
      htmlFor={`${idPrefix}-western-font`}
      label={t("settings.label.westernFont")}
      control={(
        <FontFamilyPicker
          id={`${idPrefix}-western-font`}
          ariaLabel={t("settings.label.westernFont")}
          value={settings.westernFontFamily}
          families={fontFamilies}
          loading={fontFamiliesLoading}
          onOpen={handleFontPickerOpen}
          onSelect={westernFontFamily => update({ westernFontFamily })}
        />
      )}
    />

    <SettingsRow
      htmlFor={`${idPrefix}-font-size`}
      label={t("settings.label.fontSize")}
      control={(
        <div className="settings-field-group">
          <TypographyNumber
            id={`${idPrefix}-font-size`}
            min={minSize}
            max={maxSize}
            value={settings.fontSizePt}
            onChange={fontSizePt => update({ fontSizePt })}
          />
          <span className="settings-unit">pt</span>
        </div>
      )}
    />

    <ParagraphLayoutSettings settings={settings} onChange={update} metricsTarget={metricsTarget} idPrefix={idPrefix} documentAlignment={documentAlignment} />

    <SettingsRow
      labelId={`${idPrefix}-paragraph-indent-label`}
      label={t("settings.label.paragraphIndent")}
      control={(
        <SettingsSegmented
          labelledBy={`${idPrefix}-paragraph-indent-label`}
          value={settings.paragraphIndent}
          options={paragraphIndentOptions}
          onChange={paragraphIndent => update({ paragraphIndent })}
        />
      )}
    />
  </>
}
