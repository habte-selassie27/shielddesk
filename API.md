# Backend API

Base path: `/api/v1` (also mounted at `/api`). All routes except `/health` require App Check and Firebase Auth when enforcement is enabled.

## Endpoints

- `GET /health` — liveness
- `POST /runs`, `GET /runs`, `GET /runs/summary` — run metadata
- `POST /audit`, `GET /audit` — metadata-only audit events
- `POST /approvals`, `PATCH /approvals/:id`, `POST /approvals/:id/consume` — approval metadata and atomic consume
- `DELETE /me` — delete all server-side data for the user
- `GET/POST /privacy-policies`
- `GET/POST /redaction-sessions`
- `GET/POST /benchmark-runs`
- `GET/POST /storage-backups`
- `GET/POST /sync-events`, `PATCH /sync-events/:id`
- `GET /user-preferences`, `GET /user-preferences/:key`, `POST /user-preferences`

All request bodies are validated with strict Zod schemas; unknown fields are rejected. Responses use `{ ok, data?, error? }`.

The backend never accepts raw document text, titles, placeholder maps, tokens, passwords or API keys.
