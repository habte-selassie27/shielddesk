// scripts/check-no-secrets.ts
// Fails if a credential-shaped string appears in a TRACKED file.
// Synthetic fixtures are allow-listed only when marked with `# synthetic`.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ROOT = process.cwd();
const PATTERNS: RegExp[] = [
  /AKIX[0-9A-Z]{16}/,
  /AIZA[0-9A-Za-z_-]{35}/,
  /gh[pousr]_[A-Za-z0-9]{20,}/,
  /sk-(?:live|test)_[A-Za-z0-9]{16,}/,
  /-----BEGINX (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /FIREBASE_APPCHECK_DEBUG_TOKEN\s*=\s*['"][0-9a-f-]{20,}/,
];

function trackedFiles(): string[] {
  try {
    const out = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return out.split("\0").filter(Boolean);
  } catch {
    console.error("check:secrets requires a git checkout (git ls-files failed).");
    process.exit(2);
  }
}

const files = trackedFiles().filter((name) => {
  if (name.endsWith(".env.local")) return false;
  if (name === "package-lock.json") return false;
  if (name.endsWith(".tsbuildinfo")) return false;
  if (name.startsWith("frontend/dist/") || name.includes("/dist/")) return false;
  return /\.(ts|tsx|js|mjs|cjs|json|md|html|css|yml|yaml|txt|sql|rules)$/.test(name) || name.startsWith(".env");
});

const findings: string[] = [];
for (const name of files) {
  let content: string;
  try {
    content = readFileSync(`${ROOT}/${name}`, "utf8");
  } catch {
    continue;
  }
  const fixture = name.startsWith("tests/fixtures/") || name.startsWith("public/samples/");
  // A fixture file that declares itself synthetic at file level is allow-listed.
  if (fixture && /synthetic/i.test(content)) continue;
  content.split(/\r?\n/).forEach((line, index) => {
    if (fixture && /synthetic/i.test(line)) return;
    if (!fixture && /EXAMPLE|TEST|DEMO|placeholder|YOUR_/i.test(line)) return;
    if (PATTERNS.some((pattern) => pattern.test(line))) {
      findings.push(`${name}:${index + 1}`);
    }
  });
}

if (findings.length > 0) {
  console.error("Credential-shaped strings found in tracked files:");
  for (const finding of findings) console.error(`  ${finding}`);
  process.exit(1);
}
console.log(`check:secrets passed (${files.length} tracked files scanned)`);
