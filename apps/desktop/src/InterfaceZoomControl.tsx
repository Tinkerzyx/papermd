import { createContext, useContext, useLayoutEffect, useMemo, useSyncExternalStore } from "react"
import type { AppCommand } from "./commands"
import { INTERFACE_ZOOM_STEPS } from "./constants"
import type { DesktopServices } from "./desktopServices"
import type { EditorRegistry } from "./editorRegistry"
import { useT, type Translator } from "./i18n"
import { createInterfaceZoom, type InterfaceZoom } from "./interfaceZoom"
import { SettingsRow } from "./SettingsControls"
import { shortcutFor } from "./shortcuts"

export const ZoomContext = createContext<InterfaceZoom | null>(null)

export function useInterfaceZoom(services: DesktopServices, registry: EditorRegistry) {
  const zoom = useMemo(() => createInterfaceZoom(services, registry.getActiveView), [services, registry])
  useLayoutEffect(() => zoom.attach(), [zoom])
  return zoom
}

export function zoomCommands(zoom: InterfaceZoom, t: Translator): AppCommand[] {
  return [
    { id: "zoom-in", label: t("cmd.label.zoom-in"), shortcut: shortcutFor("zoom-in"), run: () => zoom.step(1) },
    { id: "zoom-out", label: t("cmd.label.zoom-out"), shortcut: shortcutFor("zoom-out"), run: () => zoom.step(-1) },
    { id: "zoom-reset", label: t("cmd.label.zoom-reset"), shortcut: shortcutFor("zoom-reset"), run: zoom.reset },
  ]
}

export function InterfaceZoomControl({ statusBar = false }: { statusBar?: boolean }) {
  const zoom = useContext(ZoomContext)
  if (!zoom) return null
  return <ZoomSelect zoom={zoom} statusBar={statusBar} />
}

function ZoomSelect({ zoom, statusBar }: { zoom: InterfaceZoom; statusBar: boolean }) {
  const percent = useSyncExternalStore(zoom.subscribe, zoom.percent)
  const t = useT()
  const label = t("settings.label.interfaceZoom")
  const id = statusBar ? "statusbar-zoom" : "setting-interface-zoom"
  const control = (
    <select
      id={id}
      className={statusBar ? "statusbar-zoom" : "settings-select"}
      aria-label={label}
      title={label}
      value={percent}
      onChange={event => zoom.select(Number(event.currentTarget.value))}
    >
      {INTERFACE_ZOOM_STEPS.map(value => <option key={value} value={value}>{value}%</option>)}
    </select>
  )
  return statusBar ? control : (
    <SettingsRow htmlFor={id} label={label} note={t("settings.hint.interfaceZoom")} control={control} />
  )
}
