import { formatMm, formatTenthMm, pageBoxTenthMm, pageBreakLevels, renderPrintCss, type PrintSetup } from "./printSetup"
import { splitPageBlock } from "./splitPageBlock"

const MEASUREMENT_TIMEOUT_MS = 15_000
const YIELD_AFTER_MS = 32
// During measurement only embedded images and fonts can affect layout. Never
// fetch network resources or resolve relative URLs against the editor origin.
const MEASUREMENT_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; script-src 'none'; base-uri 'none'; form-action 'none'">`

/** Measure the already escaped rich projection once, then ship ordinary static
 * HTML. The saved file needs no script to display pages. */
export async function pagedHtml(
  head: string, styles: string, body: string, setup: PrintSetup, signal?: AbortSignal,
): Promise<string> {
  signal?.throwIfAborted()
  const box = pageBoxTenthMm(setup)
  const width = `${formatTenthMm(box.widthTenthMm)}mm`
  const height = `${formatTenthMm(box.heightTenthMm)}mm`
  const layout = `${styles}<style>${pageStyles(setup, width, height)}</style></head><body>`
  const frame = document.createElement("iframe")
  frame.setAttribute("sandbox", "allow-same-origin")
  frame.setAttribute("aria-hidden", "true")
  frame.tabIndex = -1
  frame.style.cssText = `position:fixed;left:0;top:0;width:${width};height:${height};visibility:hidden;pointer-events:none;border:0`
  try {
    const doc = await measureDocument(frame, `${head}${MEASUREMENT_CSP}${layout}${body}</body></html>`, signal)
    await paginate(doc, setup, signal)
    return `${head}${layout}${doc.body.innerHTML}</body></html>`
  } finally {
    frame.remove()
  }
}

function measureDocument(frame: HTMLIFrameElement, html: string, signal?: AbortSignal): Promise<Document> {
  let timer: ReturnType<typeof setTimeout>
  let cancel: () => void
  const loaded = new Promise<Document>((resolve, reject) => {
    cancel = () => reject(signal?.reason)
    signal?.addEventListener("abort", cancel, { once: true })
    timer = setTimeout(() => reject(new Error("HTML page layout timed out")), MEASUREMENT_TIMEOUT_MS)
    frame.onload = () => {
      const doc = frame.contentDocument
      if (!doc?.body || doc.URL !== "about:srcdoc") {
        reject(new Error("Cannot measure HTML pages"))
        return
      }
      // Force layout before waiting for fonts so all used faces are requested.
      doc.body.getBoundingClientRect()
      void doc.fonts.ready.then(() => resolve(doc), reject)
    }
    frame.onerror = () => reject(new Error("Cannot load HTML page layout"))
    frame.srcdoc = html
    document.body.append(frame)
  })
  return loaded.finally(() => {
    clearTimeout(timer)
    signal?.removeEventListener("abort", cancel)
    frame.onload = frame.onerror = null
  })
}

