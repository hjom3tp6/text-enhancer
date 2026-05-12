import { useEffect, useState } from 'react';

const MODELS = [
  { id: 'openai/gpt-4o-mini',          label: 'GPT-4o Mini (recommended)' },
  { id: 'anthropic/claude-3-5-haiku',  label: 'Claude 3.5 Haiku' },
  { id: 'google/gemini-flash-1.5',     label: 'Gemini Flash 1.5' },
  { id: 'openai/gpt-4o',              label: 'GPT-4o' },
  { id: '__custom__',                  label: 'Custom model ID…' },
];

interface SettingsData { hotkey: string; model: string; hasApiKey: boolean }

export default function Settings(): JSX.Element {
  const [data, setData] = useState<SettingsData | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('openai/gpt-4o-mini');
  const [customModel, setCustomModel] = useState('');
  const [hotkey, setHotkey] = useState('Option+Space');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    window.api.getSettings().then((s: SettingsData) => {
      setData(s);
      setHotkey(s.hotkey);
      const isKnown = MODELS.some(m => m.id === s.model && m.id !== '__custom__');
      if (isKnown) { setModel(s.model); }
      else { setModel('__custom__'); setCustomModel(s.model); }
    });
  }, []);

  function handleSave(): void {
    const finalModel = model === '__custom__' ? customModel.trim() : model;
    window.api.saveSettings({ apiKey: apiKey || undefined, model: finalModel, hotkey }).then(() => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      setApiKey('');
      if (data) setData({ ...data, hasApiKey: true });
    });
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg)',
      color: 'var(--fg)',
      fontFamily: 'var(--font)',
      padding: '20px 22px',
      display: 'flex',
      flexDirection: 'column',
      gap: '0',
      position: 'relative',
      overflow: 'hidden',
    }}>

      {/* Background grid */}
      <div style={{
        position: 'absolute',
        inset: 0,
        backgroundImage:
          'linear-gradient(rgba(0,255,157,0.03) 1px, transparent 1px), ' +
          'linear-gradient(90deg, rgba(0,255,157,0.03) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
        pointerEvents: 'none',
      }} />

      {/* Header */}
      <div style={{ marginBottom: '18px' }}>
        <div style={{ fontSize: '10px', color: 'var(--fg-dim)', letterSpacing: '0.12em', marginBottom: '4px' }}>
          TEXT_ENHANCER :: v2.0 :: CONFIG
        </div>
        <div style={{
          fontSize: '16px',
          fontWeight: 700,
          color: 'var(--accent)',
          letterSpacing: '0.06em',
          textShadow: '0 0 12px rgba(0,255,157,0.4)',
        }}>
          ▸ SYSTEM CONFIGURATION
        </div>
        <div style={{ marginTop: '8px', height: '1px', background: 'var(--border)' }} />
      </div>

      {/* Fields */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', flex: 1 }}>

        <Field label="API_KEY" hint="openrouter.ai">
          <TermInput
            type="password"
            placeholder={data?.hasApiKey ? '••••••••  (key saved)' : 'sk-or-v1-...'}
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
          />
        </Field>

        <Field label="MODEL" hint="inference provider">
          <TermSelect value={model} onChange={e => setModel(e.target.value)}>
            {MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </TermSelect>
        </Field>

        {model === '__custom__' && (
          <Field label="CUSTOM_MODEL_ID" hint="e.g. meta-llama/llama-3-8b-instruct">
            <TermInput
              type="text"
              placeholder="provider/model-name"
              value={customModel}
              onChange={e => setCustomModel(e.target.value)}
            />
          </Field>
        )}

        <Field label="HOTKEY" hint="global shortcut">
          <TermInput
            type="text"
            value={hotkey}
            onChange={e => setHotkey(e.target.value)}
            placeholder="Option+Space"
          />
        </Field>

      </div>

      {/* Divider */}
      <div style={{ margin: '14px 0 12px', height: '1px', background: 'var(--border)' }} />

      {/* Action buttons */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <TermButton accent onClick={handleSave}>
          {saved ? '✓ CONFIG WRITTEN' : '> WRITE CONFIG' }
        </TermButton>
        <TermButton onClick={() => window.api.openAccessibilitySettings()}>
          {'> ACCESSIBILITY'}
        </TermButton>
      </div>
    </div>
  );
}

/* ── Sub-components ── */

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
        <span style={{
          fontSize: '10px',
          fontWeight: 700,
          color: 'var(--accent)',
          letterSpacing: '0.1em',
        }}>
          {label}
        </span>
        {hint && (
          <span style={{ fontSize: '10px', color: 'var(--fg-dim)', letterSpacing: '0.04em' }}>
            // {hint}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

const inputBase: React.CSSProperties = {
  width: '100%',
  padding: '6px 10px',
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: '2px',
  color: 'var(--fg-bright)',
  fontFamily: 'var(--font)',
  fontSize: '12px',
  letterSpacing: '0.03em',
  outline: 'none',
  caretColor: 'var(--accent)',
  transition: 'border-color 0.12s, box-shadow 0.12s',
};

function TermInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      style={{ ...inputBase, ...props.style }}
      onFocus={e => { e.target.style.borderColor = 'rgba(0,255,157,0.55)'; e.target.style.boxShadow = '0 0 8px rgba(0,255,157,0.25)'; }}
      onBlur={e => { e.target.style.borderColor = 'var(--border)'; e.target.style.boxShadow = 'none'; }}
    />
  );
}

function TermSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      style={{
        ...inputBase,
        cursor: 'pointer',
        appearance: 'none',
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%2300ff9d'/%3E%3C/svg%3E")`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'right 10px center',
        paddingRight: '28px',
        ...props.style,
      }}
      onFocus={e => { (e.target as HTMLElement).style.borderColor = 'rgba(0,255,157,0.55)'; (e.target as HTMLElement).style.boxShadow = '0 0 8px rgba(0,255,157,0.25)'; }}
      onBlur={e => { (e.target as HTMLElement).style.borderColor = 'var(--border)'; (e.target as HTMLElement).style.boxShadow = 'none'; }}
    />
  );
}

