'use client';

/**
 * Voice layer — wraps ElevenLabs' ConversationProvider and bridges it to the HUD.
 *
 * Responsibilities:
 *  - Register the ONE client tool, `ask_agent`: the ElevenLabs agent calls this for anything
 *    requiring knowledge/action; we forward it to the sidecar via `ask()` and return the
 *    spoken answer. (PRD §3: the voice agent is a mouth + ears, the sidecar is the brain.)
 *  - Route voice callbacks into the HUD reducer: mode→orb, status/connect→connected,
 *    message→transcript, error→error.
 *  - `useVoice()` exposes connect/disconnect (mic permission needs a user gesture, so connect
 *    is called from a button) and the input/output volumes that drive the orb.
 */
import { useCallback, useState, type ReactNode } from 'react';
import {
  ConversationProvider,
  useConversationControls,
} from '@elevenlabs/react';
import { useHud } from './hud';
import { mintVoiceSession } from './api';

/** The ElevenLabs client tool passes whatever parameter the agent's tool schema defines. */
function extractQuery(params: Record<string, unknown>): string {
  const candidate =
    params.request ?? params.query ?? params.prompt ?? params.text ?? params.message;
  if (typeof candidate === 'string') return candidate;
  return JSON.stringify(params);
}

export function VoiceBridge({ children }: { children: ReactNode }) {
  const { dispatch, ask } = useHud();

  return (
    <ConversationProvider
      clientTools={{
        ask_agent: async (params) => {
          const query = extractQuery(params as Record<string, unknown>);
          const { speech } = await ask(query);
          return speech; // becomes the tool's return value → spoken by the agent
        },
      }}
      onModeChange={({ mode }) => dispatch({ kind: 'voiceMode', mode })}
      onStatusChange={({ status }) =>
        dispatch({ kind: 'voiceConnected', connected: status === 'connected' })
      }
      onConnect={() => dispatch({ kind: 'voiceConnected', connected: true })}
      onDisconnect={() => dispatch({ kind: 'voiceConnected', connected: false })}
      onMessage={({ source, message }) =>
        dispatch({
          kind: 'transcript',
          role: source === 'user' ? 'user' : 'agent',
          text: message,
          final: true,
        })
      }
      onError={(message) => dispatch({ kind: 'server', event: { type: 'error', message } })}
    >
      {children}
    </ConversationProvider>
  );
}

/** Clamp a raw volume reading into 0..1 for the orb. */
function norm(v: number): number {
  if (!Number.isFinite(v) || v < 0) return 0;
  return Math.min(1, v);
}

export function useVoice() {
  const { dispatch } = useHud();
  const controls = useConversationControls();
  const [connecting, setConnecting] = useState(false);

  const connect = useCallback(async () => {
    setConnecting(true);
    try {
      const { conversationToken } = await mintVoiceSession();
      // Private agent over WebRTC (PRD §3): token only, no agentId, connectionType webrtc.
      controls.startSession({ conversationToken, connectionType: 'webrtc' });
    } catch (err) {
      dispatch({ kind: 'server', event: { type: 'error', message: String(err) } });
    } finally {
      setConnecting(false);
    }
  }, [controls, dispatch]);

  const disconnect = useCallback(() => {
    controls.endSession();
  }, [controls]);

  const getInputVolume = useCallback(() => {
    try {
      return norm(controls.getInputVolume());
    } catch {
      return 0;
    }
  }, [controls]);

  const getOutputVolume = useCallback(() => {
    try {
      return norm(controls.getOutputVolume());
    } catch {
      return 0;
    }
  }, [controls]);

  return { connect, disconnect, connecting, getInputVolume, getOutputVolume };
}
