import { useEffect, useRef, useState } from 'react';

type Mode = 'translate' | 'correct';

declare global {
  interface Window {
    api: {
      submitInput: (text: string, mode: string) => void;
      cancelInput: () => void;
    };
  }
}

const MODES: { id: Mode; label: string; placeholder: string }[] = [
  { id: 'translate', label: '🔄 Translate',  placeholder: 'Enter text to translate… (EN→繁中, 中→EN, mixed→EN)' },
  { id: 'correct',   label: '✓ Correct',    placeholder: 'Enter text to correct… (ZH→繁中, EN→EN)' },
];

export default function InputBox(): JSX.Element {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<Mode>('translate');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  function cycleMode() {
    setMode(prev => prev === 'translate' ? 'correct' : 'translate');
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Tab') {
      e.preventDefault();
      cycleMode();
    } else if (e.key === 'Enter' && !e.shiftKey) {
      if (e.nativeEvent.isComposing) return;
      e.preventDefault();
      submit();
    } else if (e.key === 'Escape') {
      window.api.cancelInput();
    }
  }

  function submit() {
    const trimmed = text.trim();
    if (!trimmed) return;
    window.api.submitInput(trimmed, mode);
  }

  const btnBase: React.CSSProperties = {
    padding: '4px 12px',
    borderRadius: '5px',
    fontSize: '12px',
    cursor: 'pointer',
    WebkitAppRegion: 'no-drag',
  } as React.CSSProperties;

  const placeholder = MODES.find(m => m.id === mode)?.placeholder ?? '';

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      padding: '10px 12px 12px',
      boxSizing: 'border-box',
      background: 'var(--bg)',
      gap: '8px',
      WebkitAppRegion: 'drag',
    } as React.CSSProperties}>

      {/* Mode selector */}
      <div style={{
        display: 'flex',
        gap: '6px',
        alignItems: 'center',
        WebkitAppRegion: 'no-drag',
      } as React.CSSProperties}>
        {MODES.map(m => (
          <button
            key={m.id}
            onClick={() => { setMode(m.id); textareaRef.current?.focus(); }}
            style={{
              ...btnBase,
              border: mode === m.id ? 'none' : '1px solid var(--border)',
              background: mode === m.id ? '#007AFF' : 'transparent',
              color: mode === m.id ? '#fff' : 'var(--fg)',
            }}
          >
            {m.label}
          </button>
        ))}
        <span style={{
          marginLeft: 'auto',
          fontSize: '11px',
          color: 'var(--border)',
          WebkitAppRegion: 'no-drag',
        } as React.CSSProperties}>
          Tab to switch
        </span>
      </div>

      <textarea
        ref={textareaRef}
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        style={{
          flex: 1,
          resize: 'none',
          border: '1px solid var(--border)',
          borderRadius: '6px',
          padding: '8px 10px',
          fontSize: '13px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          background: 'var(--input-bg)',
          color: 'var(--fg)',
          outline: 'none',
          lineHeight: 1.5,
          WebkitAppRegion: 'no-drag',
        } as React.CSSProperties}
      />

      {/* Action buttons */}
      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
        <button
          onClick={() => window.api.cancelInput()}
          style={{
            ...btnBase,
            border: '1px solid var(--border)',
            background: 'transparent',
            color: 'var(--fg)',
          }}
        >
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={!text.trim()}
          style={{
            ...btnBase,
            border: 'none',
            background: text.trim() ? '#007AFF' : '#888',
            color: '#fff',
            cursor: text.trim() ? 'pointer' : 'default',
          }}
        >
          {mode === 'translate' ? 'Translate' : 'Correct'} ↵
        </button>
      </div>
    </div>
  );
}
