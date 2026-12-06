# Padel On staging preview

This branch is separate from production. The preview is deliberately read-only, with synthetic data and a replacement API. It cannot contact the real backend, send WhatsApp messages, or alter live records.

Build: `python3 preview/build.py`
Serve: `python3 -m http.server 8080 --directory preview-dist`
Open: http://localhost:8080

Demo login: `demo@example.invalid` / `preview`

To host on Vercel or Cloudflare Pages, select this branch in a separate project, use the build command above and output directory `preview-dist`. Do not publish the unbuilt repository. The production domain and main branch must remain unchanged.
