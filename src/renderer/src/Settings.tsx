import { useEffect, useState } from 'react';

const MODELS = [
  { id: 'openai/gpt-4o-mini', label: 'GPT-4o Mini (recommended)' },
  { id: 'anthropic/claude-3-5-haiku', label: 'Claude 3.5 Haiku' },
  { id: 'google/gemini-flash-1.5', label: 'Gemini Flash 1.5' },
  { id: 'openai/gpt-4o', label: 'GPT-4o' },
  { id: '__custom__', label: 'Custom model ID…' },
];

interface SettingsData {
  hotkey: string;
  model: string;
  hasApiKey: boolean;
}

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
      if (isKnown) {
        setModel(s.model);
      } else {
        setModel('__custom__');
        setCustomModel(s.model);
      }
    });
  }, []);

  function handleSave(): void {
    const finalModel = model === '__custom__' ? customModel.trim() : model;
    window.api.saveSettings({
      apiKey: apiKey || undefined,
      model: finalModel,
      hotkey,
    }).then(() => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      setApiKey('');
      if (data) setData({ ...data, hasApiKey: true });
    });
  }

  const containerStyle: React.CSSProperties = {
    padding: '24px',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    background: 'var(--bg, #ffffff)',
    minHeight: '100vh',
  };

  const labelStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    fontSize: '13px',
    fontWeight: 500,
    color: 'inherit',
  };

  const inputStyle: React.CSSProperties = {
    padding: '8px 10px',
    border: '1px solid #d1d1d6',
    borderRadius: '8px',
    fontSize: '14px',
    outline: 'none',
    background: '#f5f5f7',
    color: 'inherit',
    width: '100%',
  };

  const btnStyle: React.CSSProperties = {
    padding: '9px 20px',
    borderRadius: '8px',
    border: 'none',
    background: '#007aff',
    color: '#fff',
    fontSize: '14px',
    fontWeight: 600,
    cursor: 'pointer',
    alignSelf: 'flex-start',
  };

  return (
    <div style={containerStyle}>
      <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Text Enhancer Settings</h2>

      <label style={labelStyle}>
        OpenRouter API Key
        <input
          type="password"
          style={inputStyle}
          placeholder={data?.hasApiKey ? '••••••••  (saved)' : 'sk-or-v1-...'}
          value={apiKey}
          onChange={e => setApiKey(e.target.value)}
        />
      </label>

      <label style={labelStyle}>
        Model
        <select
          style={inputStyle}
          value={model}
          onChange={e => setModel(e.target.value)}
        >
          {MODELS.map(m => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>
      </label>

      {model === '__custom__' && (
        <label style={labelStyle}>
          Custom Model ID
          <input
            type="text"
            style={inputStyle}
            placeholder="e.g. meta-llama/llama-3-8b-instruct"
            value={customModel}
            onChange={e => setCustomModel(e.target.value)}
          />
        </label>
      )}

      <label style={labelStyle}>
        Hotkey
        <input
          type="text"
          style={inputStyle}
          value={hotkey}
          onChange={e => setHotkey(e.target.value)}
          placeholder="e.g. Option+Space"
        />
      </label>

      <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
        <button style={btnStyle} onClick={handleSave}>
          {saved ? 'Saved ✓' : 'Save'}
        </button>
        <button
          style={{ ...btnStyle, background: '#636366' }}
          onClick={() => window.api.openAccessibilitySettings()}
        >
          Open Accessibility Settings
        </button>
      </div>
    </div>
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
