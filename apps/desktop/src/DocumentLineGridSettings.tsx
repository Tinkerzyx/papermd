import { SettingsRow, SettingsSwitch } from './SettingsControls'
import { TypographyNumber } from './TypographyNumber'
import { MAX_GRID_PITCH_PT, MIN_GRID_PITCH_PT, type GridTarget } from './documentLineGrid'
import type { UserSettings } from './settings'
import { useT } from './i18n'

type Props = { settings: UserSettings; onUpdate: (patch: Partial<UserSettings>) => void }
export function DocumentLineGridSettings({ settings, onUpdate }: Props) {
  const t = useT(), grid = settings.documentLineGrid
  return <div className="settings-card">
    <SettingsRow htmlFor="document-line-grid" label={t('settings.grid.enabled')} note={t('settings.grid.description')} control={
      <SettingsSwitch id="document-line-grid" checked={grid.enabled} onChange={enabled => onUpdate({ documentLineGrid: { ...grid, enabled } })} />} />
    <SettingsRow htmlFor="document-line-grid-pitch" label={t('settings.grid.pitch')} control={
      <div className="settings-field-group"><TypographyNumber id="document-line-grid-pitch" min={MIN_GRID_PITCH_PT} max={MAX_GRID_PITCH_PT}
        value={grid.pitchPt} onChange={pitchPt => onUpdate({ documentLineGrid: { ...grid, pitchPt: Math.round(pitchPt * 20) / 20 } })} /><span className="settings-unit">pt</span></div>} />
  </div>
}
export function ParagraphGridSettings({ settings, onUpdate, target }: Props & { target: GridTarget }) {
  const t = useT(), grid = settings.documentLineGrid
  const checked = target === 'body' ? grid.body : grid.headings[target]
  return <SettingsRow htmlFor={`grid-snap-${target}`} label={t('settings.grid.snap')} note={t('settings.grid.snapNote')} control={
    <SettingsSwitch id={`grid-snap-${target}`} checked={checked} onChange={value => onUpdate({ documentLineGrid: target === 'body'
      ? { ...grid, body: value } : { ...grid, headings: { ...grid.headings, [target]: value } } })} />} />
}
