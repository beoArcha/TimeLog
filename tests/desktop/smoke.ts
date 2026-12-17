import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Database } from 'bun:sqlite';
import { Builder, Capabilities, type WebDriver } from 'selenium-webdriver';
import {
  DESKTOP_SMOKE_TIMEOUTS,
  DESKTOP_SMOKE_VALUES,
  resolveAppBinaryPath,
} from './config';
import { TimeLogPage } from './pages/TimeLogPage';

interface TimeLogRow {
  id: string;
  task_id: string;
  start_time: string | null;
  end_time: string | null;
}

class SmokeLogger {
  constructor(private readonly logFile: string) {}

  log(message: string): void {
    const line = `[desktop-smoke] ${message}`;
    console.log(line);
    fs.appendFileSync(this.logFile, `${line}\n`, 'utf8');
  }
}

function canConnect(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    const finish = (connected: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(connected);
    };
    socket.setTimeout(500);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

async function waitForPort(
  port: number,
  timeoutMs: number,
  tauriDriver: ChildProcess,
  spawnError: () => Error | undefined,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const failure = spawnError();
    if (failure) {
      throw new Error(`Failed to start tauri-driver: ${failure.message}`);
    }
    if (tauriDriver.exitCode !== null) {
      throw new Error(`tauri-driver exited early with code ${tauriDriver.exitCode}`);
    }
    if (await canConnect(port)) {
      return;
    }
    await sleep(200);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for tauri-driver on 127.0.0.1:${port}`);
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  description: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Timed out after ${timeoutMs}ms ${description}`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

function startTauriDriver(
  databasePath: string,
  driverLogPath: string,
): { process: ChildProcess; logStream: fs.WriteStream; spawnError: () => Error | undefined } {
  const logStream = fs.createWriteStream(driverLogPath, { flags: 'a' });
  let failure: Error | undefined;
  const tauriDriver = spawn(
    DESKTOP_SMOKE_VALUES.tauriDriverBinary,
    ['--port', String(DESKTOP_SMOKE_VALUES.tauriDriverPort)],
    {
      env: { ...process.env, OXY_DB_PATH: databasePath },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    },
  );
  tauriDriver.once('error', (error) => {
    failure = error instanceof Error ? error : new Error(String(error));
    logStream.write(`Failed to start tauri-driver: ${failure.stack ?? failure.message}\n`);
  });
  tauriDriver.stdout?.pipe(logStream);
  tauriDriver.stderr?.pipe(logStream);
  return { process: tauriDriver, logStream, spawnError: () => failure };
}

function isProcessGroupAlive(processGroupId: number): boolean {
  try {
    process.kill(-processGroupId, 0);
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === 'ESRCH') {
      return false;
    }
    throw error;
  }
}

function signalProcessGroup(processGroupId: number, signal: 'SIGTERM' | 'SIGKILL'): void {
  try {
    process.kill(-processGroupId, signal);
  } catch (error) {
    if ((error as { code?: string }).code !== 'ESRCH') {
      throw error;
    }
  }
}

async function waitForCondition(condition: () => boolean, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (condition()) {
      return true;
    }
    await sleep(100);
  }
  return condition();
}

async function stopPosixProcessGroup(processGroupId: number, logger: SmokeLogger): Promise<void> {
  if (!isProcessGroupAlive(processGroupId)) {
    return;
  }
  signalProcessGroup(processGroupId, 'SIGTERM');
  if (await waitForCondition(() => !isProcessGroupAlive(processGroupId), DESKTOP_SMOKE_TIMEOUTS.cleanupMs)) {
    return;
  }
  logger.log(
    `Process group ${processGroupId} did not exit within ${DESKTOP_SMOKE_TIMEOUTS.cleanupMs}ms; sending SIGKILL`,
  );
  signalProcessGroup(processGroupId, 'SIGKILL');
  if (
    !(await waitForCondition(() => !isProcessGroupAlive(processGroupId), DESKTOP_SMOKE_TIMEOUTS.cleanupMs))
  ) {
    throw new Error(`Failed to terminate tauri-driver process group ${processGroupId}`);
  }
}

