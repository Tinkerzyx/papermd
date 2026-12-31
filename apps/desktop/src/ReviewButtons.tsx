import { SquareChevronLeft, SquareChevronRight, StickyNoteCheck } from "lucide-react"
import { acceptSelectedAdditions, navigateAddition } from "@omd/engine"
import type { EditorRegistry } from "./editorRegistry"
import { useT } from "./i18n"

export function ReviewButtons({ registry }: { registry: EditorRegistry }) {
  const t = useT()
  const actions = [
    { label: "review.previous", Icon: SquareChevronLeft, run: () => { const view = registry.getActiveView(); if (view) navigateAddition(view, -1) } },
    { label: "review.next", Icon: SquareChevronRight, run: () => { const view = registry.getActiveView(); if (view) navigateAddition(view, 1) } },
    { label: "review.accept", Icon: StickyNoteCheck, run: () => { const view = registry.getActiveView(); if (view) acceptSelectedAdditions(view) } },
  ]
  return <>
    <div className="editor-review-divider" role="separator" aria-orientation="horizontal" />
    {actions.map(({ label, Icon, run }) => <button key={label} type="button" className="editor-side-button"
      aria-label={t(label)} title={t(label)} onMouseDown={event => event.preventDefault()} onClick={run}>
      <Icon size={16} aria-hidden="true" />
    </button>)}
  </>
}
