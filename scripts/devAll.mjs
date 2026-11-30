// Run the frontend and the optional backend together, from the repository root.
// No extra dependencies: plain Node child processes with prefixed output and
// signal forwarding so Ctrl+C stops both servers.
//
// Local-dev fixes applied here only (never written back to .env.local):
//   - if the configured backend port is busy, pick the next free port and tell Vite about it;
//   - if Firebase Admin credentials are missing, disable backend token verification
//     for this process instead of letting assertAuthConfigured() kill the server.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { createServer } from 'node:net';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readEnvFile(file) {
  try {
    const values = {};
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0) continue;
      let value = trimmed.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      values[trimmed.slice(0, eq).trim()] = value;
    }
    return values;
  } catch {
    return {};
  }
}

// Node's --env-file and Vite both let an existing process.env value win.
const fileEnv = readEnvFile(path.join(root, '.env.local'));
const effective = { ...fileEnv, ...process.env };
const isTrue = (value) => value === true || ['true', '1'].includes(String(value ?? '').toLowerCase());

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen(port, () => server.close(() => resolve(true)));
  });
}

async function pickBackendPort() {
  const configured = Number.parseInt(effective.PORT ?? '', 10) || 4000;
  if (await isPortFree(configured)) return { port: configured, changed: false };
  for (let candidate = configured + 1; candidate <= configured + 20; candidate++) {
    if (await isPortFree(candidate)) {
      process.stdout.write(`[api] port ${configured} is busy; using ${candidate} instead.\n`);
      return { port: candidate, changed: true };
    }
  }
  throw new Error(`No free backend port found near ${configured}`);
}

const { port, changed } = await pickBackendPort();
const backendEnv = { ...process.env, PORT: String(port) };
const webEnv = { ...process.env };
if (changed) webEnv.VITE_BACKEND_URL = `http://localhost:${port}`;

const adminKeys = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'];
const missingAdmin = adminKeys.filter((key) => !effective[key]);
if (missingAdmin.length && (isTrue(effective.BACKEND_REQUIRE_AUTH ?? 'true') || isTrue(effective.BACKEND_REQUIRE_APP_CHECK ?? 'true'))) {
  process.stdout.write(
    `[api] Local dev: Firebase Admin credentials missing (${missingAdmin.join(', ')}); ` +
      'disabling auth/App Check verification for this process only.\n',
  );
  backendEnv.BACKEND_REQUIRE_AUTH = 'false';
  backendEnv.BACKEND_REQUIRE_APP_CHECK = 'false';
}

const services = [
  {
    label: 'web',
    command: process.execPath,
    args: [path.join(root, 'node_modules/vite/bin/vite.js'), '--config', 'frontend/vite.config.ts'],
    env: webEnv,
  },
  {
    label: 'api',
    command: process.execPath,
    args: ['--env-file-if-exists=.env.local', '--import', 'tsx', 'backend/src/index.ts'],
    env: backendEnv,
  },
];

const children = [];
let stopping = false;

function labelStream(stream, label) {
  const lines = createInterface({ input: stream });
  lines.on('line', (line) => process.stdout.write(`[${label}] ${line}\n`));
}

function stop(signal) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill(signal);
  }
  // Escalate if a server hangs on the first signal.
  const killer = setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
  }, 3000);
  killer.unref();
}

for (const service of services) {
  const child = spawn(service.command, service.args, {
    cwd: root,
    env: service.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  labelStream(child.stdout, service.label);
  labelStream(child.stderr, service.label);
  child.on('error', (error) => {
    process.stderr.write(`[${service.label}] failed to start: ${error.message}\n`);
    stop('SIGTERM');
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    process.stdout.write(`[${service.label}] stopped (${signal ?? `exit ${code}`})\n`);
    if (!stopping) {
      stop('SIGTERM');
      process.exitCode = code ?? 1;
    }
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    process.stdout.write('\nStopping both services...\n');
    stop(signal);
    process.exitCode = 0;
  });
}