function hasExited(tauriDriver: ChildProcess): boolean {
  return tauriDriver.exitCode !== null || tauriDriver.signalCode !== null;
}

async function stopSingleProcess(tauriDriver: ChildProcess, logger: SmokeLogger): Promise<void> {
  if (tauriDriver.pid === undefined || hasExited(tauriDriver)) {
    return;
  }
  tauriDriver.kill('SIGTERM');
  if (await waitForCondition(() => hasExited(tauriDriver), DESKTOP_SMOKE_TIMEOUTS.cleanupMs)) {
    return;
  }
  logger.log(
    `tauri-driver did not exit within ${DESKTOP_SMOKE_TIMEOUTS.cleanupMs}ms; sending SIGKILL`,
  );
  tauriDriver.kill('SIGKILL');
  if (!(await waitForCondition(() => hasExited(tauriDriver), DESKTOP_SMOKE_TIMEOUTS.cleanupMs))) {
    throw new Error('Failed to terminate tauri-driver');
  }
}

async function stopTauriDriver(tauriDriver: ChildProcess | undefined, logger: SmokeLogger): Promise<void> {
  if (!tauriDriver) {
    return;
  }
  if (process.platform !== 'win32' && tauriDriver.pid !== undefined) {
    await stopPosixProcessGroup(tauriDriver.pid, logger);
    return;
  }
  await stopSingleProcess(tauriDriver, logger);
}

async function quitDriver(driver: WebDriver, logger: SmokeLogger): Promise<void> {
  try {
    await withTimeout(
      driver.quit(),
      DESKTOP_SMOKE_TIMEOUTS.cleanupMs,
      'quitting the WebDriver session',
    );
  } catch (quitError) {
    logger.log(`WebDriver quit did not complete cleanly: ${String(quitError)}`);
  }
}

interface SessionResources {
  driver: WebDriver | undefined;
  tauriDriver: ChildProcess | undefined;
  driverLogStream: fs.WriteStream | undefined;
}

async function closeDesktopSession(resources: SessionResources, logger: SmokeLogger): Promise<void> {
  const { driver, tauriDriver } = resources;
  resources.driver = undefined;
  if (driver) {
    await quitDriver(driver, logger);
  }
  await stopTauriDriver(tauriDriver, logger);
  resources.tauriDriver = undefined;
  resources.driverLogStream?.end();
  resources.driverLogStream = undefined;
}

async function createDriver(appBinary: string): Promise<WebDriver> {
  const capabilities = new Capabilities();
  capabilities.setBrowserName('wry');
  capabilities.set('tauri:options', { application: appBinary });

  return new Builder()
    .usingServer(`http://127.0.0.1:${DESKTOP_SMOKE_VALUES.tauriDriverPort}/`)
    .withCapabilities(capabilities)
    .build();
}

function readTimeLogs(databasePath: string): TimeLogRow[] {
  if (!fs.existsSync(databasePath)) {
    throw new Error(`SQLite database not found at ${databasePath}`);
  }
  const database = new Database(databasePath);
  try {
    return database
      .query<TimeLogRow>('SELECT id, task_id, start_time, end_time FROM time_logs ORDER BY start_time ASC')
      .all();
  } finally {
    database.close();
  }
}

async function captureFailureScreenshot(
  driver: WebDriver | undefined,
  artifactDirectory: string,
  logger: SmokeLogger,
): Promise<void> {
  if (!driver) {
    return;
  }
  try {
    const screenshot = await driver.takeScreenshot();
    fs.writeFileSync(
      path.join(artifactDirectory, 'failure.png'),
      Buffer.from(screenshot, 'base64'),
    );
    logger.log(`Saved failure screenshot to ${path.join(artifactDirectory, 'failure.png')}`);
  } catch (screenshotError) {
    logger.log(`Could not capture screenshot: ${String(screenshotError)}`);
  }
}

