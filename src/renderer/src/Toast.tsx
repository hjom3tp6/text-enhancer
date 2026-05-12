import { useEffect, useState } from 'react';

type ToastStatus = 'processing' | 'success' | 'error';
interface ToastState { status: ToastStatus; message: string }

const STATUS_CONFIG: Record<ToastStatus, { prefix: string; color: string; glow: string }> = {
  processing: {
    prefix: 'PROC',
    color: 'var(--accent2, #00ccff)',
    glow: '0 0 12px rgba(0,204,255,0.4)',
  },
  success: {
    prefix: 'OK',
    color: 'var(--accent, #00ff9d)',
    glow: '0 0 12px rgba(0,255,157,0.4)',
  },
  error: {
    prefix: 'ERR',
    color: 'var(--error, #ff4060)',
    glow: '0 0 12px rgba(255,64,96,0.4)',
  },
};

export default function Toast(): JSX.Element {
  const [state, setState] = useState<ToastState>({ status: 'processing', message: 'Processing…' });

  useEffect(() => {
    const unsubscribe = window.api.onToast((payload) => {
      setState({ status: payload.status as ToastStatus, message: payload.message });
    });
    return unsubscribe;
  }, []);

  const cfg = STATUS_CONFIG[state.status];

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '0 14px',
      height: '100vh',
      background: 'var(--bg, #080b08)',
      fontFamily: "'JetBrains Mono', 'Fira Code', 'SF Mono', 'Menlo', monospace",
      userSelect: 'none',
      WebkitUserSelect: 'none',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Left glow bar */}
      <div style={{
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: '2px',
        background: cfg.color,
        boxShadow: cfg.glow,
      }} />

      {/* Status badge */}
      <span style={{
        fontSize: '10px',
        fontWeight: 700,
        letterSpacing: '0.12em',
        color: cfg.color,
        border: `1px solid ${cfg.color}`,
        borderRadius: '2px',
        padding: '1px 5px',
        boxShadow: cfg.glow,
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}>
        {state.status === 'processing' && (
          <span style={{
            display: 'inline-block',
            marginRight: '4px',
            animation: 'spin 1s linear infinite',
          }}>◌</span>
        )}
        {cfg.prefix}
      </span>

      {/* Separator */}
      <span style={{ color: 'rgba(255,255,255,0.15)', fontSize: '11px' }}>│</span>

      {/* Message */}
      <span style={{
        fontSize: '12px',
        color: cfg.color === 'var(--accent, #00ff9d)'
          ? 'var(--fg-bright, #d4ffd4)'
          : cfg.color === 'var(--error, #ff4060)'
          ? '#ffaaaa'
          : '#aaddff',
        letterSpacing: '0.04em',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}>
        {state.message}
      </span>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        body::after {
          content: '';
          position: fixed;
          inset: 0;
          background: repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.06) 2px, rgba(0,0,0,0.06) 4px);
          pointer-events: none;
          z-index: 9999;
        }
      `}</style>
    </div>
  );
}
