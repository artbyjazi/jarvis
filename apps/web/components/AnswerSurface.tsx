'use client';

/**
 * The answer surface. The spoken answer is deliberately short and free of URLs/IDs; the
 * structured `render` payload lands here where it can be read and clicked (PRD §4).
 */
import { useHud } from '@/lib/hud';
import type { RenderPayload } from '@jarvis/shared';

export function AnswerSurface() {
  const { state } = useHud();
  const answer = state.answer;

  return (
    <div className="panel" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
        <span className="label">answer</span>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
        {!answer && (
          <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>
            — ask something —
          </span>
        )}
        {answer && (
          <div style={{ display: 'grid', gap: 14 }}>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: 'var(--text)' }}>
              {answer.speech}
            </p>
            {answer.render && <Render payload={answer.render} />}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Minimal inline markdown: **bold** and `code`. Deliberately tiny — the render payload is
 * short structured prose, not a document, so a full markdown engine would be overkill.
 */
function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} style={{ color: 'var(--text)' }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} style={{ color: 'var(--green)', fontSize: 12 }}>
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function Render({ payload }: { payload: RenderPayload }) {
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {payload.title && (
        <div className="label" style={{ color: 'var(--cyan)' }}>
          {payload.title}
        </div>
      )}

      {payload.markdown && (
        <div style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-dim)', whiteSpace: 'pre-wrap' }}>
          {renderInline(payload.markdown)}
        </div>
      )}

      {payload.code && (
        <pre
          style={{
            margin: 0,
            padding: 12,
            background: 'var(--bg-panel-solid)',
            border: '1px solid var(--border)',
            overflow: 'auto',
            fontSize: 12,
            color: 'var(--green)',
          }}
        >
          <code>{payload.code.content}</code>
        </pre>
      )}

      {payload.table && (
        <div style={{ overflow: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', fontSize: 12, width: '100%' }}>
            <thead>
              <tr>
                {payload.table.columns.map((c, i) => (
                  <th
                    key={i}
                    style={{
                      textAlign: 'left',
                      padding: '6px 10px',
                      borderBottom: '1px solid var(--border-strong)',
                      color: 'var(--text-dim)',
                    }}
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {payload.table.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      style={{ padding: '6px 10px', borderBottom: '1px solid var(--border)' }}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {payload.links && payload.links.length > 0 && (
        <div style={{ display: 'grid', gap: 6 }}>
          {payload.links.map((l, i) => (
            <a key={i} href={l.url} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>
              → {l.label}
            </a>
          ))}
        </div>
      )}

      {payload.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={payload.imageUrl}
          alt={payload.title ?? 'screenshot'}
          style={{ maxWidth: '100%', border: '1px solid var(--border)' }}
        />
      )}
    </div>
  );
}
