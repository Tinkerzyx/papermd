"""Regenerate PaperMd's shared macOS and Windows notices from the installed, locked dependencies."""

import html
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / "apps/desktop"
EXTRAS = ROOT / "scripts/licenses"
PLATFORMS = ("aarch64-apple-darwin", "x86_64-pc-windows-msvc")
LICENSE_FILE = re.compile(r"^(licen[cs]e|copying|unlicense|notices?)([._-]|$)", re.I)


def javascript_packages():
    queue = [DESKTOP, ROOT / "packages/engine"]
    seen = set()
    while queue:
        directory = queue.pop().resolve()
        if directory in seen:
            continue
        seen.add(directory)
        package = json.loads((directory / "package.json").read_text(encoding="utf-8"))
        for name in package.get("dependencies", {}):
            options = [base / "node_modules" / name for base in (directory, *directory.parents)]
            path = next((p for p in options if (p / "package.json").is_file()), None)
            if path is None:
                raise ValueError(f"Install missing dependency {name} before regenerating.")
            queue.append(path)
        if not package["name"].startswith("@omd/"):
            yield directory, package


def rust_packages(platform):
    metadata = subprocess.check_output([
        "cargo", "metadata", "--locked", "--offline", "--format-version", "1",
        "--filter-platform", platform, "--manifest-path", DESKTOP / "src-tauri/Cargo.toml",
    ])
    for package in json.loads(metadata)["packages"]:
        if package["source"]:
            yield Path(package["manifest_path"]).parent, package


def notices(directory, name, mpl):
    files = sorted(p for p in directory.iterdir() if p.is_file() and LICENSE_FILE.match(p.name))
    files.extend(sorted((directory / "LICENSES").glob("*.txt")))
    if files:
        return [p.read_text(encoding="utf-8").strip() for p in files]
    if name in {"fastdom", "strictdom", "isarray", "hash.js"}:
        readme = (directory / "README.md").read_text(encoding="utf-8")
        return [html.unescape(readme[readme.index("Copyright"):].strip())]
    # These upstream repositories publish the texts outside their crates.
    if name in {"webview2-com", "webview2-com-macros", "webview2-com-sys"}:
        return [(EXTRAS / "webview2-rs.txt").read_text(encoding="utf-8").strip()]
    if name == "alloc-stdlib":
        return [(EXTRAS / "alloc-stdlib.txt").read_text(encoding="utf-8").strip()]
    if name.startswith("objc2") or name in {"block2", "dispatch2"}:
        mit = (DESKTOP / "node_modules/react/LICENSE").read_text(encoding="utf-8")
        return [
            (EXTRAS / "objc2.md").read_text(encoding="utf-8").strip(),
            "MIT License\n\nMads Marquart and the objc2 contributors\n\n"
            + mit[mit.index("Permission is hereby granted"):].strip(),
        ]
    if name == "selectors":
        return [mpl]
    if name in {"@mathjax/mathjax-newcm-font", "tauri-plugin"}:
        return [(ROOT / "LICENSE").read_text(encoding="utf-8").split("Copyright 2026 oh-my-md contributors")[0].strip()]
    raise ValueError(f"Missing license for {name}")


def main():
    # Both About and the installed license directory ship this same offline index.
    # Cargo package IDs include the source and version, even for duplicate names.
    crates = {
        package["id"]: (directory, package)
        for platform in PLATFORMS
        for directory, package in rust_packages(platform)
    }.values()
    mpl = next((d / "LICENSE").read_text(encoding="utf-8").strip() for d, p in crates if p["name"] == "cssparser")
    texts = {}
    output = [
        "PaperMd | Third-party dependency notices | macOS (Apple silicon) and Windows (x64 MSVC)",
        "",
        "This inventory includes build-time and optional dependencies. Some may be",
        "absent from the installed application. Identical notices appear once.",
        "Package sources are available by name and version at",
        "https://www.npmjs.com/package/<name>/v/<version> and",
        "https://crates.io/crates/<name>/<version> respectively.",
        "Sources of the supplemental license files",
        "https://github.com/wravery/webview2-rs/blob/edc2caf886175ccaebe86078c9cfe1ae2a187328/LICENSE",
        "https://github.com/dropbox/rust-alloc-no-stdlib/blob/0a81fd6928ea3b33c8cd484aa4575d50ffb98012/LICENSE",
        "https://github.com/madsmtm/objc2/blob/d7d2fa23ceaa5e6096c923b081040e5d81b3b9df/LICENSE.md",
    ]
    for heading, packages in [("npm", javascript_packages()), ("Cargo", crates)]:
        output.extend(["", heading, ""])
        for directory, package in sorted(packages, key=lambda pair: (pair[1]["name"], pair[1]["version"])):
            name = package["name"]
            terms = "MIT" if name == "khroma" else package["license"]
            refs = []
            for text in notices(directory, name, mpl):
                if not text:
                    raise ValueError(f"Empty notice for {name}")
                refs.append(texts.setdefault(text, f"[{len(texts) + 1}]"))
            output.append(f"{name} {package['version']} | {terms} | {' '.join(refs)}")
    for text, ref in texts.items():
        output.extend(["", ref, text])
    lines = "\n".join(output).split("\n")
    (DESKTOP / "DEPENDENCY_LICENSES.txt").write_text("\n".join(line.rstrip() for line in lines) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
