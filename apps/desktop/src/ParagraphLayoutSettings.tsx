import { ALIGNMENTS, LINE_SPACING_KINDS, MAX_LINE_MULTIPLE, MAX_LINE_SPACING_PT, type ParagraphLineSpacing } from './paragraphLayout'
import { SettingsRow } from './SettingsControls'
import { TypographyNumber } from './TypographyNumber'
import { useT } from './i18n'
import type { UserSettings } from './settings'

export type ParagraphLayoutValue = Pick<UserSettings, 'paragraphAlignment' | 'paragraphLineSpacing' | 'fontSizePt' | 'lineHeight'>

export function ParagraphLayoutSettings({ settings, onChange, metricsTarget = 'body', idPrefix = 'setting', documentAlignment }: { settings: ParagraphLayoutValue; onChange: (patch: Partial<ParagraphLayoutValue>) => void; metricsTarget?: string; idPrefix?: string; documentAlignment?: { enabled: boolean; onChange: (follow: boolean) => void } }) {
  const t = useT(), spacing = settings.paragraphLineSpacing
  const changeKind = (kind: ParagraphLineSpacing['kind']) => {
    const next: ParagraphLineSpacing = kind === 'multiple' ? { kind, value: 'value' in spacing ? spacing.value : settings.lineHeight }
      : kind === 'atLeast' || kind === 'exact' ? { kind, pt: 'pt' in spacing ? spacing.pt : settings.fontSizePt * settings.lineHeight } : { kind }
    onChange({ paragraphLineSpacing: next })
  }
  return <>
    <p data-metric-target={metricsTarget} className={`${metricsTarget === 'body' ? 'body-metric-fallback' : 'heading-metric-fallback'} settings-hint`}>{t('settings.paragraph.metricsFallback')}</p>
    <SettingsRow htmlFor={`${idPrefix}-paragraph-align`} label={t('settings.paragraph.alignment')}
      note={documentAlignment && !documentAlignment.enabled ? t('settings.typography.tableAlignmentLocked') : undefined} control={
      <select id={`${idPrefix}-paragraph-align`} className="settings-select" value={documentAlignment?.enabled ? 'document' : settings.paragraphAlignment}
        onChange={event => { if (event.target.value === 'document') { documentAlignment?.onChange(true); return } const value = ALIGNMENTS.find(a => a === event.target.value); if (value) onChange({ paragraphAlignment: value }) }}>
        {documentAlignment ? <option value="document">{t('settings.typography.documentAlignment')}</option> : null}
        {ALIGNMENTS.map(value => <option key={value} value={value}>{t(`settings.paragraph.align.${value}`)}</option>)}
      </select>} />
    <SettingsRow htmlFor={`${idPrefix}-line-height`} label={t('settings.label.lineHeight')} control={
      <select id={`${idPrefix}-line-height`} className="settings-select" value={spacing.kind}
        onChange={event => { const kind = LINE_SPACING_KINDS.find(k => k === event.target.value); if (kind) changeKind(kind) }}>
        {LINE_SPACING_KINDS.map(kind => <option key={kind} value={kind}>{t(`settings.paragraph.line.${kind}`)}</option>)}
      </select>} />
    {('pt' in spacing || 'value' in spacing) && <SettingsRow htmlFor={`${idPrefix}-line-value`} label={t('settings.paragraph.value')} control={
      <div className="settings-field-group"><TypographyNumber key={spacing.kind} id={`${idPrefix}-line-value`}
        unit={'pt' in spacing ? 'pt' : 'multiple'} min={'pt' in spacing ? 1 : 0.5} max={'pt' in spacing ? MAX_LINE_SPACING_PT : MAX_LINE_MULTIPLE}
        value={'pt' in spacing ? spacing.pt : spacing.value}
        onChange={value => onChange({ paragraphLineSpacing: 'pt' in spacing ? { kind: spacing.kind, pt: value } : { kind: 'multiple', value } })} />
        <span className="settings-unit">{'pt' in spacing ? 'pt' : t('settings.paragraph.multiplier')}</span></div>} />}
  </>
}
