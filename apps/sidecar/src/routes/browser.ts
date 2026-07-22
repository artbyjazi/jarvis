/**
 * Browser control routes.
 *
 *   POST /api/browser/connect -> { connected }         attempt CDP connection
 *   POST /api/browser/launch  -> { launched, connected } shell out to the launch script
 *
 * The launch route runs scripts/launch-chrome.{ps1,sh} so the UI's "Chrome not running —
 * click to launch" button works without the user touching a terminal.
 */
import { Router } from 'express';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getConfig } from '../config.ts';
import { browser } from '../browser/cdp.ts';

export const browserRouter = Router();

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

browserRouter.post('/browser/connect', async (_req, res) => {
  const connected = await browser.ensureConnected(getConfig().chromeDebugPort);
  res.json({ connected });
});

browserRouter.post('/browser/launch', async (_req, res) => {
  try {
    launchChrome(getConfig().chromeDebugPort);
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }
  // Give Chrome a moment to open its debug port, then try to connect.
  const connected = await connectWithRetry(getConfig().chromeDebugPort, 8, 700);
  res.json({ launched: true, connected });
});

function launchChrome(port: number): void {
  if (process.platform === 'win32') {
    const script = join(REPO_ROOT, 'scripts', 'launch-chrome.ps1');
    spawn(
      'powershell',
      ['-ExecutionPolicy', 'Bypass', '-File', script, '-Port', String(port)],
      { detached: true, stdio: 'ignore' },
    ).unref();
  } else {
    const script = join(REPO_ROOT, 'scripts', 'launch-chrome.sh');
    spawn('bash', [script, String(port)], { detached: true, stdio: 'ignore' }).unref();
  }
}

async function connectWithRetry(port: number, tries: number, delayMs: number): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if (await browser.ensureConnected(port)) return true;
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return false;
}
