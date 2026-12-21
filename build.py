#!/usr/bin/env python3
"""
Compile modular Notes Pro sources (HTML + CSS + ES modules) into a single
self-contained, file://-compatible HTML file and verify JS syntax with Node.
"""

from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DIST = ROOT / "dist"

STYLE_ORDER = [
    "tokens.css",
    "layout.css",
    "editor.css",
    "preview.css",
    "overlays.css",
]

JS_ORDER = [
    "state.js",
    "utils.js",
    "db.js",
    "highlighter.js",
    "markdown.js",
    "templates.js",
    "editor.js",
    "graph.js",
    "export.js",
    "ui.js",
    "main.js",
]

IMPORT_RE = re.compile(
    r"^\s*import\s+(?:[\s\S]*?from\s+)?['\"][^'\"]+['\"]\s*;?\s*$",
    re.MULTILINE,
)


def strip_module_syntax(code: str) -> str:
    code = IMPORT_RE.sub("", code)
    code = re.sub(r"^\s*export\s+default\s+", "", code, flags=re.MULTILINE)
    code = re.sub(
        r"^\s*export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)",
        "",
        code,
        flags=re.MULTILINE,
    )
    return code.strip()


def build() -> Path:
    DIST.mkdir(parents=True, exist_ok=True)
    html = (SRC / "index.html").read_text(encoding="utf-8")

    css_parts = []
    for name in STYLE_ORDER:
        p = SRC / "styles" / name
        css_parts.append(f"/* === {name} === */\n" + p.read_text(encoding="utf-8").strip())
    css_bundle = "\n\n".join(css_parts)

    js_parts = []
    for name in JS_ORDER:
        p = SRC / "js" / name
        raw = p.read_text(encoding="utf-8")
        js_parts.append(f"// === {name} ===\n" + strip_module_syntax(raw))
    js_bundle = "(function () {\n'use strict';\n\n" + "\n\n".join(js_parts) + "\n\n})();\n"

    # Syntax-check the bundled JS with Node
    tmp_js = DIST / "_bundle_check.js"
    tmp_js.write_text(js_bundle, encoding="utf-8")
    try:
        res = subprocess.run(["node", "--check", str(tmp_js)], capture_output=True, text=True)
        if res.returncode != 0:
            print("JS syntax check FAILED:", file=sys.stderr)
            print(res.stderr, file=sys.stderr)
            sys.exit(1)
    finally:
        if tmp_js.exists():
            tmp_js.unlink()

    # Guard against literal </script> inside JS bundle
    safe_js = js_bundle.replace("</script>", "<\\/script>")

    html = html.replace("<!-- INLINE_STYLES -->", f"<style>\n{css_bundle}\n</style>")
    html = html.replace("<!-- INLINE_SCRIPTS -->", f"<script>\n{safe_js}\n</script>")

    out_path = DIST / "notemin.html"
    out_path.write_text(html, encoding="utf-8")

    size_kb = out_path.stat().st_size / 1024
    print(f"Built {out_path} ({size_kb:.1f} KB, {html.count(chr(10)) + 1} lines) — JS syntax OK")
    return out_path


if __name__ == "__main__":
    build()
