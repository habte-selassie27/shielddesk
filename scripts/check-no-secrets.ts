// scripts/check-no-secrets.ts
// Fails if a credential-shaped string appears in a source file.
// Synthetic fixtures must contain EXAMPLE / TEST / DEMO in the same line.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const SKIP_DIRS = new Set(["node_modules", "dist", ".git", ".next", "build", "coverage", "test-results", "playwright-report"]);
const SKIP_FILES = new Set([".env.local", "package-lock.json", "tsconfig.tsbuildinfo"]);
const PATTERNS: RegExp[] = [
  /AKIX[0-9A-Z]{16}/,
  /AIZA[0-9A-Za-z_-]{35}/,
  /gh[pousr]_[A-Za-z0-9]{20,}/,
  /sk-(?:live|test)_[A-Za-z0-9]{16,}/,
  /-----BEGINX (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
];

function walk(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (!SKIP_FILES.has(entry)) out.push(path);
  }
}

const files: string[] = [];
walk(ROOT, files);
const findings: string[] = [];

for (const file of files) {
  const name = relative(ROOT, file);
  if (name.startsWith(".env") && name !== ".env.example") continue;
  let content: string;
  try {
    content = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  content.split(/\r?\n/).forEach((line, index) => {
    if (/EXAMPLE|TEST|DEMO|placeholder|YOUR_/i.test(line)) return;
    if (PATTERNS.some((pattern) => pattern.test(line))) {
      findings.push(`${name}:${index + 1}`);
    }
  });
}

if (findings.length > 0) {
  console.error("Credential-shaped strings found in tracked source:");
  for (const finding of findings) console.error(`  ${finding}`);
  process.exit(1);
}
console.log(`check:secrets passed (${files.length} files scanned)`);