function TermButton({ children, onClick, accent }: { children: React.ReactNode; onClick?: () => void; accent?: boolean }) {
  return (
    <button
      onClick={onClick}
      style={{
        fontFamily: 'var(--font)',
        fontSize: '11px',
        fontWeight: 700,
        letterSpacing: '0.08em',
        padding: '5px 14px',
        border: accent ? '1px solid var(--accent)' : '1px solid var(--fg-dim)',
        borderRadius: '2px',
        background: accent ? 'var(--accent-dim)' : 'transparent',
        color: accent ? 'var(--accent)' : 'var(--fg-dim)',
        cursor: 'pointer',
        boxShadow: accent ? '0 0 8px rgba(0,255,157,0.25)' : 'none',
        transition: 'all 0.12s',
      }}
      onMouseEnter={e => {
        const el = e.currentTarget;
        el.style.borderColor = 'var(--accent)';
        el.style.color = 'var(--accent)';
        el.style.boxShadow = '0 0 10px rgba(0,255,157,0.35)';
      }}
      onMouseLeave={e => {
        const el = e.currentTarget;
        el.style.borderColor = accent ? 'var(--accent)' : 'var(--fg-dim)';
        el.style.color = accent ? 'var(--accent)' : 'var(--fg-dim)';
        el.style.boxShadow = accent ? '0 0 8px rgba(0,255,157,0.25)' : 'none';
      }}
    >
      {children}
    </button>
  );
}

declare global {
  interface Window {
    api: {
      getSettings: () => Promise<{ hotkey: string; model: string; hasApiKey: boolean }>;
      saveSettings: (data: { apiKey?: string; model: string; hotkey: string }) => Promise<void>;
      openAccessibilitySettings: () => Promise<void>;
      onToast: (cb: (payload: { status: string; message: string }) => void) => () => void;
    };
  }
}
