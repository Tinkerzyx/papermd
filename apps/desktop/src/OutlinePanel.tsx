import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react"
import type { OutlineItem } from "@omd/engine"
import { outlineCurrentIndex } from "@omd/engine"
import { useT } from "./i18n"
import type { EditorStatusStore } from "./editorStatusStore"

const OUTLINE_LEVELS = [1, 2, 3, 4] as const
export type OutlineDepth = typeof OUTLINE_LEVELS[number]
export const DEFAULT_OUTLINE_DEPTH = 4

export function OutlineHeader({ depth, onChange }: {
  depth: OutlineDepth
  onChange: (depth: OutlineDepth) => void
}) {
  const t = useT()
  return (
    <div className="sidebar-title outline-header">
      <span>{t("outline.title")}</span>
      <div className="outline-levels" role="group" aria-label={t("outline.depth")}>
        {OUTLINE_LEVELS.map(level => (
          <button
            key={level}
            type="button"
            title={t("outline.showThrough", { level })}
            aria-pressed={level <= depth}
            onClick={() => onChange(level)}
          >
            H{level}
          </button>
        ))}
      </div>
    </div>
  )
}

export function OutlinePanel(props: {
  items: readonly OutlineItem[]
  depth?: OutlineDepth
  preview?: boolean
  error?: string | null
  onRetry?: () => void
  resolveCurrentIndex?: (head: number) => number
  mapOffset?: (from: number) => number
  statusStore: EditorStatusStore
  onJump: (from: number) => void
}) {
  const { items, depth = DEFAULT_OUTLINE_DEPTH, resolveCurrentIndex } = props
  // The controller resolves against the full index, including pending edits.
  // Map hidden sections to their closest visible ancestor once per list change.
  const visible = useMemo(() => {
    const rows: OutlineItem[] = []
    const indices = items.map(item => {
      if (item.level <= depth) rows.push(item)
      return rows.length - 1
    })
    return {
      rows,
      resolve: resolveCurrentIndex
        ? (head: number) => indices[resolveCurrentIndex(head)] ?? -1
        : undefined,
    }
  }, [items, depth, resolveCurrentIndex])
  const t = useT()
  const revealRef = useRef<HTMLDivElement | null>(null)
  useCurrentReveal(visible.rows, props.statusStore, revealRef, visible.resolve, depth)
  return (
    <div className={props.preview ? "outline-hover-body" : "outline"}>
      {props.error && props.items.length === 0 ? (
        <div className="outline-error" role="status">
          <span>{t("outline.error")}</span>
          {props.onRetry ? (
            <button type="button" className="outline-retry-btn" onClick={props.onRetry}>
              {t("outline.retry")}
            </button>
          ) : null}
        </div>
      ) : props.preview && visible.rows.length === 0 ? (
        <div className="sidebar-empty">{t("outline.empty")}</div>
      ) : (
        <div ref={props.preview ? undefined : revealRef}>
          <OutlineList
            items={visible.rows}
            resolveCurrentIndex={visible.resolve}
            mapOffset={props.mapOffset}
            statusStore={props.statusStore}
            onJump={props.onJump}
          />
        </div>
      )}
    </div>
  )
}

/**
 * The caret's current heading index, subscribed as a primitive.
 *
 * Subscribing to the whole status snapshot re-rendered the heading list on every
 * keystroke and arrow key, because the cursor string changes constantly while the
 * current *section* usually does not. `useSyncExternalStore` compares the derived
 * index, so a snapshot that maps to the same section commits nothing.
 */
function useCurrentOutlineIndex(
  items: readonly OutlineItem[],
  store: EditorStatusStore,
  resolveCurrentIndex?: (head: number) => number,
): number {
  const getSnapshot = useCallback(
    () => {
      const head = store.getSnapshot().head
      return resolveCurrentIndex ? resolveCurrentIndex(head) : outlineCurrentIndex(items, head)
    },
    [items, store, resolveCurrentIndex],
  )
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot)
}

/**
 * Scrolls the freshly-changed current item into view, panel only (the hover
 * peek is transient and must never scroll). Guarded by the current *index*:
 * cursor moves inside one section trigger no scroll, and outline refreshes
 * that rebuild item objects do not re-scroll an unchanged section.
 * `block: "nearest"` keeps an already-visible item — and the user's manual
 * panel scroll — untouched; same pattern as FileTree's active-row reveal.
 */
function useCurrentReveal(
  items: readonly OutlineItem[],
  store: EditorStatusStore,
  revealRef: React.RefObject<HTMLDivElement | null>,
  resolveCurrentIndex: ((head: number) => number) | undefined,
  depth: OutlineDepth,
) {
  const current = useCurrentOutlineIndex(items, store, resolveCurrentIndex)
  useEffect(() => {
    if (current < 0) return
    const buttons = revealRef.current?.querySelectorAll<HTMLButtonElement>(".outline-item")
    buttons?.[current]?.scrollIntoView({ block: "nearest" })
  }, [current, depth, revealRef])
}

/**
 * Heading list shared by the outline panel and the collapsed hover peek, so
 * both speak the same row-state language. "Current" follows the caret's
 * section (outlineCurrentIndex, deepest enclosing heading) — click-to-jump
 * needs no separate selection state because dispatching the selection moves
 * the caret, which moves current along. v1 boundary: pure reading scrolls do
 * not update current (documented in docs/manual-qa.md).
 */
export function OutlineList(props: {
  items: readonly OutlineItem[]
  resolveCurrentIndex?: (head: number) => number
  mapOffset?: (from: number) => number
  statusStore: EditorStatusStore
  onJump: (from: number) => void
}) {
  const current = useCurrentOutlineIndex(props.items, props.statusStore, props.resolveCurrentIndex)
  return (
    <>
      {props.items.map((item, i) => (
        <button
          key={`${item.from}-${item.text}`}
          type="button"
          className={`outline-item level-${item.level}${i === current ? " is-current" : ""}`}
          aria-current={i === current ? "location" : undefined}
          onClick={() => props.onJump(props.mapOffset ? props.mapOffset(item.from) : item.from)}
        >
          {item.text}
        </button>
      ))}
    </>
  )
}
