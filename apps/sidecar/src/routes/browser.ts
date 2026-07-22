/**
 * Browser control routes.
 *
 *   POST /api/browser/connect -> { connected }              attempt CDP connection
 *   POST /api/browser/launch  -> { launched, connected }    start the dedicated agent Chrome
 *
 * The launch route spawns chrome.exe DIRECTLY (no PowerShell indirection) so it is
 * non-blocking, cross-platform, and surfaces spawn errors. It first checks whether Chrome is
 * already answering on the debug port and just connects if so. Cold-starting a fresh profile
 * can take a while, so the connect retry window is generous.
 */
import { Router } from 'express';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { getConfig } from '../config.ts';
import { browser } from '../browser/cdp.ts';

export const browserRouter = Router();

browserRouter.post('/browser/connect', async (_req, res) => {
  const connected = await browser.ensureConnected(getConfig().chromeDebugPort);
  res.json({ connected });
});

browserRouter.post('/browser/launch', async (_req, res) => {
  const port = getConfig().chromeDebugPort;

  // Already running? Just attach — don't spawn a second Chrome on the same profile.
  if (await browser.ensureConnected(port)) {
    return res.json({ launched: false, connected: true });
  }

  try {
    launchChrome(port, getConfig().chromeUserDataDir);
  } catch (err) {
    return res.status(500).json({ error: String(err) });
  }

  // Fresh-profile cold start can take 10s+; retry connect for ~20s.
  const connected = await connectWithRetry(port, 20, 1000);
  res.json({ launched: true, connected });
});

/** Resolve the Chrome binary for the current OS. */
function resolveChrome(): string {
  if (process.platform === 'win32') {
    const candidates = [
      join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(
        process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)',
        'Google',
        'Chrome',
        'Application',
        'chrome.exe',
      ),
      join(process.env.LOCALAPPDATA ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ];
    const found = candidates.find((p) => existsSync(p));
    if (!found) {
      throw new Error('Chrome not found in the usual locations. Install Chrome, or launch it manually with npm run chrome.');
    }
    return found;
  }
  if (process.platform === 'darwin') {
    return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  }
  return 'google-chrome';
}

/** Start a dedicated Chrome (separate profile) with remote debugging on, non-blocking. */
function launchChrome(port: number, userDataDirOverride: string): void {
  const bin = resolveChrome();
  // A configurable, persistent profile. Sign into your accounts here ONCE and they stick.
  // (This can never be your DEFAULT Chrome profile — Chrome 136+ blocks CDP there.)
  const userDataDir = userDataDirOverride.trim() || join(homedir(), '.jarvis-chrome');
  const args = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--new-window',
    'about:blank',
  ];
  console.log('[browser] launching Chrome:', bin);
  const child = spawn(bin, args, { detached: true, stdio: 'ignore' });
  child.on('error', (err) => console.error('[browser] Chrome spawn error:', err));
  child.unref();
}

async function connectWithRetry(port: number, tries: number, delayMs: number): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if (await browser.ensureConnected(port)) return true;
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return false;
}
