import { readFigureReference } from "../figures/model"
import { readTableReference } from "../tables/indexModel"
import type { MarkdownConfig } from "@lezer/markdown"
import { CHAR_AT, CHAR_BACKSLASH, CHAR_OPEN_BRACKET } from "./chars"
import { isEscaped } from "./scan"

import { readEquationReference } from '../semantic/objectReferences'
export { readEquationReference } from '../semantic/objectReferences'
export type { EquationReference } from '../semantic/objectReferences'

export const EquationReferences: MarkdownConfig = {
  defineNodes: ["EquationReference"],
  parseInline: [{
    name: "EquationReference", before: "Link",
    parse(cx, next, pos) {
      if ((next !== CHAR_BACKSLASH && next !== CHAR_OPEN_BRACKET && next !== CHAR_AT) || isEscaped(cx, pos)) return -1
      const prefix = cx.slice(pos, Math.min(pos + 7, cx.end))
      const figure = /^(?:\[-?@fig[:-]|@fig-)/.test(prefix) ? readFigureReference(cx.slice(pos, cx.end)) : null
      if (figure) return cx.addElement(cx.elt("EquationReference", pos, pos + figure.to))
      const table = (prefix.startsWith("[@tbl") || prefix.startsWith("[-@tbl") || prefix.startsWith("@tbl-"))
        ? readTableReference(cx.slice(pos, cx.end)) : null
      if (table) return cx.addElement(cx.elt("EquationReference", pos, pos + table.to))
      if (!prefix.startsWith("[-@eq:") && !/^\\(?:eqref|ref)\{/.test(prefix)) return -1
      const reference = readEquationReference(cx.slice(pos, cx.end))
      return reference ? cx.addElement(cx.elt("EquationReference", pos, pos + reference.to)) : -1
    },
  }],
}
