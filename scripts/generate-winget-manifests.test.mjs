import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { test } from "node:test"
import {
  WINGET_MANIFEST_VERSION,
  WINGET_PACKAGE_ID,
  buildWingetManifests,
  readTauriMetadata,
  writeWingetManifests,
} from "./generate-winget-manifests.mjs"

const SCRIPT = fileURLToPath(new URL("./generate-winget-manifests.mjs", import.meta.url))
const SAMPLE_SHA = "d10d114dff36420a017241ead3f7295263f09cee4835849377f7fae95fc1739a"

test("the local build cannot generate manifests using the upstream package identity", (t) => {
  const outDir = mkdtempSync(join(tmpdir(), "omd-winget-"))
  t.after(() => rmSync(outDir, { recursive: true, force: true }))

  const result = spawnSync(
    process.execPath,
    [
      SCRIPT,
      "--version",
      "v0.1.6",
      "--sha256",
      SAMPLE_SHA,
      "--release-date",
      "2026-11-25",
      "--out",
      outDir,
    ],
    { encoding: "utf8" },
  )
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /Refusing to publish PaperMd as Zuixi\.oh-my-md/)
  assert.equal(existsSync(join(outDir, "manifests")), false)
})

test("generates all four upstream manifests with expected URL, uppercase SHA256, and Tauri metadata", (t) => {
  const outDir = mkdtempSync(join(tmpdir(), "omd-winget-"))
  t.after(() => rmSync(outDir, { recursive: true, force: true }))
  const tauriConfPath = join(outDir, "upstream.json")
  writeFileSync(tauriConfPath, JSON.stringify({
    productName: "oh-my-md",
    bundle: { publisher: "oh-my-md Contributors", shortDescription: "Markdown editor" },
  }))
  writeWingetManifests({ outDir, tauriConfPath, version: "0.1.6", sha256: SAMPLE_SHA, releaseDate: "2026-11-25" })

  const dir = join(outDir, "manifests", "z", "Zuixi", "oh-my-md", "0.1.6")
  const versionFile = join(dir, `${WINGET_PACKAGE_ID}.yaml`)
  const installerFile = join(dir, `${WINGET_PACKAGE_ID}.installer.yaml`)
  const enLocaleFile = join(dir, `${WINGET_PACKAGE_ID}.locale.en-US.yaml`)
  const zhLocaleFile = join(dir, `${WINGET_PACKAGE_ID}.locale.zh-CN.yaml`)

  for (const file of [versionFile, installerFile, enLocaleFile, zhLocaleFile]) {
    assert.ok(existsSync(file), `missing generated manifest: ${file}`)
  }

  const meta = readTauriMetadata(tauriConfPath)
  const versionYaml = readFileSync(versionFile, "utf8")
  const installerYaml = readFileSync(installerFile, "utf8")
  const enLocaleYaml = readFileSync(enLocaleFile, "utf8")
  const zhLocaleYaml = readFileSync(zhLocaleFile, "utf8")

  assert.match(versionYaml, new RegExp(`PackageIdentifier: ${WINGET_PACKAGE_ID}`))
  assert.match(versionYaml, /PackageVersion: 0\.1\.6/)
  assert.match(versionYaml, new RegExp(`ManifestVersion: ${WINGET_MANIFEST_VERSION}`))

  assert.match(installerYaml, /InstallerType: nullsoft/)
  assert.match(installerYaml, /Scope: user/)
  assert.match(installerYaml, /SilentWithProgress: \/P/)
  assert.match(installerYaml, /InstallerReturnCode: 1603/)
  assert.match(installerYaml, /ReturnResponse: custom/)
  assert.match(installerYaml, /ReturnResponseUrl: https:\/\/github\.com\/Zuixi\/oh-my-md\/blob\/main\/docs\/guides\/windows-installer\.md/)
  assert.match(installerYaml, /UpgradeBehavior: install/)
  assert.match(
    installerYaml,
    /InstallerUrl: https:\/\/github\.com\/Zuixi\/oh-my-md\/releases\/download\/v0\.1\.6\/oh-my-md_0\.1\.6_x64-setup\.exe/,
  )
  assert.match(installerYaml, new RegExp(`InstallerSha256: ${SAMPLE_SHA.toUpperCase()}`))
  assert.match(installerYaml, new RegExp(`DisplayName: ${meta.productName}`))
  assert.match(installerYaml, new RegExp(`Publisher: ${meta.publisher}`))
  assert.match(installerYaml, /ReleaseDate: 2026-11-25/)

  assert.match(enLocaleYaml, /PackageLocale: en-US/)
  assert.match(enLocaleYaml, /License: Apache-2\.0/)
  assert.match(enLocaleYaml, new RegExp(`ShortDescription: ${meta.shortDescription}`))

  assert.match(zhLocaleYaml, /PackageLocale: zh-CN/)
  assert.match(zhLocaleYaml, /ManifestType: locale/)
})

test("rejects invalid version, sha256, or release date", () => {
  const base = {
    version: "0.1.6",
    sha256: SAMPLE_SHA,
    releaseDate: "2026-11-25",
    productName: "oh-my-md",
    publisher: "oh-my-md Contributors",
    shortDescription: "Fast, source-faithful Markdown editor",
  }

  assert.throws(() => buildWingetManifests({ ...base, version: "0.1.6-rc.1" }), /--version/)
  assert.throws(() => buildWingetManifests({ ...base, sha256: "deadbeef" }), /--sha256/)
  assert.throws(() => buildWingetManifests({ ...base, releaseDate: "2026/11/25" }), /--release-date/)
})
