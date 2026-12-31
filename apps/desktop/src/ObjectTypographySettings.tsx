import { resetTypographySpacing } from "./objectTypography"
import type { BodyTypographySettingsProps } from './BodyTypographySettings'
import { ElementSpacingReset, ElementSpacingRow } from './ElementSpacingSettings'
import { HEADING_SIZE_MIN_PT, HEADING_SIZE_MAX_PT } from './headingTypography'
import { MAX_ELEMENT_SPACING_PT } from './elementSpacing'
import { resolveObjectTypography, type ObjectTextKind } from './objectTypography'
import { SettingsRow } from './SettingsControls'
import { TypographyFields } from './TypographyFields'
import { TypographyNumber } from './TypographyNumber'
import { useT } from './i18n'

export function ObjectTypographySettings(props: BodyTypographySettingsProps & { tab: 'table' | 'image' }) {
  const t = useT()
  return <>
    <h4 className="settings-subheading">{t('settings.spacing.group')}</h4>
    <p className="settings-spacing-note">{t('settings.spacing.note')}</p>
    <div className="settings-card"><ElementSpacingRow kind={props.tab} spacing={props.settings.elementSpacingPt}
      fontSizePt={props.settings.fontSizePt} onChange={elementSpacingPt => props.onUpdate({ elementSpacingPt })} /></div>
    {(props.tab === 'table' ? ['tableText', 'tableCaption'] as const : ['figureCaption'] as const).map(kind =>
      <ObjectTextSettings key={kind} {...props} kind={kind} />)}
    <ElementSpacingReset onReset={() => props.onUpdate(resetTypographySpacing(props.settings))} onChange={elementSpacingPt => props.onUpdate({ elementSpacingPt })} />
  </>
}

function ObjectTextSettings(props: BodyTypographySettingsProps & { kind: ObjectTextKind }) {
  const { settings, kind, onUpdate } = props
  const t = useT()
  const title = kind === 'tableText' ? t('settings.typography.tableText') : t(`settings.spacing.element.${kind}`)
  const value = { ...resolveObjectTypography(settings, kind), lineHeight: settings.lineHeight }
  const update = (patch: Partial<typeof settings.objectTypography[typeof kind]>) => onUpdate({ objectTypography: {
    ...settings.objectTypography, [kind]: { ...settings.objectTypography[kind], ...patch },
  } })
  return <section role="group" aria-label={title}>
    <h4 className="settings-subheading">{title}</h4>
    <div className="settings-card">
      <TypographyFields {...props} value={value} minSize={HEADING_SIZE_MIN_PT} maxSize={HEADING_SIZE_MAX_PT}
        idPrefix={`setting-${kind}`} metricsTarget={kind.replace(/[A-Z]/g, match => `-${match.toLowerCase()}`)}
        documentAlignment={kind === 'tableText' ? { enabled: value.documentAlignment, onChange: () => update({ paragraphAlignment: null }) } : undefined}
        onChange={({ lineHeight: _legacy, ...patch }) => update(patch)} />
      {kind === 'tableText' ? <SettingsRow label={title} control={<div className="settings-spacing-pair">
        {(['before', 'after'] as const).map(side => <label key={side} className="settings-spacing-field">
          <span>{t(`settings.spacing.${side}`)}</span>
          <TypographyNumber min={0} max={MAX_ELEMENT_SPACING_PT} value={side === 'before' ? value.beforePt : value.afterPt}
            label={t(`settings.spacing.aria.${side}`, { element: title })}
            onChange={points => onUpdate({ objectTypography: { ...settings.objectTypography, tableText: {
              ...settings.objectTypography.tableText, [side === 'before' ? 'beforePt' : 'afterPt']: points,
            } } })} /><span className="settings-unit">pt</span>
        </label>)}
      </div>} /> : <ElementSpacingRow kind={kind} paragraph spacing={settings.elementSpacingPt} fontSizePt={settings.fontSizePt}
        onChange={elementSpacingPt => onUpdate({ elementSpacingPt })} />}
    </div>
  </section>
}
