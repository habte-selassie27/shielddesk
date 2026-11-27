# Deployment

## Frontend

1. Copy `.env.example` to `.env.local` and fill Firebase web config.
2. `npm install`
3. `npm run typecheck && npm run lint && npm test && npm run build`
4. Deploy `frontend/dist` to Firebase Hosting or another static host.
5. Add the deployed domain to Firebase authorized domains and App Check allowed domains.

## Backend (optional)

1. Provision PostgreSQL.
2. Set `DATABASE_URL`, `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `CORS_ORIGIN`.
3. `npm run migrate`
4. Run `npm run backend` or deploy the Node service.
5. Set `VITE_ENABLE_BACKEND=true` and `VITE_BACKEND_URL` in the frontend build.

## Verification

- `npm run smoke`
- `/api/v1/health` returns ok
- `npm run test:live` records real Firebase AI Logic observed sources in `docs/contract-test-log.md`
- `npm run check:secrets` and `npm run check:logs`
