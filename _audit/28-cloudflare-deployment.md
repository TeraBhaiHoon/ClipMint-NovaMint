# Cloudflare deployment — 2026-12-05

## Root causes of the failed Cloudflare deploy

1. **Service-binding name mismatch.** The auto-generated `wrangler.jsonc` (from `wrangler deploy`'s OpenNext migration) declared `WORKER_SELF_REFERENCE` pointing at a Worker named `dashboard`, while Cloudflare's actual Worker is `clipmint`. Cloudflare rejected the upload with code `10143`: "Service binding 'WORKER_SELF_REFERENCE' references Worker 'dashboard' which was not found."
2. **Unsupported Next.js version.** `dashboard` pinned `next@16.1.6`; `@opennextjs/cloudflare@1.20.20` supports `>=15.5.29 <16 || >=16.4.5`. Auto-migration installed the adapter anyway with a broken peer resolution. The resulting bundle threw at runtime: `TypeError: components.ComponentMod.handler is not a function`, so the domain returned HTTP 500 (and before the app build, plain "Hello world").
3. **Missing runtime secrets.** The Worker lacked the public Supabase/Cashfree/URL values needed to render and authenticate.

## Fixes shipped (commit 7475bf9)

- Pinned `next@16.5.0` (supported) and `eslint-config-next@16.5.0`.
- Added `@opennextjs/cloudflare@1.20.20` and `wrangler@4.171.0` as dev dependencies.
- Committed an explicit `dashboard/wrangler.jsonc` with `name: clipmint`, `main: .open-next/worker.js`, `nodejs_compat`, assets binding, and self-reference `service: clipmint`.
- Committed `dashboard/open-next.config.ts` with `defineCloudflareConfig({})`.
- Added `cf:build`, `cf:preview`, `cf:deploy` scripts; ignored `.open-next/`, `.wrangler/`, `.dev.vars`.
- Added the five missing `NEXT_PUBLIC_*` runtime secrets to Worker `clipmint` (values not recorded here).
- Fixed three new `react-hooks/set-state-in-effect` lint errors introduced by the stricter 16.5 rule, with scoped disables and rationale on the intentional account-reset effects.

## Verification

- Local: `tsc --noEmit` clean; 48 loading + 14 dashboard + 8 homepage + 37 quota tests pass; ESLint 0 errors (13 pre-existing warnings); `opennextjs-cloudflare build` produced `.open-next/worker.js`.
- Cloudflare: deploy uploaded `clipmint` (version `89c52b83-…` after first, then final rebuild) and bound `WORKER_SELF_REFERENCE (clipmint)` + `ASSETS`.
- Live `https://clipmint.novamintnetworks.in`: `/` 200 with real `<title>ClipMint — Turn long videos into vertical clips with animated captions</title>`; `/login` 200; `/pricing` 200; `/features` 200; `/dashboard` 307 to login; `POST /api/jobs` 401 unauthenticated; Hindi caption preview 200 `image/webp`.
- GitHub: Quality checks and Sync Website for `7475bf9` both succeeded; website mirror contains `wrangler.jsonc`, `open-next.config.ts`, and `next@16.5.0`.

## Follow-up: Cloudflare's own build still failed (fixed in b88c2ad)

The next Workers Build log showed the deploy step aborting with
`ERROR Could not find compiled Open Next config, did you run the build command?`.
Cause: Cloudflare executes the project's **`npm run build`** (which was plain
`next build`), then `npx wrangler deploy`, which delegates to
`opennextjs-cloudflare deploy` and expects `.open-next/` output. That output was
never produced, so the deploy failed even though Next compiled fine.

Fix attempts and outcome:
- Pointing `build` at `opennextjs-cloudflare build` alone caused recursion,
  because OpenNext's default build step shells out to `npm run build`.
- `buildCommand` added via `defineCloudflareConfig({...})` was silently dropped
  — the adapter's `defineCloudflareConfig` only forwards a fixed key set.
- Working fix: spread that result and add `buildCommand: "next build"` at the
  top level of `open-next.config.ts`, and set
  `"build": "opennextjs-cloudflare build"` with `"build:next": "next build"`.
  Cloudflare's `npm run build` now produces `.open-next/worker.js` directly.

Verified locally after a clean `.next`/`.open-next` removal: `npm run build`
completes with `Worker saved in .open-next/worker.js`; `npx wrangler deploy`
uploads `clipmint` (version `c4fc387c-8137-4608-95df-c44ae46b1b5b`) and reports
`Deployed clipmint triggers`. `tsc --noEmit` clean; 48 loading + 14 dashboard
tests pass; ESLint 0 errors. GitHub Quality checks and Sync Website for
`b88c2ad` both succeeded; the mirror carries the new `build` script. Live:
`/`, `/login`, `/pricing`, `/features`, Hindi preview all 200; `/dashboard` 307;
`workers.dev` 200.

## Notes and limits

- Both `workers.dev` and the custom domain serve the same app.
- HTTPS/WAF/CDN remain Cloudflare-managed; the custom domain was already proxied.
- No database migration, processing run, payment, or email was performed.
- A full authenticated UI pass on the Cloudflare origin was not re-run in this round; the previously verified app behavior is unchanged apart from the framework upgrade. Deploy with `npm run cf:deploy` (or `npm run build` then `npx wrangler deploy`) in `dashboard/`; never re-run the auto-migration, which re-binds the Worker name to `dashboard`.
