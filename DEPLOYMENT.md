# Deployment

Production topology: **frontend on Vercel**, **backend on Railway** (with Railway
Postgres). The backend only ever receives sanitized metadata — see Part 12/13 of
`AGENTS.md`. Deploy the backend first so its public URL is known when the
frontend is built (Vite inlines `VITE_*` values at build time).

## Files that configure the deploys

| File | Purpose |
|---|---|
| `vercel.json` | Vercel build command, `frontend/dist` output, SPA fallback, security/CSP headers. `connect-src` allows `https://*.railway.app` so the deployed frontend can reach the backend. |
| `railway.json` | Railway Nixpacks build, `npm run start:railway` (migrations then server), health check at `/api/v1/health`. |
| `.npmrc` | `legacy-peer-deps=true` so installs succeed without extra CLI flags (matches CI). |
| `.nvmrc` / `engines` | Node 22 on both platforms. |

Never commit `.env.local` or real credentials. The web config and the pinned App
Check debug token are public-by-design identifiers, not secrets; Firebase Admin
credentials are secrets and must only live in the hosting provider's env settings.

## 1. Backend on Railway

1. Create a Railway project and add a **PostgreSQL** database service. Railway
   injects `DATABASE_URL` into the backend service automatically.
2. Add a service **from this GitHub repo** (`habte-selassie27/shielddesk`) and
   set its **Root Directory** to the repository root. Railway reads
   `railway.json`, installs with npm, and runs `npm run start:railway`.
3. Generate a public domain for the service (Settings → Networking → Generate
   Domain). Copy it, e.g. `https://shielddesk-backend-production.up.railway.app`.
4. Set the backend environment variables in Railway:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Provided by the Railway Postgres plugin (do not hard-code). |
   | `PORT` | Provided by Railway automatically. |
   | `CORS_ORIGIN` | The **Vercel** origin, e.g. `https://shielddesk.vercel.app` (set after step 2 below). |
   | `NODE_ENV` | `production` |
   | `BACKEND_REQUIRE_AUTH` | `true` |
   | `BACKEND_REQUIRE_APP_CHECK` | `true` |
   | `FIREBASE_PROJECT_ID` | Firebase project id. |
   | `FIREBASE_CLIENT_EMAIL` | Firebase Admin service-account email. |
   | `FIREBASE_PRIVATE_KEY` | Service-account private key (single line, literal `\n` is supported). |
   | `RATE_LIMIT_PER_MINUTE` | `60` |

   Enforcement is fail-closed: if either `BACKEND_REQUIRE_*` is `true` (the
   default) and the Admin credentials are missing, the process exits at boot
   (`assertAuthConfigured`). Only set both to `false` for a throwaway smoke test —
   never for the submitted demo.

5. Migrations are idempotent (`CREATE TABLE IF NOT EXISTS` / `ADD COLUMN IF NOT
   EXISTS`) and run automatically on every deploy via `npm run start:railway`.
6. Verify: `GET <backend-url>/api/v1/health` → `{ "ok": true, "version": "0.2.0" }`.

## 2. Frontend on Vercel

1. Import the same GitHub repo. Vercel reads `vercel.json`: root directory is the
   repo root, install is `npm ci --legacy-peer-deps`, build is `npm run build`,
   and output is `frontend/dist`.
2. Set the frontend environment variables in the Vercel project (**production**
   and any preview environments you use). Use the values from your local
   `.env.local` (never commit them):

   | Variable | Notes |
   |---|---|
   | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID` | Firebase web app config (public by design). |
   | `VITE_APPCHECK_SITE_KEY` | reCAPTCHA provider key registered for the deployed domain. |
   | `VITE_APPCHECK_PROVIDER` | `enterprise` or `v3` — must match the console registration. |
   | `VITE_APPCHECK_DEBUG_TOKEN` | Optional pinned debug token; register it under App Check → Apps → Manage debug tokens. Leave empty in production if using the site key. |
   | `VITE_CLOUD_MODEL` | Leave empty to use the SDK default; keep model ids out of feature code (INV-25). |
   | `VITE_LOCAL_MODEL_LABEL`, `VITE_DEMO_MODE_DEFAULT`, `VITE_ENABLE_PLAYGROUND`, `VITE_ENABLE_LOCAL_AI_SCAN`, `VITE_APPROVAL_TTL_SECONDS`, `VITE_MAX_PAYLOAD_CHARS`, `VITE_MAX_LOCAL_CHARS` | Product config / limits. |
   | `VITE_ENABLE_BACKEND` | `true` only if the Railway service is live. |
   | `VITE_BACKEND_URL` | The Railway public URL from step 1.3. |

3. Add the deployed Vercel domain to **Firebase → Authentication → Authorized
   domains** and to the App Check app registration. Set Railway's `CORS_ORIGIN`
   to that exact origin.
4. Deploy. Because Vite inlines `VITE_*` at build time, **any change to these
   values requires a redeploy** of the frontend.

### CLI equivalent (authenticated `vercel` CLI)

```bash
# One-time: link the repo to a Vercel project, then add each VITE_* variable
# from your local .env.local (values are never printed or committed).
vercel link --yes --project shielddesk
while IFS='=' read -r k v; do
  case "$k" in
    VITE_*) [ -n "$v" ] && vercel env add "$k" production --force --value "$v" < /dev/null ;;
  esac
done < .env.local
vercel env add VITE_ENABLE_BACKEND production --force --value false
vercel --prod --yes
```

If `VITE_ENABLE_BACKEND=false` is deployed first (e.g. before Railway is ready),
re-run `vercel --prod` after setting it to `true` plus the final
`VITE_BACKEND_URL`.

## 3. Verification

Run these after both deploys:

```bash
npm run smoke            # landing + backend health (set BASE_URL / backend URL first)
npm run check:secrets    # no secrets in tracked files
npm run check:logs       # no raw-text logging
```

Manual acceptance checks (frontend on Vercel, backend on Railway):

- [ ] Vercel URL `https://shielddesk-oveqy24fc-habteselassies-projects.vercel.app` renders the landing page with no console errors.
- [ ] Backend on Railway at `https://<railway-domain>/api/v1/health` returns `{ "ok": true, "version": "0.2.0" }`.
- [ ] Sample → scan → approve → cloud analysis → Inspector shows **observed** source.
- [ ] Edit after approval → run blocked, counter increments.
- [ ] Browser Network tab confirms local-only runs make **zero** AI requests (fail-closed).
- [ ] App Check enforcement on (a call without a token is rejected with 401).
- [ ] CORS preflight from the Vercel origin succeeds against Railway.
- [ ] `npm run lint && npm run typecheck && npm test && npm run build` pass locally.
- [ ] `npm run check:secrets` and `npm run check:logs` pass.
- ✅ All invariants verified against AGENTS.md Part 3.
