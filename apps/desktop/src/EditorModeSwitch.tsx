import { FileCodeCorner, SquareText } from "lucide-react"
import { isLivePreview, setLivePreview } from "@omd/engine"
import type { EditorRegistry } from "./editorRegistry"
import { useT } from "./i18n"
import { shortcutFor } from "./shortcuts"

const MODES = ["source", "live"] as const
/** Explicit mode actions: no selected-state styling or duplicate mode state. */
export function EditorModeSwitch({ registry, disabled }: {
  registry: EditorRegistry
  disabled: boolean
}) {
  const t = useT()
  function choose(mode: typeof MODES[number]) {
    const view = registry.getActiveView()
    if (!view || disabled) return
    const live = mode === "live"
    if (view.state.field(isLivePreview) !== live) view.dispatch(setLivePreview(live))
  }
  return <>{MODES.map(mode => <button key={mode}
    type="button" aria-label={t(`editor.mode.${mode}`)} disabled={disabled}
    title={`${t(`editor.mode.${mode}`)} (${shortcutFor("source") ?? ""})`}
    className="editor-side-button editor-mode-button"
    onMouseDown={event => event.preventDefault()} onClick={() => choose(mode)}>
    {mode === "source" ? <FileCodeCorner size={16} aria-hidden="true" /> : <SquareText size={16} aria-hidden="true" />}
  </button>)}</>
}
