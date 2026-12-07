"""Build V3.1 as an isolated static preview, never the live application."""
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
source = root / "v3" / "index.html"
dest = root / "preview-dist"
html = source.read_text(encoding="utf-8")
assert 'No database connection.' in html
assert not re.search(r'https?://|\bfetch\s*\(|\bWebSocket\s*\(|\bXMLHttpRequest\b', html), "Unexpected external connection"
for name in ("overview", "courts", "finance", "debts", "clients", "more"):
    assert f'class="panel" id="{name}"' in html, name
assert "prefers-reduced-motion" in html
assert "safe-area-inset-bottom" in html
scripts = re.findall(r"<script>(.*?)</script>", html, re.S)
assert len(scripts) == 1
with tempfile.TemporaryDirectory() as tmp:
    js = Path(tmp) / "prototype.js"
    js.write_text(scripts[0], encoding="utf-8")
    subprocess.run(["node", "--check", str(js)], check=True)
# Restrict the published preview to local content; prohibit all network connections.
policy = """<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'">"""
html = html.replace("<head>", "<head>\n" + policy, 1)
if dest.exists():
    shutil.rmtree(dest)
dest.mkdir()
(dest / "index.html").write_text(html, encoding="utf-8")
(dest / "v3").mkdir()
(dest / "v3" / "index.html").write_text(html, encoding="utf-8")
print("V3.1 preview built: JavaScript syntax, required panels and network isolation checks passed.")
