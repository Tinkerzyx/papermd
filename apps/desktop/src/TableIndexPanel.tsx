import { useEffect, useState } from "react"
import { getTableIndex, jumpToTable, getFigureIndex, jumpToFigure, TABLE_INDEX_EVENT } from "@omd/engine"
import type { EditorRegistry } from "./editorRegistry"
import { useT } from "./i18n"

/** The engine owns table semantics; the shell only presents its current index. */
export function TableIndexPanel({ registry, activeTabId, kind = "table" }: { registry: EditorRegistry; activeTabId: number | null; kind?: "table" | "figure" }) {
  const t = useT()
  const getIndex = (view: Parameters<typeof getTableIndex>[0]) => {
    if (kind === "table") return getTableIndex(view)
    const figures = getFigureIndex(view)
    return { ...figures, tables: figures.figures }
  }
  const [index, setIndex] = useState<ReturnType<typeof getIndex> | null>(null)
  const titleKey = kind === "table" ? "outline.tables" : "outline.figures"
  useEffect(() => {
    const refresh = () => {
      const view = registry.getActiveView()
      setIndex(view ? getIndex(view) : null)
    }
    const changed = (event: Event) => {
      if (event.target === registry.getActiveView()?.dom) refresh()
    }
    setIndex(null)
    const timer = setTimeout(refresh, 0)
    document.addEventListener(TABLE_INDEX_EVENT, changed)
    return () => { clearTimeout(timer); document.removeEventListener(TABLE_INDEX_EVENT, changed) }
  }, [registry, activeTabId, kind])
  return <section className="table-index-panel" aria-label={t(titleKey)}>
    <div className="sidebar-title">{t(titleKey)}</div>
    {index?.diagnostics?.length ? <div role="status" className="outline-error">{index.diagnostics.join("; ")}</div> : null}
    {!index?.tables.length ? <div className="sidebar-empty">{t(kind === "table" ? "outline.tablesEmpty" : "outline.figuresEmpty")}</div> : index.tables.map(table =>
      <button type="button" key={`${table.from}-${table.id}`} className="outline-item level-1" title={table.label ?? t("outline.tableNoLabel")}
        onClick={() => { const view = registry.getActiveView(); if (view) (kind === "table" ? jumpToTable : jumpToFigure)(view, table.id) }}>
        {table.referenceText}{table.caption ? ` · ${table.caption.title}` : ""}
        {table.label && index.duplicates.includes(table.label) ? " ⚠" : ""}
      </button>)}
  </section>
}
