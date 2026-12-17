import { existsSync } from 'node:fs';
import path from 'node:path';

const repositoryRoot = path.resolve(import.meta.dirname, '../..');

export const DESKTOP_SMOKE_TIMEOUTS = {
  elementMs: 15_000,
  driverStartMs: 15_000,
  sessionStartMs: 30_000,
  timerRunMs: 1_200,
  cleanupMs: 10_000,
} as const;

export const DESKTOP_SMOKE_VALUES = {
  projectName: 'Desktop Smoke Project',
  taskName: 'Desktop Smoke Task',
  databaseFileName: 'oxytime.db',
  artifactDirectory: path.join(repositoryRoot, 'test-results', 'desktop-smoke'),
  tauriDriverPort: Number(process.env.TAURI_DRIVER_PORT || 4444),
  tauriDriverBinary: process.env.TAURI_DRIVER_PATH || 'tauri-driver',
} as const;

export function resolveAppBinaryPath(): string {
  const candidates = [
    process.env.TIMELOG_APP_BINARY,
    path.join(repositoryRoot, 'src-tauri', 'target', 'debug', 'timelog'),
    path.join(repositoryRoot, 'src-tauri', 'target', 'debug', 'TimeLog'),
    path.join(repositoryRoot, 'src-tauri', 'target', 'debug', 'oxyflow-timelog'),
  ].filter((candidate): candidate is string => Boolean(candidate));

  const resolved = candidates
    .map((candidate) => path.resolve(candidate))
    .find((candidate) => existsSync(candidate));

  if (!resolved) {
    throw new Error(
      `Tauri application binary not found. Tried: ${candidates.join(', ')}. ` +
        'Build it with "bun x tauri build --debug --no-bundle" or set TIMELOG_APP_BINARY.',
    );
  }

  return resolved;
}
