// scripts/smoke.ts — post-deploy smoke checks (Infra.md §11.3).
// Live AI calls are NOT made here; they are a manual @live contract test.

const base = (process.env.SMOKE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const checks: Array<[string, string]> = [
  ["landing", "/"],
  ["workspace SPA route", "/app/workspace"],
  ["inspector SPA route", "/app/inspector"],
];

async function main(): Promise<void> {
  let failed = 0;
  for (const [name, path] of checks) {
    try {
      const res = await fetch(`${base}${path}`);
      const body = await res.text();
      const ok = res.status === 200 && body.includes('<div id="root"');
      console.log(`${ok ? "PASS" : "FAIL"}  ${name} (${res.status})`);
      if (!ok) failed += 1;
    } catch (error) {
      console.log(`FAIL  ${name}: ${error instanceof Error ? error.message : "unknown error"}`);
      failed += 1;
    }
  }
  if (failed > 0) process.exit(1);
  console.log(`Smoke passed against ${base}`);
}

void main();
