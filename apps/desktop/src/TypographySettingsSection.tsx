import { DocumentLineGridSettings } from "./DocumentLineGridSettings"
import { resetTypographySpacing } from "./objectTypography"
import { ObjectTypographySettings } from "./ObjectTypographySettings"
import { HeadingTypographySettings } from "./HeadingTypographySettings"
import { HEADING_LEVELS } from "./headingTypography"
import { useState } from "react"
import { SettingsSectionTabs } from "./SettingsControls"
import { BodyTypographySettings, type BodyTypographySettingsProps } from "./BodyTypographySettings"
import { ElementSpacingSettings } from "./ElementSpacingSettings"
import { useT } from "./i18n"

const ELEMENT_TABS = ["general", "body", ...HEADING_LEVELS, "table", "image", "formula"] as const
type ElementTab = typeof ELEMENT_TABS[number]

export function TypographySettingsSection(props: BodyTypographySettingsProps) {
  const t = useT()
  const [activeTab, setActiveTab] = useState<ElementTab>("body")
  return <div className="settings-section">
    <h3 className="settings-section-title">{t("settings.section.typography")}</h3>
    <SettingsSectionTabs prefix="typography" label={t("settings.typography.aria.elements")}
      tabs={ELEMENT_TABS} activeTab={activeTab} onChange={setActiveTab}
      tabLabel={tab => tab === "general" ? t("settings.typography.tab.general") : tab === "body" ? t("settings.typography.tab.body") : tab.startsWith("h") ? tab.toUpperCase() : tab === "formula" ? t("settings.typography.tab.formula") : t(`settings.spacing.element.${tab}`)} />
    <div role="tabpanel" id={`typography-panel-${activeTab}`} aria-labelledby={`typography-tab-${activeTab}`}>
      {activeTab === "general" ? <DocumentLineGridSettings settings={props.settings} onUpdate={props.onUpdate} /> : null}
      {activeTab === "body" ? <BodyTypographySettings {...props} /> : null}
      {activeTab === "table" || activeTab === "image" ? <ObjectTypographySettings {...props} tab={activeTab} /> : null}
      {HEADING_LEVELS.map(level => activeTab === level ? <HeadingTypographySettings key={level} {...props} level={level} /> : null)}
      {(activeTab === "formula") ? <ElementSpacingSettings onReset={() => props.onUpdate(resetTypographySpacing(props.settings))} kinds={["formula"]} spacing={props.settings.elementSpacingPt}
        fontSizePt={props.settings.fontSizePt} onChange={elementSpacingPt => props.onUpdate({ elementSpacingPt })} /> : null}
    </div>
  </div>
}
