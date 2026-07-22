'use client';

/** Live task steps along the bottom — the agent's work, made visible as it happens. */
import { useHud } from '@/lib/hud';
import type { TaskStepStatus } from '@jarvis/shared';

const statusColor: Record<TaskStepStatus, string> = {
  running: 'var(--cyan)',
  done: 'var(--green)',
  failed: 'var(--red)',
};

export function TaskStrip() {
  const { state } = useHud();

  return (
    <div
      className="panel"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 18,
        padding: '10px 16px',
        overflowX: 'auto',
        minHeight: 44,
      }}
    >
      <span className="label" style={{ flexShrink: 0 }}>
        tasks
      </span>
      {state.tasks.length === 0 && (
        <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>idle</span>
      )}
      {state.tasks.map((task) => (
        <div
          key={task.id}
          style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: statusColor[task.status],
              boxShadow:
                task.status === 'running' ? `0 0 8px ${statusColor[task.status]}` : 'none',
              animation: task.status === 'running' ? 'pulse 1.2s var(--ease) infinite' : 'none',
            }}
          />
          <span
            style={{
              fontSize: 12,
              color: task.status === 'failed' ? 'var(--red)' : 'var(--text-dim)',
              textDecoration: task.status === 'done' ? 'none' : 'none',
            }}
          >
            {task.label}
          </span>
        </div>
      ))}
      <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:0.3}}`}</style>
    </div>
  );
}