function pageStyles(setup: PrintSetup, width: string, height: string): string {
  const [top, right, bottom, left] = [setup.marginTopMm, setup.marginRightMm, setup.marginBottomMm, setup.marginLeftMm]
    .map(value => `${formatMm(value)}mm`)
  // When running heads are requested, reserve enough room even at zero margins.
  const header = setup.headerFooter ? `max(6mm,${top})` : top
  const footer = setup.headerFooter ? `max(6mm,${bottom})` : bottom
  // The sheet itself owns all four margins, including the header and footer.
  // Negative offsets into an @page margin can put a footer on the next sheet.
  const paper = renderPrintCss({
    ...setup, marginTopMm: 0, marginRightMm: 0, marginBottomMm: 0, marginLeftMm: 0,
    headingPageBreak: "none",
  })
  return `${paper}
:root { --sheet-width:${width}; --sheet-height:${height}; --sheet-top:${header}; --sheet-bottom:${footer};
  --sheet-content:calc(var(--sheet-height) - var(--sheet-top) - var(--sheet-bottom)); }
body { max-width:none; padding:0; margin:0; }
.omd-sheet { position:relative; box-sizing:border-box; width:var(--sheet-width);
  padding:var(--sheet-top) ${right} var(--sheet-bottom) ${left}; margin:0 auto; }
.omd-page-content { display:flow-root; min-height:var(--sheet-content); overflow-wrap:anywhere; }
.omd-page-content > :first-child { margin-top:0; }
.omd-page-content > :last-child { margin-bottom:0; }
.omd-page-content .omd-indexed-table table { margin-bottom:0; }
.omd-page-content img, .omd-page-content .omd-mermaid svg { max-height:var(--sheet-content); max-width:100%; object-fit:contain; }
.omd-page-content .omd-indexed-figure img { max-height:calc(var(--sheet-content) - 3em); }
.omd-page-content mjx-container[display] svg { max-width:100%; height:auto; }
.omd-page-content pre { white-space:pre-wrap; overflow-wrap:anywhere; }
.omd-sheet > header, .omd-sheet > footer { position:absolute; left:${left}; right:${right}; font-size:10pt;
  opacity:.75; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
.omd-sheet > header { top:0; line-height:var(--sheet-top); }
.omd-sheet > footer { bottom:0; line-height:var(--sheet-bottom); text-align:center; }
@media screen {
  html, html[data-omd-theme] body { background:#e8e9eb; }
  html[data-omd-theme="dark"], html[data-omd-theme="dark"] body { background:#06080b; }
  body { padding:20px 0; }
  .omd-sheet { background:white; box-shadow:0 1px 5px #0002; }
  html[data-omd-theme="dark"] .omd-sheet { background:#0d1117; }
  .omd-sheet + .omd-sheet { margin-top:20px; }
}
@media print {
  .omd-sheet { width:100%; padding-bottom:max(0px,calc(var(--sheet-bottom) - 1px)); }
  .omd-sheet + .omd-sheet { break-before:page; page-break-before:always; }
}`
}

function newPage(doc: Document, setup: PrintSetup) {
  const sheet = doc.createElement("section")
  sheet.className = "omd-sheet"
  const content = doc.createElement("div")
  content.className = "omd-page-content"
  if (setup.headerFooter) {
    const header = doc.createElement("header")
    header.textContent = setup.headerTitle || doc.title
    const footer = doc.createElement("footer")
    footer.textContent = String(doc.body.childElementCount + 1)
    sheet.append(header, content, footer)
  } else {
    sheet.append(content)
  }
  doc.body.append(sheet)
  const rect = content.getBoundingClientRect()
  if (rect.height <= 0 || rect.width <= 0) throw new Error("No printable area for HTML pages")
  return { content, bottom: rect.bottom }
}

async function paginate(doc: Document, setup: PrintSetup, signal?: AbortSignal): Promise<void> {
  const breakTags = pageBreakLevels(setup.headingPageBreak).map(level => `h${level}`)
  const nodes = Array.from(doc.body.childNodes)
  doc.body.replaceChildren()
  let page = newPage(doc, setup)
  let pendingBreak = false
  let lastYield = performance.now()
  for (const node of nodes) {
    if (node.nodeType === Node.COMMENT_NODE) continue
    if (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) continue
    let block: Element
    if (node.nodeType === Node.ELEMENT_NODE) {
      block = node as Element
    } else {
      block = doc.createElement("p")
      block.append(node)
    }
    if (block.matches(".page-break, .pagebreak")) {
      pendingBreak = true
      continue
    }
    const forced = breakTags.includes(block.localName)
    if ((forced || pendingBreak) && page.content.childElementCount) page = newPage(doc, setup)
    pendingBreak = false
    for (;;) {
      if (performance.now() - lastYield >= YIELD_AFTER_MS) {
        await new Promise<void>(resolve => setTimeout(resolve, 0))
        lastYield = performance.now()
      }
      signal?.throwIfAborted()
      const first = !page.content.childElementCount
      page.content.append(block)
      if (page.content.getBoundingClientRect().bottom <= page.bottom) break
      const tail = splitPageBlock(block, page.bottom)
      if (tail) {
        block = tail
      } else if (first) {
        // An indivisible object taller than the paper expands its own sheet.
        // Never clip source content or keep retrying it on empty pages.
        break
      } else {
        block.remove()
      }
      page = newPage(doc, setup)
    }
  }
}
