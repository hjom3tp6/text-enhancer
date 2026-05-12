import { useEffect, useState } from 'react';

type ToastStatus = 'processing' | 'success' | 'error';

interface ToastState {
  status: ToastStatus;
  message: string;
}

const STATUS_COLORS: Record<ToastStatus, string> = {
  processing: '#636366',
  success: '#34c759',
  error: '#ff3b30',
};

export default function Toast(): JSX.Element {
  const [state, setState] = useState<ToastState>({
    status: 'processing',
    message: 'Enhancing...',
  });

  useEffect(() => {
    const unsubscribe = window.api.onToast((payload) => {
      setState({ status: payload.status as ToastStatus, message: payload.message });
    });
    return unsubscribe;
  }, []);

  const bg = STATUS_COLORS[state.status];

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      padding: '10px 16px',
      background: bg,
      borderRadius: '12px',
      color: '#fff',
      fontSize: '14px',
      fontWeight: 500,
      userSelect: 'none',
      WebkitUserSelect: 'none',
      boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
      height: '44px',
    }}>
      {state.status === 'processing' && (
        <span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>⟳</span>
      )}
      <span>{state.message}</span>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
