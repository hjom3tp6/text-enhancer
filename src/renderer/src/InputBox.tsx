import { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    api: {
      submitInput: (text: string) => void;
      cancelInput: () => void;
    };
  }
}

export default function InputBox(): JSX.Element {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      // isComposing = true means IME is still selecting characters; don't submit yet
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
    window.api.submitInput(trimmed);
  }

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      padding: '12px',
      boxSizing: 'border-box',
      background: 'var(--bg)',
      gap: '8px',
      WebkitAppRegion: 'drag',
    } as React.CSSProperties}>
      <textarea
        ref={textareaRef}
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Enter text to enhance… (Enter to submit, Shift+Enter for newline)"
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
      <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
        <button
          onClick={() => window.api.cancelInput()}
          style={{
            padding: '5px 14px',
            borderRadius: '5px',
            border: '1px solid var(--border)',
            background: 'transparent',
            color: 'var(--fg)',
            fontSize: '12px',
            cursor: 'pointer',
            WebkitAppRegion: 'no-drag',
          } as React.CSSProperties}
        >
          Cancel
        </button>
        <button
          onClick={submit}
          disabled={!text.trim()}
          style={{
            padding: '5px 14px',
            borderRadius: '5px',
            border: 'none',
            background: text.trim() ? '#007AFF' : '#888',
            color: '#fff',
            fontSize: '12px',
            cursor: text.trim() ? 'pointer' : 'default',
            WebkitAppRegion: 'no-drag',
          } as React.CSSProperties}
        >
          Enhance ↵
        </button>
      </div>
    </div>
  );
}
