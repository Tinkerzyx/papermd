import { EditorView } from "@codemirror/view"
import { tableAlignmentLocked } from "../../tables/alignment"
import { isolateHistory } from "@codemirror/commands"
import { closeTableEdit } from "../../tables/directEdit"
import type { TableAlignment } from "../../tables/model"
import { applyTableToolAt } from "../../tables/sourceToolbar"
import { TABLE_TOOL_BUTTONS } from "../../tables/tools"
import { icon } from "../icons"
import {
  domOwner,
  restoreTableCell,
  tableInputControllers,
  type TableWidgetHost,
} from "./tableDomRegistry"

// A keyboard move may change the target while the pointer remains on a button.
const refreshPreview = new WeakMap<HTMLElement, () => void>()

// Widget DOM survives a preference change, including in background tabs.
export const refreshTableToolbars = EditorView.updateListener.of(({ view, startState, state }) => {
  if (tableAlignmentLocked(startState) === tableAlignmentLocked(state)) return
  for (const toolbar of view.contentDOM.querySelectorAll<HTMLElement>(".omd-table-toolbar")) {
    const body = toolbar.parentElement
    const owner = body && domOwner.get(body)
    if (owner) syncTableToolbar(toolbar, owner)
  }
})

/** Highlight the active column's alignment button (shared by initial render and in-place patch). */
export function applyAlignActive(toolbar: HTMLElement, currentAlign: TableAlignment): void {
  for (const act of ["align-left", "align-center", "align-right"] as const) {
    const btn = toolbar.querySelector<HTMLElement>(`[data-act='${act}']`)
    if (btn) btn.classList.toggle("omd-table-tool-active", act === `align-${currentAlign}`)
  }
}

/**
 * Sync toolbar button disabled states (read-only, no hovered cell, single-row/column
 * deletes, header-row insert-above) and active alignment indicator.
 */
export function syncTableToolbar(toolbar: HTMLElement, owner: TableWidgetHost): void {
  const state = owner.view?.state
  const readonly = state?.readOnly ?? false
  const locked = state ? tableAlignmentLocked(state) : false
  const canDeleteRow = owner.table.rows.length > 1 && owner.targetRow > 0
  const canInsertRowAbove = owner.targetRow > 0
  const canDeleteCol = owner.table.header.cells.length > 1
  for (const btn of toolbar.querySelectorAll<HTMLButtonElement>("button")) {
    const act = btn.dataset.act
    btn.disabled = readonly
      || !owner.hasRowCol()
      || (locked && act?.startsWith("align-") === true)
      || (act === "insert-row-above" && !canInsertRowAbove)
      || (act === "delete-row" && !canDeleteRow)
      || (act === "delete-col" && !canDeleteCol)
  }
  refreshPreview.get(toolbar)?.()
  applyAlignActive(toolbar, locked ? "" : owner.table.aligns[owner.targetCol] ?? "")
}

/** Build the rendered-table structural toolbar DOM bound to `bodyEl`'s live `domOwner`. */
export function buildTableToolbar(bodyEl: HTMLElement, initialOwner: TableWidgetHost): HTMLElement {
  const toolbar = document.createElement("div")
  toolbar.className = "omd-table-toolbar"
  let targets: Element[] = []
  function clearTargets() {
    for (const target of targets) target.classList.remove("omd-table-target", "omd-table-delete-target")
    targets = []
  }
  for (const [act, iconName, title] of TABLE_TOOL_BUTTONS) {
    const btn = document.createElement("button")
    btn.type = "button"
    btn.dataset.act = act
    btn.appendChild(icon(iconName))
    btn.title = title
    btn.setAttribute("aria-label", title)
    btn.tabIndex = -1
    const preview = () => {
      clearTargets()
      const owner = domOwner.get(bodyEl)
      if (!owner || btn.disabled) return
      const row = act.includes("-row")
      const selector = act === "delete-table" ? "table"
        : row ? (owner.targetRow === 0 ? "thead tr" : `tbody tr:nth-child(${owner.targetRow})`)
        : `tr > :nth-child(${owner.targetCol + 1})`
      targets = Array.from(bodyEl.querySelectorAll(selector))
      for (const target of targets) {
        target.classList.add("omd-table-target")
        if (act.startsWith("delete-")) target.classList.add("omd-table-delete-target")
      }
    }
    btn.addEventListener("mouseenter", () => {
      refreshPreview.set(toolbar, preview)
      preview()
    })
    btn.addEventListener("mouseleave", () => {
      refreshPreview.delete(toolbar)
      clearTargets()
    })
    btn.addEventListener("mousedown", e => {
      e.preventDefault()
      e.stopPropagation()
    })
    btn.addEventListener("click", e => {
      e.preventDefault()
      e.stopPropagation()
      refreshPreview.delete(toolbar)
      clearTargets()
      if (btn.disabled) return
      // Resolve the current owner from `domOwner` because pass-1 `updateDOM` rotates widget instances.
      const owner = domOwner.get(bodyEl)
      if (!owner || !owner.hasRowCol()) return
      const view = owner.view
      if (!view || (act.startsWith("align-") && tableAlignmentLocked(view.state))) return
      // Keep an active IME composition intact; otherwise close the cell session cleanly before
      // applying a whole-table structural edit.
      const active = tableInputControllers.get(bodyEl)
      if (active?.composing) return
      if (active) {
        view.dispatch({ effects: closeTableEdit(), annotations: isolateHistory.of("after") })
        active.destroy()
        restoreTableCell(active.host, active.row, active.column)
      }
      const applied = applyTableToolAt(
        view,
        owner.livePos(),
        owner.src,
        owner.table,
        owner.targetRow,
        owner.targetCol,
        act,
      )
      if (applied && act === "delete-table") view.focus()
    })
    toolbar.appendChild(btn)
  }
  syncTableToolbar(toolbar, initialOwner)
  return toolbar
}
