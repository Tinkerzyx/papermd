import { expect, test } from "@playwright/test"

test("table math, forward references and offscreen numbering survive edits", async ({ page }) => {
  const doc = String.raw`See \eqref{eq:last}.

| Symbol | Meaning |
| --- | --- |
| $S_1^s$ | concentration |

$$
x\label{eq:first}
$$

` + "ordinary text\n\n".repeat(2200) + String.raw`$$
y\label{eq:last}
$$

Tail.`
  await page.goto('/e2e/harness.html?doc=Tail.')
  await page.evaluate(source => {
    const view = window.__view
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: source }, selection: { anchor: source.length } })
  }, doc)
  // The harness starts at the end. Return to the first viewport without forcing a full parse.
  await page.evaluate(() => window.__view.dispatch({ selection: { anchor: 0 }, scrollIntoView: true }))
  await expect(page.locator(".omd-cell-math mjx-container svg")).toHaveCount(1)
  // Move outside the reference so source is folded.
  await page.evaluate(() => window.__view.dispatch({ selection: { anchor: 0 } }))
  await expect(page.locator(".omd-equation-ref")).toHaveText("(2)")
  expect(await page.locator(".omd-cell-math svg").evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThan(8)
  await page.evaluate(() => {
    const view = window.__view
    view.dispatch({ changes: { from: 0, insert: "$$\nz\\label{eq:new}\n$$\n\n" } })
  })
  await expect(page.locator(".omd-equation-ref")).toHaveText("(3)")
  await page.locator(".omd-equation-ref").click()
  expect(await page.evaluate(() => window.__view.state.selection.main.head)).toBeGreaterThan(20000)
  expect(await page.evaluate(() => window.__harnessErrors)).toEqual([])
})

test("manual tag/label renders and duplicate/missing references are visible", async ({ page }) => {
  const doc = String.raw`See \eqref{eq:cell} and \eqref{missing}.

$$
X_i^{\mathrm{avg}}=\frac{x_i^s}{T_k}=\frac{X_i^s}{\delta_t}\qquad i=1,2
\tag{5.3}\label{eq:cell}
$$

Tail.`
  await page.goto(`/e2e/harness.html?doc=${encodeURIComponent(doc)}`)
  await expect(page.locator(".omd-math mjx-container > svg")).toHaveCount(1)
  await expect(page.locator(".omd-equation-ref").first()).toHaveText("(5.3)")
  await expect(page.locator(".omd-equation-ref").nth(1)).toHaveText("(??)")
  await expect(page.locator(".omd-equation-ref").nth(1)).toHaveAttribute("title", "Missing equation: missing")
  expect(await page.evaluate(() => window.__view.state.doc.toString())).toBe(doc)
  expect(await page.evaluate(() => window.__harnessErrors)).toEqual([])
})

test("ordinary prose edits keep formula DOM stable and input transactions responsive", async ({ page }) => {
  await page.goto('/e2e/harness.html?doc=Tail.')
  await page.evaluate(() => {
    const source = "Prose.\n\n| Symbol |\n| --- |\n| $S_1^s$ |\n\n" + "Ordinary paragraph.\n\n".repeat(5000)
    window.__view.dispatch({ changes: { from: 0, to: window.__view.state.doc.length, insert: source }, selection: { anchor: 0 }, scrollIntoView: true })
  })
  await expect(page.locator(".omd-cell-math mjx-container")).toHaveCount(1)
  const measurements = await page.evaluate(async () => {
    const view = window.__view
    const formula = view.dom.querySelector(".omd-cell-math mjx-container")
    const durations: number[] = []
    for (let i = 0; i < 60; i++) {
      const started = performance.now()
      view.dispatch({ changes: { from: 1, insert: "a" } })
      durations.push(performance.now() - started)
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    await new Promise(resolve => setTimeout(resolve, 400))
    durations.sort((a, b) => a - b)
    return { p50: durations[30], p95: durations[57], stable: formula === view.dom.querySelector(".omd-cell-math mjx-container") }
  })
  console.info("paper math prose typing (ms):", measurements)
  expect(measurements.p95).toBeLessThan(16)
  expect(measurements.stable).toBe(true)
  expect(await page.evaluate(() => window.__harnessErrors)).toEqual([])
  await page.screenshot({ path: test.info().outputPath('papermd-math-preview.png') })
})

test("loads extended SVG glyphs locally and resolves references inside a table", async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort())
  const doc = String.raw`| Expression | Reference |
| --- | --- |
| $\mathfrak{g}+\mathbb{R}+\text{Ж}$ | \eqref{eq:local} |

$$
x\tag{A.1}\label{eq:local}
$$

Tail.`
  await page.goto(`/e2e/harness.html?doc=${encodeURIComponent(doc)}`)
  await expect(page.locator(".omd-cell-math mjx-container")).toHaveCount(1)
  await expect(page.locator(".omd-table .omd-equation-ref")).toHaveText("(A.1)")
  expect(await page.locator("[data-math-error]").count()).toBe(0)
  await page.screenshot({ path: test.info().outputPath('papermd-math-formulas.png') })
})

test("bracket equation citations render tags throughout Chinese prose and update together", async ({ page }) => {
  const doc = String.raw`其中，$R_{j,\mathrm{ref}}$为第一个通道的采样频率。在联合采样时，式 [-@eq:sensor-channel-sampling-rate]中第7至第10个样本使用该频率，式 [-@eq:combined-channel-signal-level]所用的参考信号来自第二个通道。在式 [-@eq:sensor-channel-sampling-rate]给出的频率基础上再计算平均值。

| 表格引用 |
| --- |
| [-@eq:sensor-channel-sampling-rate] |

$$
R_j=1\tag{5.5}\label{eq:sensor-channel-sampling-rate}
$$

$$
G_j=2\tag{5.6}\label{eq:combined-channel-signal-level}
$$

Tail.`
  await page.goto(`/e2e/harness.html?doc=${encodeURIComponent(doc)}`)
  const refs = page.locator(".omd-equation-ref")
  await expect(refs).toHaveText(["(5.5)", "(5.6)", "(5.5)", "(5.5)"])
  for (const ref of await refs.all()) await expect(ref).toHaveCSS("text-decoration-line", "none")
  await refs.last().hover()
  await expect(refs.last()).toHaveCSS("text-decoration-line", "none")
  await refs.first().hover()
  await expect(refs.first()).toHaveCSS("text-decoration-line", "none")
  const colors = await refs.first().evaluate(el => ({
    actual: getComputedStyle(el).color,
    link: getComputedStyle(el).getPropertyValue("--omd-link").trim(),
  }))
  expect(colors.actual).not.toBe("rgb(0, 0, 0)")
  expect(await page.evaluate(() => window.__view.state.doc.toString())).toBe(doc)
  await page.evaluate(() => {
    const view = window.__view
    const from = view.state.doc.toString().indexOf("5.5")
    view.dispatch({ changes: { from, to: from + 3, insert: "5.9" } })
  })
  await expect(refs).toHaveText(["(5.9)", "(5.6)", "(5.9)", "(5.9)"])
  await refs.first().click()
  const selected = await page.evaluate(() => {
    const view = window.__view
    return view.state.sliceDoc(view.state.selection.main.head, view.state.selection.main.head + 2)
  })
  expect(selected).toBe("$$")
  expect(await page.evaluate(() => window.__harnessErrors)).toEqual([])
})
