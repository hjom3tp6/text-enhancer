import { useEffect, useRef, useState } from 'react';

interface ModeConfig {
  id: string;
  label: string;
  placeholder: string;
  enabled: boolean;
}

declare global {
  interface Window {
    api: {
      submitInput: (text: string, mode: string) => void;
      cancelInput: () => void;
      setInputMode: (mode: string) => void;
      onInputReset: (cb: () => void) => () => void;
      getModes: () => Promise<{ modes: ModeConfig[]; defaultMode: string }>;
    };
  }
}

export default function InputBox(): JSX.Element {
  const [text, setText] = useState('');
  const [availableModes, setAvailableModes] = useState<ModeConfig[]>([]);
  const [mode, setMode] = useState<string>('correct');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function applyModes(modes: ModeConfig[], defaultMode: string): void {
    const enabled = modes.filter(m => m.enabled);
    setAvailableModes(enabled);
    const active = enabled.some(m => m.id === defaultMode) ? defaultMode : enabled[0]?.id ?? '';
    selectMode(active);
  }

  // Tells main which mode is active so it can pre-warm the matching Claude process.
  function selectMode(id: string): void {
    setMode(id);
    if (id) window.api.setInputMode(id);
  }

  useEffect(() => {
    window.api.getModes().then(({ modes, defaultMode }) => {
      applyModes(modes, defaultMode);
    });
    textareaRef.current?.focus();
  }, []);

  useEffect(() => {
    return window.api.onInputReset(() => {
      window.api.getModes().then(({ modes, defaultMode }) => {
        applyModes(modes, defaultMode);
      });
      setText('');
      setTimeout(() => textareaRef.current?.focus(), 0);
    });
  }, []);

  function cycleMode(): void {
    if (availableModes.length === 0) return;
    const idx = availableModes.findIndex(m => m.id === mode);
    const next = availableModes[(idx + 1) % availableModes.length];
    selectMode(next.id);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>): void {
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

  function submit(): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    window.api.submitInput(trimmed, mode);
  }

  const currentMode = availableModes.find(m => m.id === mode);
  const placeholder = currentMode?.placeholder ?? '';

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      padding: '10px 12px 11px',
      gap: '7px',
      background: 'var(--bg)',
      WebkitAppRegion: 'drag',
    } as React.CSSProperties}>

      {/* ── Top bar ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        WebkitAppRegion: 'no-drag',
      } as React.CSSProperties}>

        {/* Mode buttons */}
        {availableModes.map(m => (
          <button
            key={m.id}
            onClick={() => { selectMode(m.id); textareaRef.current?.focus(); }}
            style={{
              fontFamily: 'var(--font)',
              fontSize: '11px',
              letterSpacing: '0.08em',
              fontWeight: 700,
              padding: '3px 10px',
              border: mode === m.id
                ? '1px solid var(--accent)'
                : '1px solid var(--fg-dim)',
              background: mode === m.id ? 'var(--accent-dim)' : 'transparent',
              color: mode === m.id ? 'var(--accent)' : 'var(--fg-dim)',
              cursor: 'pointer',
              borderRadius: '2px',
              boxShadow: mode === m.id ? 'var(--glow)' : 'none',
              transition: 'all 0.12s',
            }}
          >
            {mode === m.id && <span style={{ marginRight: '4px', animation: 'blink 1.2s step-end infinite' }}>▶</span>}
            {m.label}
          </button>
        ))}

        {/* Hint */}
        <span style={{
          marginLeft: 'auto',
          fontSize: '10px',
          color: 'var(--fg-dim)',
          letterSpacing: '0.06em',
          fontFamily: 'var(--font)',
        }}>
          [TAB] switch · [ESC] quit
        </span>
      </div>

      {/* ── Textarea ── */}
      <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column' }}>
        {/* Prompt prefix */}
        <span style={{
          position: 'absolute',
          top: '9px',
          left: '10px',
          color: 'var(--accent)',
          fontSize: '12px',
          fontFamily: 'var(--font)',
          pointerEvents: 'none',
          zIndex: 1,
          opacity: 0.8,
        }}>
          &gt;_
        </span>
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
            borderRadius: '2px',
            padding: '8px 10px 8px 32px',
            fontSize: '13px',
            fontFamily: 'var(--font)',
            background: 'var(--surface)',
            color: 'var(--fg-bright)',
            outline: 'none',
            lineHeight: 1.6,
            letterSpacing: '0.02em',
            WebkitAppRegion: 'no-drag',
            caretColor: 'var(--accent)',
            transition: 'border-color 0.15s, box-shadow 0.15s',
          } as React.CSSProperties}
          onFocus={e => {
            e.target.style.borderColor = 'var(--border-hi)';
            e.target.style.boxShadow = 'var(--glow)';
          }}
          onBlur={e => {
            e.target.style.borderColor = 'var(--border)';
            e.target.style.boxShadow = 'none';
          }}
        />
      </div>

      {/* ── Bottom bar ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        justifyContent: 'flex-end',
        WebkitAppRegion: 'no-drag',
      } as React.CSSProperties}>
        <span style={{ color: 'var(--fg-dim)', fontSize: '10px', marginRight: 'auto' }}>
          {text.length > 0 ? `${text.length} chars` : ''}
        </span>
        <button
          onClick={() => window.api.cancelInput()}
          style={{
            fontFamily: 'var(--font)',
            fontSize: '11px',
            letterSpacing: '0.06em',
            padding: '3px 10px',
            border: '1px solid var(--fg-dim)',
            borderRadius: '2px',
            background: 'transparent',
            color: 'var(--fg-dim)',
            cursor: 'pointer',
          }}
        >
          [CANCEL]
        </button>
        <button
          onClick={submit}
          disabled={!text.trim()}
          style={{
            fontFamily: 'var(--font)',
            fontSize: '11px',
            letterSpacing: '0.08em',
            fontWeight: 700,
            padding: '3px 14px',
            border: text.trim() ? '1px solid var(--accent)' : '1px solid var(--fg-dim)',
            borderRadius: '2px',
            background: text.trim() ? 'var(--accent-dim)' : 'transparent',
            color: text.trim() ? 'var(--accent)' : 'var(--fg-dim)',
            cursor: text.trim() ? 'pointer' : 'default',
            boxShadow: text.trim() ? 'var(--glow)' : 'none',
          }}
        >
          &gt; {currentMode?.label ?? mode.toUpperCase()} ↵
        </button>
      </div>
    </div>
  );
}
