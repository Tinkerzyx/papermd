import { TypographyNumber } from "./TypographyNumber"
import { useT } from "./i18n"
import { SettingsRow } from "./SettingsControls"
import {
  DEFAULT_ELEMENT_SPACING, ELEMENT_SPACING_KINDS, MAX_ELEMENT_SPACING_PT,
  resolveElementSpace, type ElementSpacing, type ElementSpacingKind,
} from "./elementSpacing"

interface SpacingSettingsProps {
  spacing: ElementSpacing
  fontSizePt: number
  onChange: (next: ElementSpacing) => void
}

export function ElementSpacingSettings(props: SpacingSettingsProps & { kinds?: readonly ElementSpacingKind[]; onReset?: () => void }) {
  const t = useT()
  return <>
    <h4 className="settings-subheading">{t("settings.spacing.group")}</h4>
    <p className="settings-spacing-note">{t("settings.spacing.note")}</p>
    <div className="settings-card">
      {(props.kinds ?? ELEMENT_SPACING_KINDS.filter(kind => kind !== "body")).map(kind => <ElementSpacingRow key={kind} {...props} kind={kind} />)}
    </div>
    <ElementSpacingReset onChange={props.onChange} onReset={props.onReset} />
  </>
}

export function ElementSpacingReset({ onChange, onReset }: Pick<SpacingSettingsProps, "onChange"> & { onReset?: () => void }) {
  const t = useT()
  return <button type="button" className="settings-spacing-reset" onClick={() => onReset ? onReset() : onChange(DEFAULT_ELEMENT_SPACING)}>
    {t("settings.spacing.reset")}
  </button>
}

export function ElementSpacingRow({ spacing, fontSizePt, onChange, kind }: SpacingSettingsProps & { kind: ElementSpacingKind; paragraph?: boolean }) {
  const t = useT()
  const element = t(`settings.spacing.element.${kind}`)
  const values = resolveElementSpace(spacing, kind, fontSizePt)
  return <SettingsRow label={element} control={(
    <div className="settings-spacing-pair">
      {(["before", "after"] as const).map(side => <label key={side} className="settings-spacing-field">
        <span>{t(`settings.spacing.${side}`)}</span>
        <TypographyNumber min={0} max={MAX_ELEMENT_SPACING_PT} value={values[side]} label={t(`settings.spacing.aria.${side}`, { element })}
          onChange={value => onChange({ ...spacing, [kind]: { ...spacing[kind], [side]: value } })} />
        <span className="settings-unit">pt</span>
      </label>)}
    </div>
  )} />
}
