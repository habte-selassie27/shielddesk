# Live contract test log

This log records real `@live` runs of the four hybrid modes. It is intentionally
empty of results until the demo machine has Firebase config, an App Check token
and the on-device model ready. **No result here is simulated.**

## How to run

1. Follow `docs/demo-environment.md` to enable and download the on-device model.
2. Put real values in `.env.local` (never in git or chat).
3. Open `/spike` in the demo Chrome profile and run steps A–E with the fixed,
   non-sensitive prompt `Reply with the word OK. Do not add anything else.`
4. Paste the copied JSON report below and fill the table with the **observed**
   source for each mode and the exact error codes for blocked steps.

| Date | Machine / Chrome | only_in_cloud | only_on_device | prefer_on_device | prefer_in_cloud | Notes |
|---|---|---|---|---|---|---|
| _pending_ | _pending_ | _pending_ | _pending_ | _pending_ | _pending_ | Awaiting real SDK run; see `docs/firebase-api-notes.md`. |

## Why this file exists

`AGENTS.md` §10.2 requires an API spike with observed sources before feature
code ships, and `Infra.md` §5.5 requires a Day-0 acceptance check. Until the
rows above are filled with real observations, the SDK symbol names in
`docs/firebase-api-notes.md` are documentation-verified but not runtime-proven
on the demo machine. The app itself never claims otherwise: the Inspector shows
only what the SDK reported for each real run.
