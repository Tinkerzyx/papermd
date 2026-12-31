/**
 * The block has already been laid out at the final paper width. Keep the
 * fitting prefix in place and return the rest, or null for an atomic block.
 * Only move original content. Repeating a header must not duplicate anchors.
 */
export function splitPageBlock(block: Element, bottom: number): Element | null {
  if (block.matches("table, .omd-indexed-table")) return splitTable(block, bottom)
  if (block.matches("ul, ol")) return splitList(block, bottom)
  if (block.matches("p, pre, .omd-code-block, blockquote") && !block.querySelector("table, ul, ol")) {
    return splitLines(block, bottom)
  }
  return null
}

function continuation(block: Element): Element {
  const shell = block.cloneNode(false) as Element
  shell.removeAttribute("id")
  if (block.matches("p.omd-body, .omd-indexed-table")) {
    block.classList.add("omd-page-continues")
    shell.classList.add("omd-page-continued")
  }
  return shell
}

function splitTable(block: Element, bottom: number): Element | null {
  const table = block.matches("table") ? block : block.querySelector(":scope > table")
  const body = table?.querySelector("tbody")
  if (!body || !table) return null
  const rows = Array.from(body.rows)
  let groupEnd = 0
  let count = 0
  for (const [index, row] of rows.entries()) {
    if (row.getBoundingClientRect().bottom > bottom) break
    for (const cell of Array.from(row.cells)) {
      groupEnd = Math.max(groupEnd, index + (cell.rowSpan || rows.length))
    }
    if (index + 1 >= groupEnd) count = index + 1
  }
  if (!count || count === rows.length) return null
  const rest = continuation(table)
  const header = table.querySelector("thead")?.cloneNode(true) as Element | undefined
  if (header) {
    header.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"))
    rest.append(header)
  }
  const remainingRows = continuation(body)
  for (const row of rows.slice(count)) remainingRows.append(row)
  rest.append(remainingRows)
  if (table === block) return rest
  const wrapper = continuation(block)
  wrapper.append(rest)
  return wrapper
}

function splitList(block: Element, bottom: number): Element | null {
  const items = Array.from(block.children)
  const count = items.findIndex(item => item.getBoundingClientRect().bottom > bottom)
  if (count <= 0) return null
  const tail = continuation(block)
  if (block.matches("ol")) tail.setAttribute("start", String(Number(block.getAttribute("start") ?? 1) + count))
  for (const item of items.slice(count)) tail.append(item)
  return tail
}

function splitLines(block: Element, bottom: number): Element | null {
  const doc = block.ownerDocument
  const range = doc.createRange()
  const nodes = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
      const element = node as Element
      if (element.matches("style, script, .omd-code-title")) return NodeFilter.FILTER_REJECT
      if (element.matches("img, svg, mjx-container, br, input")) return NodeFilter.FILTER_ACCEPT
      return NodeFilter.FILTER_SKIP
    },
  })
  const style = doc.defaultView!.getComputedStyle(block)
  const halfLeading = Math.max(0, (parseFloat(style.lineHeight) - parseFloat(style.fontSize)) / 2) || 0
  const limit = bottom - halfLeading - parseFloat(style.paddingBottom)
  let hasPrefix = false
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      if ((node as Element).getBoundingClientRect().bottom <= limit) {
        hasPrefix = true
        if (node.hasChildNodes()) nodes.currentNode = lastDescendant(node)
        continue
      }
      range.setStartBefore(node)
    } else {
      range.selectNodeContents(node)
      if (range.getBoundingClientRect().bottom <= limit) {
        if (node.textContent?.trim()) hasPrefix = true
        continue
      }
      // Find the end of the last complete visual line, including CJK text
      // without spaces. The range keeps nested emphasis and links intact.
      const text = node as Text
      let low = 0, high = text.length
      while (high - low > 1) {
        const mid = Math.floor((low + high) / 2)
        range.setEnd(text, mid)
        if (range.getBoundingClientRect().bottom <= limit) low = mid
        else high = mid
      }
      if (low && /[\uD800-\uDBFF]/.test(text.data[low - 1])) low--
      hasPrefix ||= !!text.data.slice(0, low).trim()
      range.setStart(text, low)
    }
    if (!hasPrefix) return null
    range.setEnd(block, block.childNodes.length)
    const tail = continuation(block)
    tail.append(range.extractContents())
    return tail
  }
  return null
}

function lastDescendant(node: Node): Node {
  while (node.lastChild) node = node.lastChild
  return node
}
