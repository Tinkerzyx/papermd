import { useEffect, useState, type KeyboardEvent } from "react"
import {
  EXPORT_HEADING_BREAKS,
  EXPORT_MARGIN_MAX_MM,
  EXPORT_MARGIN_MIN_MM,
  EXPORT_ORIENTATIONS,
  EXPORT_PAPERS,
  EXPORT_SCALE_OPTIONS,
  EXPORT_WIDTH_PRESETS,
  type ExportOrientation,
  type ExportScale,
  type UserSettings,
} from "./settings"
import { useT } from "./i18n"
import { SettingsRow, SettingsSectionTabs, SettingsSegmented, SettingsSwitch } from "./SettingsControls"

interface ExportSettingsSectionProps {
  settings: UserSettings
  onUpdate: (partial: Partial<UserSettings>) => void
}

const MARGIN_FIELDS = [
  ["exportMarginTopMm", "setting-margin-top", "settings.label.marginTop"],
  ["exportMarginRightMm", "setting-margin-right", "settings.label.marginRight"],
  ["exportMarginBottomMm", "setting-margin-bottom", "settings.label.marginBottom"],
  ["exportMarginLeftMm", "setting-margin-left", "settings.label.marginLeft"],
] as const

interface MarginNumberInputProps {
  id: string
  value: number
  onCommit: (mm: number) => void
}

/**
 * Buffers numeric text while typing so clearing to `""`, typing `"12."`, or
 * entering a multi-digit number does not snap back to `0` on every keystroke.
 */
function MarginNumberInput({ id, value, onCommit }: MarginNumberInputProps) {
  const [draft, setDraft] = useState(() => String(value))

  useEffect(() => {
    setDraft(String(value))
  }, [value])

  const commitDraft = () => {
    const trimmed = draft.trim()
    const parsed = Number(trimmed)
    if (trimmed === "" || !Number.isFinite(parsed)) {
      setDraft(String(value))
      return
    }
    const clamped = Math.max(
      EXPORT_MARGIN_MIN_MM,
      Math.min(EXPORT_MARGIN_MAX_MM, Math.round(parsed * 10) / 10),
    )
    setDraft(String(clamped))
    if (clamped !== value) {
      onCommit(clamped)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      commitDraft()
    }
  }

  return (
    <input
      id={id}
      type="number"
      min={EXPORT_MARGIN_MIN_MM}
      max={EXPORT_MARGIN_MAX_MM}
      step={0.1}
      className="settings-input settings-input-number"
      value={draft}
      onChange={event => {
        const raw = event.target.value
        setDraft(raw)
        if (raw.trim() === "" || /[.-]$/.test(raw)) return
        const parsed = Number(raw)
        if (
          Number.isFinite(parsed)
          && parsed >= EXPORT_MARGIN_MIN_MM
          && parsed <= EXPORT_MARGIN_MAX_MM
        ) {
          onCommit(parsed)
        }
      }}
      onBlur={commitDraft}
      onKeyDown={handleKeyDown}
    />
  )
}

const EXPORT_TABS = ["general", "image", "pdf", "html", "word"] as const
type ExportTab = typeof EXPORT_TABS[number]

export function ExportSettingsSection(props: ExportSettingsSectionProps) {
  const t = useT()
  const [activeTab, setActiveTab] = useState<ExportTab>("general")
  return (
    <div className="settings-section">
      <h3 className="settings-section-title">{t("settings.section.export")}</h3>
      <SettingsSectionTabs prefix="export" label={t("settings.export.formats")}
        tabs={EXPORT_TABS} activeTab={activeTab} onChange={setActiveTab}
        tabLabel={tab => t(`settings.export.tab.${tab}`)} />
      <div role="tabpanel" id={`export-panel-${activeTab}`} aria-labelledby={`export-tab-${activeTab}`}>
        {activeTab === "general" && <PageSettings {...props} />}
        {activeTab === "image" && <ImageSettings {...props} />}
        {activeTab === "html" && <HtmlSettings {...props} />}
      </div>
    </div>
  )
}

function HtmlSettings({ settings, onUpdate }: ExportSettingsSectionProps) {
  const t = useT()
  return (
    <div className="settings-card">
      <SettingsRow
        labelId="setting-export-html-layout-label"
        label={t("settings.export.html.layout")}
        note={t("settings.export.html.note")}
        control={
          <SettingsSegmented<UserSettings["exportHtmlLayout"]>
            labelledBy="setting-export-html-layout-label"
            value={settings.exportHtmlLayout}
            options={[
              { value: "paged", label: t("settings.export.html.paged") },
              { value: "continuous", label: t("settings.export.html.continuous") },
            ]}
            onChange={exportHtmlLayout => onUpdate({ exportHtmlLayout })}
          />
        }
      />
    </div>
  )
}

