import { ReviewButtons } from "./ReviewButtons"
import { EditorModeSwitch } from "./EditorModeSwitch"
import { CompactModeButton } from "./CompactModeButton"
import type { AppChromeState } from "./useAppChrome"
import { TableIndexPanel } from "./TableIndexPanel"
import { EditorView } from "@codemirror/view"
import { ListTree } from "lucide-react"
import { useEffect, useState } from "react"
import { useWorkspace, type DocumentStore } from "./documentStore"
import type { EditorRegistry } from "./editorRegistry"
import type { EditorStatusStore } from "./editorStatusStore"
import { useT } from "./i18n"
import { DEFAULT_OUTLINE_DEPTH, OutlineHeader, OutlinePanel, type OutlineDepth } from "./OutlinePanel"
import {
  OUTLINE_HOVER_BUTTON_LEAVE_MS,
  useOutlineError,
  useOutlineHover,
  useOutlineItems,
  type OutlineController,
} from "./outlineController"
import { shortcutFor } from "./shortcuts"

/**
 * The outline sidebar plus its toggle strip and hover preview. Rendered as a
 * fragment so the surrounding workspace DOM order is unchanged.
 */
export function AppOutlinePanel(props: {
  readonly store: DocumentStore
  readonly registry: EditorRegistry
  readonly outline: OutlineController
  readonly statusStore: EditorStatusStore
  readonly chrome: Pick<AppChromeState, "outlineOpen" | "setOutlineOpen" | "settings" | "handleSaveSettings">
}) {
  const t = useT()
  const { outlineOpen, setOutlineOpen, settings, handleSaveSettings } = props.chrome
  const [depth, setDepth] = useState<OutlineDepth>(DEFAULT_OUTLINE_DEPTH)
  const activeTabId = useWorkspace(props.store).activeId
  const outline = props.outline
  const items = useOutlineItems(outline)
  const hover = useOutlineHover(outline)
  const error = useOutlineError(outline)
  const header = <OutlineHeader depth={depth} onChange={setDepth} />
  const panelProps = {
    depth, items, error,
    onRetry: outline.retry,
    resolveCurrentIndex: outline.resolveCurrentIndex,
    mapOffset: outline.mapOffset,
    statusStore: props.statusStore,
  }

  useEffect(() => {
    outline.setPanelOpen(outlineOpen)
  }, [outline, outlineOpen])

  function jump(from: number): void {
    const view = props.registry.getActiveView()
    if (!view) return
    try {
      // Both outline surfaces must explicitly scroll, even when the caret is already at the target.
      view.dispatch({
        selection: { anchor: from },
        effects: EditorView.scrollIntoView(from, { y: "start" }),
      })
      view.focus()
    } catch {
      /* mock views */
    }
  }

  return (
    <>
      <aside
        id="outline-panel"
        className={`sidebar-secondary${outlineOpen ? "" : " is-hidden"}`}
        aria-hidden={!outlineOpen}
        inert={!outlineOpen}
      >
        {header}
        <OutlinePanel key={activeTabId} {...panelProps} onJump={jump} />
        <TableIndexPanel registry={props.registry} activeTabId={activeTabId} />
        <TableIndexPanel registry={props.registry} activeTabId={activeTabId} kind="figure" />
      </aside>
      <div className="outline-toggle-strip editor-side-toolbar" role="group" aria-label={t("editor.tools")}>
        <button
          type="button"
          className="outline-toggle-btn editor-side-button"
          onClick={() => {
            outline.closeHover()
            setOutlineOpen(open => !open)
          }}
          onMouseEnter={outline.openHoverPreview}
          onMouseLeave={() => outline.scheduleHoverClose(OUTLINE_HOVER_BUTTON_LEAVE_MS)}
          aria-expanded={outlineOpen}
          aria-controls="outline-panel"
          aria-label={outlineOpen ? t("outline.aria.toggleHide") : t("outline.aria.toggleShow")}
          title={outlineOpen
            ? t("outline.title.toggleHide", { shortcut: shortcutFor("outline") ?? "" })
            : t("outline.title.toggleShow", { shortcut: shortcutFor("outline") ?? "" })}
        >
          <ListTree size={16} aria-hidden="true" />
        </button>
        <EditorModeSwitch registry={props.registry} disabled={activeTabId == null} />
        <CompactModeButton checked={settings.compactMode} disabled={activeTabId == null}
          onChange={compactMode => handleSaveSettings({ ...settings, compactMode })} />
        <ReviewButtons registry={props.registry} />
        {!outlineOpen && hover ? (
          <div className="outline-hover-popover" role="dialog" aria-label={t("outline.aria.preview")}
            onMouseEnter={outline.keepHoverOpen} onMouseLeave={() => outline.scheduleHoverClose()}>
            {header}
            <OutlinePanel
              {...panelProps}
              preview
              onJump={from => {
                jump(from)
                outline.closeHover()
              }}
            />
          </div>
        ) : null}
      </div>
    </>
  )
}
