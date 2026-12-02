# Deploy to Cloudflare Workers

`cloudlab.one` and `www.cloudlab.one` are served by the Cloudflare Worker `cloudlab-web`.

Relevant files:
- `wrangler.jsonc` — Worker config: static assets, custom domains, D1, R2, email binding
- `worker/index.ts` — Worker code for `/api/*` and `/media/*`
- `migrations/` — D1 schema and seed data
- `scripts/upload-media-r2.sh` — uploads `public/apps/**` to R2
- `.github/workflows/deploy-cloudflare.yml` — CI deploy on push to `main`

## How it works

- `npm run build` creates a static export (`output: "export"`) in `out/`.
- `out/` is served as Workers Static Assets. Static pages never run Worker code.
- Only `/api/*` and `/media/*` run the Worker (`run_worker_first`):

| Route | Backend |
|---|---|
| `GET /api/apps` | D1 `cloudlab-web-db`, table `apps` |
| `POST /api/contact` | inserts into D1 `contact_messages`, then emails `admin@cloudlab.one` |
| `GET /api/health` | checks D1 and R2 |
| `GET /media/<key>` | R2 bucket `cloudlab-web-assets` |

Cloudflare resources (account `bd8a0121558efc646ea5822b43391f31`):
- D1: `cloudlab-web-db`
- R2: `cloudlab-web-assets`
- Email Sending: sender domain `notify.cloudlab.one`. On Workers Free, the recipient
  (`admin@cloudlab.one`) must be a verified destination address in Email Routing.
- DNS: zone `cloudlab.one` on Cloudflare. Mail is Zoho (MX/SPF at the apex) — do not touch those records.

## Normal deploy

Open a PR and merge into `main`. GitHub Actions then runs:

1. `npm ci`
2. `npm run build`
3. `wrangler d1 migrations apply cloudlab-web-db --remote`
4. `wrangler deploy`

It needs the repository secret `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers"
plus D1 Edit and Email Sending Edit, scoped to the account and the `cloudlab.one` zone).
The workflow can also be started manually (`workflow_dispatch`).

## Manual deploy from a local machine

```bash
npx wrangler login      # once
npm run cf:deploy       # build + wrangler deploy
```

Other scripts:

| Script | Purpose |
|---|---|
| `npm run cf:dev` | build, then run the Worker locally with `wrangler dev` |
| `npm run cf:types` | regenerate `worker/worker-configuration.d.ts` after changing `wrangler.jsonc` |
| `npm run cf:typecheck` | type-check the Worker |
| `npm run cf:migrate` | apply D1 migrations to the remote database |
| `npm run cf:upload-media` | upload `public/apps/**` to R2 |

## Changing data

- Page content lives in `lib/*.ts`. `/api/apps` reads D1, which is seeded by
  `migrations/0001_init.sql`. If app data changes, add a new migration
  (`migrations/000N_<name>.sql`) so the API stays in sync; CI applies it on merge.
- Never edit an applied migration.
- New or changed images in `public/apps/` must also be uploaded to R2: `npm run cf:upload-media`.

## Contact messages

Read submissions:

```bash
npx wrangler d1 execute cloudlab-web-db --remote \
  --command "SELECT id, name, email, topic, created_at FROM contact_messages ORDER BY id DESC LIMIT 20"
```

## Local verification

```bash
npm ci
npm run lint
npm run build
npm run cf:typecheck
```

After deploy, check `https://cloudlab.one/api/health` returns `{"status":"ok", ...}`.

## Rollback

```bash
npx wrangler deployments list
npx wrangler rollback <version-id>
```

Rollback only reverts Worker code and static assets, not D1 data or migrations.
