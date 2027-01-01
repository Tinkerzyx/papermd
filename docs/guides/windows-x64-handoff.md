# PaperMd Windows x64 handoff

[Tracking issue #1](https://github.com/Tinkerzyx/papermd/issues/1) · [Feature guide](./papermd.md) · [Sample](./sample/chapter.md) · [Manual QA](../manual-qa.md)

PaperMd 0.1.11 shares a source tree across macOS and Windows x64. The
original snapshot is tagged `papermd-baseline-0.1.10` and derives from
Zuixi/oh-my-md at `ef82285`. The baseline commands below reproduce the
original handoff. For a new verification, substitute the exact candidate
commit for the baseline tag and record it in the tracking issue.

## Start on a Windows x64 machine

Read the root [AGENTS.md](../../AGENTS.md) and applicable domain guides.
Use a short working path, Git, Python 3, Node.js 22.13+ on the 22.x line, pnpm
from [package.json](../../package.json), the Rust MSVC toolchain with rustfmt
and Clippy, Visual Studio C++ Build Tools with Desktop development with C++ and
a Windows SDK, and the Edge WebView2 runtime. See the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).
Native Word is needed for final visual and editing checks. Keep installers,
diagnostics and copies of test documents outside the tracked tree.

### Check the Windows shell and bundler

The desktop version-sync test starts Git Bash by name. A default Git for
Windows installation can expose only `git.exe`. In that case, add its
`bin` directory to this PowerShell session. Hooks also use `python3` inside
Bash. Verify it runs the installed Python interpreter. If only `python`
works, a session-local shim is sufficient.

```powershell
$gitRoot = Split-Path (Split-Path (Get-Command git.exe).Source)
$env:Path = "$(Join-Path $gitRoot 'bin');$env:Path"
bash --version
bash -c 'python3 --version'
if ($LASTEXITCODE -ne 0) {
  python --version
  $shim = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid()))
  [IO.File]::WriteAllText((Join-Path $shim.FullName 'python3'), "#!/bin/sh`nexec python `"`$@`"`n")
  $env:Path = "$($shim.FullName);$env:Path"
  bash -c 'python3 --version'
}
```

A first NSIS build or a CLI upgrade may need to fetch tools after Rust
linking succeeds. For the locked Tauri CLI 2.12.6, the official releases are
[NSIS 3.13](https://github.com/tauri-apps/binary-releases/releases/tag/nsis-3.13)
and [nsis-tauri-utils 0.5.3](https://github.com/tauri-apps/nsis-tauri-utils/releases/tag/nsis_tauri_utils-v0.5.3).
If the release URL times out, obtain the same assets through the GitHub
Releases API and verify their digests against the release metadata and
the pinned bundler. In a fresh cache the extracted `nsis-3.13` directory
becomes `%LOCALAPPDATA%\tauri\NSIS`, with `NSIS.exe` at its root and
`nsis_tauri_utils.dll` in `Plugins\x86-unicode\additional`. Keep other
tool versions intact. Rerun the complete build so Tauri validates the cache.
Record any original download failure independently of the retry.

### Verify the snapshot

In PowerShell on a fresh machine, check out the fixed snapshot. If a checkout
already exists, inspect its status and remotes first. Keep local edits and use
a separate clean working directory if necessary.

```powershell
git clone https://github.com/Tinkerzyx/papermd.git
Set-Location papermd
git fetch origin --tags
git switch --detach papermd-baseline-0.1.10
git rev-parse HEAD
node --version
pnpm --version
rustc -vV
pnpm install --frozen-lockfile
pnpm verify
pnpm --filter @omd/desktop tauri build --bundles nsis
```

Check that `rustc -vV` reports `x86_64-pc-windows-msvc`. On other hosts,
use a native x64 machine for acceptance. Check each command's exit status before
continuing. A failed test and a failed package build are separate observations.
The workspace package name remains `@omd/desktop`. The normal package output
directory is `apps/desktop/src-tauri/target/release/bundle/nsis`.

```powershell
Get-ChildItem -Path apps/desktop/src-tauri/target/release/bundle/nsis -Filter '*-setup.exe' |
  Select-Object FullName, Length, LastWriteTime
Get-ChildItem -Path apps/desktop/src-tauri/target/release/bundle/nsis -Filter '*-setup.exe' |
  Get-FileHash -Algorithm SHA256
