// scripts/check-no-logs.ts — no console.log of document-derived values (INV-41).
// console.warn/error are allowed for operational failures; log statements in
// scripts and tests are allowed.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "-z", "frontend/src", "backend/src"], {
  cwd: process.cwd(),
  encoding: "utf8",
  stdio: ["ignore", "pipe", "ignore"],
})
  .split("\0")
  // Server boot status messages contain no document-derived values.
  .filter((name) => /\.(ts|tsx)$/.test(name) && name !== "backend/src/index.ts");

const findings: string[] = [];
for (const name of files) {
  try {
    const lines = readFileSync(name, "utf8").split(/\r?\n/);
    lines.forEach((line, index) => {
      if (/console\.log\s*\(/.test(line) || /console\.(info|debug|trace)\s*\(/.test(line)) {
        findings.push(`${name}:${index + 1}`);
      }
    });
  } catch {
    // A deleted file may still be listed by git before the change is committed.
  }
}

if (findings.length > 0) {
  console.error("console.log/info/debug found in application source:");
  for (const finding of findings) console.error(`  ${finding}`);
  process.exit(1);
}
console.log(`check:logs passed (${files.length} files scanned)`);