function copyDatabaseEvidence(
  databasePath: string,
  artifactDirectory: string,
  logger: SmokeLogger,
): void {
  if (!fs.existsSync(databasePath)) {
    logger.log(`Database not found at ${databasePath}; skipping database evidence copy`);
    return;
  }
  for (const suffix of ['', '-wal', '-shm']) {
    const source = `${databasePath}${suffix}`;
    if (!fs.existsSync(source)) {
      continue;
    }
    const destination = path.join(
      artifactDirectory,
      `${DESKTOP_SMOKE_VALUES.databaseFileName}${suffix}`,
    );
    fs.copyFileSync(source, destination);
    logger.log(`Copied database evidence to ${destination}`);
  }
}

async function main(): Promise<void> {
  const artifactDirectory = DESKTOP_SMOKE_VALUES.artifactDirectory;
  fs.rmSync(artifactDirectory, { recursive: true, force: true });
  fs.mkdirSync(artifactDirectory, { recursive: true });

  const logger = new SmokeLogger(path.join(artifactDirectory, 'run.log'));
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'timelog-desktop-smoke-'));
  const databasePath = path.join(tempDirectory, DESKTOP_SMOKE_VALUES.databaseFileName);

  const resources: SessionResources = {
    driver: undefined,
    tauriDriver: undefined,
    driverLogStream: undefined,
  };

  try {
    const appBinary = resolveAppBinaryPath();
    logger.log(`App binary: ${appBinary}`);
    logger.log(`Temporary database: ${databasePath}`);

    const started = startTauriDriver(databasePath, path.join(artifactDirectory, 'tauri-driver.log'));
    resources.tauriDriver = started.process;
    resources.driverLogStream = started.logStream;
    await waitForPort(
      DESKTOP_SMOKE_VALUES.tauriDriverPort,
      DESKTOP_SMOKE_TIMEOUTS.driverStartMs,
      started.process,
      started.spawnError,
    );
    logger.log('tauri-driver is ready');

    const driver = await withTimeout(
      createDriver(appBinary),
      DESKTOP_SMOKE_TIMEOUTS.sessionStartMs,
      'creating the WebDriver session',
    );
    resources.driver = driver;
    const page = new TimeLogPage(driver);

    await page.waitForAppReady();
    logger.log('Application booted');

    const projectId = await page.createProject(DESKTOP_SMOKE_VALUES.projectName);
    logger.log(`Created project ${projectId}`);

    const taskId = await page.createTask(DESKTOP_SMOKE_VALUES.taskName);
    logger.log(`Created task ${taskId}`);

    await page.startTimer(taskId);
    logger.log('Timer started');
    await sleep(DESKTOP_SMOKE_TIMEOUTS.timerRunMs);
    await page.stopTimer(taskId);
    logger.log('Timer stopped');

    await closeDesktopSession(resources, logger);

    const logs = readTimeLogs(databasePath);
    assert.equal(logs.length, 1, `Expected exactly one time log, found ${logs.length}`);
    const [log] = logs;
    assert.equal(log.task_id, taskId, 'Time log must belong to the created task');
    assert.ok(log.start_time, 'Time log must have a start time');
    assert.ok(log.end_time, 'Time log must have an end time');
    logger.log(`SQLite time log verified: ${log.id} (${log.start_time} -> ${log.end_time})`);

    console.log('[desktop-smoke] PASS');
  } catch (error) {
    logger.log(`FAILED: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    await captureFailureScreenshot(resources.driver, artifactDirectory, logger);
    await closeDesktopSession(resources, logger).catch((cleanupError) => {
      logger.log(`Session cleanup failed before copying database evidence: ${String(cleanupError)}`);
    });
    copyDatabaseEvidence(databasePath, artifactDirectory, logger);
    throw error;
  } finally {
    await closeDesktopSession(resources, logger).catch((cleanupError) => {
      logger.log(`Session cleanup failed: ${String(cleanupError)}`);
    });
    resources.driverLogStream?.end();
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error('[desktop-smoke] FAIL', error);
  process.exitCode = 1;
});
