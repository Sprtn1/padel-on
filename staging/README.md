# Staging copy with fake data

A copy of the site the owner can try freely. The real app runs unchanged against an invented club that lives inside the visitor's own browser.

- **Nothing live is reachable.** The published copy has no address or key for the live Supabase project, and the browser is told to connect only to the staging site. MatchPoint is never contacted. WhatsApp buttons open a page that shows the message and sends nothing.
- **No Supabase usage or cost.** The database is [PGlite](https://pglite.dev) (Postgres in the browser), built from this repository's `supabase/schema.sql` and migrations, so page permissions and money rules are the real ones.
- **Each visitor has their own copy**, kept on their device. "Start over" brings back fresh fake data. Dates always move to the visitor's today.

## Publishing

Vercel is only for this one link. It is **not** used to test updates: `vercel.json` turns off deployments on every push and pull request. Publish again only when Jad asks for a refreshed staging copy, with one manual deployment of the chosen branch.

To try it locally: `cd staging && npm ci && node build.mjs`, then serve `staging/dist` with any static file server.

## Files

- `build.mjs`: builds `staging/dist`; stops if a published file still names a live service.
- `rewrite-app.mjs`: the few changes made to copies of app files (address, WhatsApp links, startup).
- `build-database.mjs`, `db/`: create the empty database. `db/racket-rentals.sql` and `db/log-duplicates.sql` hold rules that exist on the live database but in no migration file.
- `seed.mjs`: the invented club activity, recorded through the app's own database functions.
- `client/`: what runs in the browser: the database, sign-in buttons and the notice line.
