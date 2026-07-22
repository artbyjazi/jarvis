'use client';

/**
 * Central HUD state. Every visual surface reads from here, and every input — the sidecar
 * WebSocket (agent/browser events) AND the voice layer (transcript, speaking/listening) —
 * flows through this one reducer. The M1 DebugPanel dispatches the same actions, so the
 * visuals are built and tuned against the real contract from the start.
 */
import {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { useAgentSocket, type SocketStatus } from './useAgentSocket';
import type {
  ServerEvent,
  ClientCommand,
  RenderPayload,
  AgentState,
  OrbState,
  TaskStepStatus,
} from '@jarvis/shared';

/** Result of an ask round-trip, returned to the voice layer to be spoken. */
export interface AskResult {
  speech: string;
  render?: RenderPayload;
}

export interface TranscriptLine {
  id: string;
  role: 'user' | 'agent';
  text: string;
  final: boolean;
}

export interface TaskStep {
  id: string;
  label: string;
  status: TaskStepStatus;
}

export type VoiceMode = 'listening' | 'speaking' | null;

export interface HudState {
  agentState: AgentState;
  voiceMode: VoiceMode;
  connected: boolean; // voice session connected
  transcript: TranscriptLine[];
  answer: { speech: string; render?: RenderPayload } | null;
  tasks: TaskStep[];
  approval: { id: string; description: string } | null;
  browser: { connected: boolean; url?: string; title?: string };
  error: string | null;
}

const initialState: HudState = {
  agentState: 'idle',
  voiceMode: null,
  connected: false,
  transcript: [],
  answer: null,
  tasks: [],
  approval: null,
  browser: { connected: false },
  error: null,
};

type Action =
  | { kind: 'server'; event: ServerEvent }
  | { kind: 'voiceMode'; mode: VoiceMode }
  | { kind: 'voiceConnected'; connected: boolean }
  | {
      kind: 'transcript';
      role: 'user' | 'agent';
      text: string;
      final: boolean;
    }
  | { kind: 'clearError' }
  | { kind: 'clearApproval' }
  | { kind: 'reset' };

let lineSeq = 0;

function reducer(state: HudState, action: Action): HudState {
  switch (action.kind) {
    case 'server':
      return applyServerEvent(state, action.event);

    case 'voiceMode':
      return { ...state, voiceMode: action.mode };

    case 'voiceConnected':
      return {
        ...state,
        connected: action.connected,
        voiceMode: action.connected ? state.voiceMode : null,
      };

    case 'transcript': {
      const last = state.transcript[state.transcript.length - 1];
      // Coalesce consecutive tentative lines from the same speaker into one growing line.
      if (last && !last.final && last.role === action.role) {
        const updated = [...state.transcript];
        updated[updated.length - 1] = {
          ...last,
          text: action.text,
          final: action.final,
        };
        return { ...state, transcript: updated };
      }
      const line: TranscriptLine = {
        id: `l${lineSeq++}`,
        role: action.role,
        text: action.text,
        final: action.final,
      };
      // Keep the transcript bounded so long sessions don't grow without limit.
      const next = [...state.transcript, line].slice(-80);
      return { ...state, transcript: next };
    }

    case 'clearError':
      return { ...state, error: null };

    case 'clearApproval':
      return { ...state, approval: null };

    case 'reset':
      return { ...initialState, browser: state.browser };

    default:
      return state;
  }
}

function applyServerEvent(state: HudState, event: ServerEvent): HudState {
  switch (event.type) {
    case 'hello':
      return { ...state, browser: { ...state.browser, connected: event.browserConnected } };

    case 'agent.state':
      return { ...state, agentState: event.state };

    case 'task.step': {
      const idx = state.tasks.findIndex((t) => t.id === event.id);
      const step: TaskStep = {
        id: event.id,
        label: event.label,
        status: event.status,
      };
      const tasks = [...state.tasks];
      if (idx >= 0) tasks[idx] = step;
      else tasks.push(step);
      return { ...state, tasks: tasks.slice(-12) };
    }

    case 'task.aborted':
      return {
        ...state,
        agentState: 'idle',
        error: `Task aborted: ${event.reason}`,
        tasks: state.tasks.map((t) =>
          t.status === 'running' ? { ...t, status: 'failed' } : t,
        ),
      };

    case 'answer':
      return {
        ...state,
        answer: { speech: event.speech, render: event.render },
        agentState: 'idle',
      };

    case 'approval.request':
      return {
        ...state,
        approval: { id: event.id, description: event.description },
      };

    case 'browser.state':
      return {
        ...state,
        browser: {
          connected: event.connected,
          url: event.url,
          title: event.title,
        },
      };

    case 'error':
      return { ...state, error: event.message };

    default:
      return state;
  }
}

/** Resolve the single orb state from its inputs. Voice activity wins over agent activity. */
export function deriveOrbState(s: HudState): OrbState {
  if (s.voiceMode === 'speaking') return 'speaking';
  if (s.voiceMode === 'listening') return 'listening';
  if (s.agentState === 'acting') return 'acting';
  if (s.agentState === 'thinking') return 'thinking';
  return 'idle';
}

interface HudContextValue {
  state: HudState;
  orbState: OrbState;
  socket: SocketStatus;
  send: (cmd: ClientCommand) => void;
  dispatch: (action: Action) => void;
  /** Send a query to the agent and resolve with its answer. Used by the voice ask_agent tool. */
  ask: (query: string) => Promise<AskResult>;
}

const HudContext = createContext<HudContextValue | null>(null);

const ASK_TIMEOUT_MS = 90_000;

export function HudProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  // FIFO of ask() resolvers, settled by incoming 'answer' events (one question at a time
  // in a voice conversation, so ordering is well-defined).
  const pendingAsks = useRef<((r: AskResult) => void)[]>([]);

  const onEvent = useCallback((event: ServerEvent) => {
    if (event.type === 'answer') {
      const resolve = pendingAsks.current.shift();
      resolve?.({ speech: event.speech, render: event.render });
    }
    dispatch({ kind: 'server', event });
  }, []);

  const { status: socket, send } = useAgentSocket(onEvent);

  const ask = useCallback(
    (query: string) =>
      new Promise<AskResult>((resolve) => {
        let settled = false;
        const done = (r: AskResult) => {
          if (settled) return;
          settled = true;
          resolve(r);
        };
        pendingAsks.current.push(done);
        send({ type: 'ask', query });
        // Never let the voice tool hang forever if the sidecar goes silent.
        setTimeout(
          () =>
            done({
              speech: "Sorry, that took too long and I've stopped. Try again.",
            }),
          ASK_TIMEOUT_MS,
        );
      }),
    [send],
  );

  const value = useMemo<HudContextValue>(
    () => ({
      state,
      orbState: deriveOrbState(state),
      socket,
      send,
      dispatch,
      ask,
    }),
    [state, socket, send, ask],
  );

  return <HudContext.Provider value={value}>{children}</HudContext.Provider>;
}

export function useHud(): HudContextValue {
  const ctx = useContext(HudContext);
  if (!ctx) throw new Error('useHud must be used within <HudProvider>');
  return ctx;
}
