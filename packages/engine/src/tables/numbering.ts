import type { Text } from "@codemirror/state"
import type { SyntaxNode, Tree } from "@lezer/common"
import { isMap, isScalar, parseDocument } from "yaml"
import { headingAttributes, headingPlainText, isEffectiveHeading } from "../semantic/heading"

export interface TableNumberingOptions {
  readonly chapters: boolean
  readonly depth: number
  readonly tableTitle: string
  readonly referencePrefix: string
  readonly template: string
  readonly diagnostics: readonly string[]
}
const DEFAULT_TEMPLATE = "$$tableTitle$$ $$i$$. $$t$$"
const DEFAULT_OPTIONS: TableNumberingOptions = {
  chapters: false, depth: 1, tableTitle: "Table", referencePrefix: "Table", template: DEFAULT_TEMPLATE, diagnostics: [],
}
/** Read scalar options from the existing front-matter node, never Markdown by regex. */
export function tableNumberingOptions(tree: Tree, doc: Text, kind: "table" | "figure" = "table"): TableNumberingOptions {
  const defaults = kind === "table" ? DEFAULT_OPTIONS : { ...DEFAULT_OPTIONS, tableTitle: "Figure", referencePrefix: "Figure", template: "$$figureTitle$$ $$i$$. $$t$$" }
  const front = tree.topNode.firstChild
  if (front?.name !== "FrontMatter") return defaults
  const marks = front.getChildren("FrontMatterMark")
  if (marks.length < 2) return { ...defaults, diagnostics: ["Unclosed table numbering metadata"] }
  try {
    const yaml = parseDocument(doc.sliceString(marks[0].to, marks[1].from), { strict: true })
    if (yaml.errors.length) return { ...defaults, diagnostics: yaml.errors.map(e => `Table metadata: ${e.message}`) }
    if (!isMap(yaml.contents)) return defaults
    const scalar = (key: string): unknown => {
      const value = yaml.get(key, true)
      return isScalar(value) ? value.value : undefined
    }
    const title = scalar(`${kind}Title`)
    const prefix = scalar(kind === "table" ? "tblPrefix" : "figPrefix")
    const depth = scalar("chaptersDepth")
    const template = scalar(`${kind}Template`)
    const validTemplate = typeof template === "string" && template.split("$$t$$").length === 2
      && !template.replace(/\$\$(?:tableTitle|figureTitle|i|t|titleDelim)\$\$/g, "").includes("$$")
    return {
      chapters: scalar("chapters") === true,
      depth: typeof depth === "number" && Number.isInteger(depth) && depth >= 1 && depth <= 6 ? depth : 1,
      tableTitle: typeof title === "string" ? title : defaults.tableTitle,
      referencePrefix: typeof prefix === "string" ? prefix : defaults.referencePrefix,
      template: validTemplate ? template : defaults.template,
      diagnostics: template !== undefined && !validTemplate ? [`Unsupported ${kind}Template; using the default caption format`] : [],
    }
  } catch (error) {
    return { ...defaults, diagnostics: [`Table metadata: ${error instanceof Error ? error.message : String(error)}`] }
  }
}

/** Chapter counters are worker-owned and reset only at the configured heading depth. */
export function createTableNumbering(options: TableNumberingOptions, doc: Text) {
  const chapters = Array<number>(options.depth).fill(0)
  let item = 0
  return {
    currentChapter() { return chapters.join(".") },
    heading(node: SyntaxNode) {
      if (!options.chapters || !isEffectiveHeading(node)) return
      const level = Number(node.name.slice(-1))
      if (level > options.depth) return
      const text = headingPlainText(node, doc)
      const attributes = headingAttributes(node, doc)?.text ?? ""
      if (/(?:^|\s)(?:\.unnumbered|unnumbered)(?:\s|$)/.test(attributes)) return
      const explicit = /(?:^|\s)number=(?:"([\d.]+)"|'([\d.]+)'|([\d.]+))(?=\s|$)/.exec(attributes)
      const written = /^(\d+(?:\.\d+)*)(?=[\s、．.]|$)/.exec(text)
      const value = explicit ? explicit[1] ?? explicit[2] ?? explicit[3] : written?.[1]
      const parts = value?.split(".").map(Number)
      if (parts?.length === level && parts.every(Number.isSafeInteger)) {
        for (let i = 0; i < level; i++) chapters[i] = parts[i]
      } else if (parts?.length === 1 && Number.isSafeInteger(parts[0])) chapters[level - 1] = parts[0]
      else chapters[level - 1]++
      chapters.fill(0, level)
      item = 0
    },
    next() {
      item++
      return options.chapters ? `${chapters.join(".")}.${item}` : String(item)
    },
  }
}
export function tableCaptionAffixes(number: string, options: TableNumberingOptions) {
  const [before, after] = options.template.split("$$t$$")
  const replace = (source: string) => source.replace(/\$\$(tableTitle|figureTitle|i|titleDelim)\$\$/g,
    (_, key: string) => key === "i" ? number : (key === "tableTitle" || key === "figureTitle") ? options.tableTitle : ".")
  return { captionPrefix: replace(before), captionSuffix: replace(after) }
}
export function tableReferenceLabel(number: string, prefix: string): string {
  return `${prefix}${!prefix || /[\u3400-\u9fff]$/.test(prefix) ? "" : " "}${number}`
}
