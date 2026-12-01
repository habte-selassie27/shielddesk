// src/lib/staleBuild.ts
// An open tab keeps running the bundle it loaded. After a deploy, that tab can
// report bugs that are already fixed — the exact confusion this project hit when
// a 401 fix shipped but an old tab kept failing. These helpers detect the drift.

/** The hashed entry bundle referenced by a deployed `index.html`, if any. */
export function deployedEntryFromHtml(html: string): string | null {
  const match = html.match(/\/assets\/index-[A-Za-z0-9_-]+\.js/);
  return match ? match[0] : null;
}

/**
 * True when the running bundle is not the one the server currently serves.
 * A dev server (no hashed entry) or an unexpected response never reports stale:
 * a false banner is worse than a missed one.
 */
export function isStaleBuild(currentSrc: string, html: string): boolean {
  const deployed = deployedEntryFromHtml(html);
  if (!deployed) return false;
  return !currentSrc.includes(deployed);
}
