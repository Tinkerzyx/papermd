import { fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { initLocale } from "../src/i18n"
import { SettingsModal } from "../src/SettingsModal"
import { DEFAULT_SETTINGS } from "../src/settings"

afterEach(() => initLocale("en"))

it("keeps the installed product, application data and updater separate from upstream", () => {
  const config = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"))
  expect(config.productName).toBe("PaperMd")
  expect(config.mainBinaryName).toBe("PaperMd")
  expect(config.app.windows[0].title).toBe("PaperMd")
  expect(config.identifier).toBe("local.papermd.desktop")
  expect(readFileSync("src-tauri/src/workspace.rs", "utf8")).toContain(`APP_DATA_DIR_NAME: &str = "${config.identifier}"`)
  expect(config.plugins?.updater).toBeUndefined()
  expect(config.bundle.createUpdaterArtifacts).toBe(false)
  expect(config.bundle.macOS.signingIdentity).toBe("-")
  expect(config.bundle.fileAssociations[0].rank).toBe("Alternate")
  expect(Object.values(config.bundle.resources)).toEqual(expect.arrayContaining([
    "licenses/LICENSE", "licenses/NOTICE", "licenses/THIRD_PARTY_NOTICES.md",
    "licenses/DEPENDENCY_LICENSES.txt",
  ]))
})

it("ships the same PaperMd artwork in the macOS bundle, desktop icon set and About view", () => {
  const icon = readFileSync("src-tauri/icons/icon.icns")
  expect(icon.toString("ascii", 0, 4)).toBe("icns")
  expect(icon.readUInt32BE(4)).toBe(icon.length)
  const master = readFileSync("app-icon.png")
  expect(icon.includes(master)).toBe(true)
  expect(icon.includes(readFileSync("src/assets/app-icon.png"))).toBe(true)
  for (const name of ["32x32", "64x64", "128x128", "128x128@2x", "icon"]) {
    expect(icon.includes(readFileSync(`src-tauri/icons/${name}.png`)), name).toBe(true)
  }
})

it("shows a Chinese About tab with offline license texts and no settings mutations", async () => {
  initLocale("zh")
  const onSave = vi.fn()
  render(<SettingsModal isOpen settings={DEFAULT_SETTINGS} onClose={vi.fn()} onSave={onSave}
    getAppVersion={async () => "0.1.10"} />)
  expect(screen.queryByLabelText("启动时自动检查更新")).toBeNull()
  fireEvent.click(screen.getByRole("tab", { name: "关于" }))
  const pane = within(screen.getByRole("tabpanel"))
  expect(pane.getByText("PaperMd")).toBeTruthy()
  expect(pane.queryByText(/沿用原应用图标/)).toBeNull()
  expect(await pane.findByText("版本 0.1.10")).toBeTruthy()
  expect(screen.queryByRole("button", { name: "恢复默认值" })).toBeNull()
  expect(pane.getByText("独立维护的本地衍生版，由 Codex 辅助开发")).toBeTruthy()
  expect(pane.getByText("Copyright 2026 oh-my-md contributors")).toBeTruthy()
  expect(pane.getByText("github.com/Zuixi/oh-my-md")).toBeTruthy()
  fireEvent.click(pane.getByText("Apache 2.0 许可协议"))
  expect(await pane.findByText(/END OF TERMS AND CONDITIONS/)).toBeTruthy()
  fireEvent.click(pane.getByText("第三方声明"))
  expect(await pane.findByText(/Paweł Kuna/)).toBeTruthy()
  expect(onSave).not.toHaveBeenCalled()
})
