"""Create a static read-only preview without any production configuration."""
from pathlib import Path
import shutil
import re
import subprocess
root=Path(__file__).resolve().parents[1]
dest=root/'preview-dist'
if dest.exists(): shutil.rmtree(dest)
dest.mkdir()
for name in ('assets','styles','lib','vendor'):
    src=root/name
    if src.exists(): shutil.copytree(src,dest/name)
for name in ('index.html','app.js','bootstrap.js','styles.css'):
    shutil.copy2(root/name,dest/name)
for name in ('api.js','staff-realtime.js'):
    shutil.copy2(root/'preview'/name,dest/'lib'/name)
(dest/'config.js').write_text("export const SUPABASE_URL='https://preview.invalid';\nexport const SUPABASE_PUBLISHABLE_KEY='PREVIEW_ONLY';\n")
# Fail closed if any stylesheet declared by the bootstrap is missing.
for asset in re.findall(r"['\"]\./([^'\"]+\.css)['\"]", (dest/'bootstrap.js').read_text()):
    if not (dest/asset).is_file(): raise RuntimeError(f'Missing stylesheet: {asset}')
p=dest/'index.html'
html=p.read_text()
html,n=re.subn(r"connect-src [^;]+;", "connect-src 'none';",html)
assert n==1, 'Missing CSP connect restriction'
html=html.replace('<div id="app">','<div role="note" style="background:#173b30;color:#fff;padding:10px 14px;text-align:center;font:600 13px system-ui">STAGING PREVIEW | Synthetic data, read-only | Login: demo@example.invalid / preview</div>\n  <div id="app">')
revision=subprocess.check_output(['git','rev-parse','--short','HEAD'],cwd=root,text=True).strip()
html=html.replace('PADEL ON · Management','PADEL ON | Staging preview')
html=html.replace('STAGING PREVIEW | Synthetic data','STAGING PREVIEW '+revision+' | Synthetic data')
html,n=re.subn(r'(src="\./bootstrap\.js\?v=)[^"]+',lambda m:m.group(1)+revision,html)
assert n==1, 'Missing versioned bootstrap'
# A local HTTP server is required for ES modules; no HTTPS redirect in the offline package.
html=html.replace('; upgrade-insecure-requests','')
p.write_text(html)
# Ensure no production database hostname or key appears in the exported runtime files.
config=(root/'config.js').read_text()
hosts=re.findall(r"https://[a-z0-9]+\.supabase\.co",config)
keys=re.findall(r"SUPABASE_PUBLISHABLE_KEY\s*=\s*['\"]([^'\"]+)['\"]",config)
for path in dest.rglob('*'):
    if path.is_file() and path.suffix in ('.js','.html','.json','.css'):
        s=path.read_text(errors='ignore')
        for secret in hosts+keys:
            if secret and secret in s: raise RuntimeError(f'Production configuration found in {path.relative_to(dest)}')
(dest/'README.txt').write_text('PADEL ON isolated preview\nRun: python3 -m http.server 8080\nOpen: http://localhost:8080\nLogin: demo@example.invalid / preview\nSynthetic data only. All server writes, external actions and network connections are disabled.\n')
print('Built isolated staging preview:',dest)