function ImageSettings({ settings, onUpdate }: ExportSettingsSectionProps) {
  const t = useT()
  const scaleOptions = EXPORT_SCALE_OPTIONS.map(scale => ({
    value: scale as ExportScale,
    label: t(`settings.export.scale.${scale}`),
  }))

  return (
    <div className="settings-card">
      <SettingsRow
        htmlFor="setting-export-width"
        label={t("settings.label.exportWidth")}
        control={(
          <select
            id="setting-export-width"
            className="settings-select"
            value={settings.exportWidth}
            onChange={e => onUpdate({ exportWidth: Number(e.target.value) })}
          >
            {EXPORT_WIDTH_PRESETS.map(preset => (
              <option key={preset.value} value={preset.value}>
                {t(preset.labelKey)}
              </option>
            ))}
          </select>
        )}
      />

      <SettingsRow
        labelId="setting-export-scale-label"
        label={t("settings.label.exportScale")}
        note={t("settings.export.pixelWidth", { width: settings.exportWidth * settings.exportScale })}
        control={(
          <SettingsSegmented
            labelledBy="setting-export-scale-label"
            value={settings.exportScale}
            options={scaleOptions}
            onChange={exportScale => onUpdate({ exportScale })}
          />
        )}
      />
    </div>
  )
}

function PageSettings({ settings, onUpdate }: ExportSettingsSectionProps) {
  const t = useT()
  const orientationOptions = EXPORT_ORIENTATIONS.map(orientation => ({
    value: orientation as ExportOrientation,
    label: t(`settings.export.orientation.${orientation}`),
  }))

  return (
    <>
      <p className="settings-spacing-note">{t("settings.export.shared")}</p>
      <div className="settings-card">
        <SettingsRow
          htmlFor="setting-export-paper"
          label={t("settings.label.exportPaper")}
          control={(
            <select
              id="setting-export-paper"
              className="settings-select"
              value={settings.exportPaper}
              onChange={e => onUpdate({ exportPaper: e.target.value as UserSettings["exportPaper"] })}
            >
              {EXPORT_PAPERS.map(paper => (
                <option key={paper} value={paper}>
                  {t(`settings.export.paper.${paper}`)}
                </option>
              ))}
            </select>
          )}
        />

        <SettingsRow
          labelId="setting-export-orientation-label"
          label={t("settings.label.exportOrientation")}
          control={(
            <SettingsSegmented
              labelledBy="setting-export-orientation-label"
              value={settings.exportOrientation}
              options={orientationOptions}
              onChange={exportOrientation => onUpdate({ exportOrientation })}
            />
          )}
        />

        <div className="settings-row settings-row-stacked">
          <span className="settings-label">{t("settings.label.exportMargins")}</span>
          <div className="settings-margin-grid">
            {MARGIN_FIELDS.map(([key, id, labelKey]) => (
              <div className="settings-margin-cell" key={key}>
                <label htmlFor={id} className="settings-margin-label">
                  {t(labelKey)}
                </label>
                <div className="settings-field-group">
                  <MarginNumberInput
                    id={id}
                    value={settings[key]}
                    onCommit={mm => onUpdate({ [key]: mm })}
                  />
                  <span className="settings-unit">{t("settings.unit.mm")}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <SettingsRow
          htmlFor="setting-export-heading-break"
          label={t("settings.label.exportHeadingBreak")}
          control={(
            <select
              id="setting-export-heading-break"
              className="settings-select"
              value={settings.exportHeadingPageBreak}
              onChange={e => onUpdate({
                exportHeadingPageBreak: e.target.value as UserSettings["exportHeadingPageBreak"],
              })}
            >
              {EXPORT_HEADING_BREAKS.map(mode => (
                <option key={mode} value={mode}>
                  {t(`settings.export.headingBreak.${mode}`)}
                </option>
              ))}
            </select>
          )}
        />

        <SettingsRow
          htmlFor="setting-export-header-footer"
          label={t("settings.label.exportHeaderFooter")}
          note={t("settings.export.headerFooterNote")}
          control={(
            <SettingsSwitch
              id="setting-export-header-footer"
              checked={settings.exportHeaderFooter}
              onChange={exportHeaderFooter => onUpdate({ exportHeaderFooter })}
            />
          )}
        />
      </div>
    </>
  )
}
