# JARVIS

A locally-hosted, voice-first personal AI agent with a Jarvis-style HUD. You talk to it, it answers,
and it can drive a **real, logged-in Chrome** to look things up and act on your behalf. It is *not* a
service-monitoring dashboard — it's a general Claude agent loop with browser + HTTP access.

Built from `jarvis-dashboard-prd.md`. TypeScript throughout, two processes launched by one command.

## Architecture

```
localhost:3000  Next.js HUD ──HTTP+WS──►  localhost:8787  Node sidecar ──CDP:9222──►  dedicated Chrome
  • orb + panels                            • Claude agent loop                          • your logins
  • ElevenLabs voice (WebRTC)               • Playwright / CDP                           • separate profile
                                            • config + secrets
```

The **sidecar** owns everything stateful (agent loop, browser session, secrets). The **web app** is the
interface + the ElevenLabs browser SDK. API keys never leave the sidecar.

## Prerequisites

- **Node ≥ 20** (developed on 24.13)
- **Google Chrome**
- **Anthropic API key**
- **ElevenLabs account** with an agent configured (see below)

## Setup

```bash
npm install
```

### 1. Configure credentials

Start the app (`npm run dev`), open <http://localhost:3000/settings>, and enter:

| Field | Where to get it |
|---|---|
| Anthropic API key | console.anthropic.com |
| ElevenLabs API key | elevenlabs.io → profile |
| ElevenLabs agent ID | elevenlabs.io → Agents → your agent |
| Agent model | defaults to `claude-sonnet-5` (cost-conscious; switch to an Opus id for max capability) |
| Chrome debug port | defaults to `9222` |
| Allowlisted domains | leave empty — the agent is read-only everywhere until you approve writes |

Secrets are stored in `~/.jarvis/config.json` (mode `0600` on macOS/Linux; best-effort on Windows) and are
**write-only** in the UI — the browser only ever sees a masked preview. Use **Test connections** to verify all three.

### 2. Configure the ElevenLabs agent (one-time, in their dashboard)

- Pick a voice.
- Set the agent to **private** (auth required).
- Register **one client tool** named `ask_agent` with **"Wait for response" enabled**.
- Give it the thin system prompt from the PRD (it's a mouth + ears, not a brain).

### 3. Launch the agent's Chrome (separate from your normal browser)

```bash
npm run chrome           # Windows (PowerShell)
# or
./scripts/launch-chrome.sh   # macOS/Linux
```

This opens a **dedicated** Chrome on a separate profile (`~/.jarvis-chrome`) with remote debugging on.
Sign into your accounts in *that* window once — the session persists.

> **Why a separate profile:** Chrome 136+ refuses `--remote-debugging-port` on your default profile.
> And the agent must never drive the same browser showing your dashboard, or it'll navigate away mid-task.

## Run

```bash
npm run dev          # starts web (:3000) + sidecar (:8787) together
npm run dev:web      # just the HUD
npm run dev:sidecar  # just the sidecar
npm run typecheck    # typecheck both workspaces
```

## Layout

```
apps/web/        Next.js HUD (orb, panels, settings, voice SDK)
apps/sidecar/    Node sidecar (agent loop, browser, config, WS)
packages/shared/ WS contract types shared by both processes
scripts/         Chrome launchers
```

## Safety rails

Full write access to a logged-in browser is dangerous, so: an **approval gate** blocks the agent before any
irreversible action; a **domain allowlist** (empty by default) gates autonomous writes; an **append-only action
log** records every tool call; the agent loop is **capped** at 25 iterations; and the agent's Chrome is
**isolated** in its own profile.
