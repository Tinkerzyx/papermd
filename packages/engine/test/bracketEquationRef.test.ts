import { describe, expect, it } from "vitest"
import { Text } from "@codemirror/state"
import { makeState } from "./helpers"
import { syntaxTree } from "@codemirror/language"
import { createEquationProcessor } from "../src/math/processor"
import { prepareMath } from "../src/math/model"
import { exportHtml, exportRichHtml } from "../src/export/html"
import { parseCell } from "../src/parse/cell"

const source = String.raw`其中，$R_{j,\mathrm{ref}}$为第一个通道的采样频率。式 [-@eq:sensor-channel-sampling-rate]中第7至第10个样本使用该频率。

| 引用 |
| --- |
| [-@eq:sensor-channel-sampling-rate] |

$$
R_j=1\tag{5.5}\label{eq:sensor-channel-sampling-rate}
$$`

describe("bracket equation references", () => {
  it("recognizes the supplied citation form as a reference in prose and cells", () => {
    const state = makeState(source)
    const references: string[] = []
    syntaxTree(state).iterate({ enter(node) {
      if (node.name === "EquationReference") references.push(state.sliceDoc(node.from, node.to))
    } })
    expect(references).toEqual(Array(2).fill("[-@eq:sensor-channel-sampling-rate]"))
    expect(parseCell("[-@eq:sensor-channel-sampling-rate]")).toEqual([{ type: "equation-ref", text: "[-@eq:sensor-channel-sampling-rate]" }])
  })

  it("resolves to the manual tag and exports the same number without changing Markdown", async () => {
    const processor = createEquationProcessor()
    processor.open(Text.of(source.split("\n")))
    const snapshot = processor.finish()
    expect(prepareMath("[-@eq:sensor-channel-sampling-rate]", false, snapshot).tex).toBe("(5.5)")
    const state = makeState(source)
    for (const html of [exportHtml(state), await exportRichHtml(state)]) {
      expect(html).toContain("式 (5.5)中")
      expect(html).toContain("<td>(5.5)</td>")
      expect(html).not.toContain("[-@eq:")
    }
    expect(state.doc.toString()).toBe(source)
  })

  it("leaves code, escaped references and non-equation citations untouched", () => {
    const doc = "\\[-@eq:sample] and `[-@eq:sample]` and [-@smith2020] and [-@eq:]"
    const state = makeState(doc)
    const refs: string[] = []
    syntaxTree(state).iterate({ enter(node) { if (node.name === "EquationReference") refs.push(node.name) } })
    expect(refs).toEqual([])
  })
})
