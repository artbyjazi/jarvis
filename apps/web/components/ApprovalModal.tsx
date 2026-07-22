'use client';

/**
 * Approval gate. When the agent asks to do something irreversible it emits approval.request
 * and BLOCKS. This modal is the only way the loop resumes — approve or deny sends the
 * decision back over the WS. Renders over the orb (PRD §7).
 */
import { useHud } from '@/lib/hud';

export function ApprovalModal() {
  const { state, send, dispatch } = useHud();
  const approval = state.approval;
  if (!approval) return null;

  const respond = (approved: boolean) => {
    send({ type: 'approval.respond', id: approval.id, approved });
    // Close the modal immediately; the sidecar drives the actual loop resume.
    dispatch({ kind: 'clearApproval' });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        background: 'rgba(2, 6, 10, 0.72)',
        backdropFilter: 'blur(3px)',
        zIndex: 50,
      }}
    >
      <div
        className="panel"
        style={{
          maxWidth: 460,
          padding: 24,
          display: 'grid',
          gap: 18,
          borderColor: 'var(--amber)',
          boxShadow: '0 0 40px rgba(255, 176, 32, 0.25)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: 'var(--amber)',
              boxShadow: '0 0 10px var(--amber)',
            }}
          />
          <span className="label" style={{ color: 'var(--amber)' }}>
            approval required
          </span>
        </div>

        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'var(--text)' }}>
          {approval.description}
        </p>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button
            onClick={() => respond(false)}
            style={{
              background: 'transparent',
              color: 'var(--text-dim)',
              border: '1px solid var(--border-strong)',
              padding: '10px 20px',
              fontSize: 12,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
            }}
          >
            deny
          </button>
          <button
            onClick={() => respond(true)}
            style={{
              background: 'var(--amber)',
              color: '#2a1a00',
              border: 'none',
              padding: '10px 20px',
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
            }}
          >
            approve
          </button>
        </div>
      </div>
    </div>
  );
}
