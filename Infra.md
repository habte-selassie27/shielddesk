# ShieldDesk — Infra.md

## Environments
Use separate Firebase development and demo projects where practical. Local development uses Firebase Emulator Suite for Auth and Firestore; real AI Logic inference requires supported runtime and configured Firebase project. Do not represent emulators as local model emulation.

## Setup sequence
1. Create Firebase project and register web app.
2. Enable Firebase AI Logic and select a supported cloud model/provider per current official documentation.
3. Configure App Check for web using the currently supported provider; use debug tokens only for authorized development/judging. Never commit debug tokens.
4. Verify supported Chrome version, hardware, model availability/download and official hybrid SDK integration before building dependent features.
5. Enable anonymous or Google authentication if metadata sync is implemented. Local workspace should remain usable without sign-in.
6. Configure Firestore, deny-by-default rules and emulator tests.
7. Configure Remote Config for non-sensitive feature flags only; privacy gates cannot be disabled remotely.
8. Deploy HTTPS web app using Firebase Hosting with static export if compatible, or Firebase App Hosting if server runtime is required. Keep raw document operations client-side in either case.

## Environment variables
```dotenv
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY=
```
Firebase web configuration is public client configuration, not authorization. Restrict access with App Check, rules and appropriate API restrictions. Never expose service account credentials, private provider keys or debug tokens. Commit .env.example only.

## Firestore security baseline
```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/runs/{runId} {
      function owner() { return request.auth != null && request.auth.uid == uid; }
      function valid() {
        let d = request.resource.data;
        return d.keys().hasOnly(['policy','observedMode','status','durationMs','createdAt'])
          && d.keys().hasAll(['policy','observedMode','status','createdAt'])
          && d.policy in ['local-only','approved-hybrid']
          && d.observedMode in ['local','cloud','unknown']
          && d.status in ['completed','blocked','failed']
          && d.createdAt is timestamp
          && (!('durationMs' in d) || (d.durationMs is int && d.durationMs >= 0));
      }
      allow read, delete: if owner();
      allow create: if owner() && valid();
      allow update: if false;
    }
  }
}
```
Test rules with emulator, including cross-user access and extra-field rejection. If sync is not implemented, deny all Firestore access. Rules cannot independently guarantee that metadata values are semantically harmless; keep client allowlist too.

## Security and privacy
Configure restrictive CSP compatible with verified Firebase endpoints, frame-ancestors protection, Referrer-Policy and HTTPS. Avoid third-party scripts and session replay. Disable analytics by default. Never cache inference requests or responses in service worker; cache static shell only. Avoid secrets in URLs. Provide clear local-data controls. Audit metadata is not a tamper-proof compliance log.

## CI/CD
Pull requests: npm ci, lint, typecheck, unit tests, emulator rules tests, production build, Playwright smoke tests. Deploy demo only after passing checks. Use least-privilege CI identity and protected deployment environment. Pin dependencies and review lockfile. Keep last known working release for rollback. Manual hardware test is required for local inference because headless CI cannot establish device support.

## Cost and operations
Set provider quotas and budget alerts where available; alerts are not hard spending caps. Bound input sizes, concurrency and retries. Do not assume every model is free. Record only safe error categories and measured timings. Verify App Check and cloud quota before recording demo. Optional hackathon quota request deadline Nov 25 10:00 PT per supplied rules; account access is not guaranteed.

## Release checklist
- Public GitHub/GitLab repository with Apache-2.0 license and complete source.
- README: setup, supported hardware, architecture, privacy limitations, actual SDK invocation, screenshots and test commands.
- Hosted HTTPS URL and synthetic demo document.
- Real supported-device local test and approved hybrid/cloud test.
- No secrets or confidential samples in git history.
- Public English YouTube video under three minutes.
- Devpost description covers Firebase AI Logic, value proposition, features and platform; disclose changes if reusing existing app.
- Submit before Dec 1 2026 01:00 GMT+3.

## Unverified dependencies
Exact Firebase hybrid SDK methods, supported model identifiers, execution-mode telemetry and device requirements must be checked against official documentation during the initial spike. If a capability is absent, reduce scope rather than simulate it. Android is optional and should not delay web release.