```

Use the newly built x64 installer for the current user. Record the exact
artifact and commit. Open the installed app from Start, close normally and
relaunch it. Confirm process, window, About, icon and file associations.
Keep the upstream app and its data. Do not publish installers, run inherited
release workflows, use upstream signing keys, or enable the upstream updater.

## Work through failures

1. Record baseline results in issue #1, including the first failing stage.
   For each reproducible defect create a linked issue with OS build and CPU,
   toolchain, WebView2 and Word versions as applicable, SHA, exact steps,
   expected and observed results, a synthetic reproduction and redacted logs.
   Search for existing reports before creating duplicates.
2. Start fixes from the current main tip. If main moved, reproduce there too.
   Replace the example issue number with the real one.

   ```powershell
   git fetch origin
   git switch -c fix/2-windows-startup origin/main
   ```

3. Add a regression check, observe the failure, implement the smallest shared
   fix and retest. Use `src/platform.ts` and native Rust platform modules for
   actual OS differences. Keep Markdown semantics in `packages/engine`.
   Never silently drop equations, labels or user text to get an export through.
4. Repeat the installer build, install and test the release binary again.
   Run the applicable browser checks using the supervised runner.

   ```powershell
   pnpm --filter @omd/desktop exec playwright install chromium
   pnpm --filter @omd/desktop test:e2e app-flows.spec.ts paper-math.spec.ts word-export.spec.ts interface-zoom.spec.ts
   ```

5. Commit focused changes. Push the branch to `Tinkerzyx/papermd` and open a
   PR against `main`. Reference #1 and link specific defects. Record verified
   results, pending checks and the new installer hash. Leave #1 open throughout
   partial fixes. Ask the macOS maintainer to test the same candidate SHA.
   Merge through a reviewed PR when the relevant checks on both platforms pass.
   After merging, retest the integrated revision and update #1. Keep subsequent
   features on the same issue, branch, two-platform validation and PR workflow.

## What to test first

- **Installed app and editing.** Copy the entire [sample folder](./sample)
  into a writable path containing Chinese characters and spaces. Open its
  folder, type with a Chinese IME, save, restart, verify the caret and document,
  switch Source and Live, test undo and reload. Test recovery on disposable
  data. Compare untouched source before and after preview and export.
- **Academic features.** Follow the [expected results](./papermd.md).
  Exercise compact navigation, accepting one and multiple additions, math
  inside a table, reference previews, figure labels without blank separators,
  column alignment, fourth-level outline navigation, same-path image reload,
  a long document and zoom. Check Ctrl shortcuts, display scaling and menu focus.
- **Typography.** The baseline [native metric resolver](../../apps/desktop/src-tauri/src/word_font_metrics.rs)
  returns unavailable outside macOS. [DirectWrite family enumeration](../../apps/desktop/src-tauri/src/fonts.rs)
  already exists. Read the requested font's OpenType tables on Windows and
  reuse common calculations where measurements support them. Resolve missing
  faces explicitly. Compare FangSong, SimSun, SimHei and Times New Roman if
  installed. Measure baseline distances in WebView2 and Windows Word, using
  12 pt body, 14 and 15 pt headings, 1, 1.5 and 2 lines, with grid off and
  15.6 pt grid on. Keep grid space separate from font metrics. The
  [Mac measurements](../superpowers/specs/2026-12-26-native-word-chapter-grid-comparison.md)
  provide a comparison method. Record Windows measurements independently.
- **Exports.** Verify PNG, both HTML modes, PDF pagination and DOCX with
  editable math in Windows Word. Update fields with Ctrl+A and F9, then check
  references after renumbering. Inspect the table borders, caption grouping,
  chapter restarts, revision colors and page layout. Track untested Word
  behavior explicitly if Word is unavailable.
- **Packaging.** At the original baseline, installer assets used upstream
  branding and the dependency list covered Apple silicon. The Windows
  integration candidate adds PaperMd artwork, Windows notices and NSIS
  Open With registration. Check the installed icon, all four license files,
  default application and side-by-side launch before each release. Verify
  MSI separately. Retain the original copyright and [NOTICE](../../NOTICE).
  The old release automation assumes upstream artifacts and signing credentials.

## Evidence to put on the issue and PR

| Candidate SHA | OS, CPU and runtime | Build, test and installer hash | Installed checks | Word and layout | Open issues |
| --- | --- | --- | --- | --- | --- |
| pending | Windows x64 | pending | pending | pending | #1 |
| pending | macOS | pending | pending | pending | #1 |

Use pass, fail, blocked or untested per check. Do not upload private documents,
raw recovery data, secrets or personal paths to the public tracker.
