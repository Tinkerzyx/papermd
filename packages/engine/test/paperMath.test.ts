import { describe, expect, it } from "vitest"
import { ChangeSet, Text } from "@codemirror/state"
import { renderTableCellContent } from "../src/decorations/widgets/tableCell"
import { createEquationProcessor } from "../src/math/processor"
import { prepareMath } from "../src/math/model"
import { renderMathMarkup } from "../src/math/renderer"

async function settled(predicate: () => boolean) {
  for (let i = 0; i < 100 && !predicate(); i++) await new Promise(resolve => setTimeout(resolve, 10))
  expect(predicate()).toBe(true)
}

describe("paper math", () => {
  it("renders actual MathJax in table cells without changing source", async () => {
    const td = document.createElement("td")
    renderTableCellContent(td, "$S_1^s$")
    await settled(() => td.querySelector("mjx-container svg") !== null)
    expect(td.dataset.mathError).toBeUndefined()
  })

  it("numbers offscreen formulas and resolves forward references after incremental edits", () => {
    const processor = createEquationProcessor()
    const source = String.raw`See \eqref{eq:last}.

$$
x\label{eq:first}
$$

` + "ordinary paragraph\n\n".repeat(1000) + String.raw`$$
S_1^s\tag{5.3}\label{eq:last}
$$`
    const doc = Text.of(source.split("\n"))
    processor.open(doc)
    const initial = processor.finish()
    expect(initial.targets["eq:first"].number).toBe("1")
    expect(initial.targets["eq:last"].number).toBe("5.3")
    expect(prepareMath(String.raw`\eqref{eq:last}`, false, initial).tex).toBe("(5.3)")
    const insert = "$$\nz\\label{eq:new}\n$$\n\n"
    processor.change(ChangeSet.of({ from: 0, insert }, doc.length).toJSON())
    const next = processor.finish()
    expect(next.targets["eq:first"].number).toBe("2")
    expect(next.targets["eq:last"].number).toBe("5.3")
    expect(next.targets["eq:last"].from).toBe(initial.targets["eq:last"].from + insert.length)
  })

  it("excludes code, supports unnumbered blocks and reports duplicate/missing labels", () => {
    const processor = createEquationProcessor()
    processor.open(Text.of(["```", "$$x\\label{fake}$$", "```", "", "$$x\\label{same}$$", "", "$$y\\label{same}$$", "", "$$z\\notag$$"]))
    const snapshot = processor.finish()
    expect(snapshot.targets.fake).toBeUndefined()
    expect(snapshot.duplicates).toEqual(["same"])
    expect(snapshot.equations[2].number).toBeNull()
    expect(prepareMath(String.raw`\eqref{missing}`, false, snapshot).diagnostics).toContain("Missing equation: missing")
  })

  it("renders a multi-fraction label/tag formula and preserves errors", async () => {
    const result = prepareMath(String.raw`X_i^{\mathrm{avg}}=\frac{x_i^s}{T_k}=\frac{X_i^s}{\delta_t}\qquad i=1,2\tag{5.3}\label{eq:example-sensor-scale-factor}`, true)
    expect(await renderMathMarkup(result.tex, true)).toContain("mjx-container")
    await expect(renderMathMarkup(String.raw`\badcommand{x}`, false)).rejects.toThrow()
  })
  it("renders AMS environments and locally-loaded extended mathematical glyphs", async () => {
    for (const tex of [
      String.raw`\begin{aligned}a&=b+c\\d&=e\end{aligned}\tag{2}`,
      String.raw`\mathbb{R}\to\mathfrak{g}\quad\text{Ж}`,
      String.raw`\newcommand{\RR}{\mathbb{R}}\RR^2`,
    ]) expect(await renderMathMarkup(tex, true)).toContain("<path")
  })

})
