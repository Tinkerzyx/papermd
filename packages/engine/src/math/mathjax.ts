import { loadMathFont } from "./fontLoader"
import { mathjax } from "@mathjax/src/js/mathjax.js"
import { TeX } from "@mathjax/src/js/input/tex.js"
import { SVG } from "@mathjax/src/js/output/svg.js"
import { liteAdaptor } from "@mathjax/src/js/adaptors/liteAdaptor.js"
import { RegisterHTMLHandler } from "@mathjax/src/js/handlers/html.js"
import "@mathjax/src/js/input/tex/ams/AmsConfiguration.js"
import "@mathjax/src/js/input/tex/newcommand/NewcommandConfiguration.js"
import "@mathjax/src/js/input/tex/configmacros/ConfigMacrosConfiguration.js"

mathjax.asyncLoad = loadMathFont
const adaptor = liteAdaptor()
RegisterHTMLHandler(adaptor)

/** Each expression gets isolated macros/tags; document references live in our index. */
export async function typeset(tex: string, display: boolean): Promise<string> {
  const input = new TeX({
    packages: ["base", "ams", "newcommand", "configmacros"],
    tags: "none",
    formatError: (_jax: unknown, error: Error) => { throw error },
  })
  const output = new SVG({ fontCache: "none" })
  const document = mathjax.document("", { InputJax: input, OutputJax: output })
  const node = await mathjax.handleRetriesFor(() => document.convert(tex, { display }))
  return adaptor.outerHTML(node)
}
