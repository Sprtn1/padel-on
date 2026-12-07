"""Publish both V3.1 design and V3.9.10 real-app preview, with no production access."""
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

root=Path(__file__).resolve().parents[1]
dest=root/'preview-dist'
if dest.exists(): shutil.rmtree(dest)
dest.mkdir()
# V3.1 remains the design reference at / and /v3/.
html=(root/'v3/index.html').read_text(encoding='utf-8')
assert 'No database connection.' in html
assert not re.search(r'https?://|\bfetch\s*\(|\bWebSocket\s*\(|\bXMLHttpRequest\b',html)
for name in ('overview','courts','finance','debts','clients','more'):
    assert f'class="panel" id="{name}"' in html,name
scripts=re.findall(r'<script>(.*?)</script>',html,re.S)
assert len(scripts)==1
with tempfile.TemporaryDirectory() as tmp:
    js=Path(tmp)/'prototype.js';js.write_text(scripts[0],encoding='utf-8')
    subprocess.run(['node','--check',str(js)],check=True)
policy="""<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'">"""
html=html.replace('<head>','<head>\n'+policy,1)
(dest/'index.html').write_text(html,encoding='utf-8')
(dest/'v3').mkdir()
(dest/'v3/index.html').write_text(html,encoding='utf-8')
# V3.9.10 runs the existing operational pages with the new region renderer.
app=dest/'app';app.mkdir()
for name in ('assets','styles','lib','vendor'):
    src=root/name
    if src.exists(): shutil.copytree(src,app/name)
for name in ('index.html','app.js','bootstrap.js','styles.css'):
    shutil.copy2(root/name,app/name)
for name in ('api.js','staff-realtime.js'):
    shutil.copy2(root/'preview'/name,app/'lib'/name)
(app/'config.js').write_text("export const SUPABASE_URL='https://preview.invalid';\nexport const SUPABASE_PUBLISHABLE_KEY='PREVIEW_ONLY';\n")
for asset in re.findall(r"['\"]\./([^'\"]+\.css)['\"]",(app/'bootstrap.js').read_text()):
    assert (app/asset).is_file(),f'Missing stylesheet: {asset}'
# Sandbox-only: strip external font stylesheet imports. Local/system font fallbacks
# preserve the design without allowing third-party requests. Production files are untouched.
for css in app.rglob('*.css'):
    source=css.read_text(encoding='utf-8')
    cleaned=re.sub(r"@import\s+(?:url\(\s*)?['\"]https://fonts\.googleapis\.com/[^'\"]+['\"]\s*\)?\s*;",'',source)
    if cleaned!=source: css.write_text(cleaned,encoding='utf-8')
p=app/'index.html';page=p.read_text()
page=page.replace(' https://fonts.googleapis.com','').replace(' https://fonts.gstatic.com','')
page,n=re.subn(r'connect-src [^;]+;', "connect-src 'none';",page);assert n==1
revision=subprocess.check_output(['git','rev-parse','--short','HEAD'],cwd=root,text=True).strip()
page=page.replace('<div id="app">','<div role="note" style="background:#173b30;color:#fff;padding:8px;text-align:center;font:600 12px system-ui">V3.9.10 '+revision+' | Read-only demo | Login: demo@example.invalid / preview</div>\n  <div id="app">')
page=page.replace('PADEL ON · Management','PADEL ON | V3.9.10 staging')
page,n=re.subn(r'(src="\./bootstrap\.js\?v=)[^"]+',lambda m:m.group(1)+revision,page);assert n==1
page=page.replace('; upgrade-insecure-requests','')
p.write_text(page)
config=(root/'config.js').read_text()
hosts=re.findall(r'https://[a-z0-9]+\.supabase\.co',config)
keys=re.findall(r"SUPABASE_PUBLISHABLE_KEY\s*=\s*['\"]([^'\"]+)['\"]",config)
for file in dest.rglob('*'):
    if file.is_file() and file.suffix in ('.js','.html','.json','.css'):
        data=file.read_text(errors='ignore')
        for secret in hosts+keys:
            if secret and secret in data: raise RuntimeError(f'Production configuration in {file.relative_to(dest)}')
for name in ('app.js','lib/workspace-renderer.js','lib/motion-engine.js','lib/microinteractions.js','lib/native-workspace.js','lib/operational-layout.js','lib/report-export.js','lib/cafeteria-finances.js','lib/dashboard-layout.js','lib/club-finance-insights.js','lib/mobile-dock.js','lib/api.js','lib/staff-realtime.js'):
    subprocess.run(['node','--check',str(app/name)],check=True)
suite=subprocess.run(['node','--test','--test-reporter=tap',*[str(p) for p in sorted((root/'tests').glob('*.test.js'))]],cwd=root,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
for line in suite.stdout.splitlines():
    if line.startswith(('not ok ','# tests ','# pass ','# fail ','# cancelled ','# skipped ','# todo ')) or line.strip().startswith('location:'): print(line,flush=True)
if suite.returncode: raise RuntimeError('Repository regression suite failed')
# Serve self-contained browser identity tests alongside the actual app.
for name in ('renderer-test.html','renderer-test.js'):
    source=root/'preview'/name
    if source.exists(): shutil.copy2(source,app/name)
print('V3.9.10 isolated application and V3.1 reference built. Syntax, full repository regression suite, and production-config isolation passed.')
