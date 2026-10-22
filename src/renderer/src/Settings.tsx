import { useEffect, useState } from 'react';

const MODELS = [
  { id: 'google/gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite (default)' },
  { id: 'google/gemini-2.5-flash',      label: 'Gemini 2.5 Flash' },
  { id: 'openai/gpt-4o-mini',           label: 'GPT-4o Mini' },
  { id: '__custom__',                   label: 'Custom model ID…' },
];

const CLAUDE_MODELS = [
  { id: 'haiku',  label: 'Haiku (fastest)' },
  { id: 'sonnet', label: 'Sonnet' },
  { id: 'opus',   label: 'Opus' },
];

type Provider = 'openrouter' | 'claude';

interface ClaudeStatus {
  installed: boolean;
  loggedIn: boolean;
  authMethod?: string;
  email?: string;
  orgName?: string;
  subscriptionType?: string;
  error?: string;
}

interface ClaudeModelInfo { value: string; displayName: string; description: string }

interface ModeConfig {
  id: string;
  label: string;
  placeholder: string;
  enabled: boolean;
  isBuiltIn: boolean;
}

interface NewModeForm {
  label: string;
  placeholder: string;
  prompt: string;
}

interface SettingsData { hotkey: string; provider: Provider; model: string; claudeModel: string; hasApiKey: boolean }

declare global {
  interface Window {
    api: {
      getSettings: () => Promise<SettingsData>;
      saveSettings: (data: { apiKey?: string; provider: Provider; model: string; claudeModel: string; hotkey: string }) => Promise<void>;
      getClaudeStatus: () => Promise<ClaudeStatus>;
      claudeLogin: () => Promise<void>;
      claudeLogout: () => Promise<void>;
      getClaudeModels: () => Promise<ClaudeModelInfo[]>;
      openAccessibilitySettings: () => Promise<void>;
      openConfigDir: () => Promise<void>;
      getModes: () => Promise<{ modes: ModeConfig[]; defaultMode: string; prompts: Record<string, string>; defaultPrompts: Record<string, string> }>;
      saveModes: (data: { modes: ModeConfig[]; defaultMode: string; prompts: Record<string, string>; deletedModeIds?: string[] }) => Promise<void>;
      onToast: (cb: (payload: { status: string; message: string }) => void) => () => void;
    };
  }
}

export default function Settings(): JSX.Element {
  const [data, setData] = useState<SettingsData | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('google/gemini-2.5-flash-lite');
  const [customModel, setCustomModel] = useState('');
  const [provider, setProvider] = useState<Provider>('openrouter');
  const [claudeModels, setClaudeModels] = useState(CLAUDE_MODELS);
  const [claudeModel, setClaudeModel] = useState('haiku');
  const [claudeCustomModel, setClaudeCustomModel] = useState('');
  const [claudeStatus, setClaudeStatus] = useState<ClaudeStatus | null>(null);
  const [claudeBusy, setClaudeBusy] = useState<'status' | 'login' | 'logout' | 'models' | null>(null);
  const [claudeError, setClaudeError] = useState('');
  const [hotkey, setHotkey] = useState('Option+Space');
  const [saved, setSaved] = useState(false);

  const [modes, setModes] = useState<ModeConfig[]>([]);
  const [defaultMode, setDefaultMode] = useState<string>('correct');
  const [expandedModeId, setExpandedModeId] = useState<string | null>(null);
  const [newModeForm, setNewModeForm] = useState<NewModeForm | null>(null);
  const [prompts, setPrompts] = useState<Record<string, string>>({});
  const [defaultPrompts, setDefaultPrompts] = useState<Record<string, string>>({});
  const [deletedModeIds, setDeletedModeIds] = useState<string[]>([]);

  useEffect(() => {
    window.api.getSettings().then((s: SettingsData) => {
      setData(s);
      setHotkey(s.hotkey);
      const isKnown = MODELS.some(m => m.id === s.model && m.id !== '__custom__');
      if (isKnown) { setModel(s.model); }
      else { setModel('__custom__'); setCustomModel(s.model); }
      setProvider(s.provider);
      if (CLAUDE_MODELS.some(m => m.id === s.claudeModel)) { setClaudeModel(s.claudeModel); }
      else { setClaudeModel('__custom__'); setClaudeCustomModel(s.claudeModel); }
    });
    window.api.getModes().then(({ modes: m, defaultMode: dm, prompts: p, defaultPrompts: dp }) => {
      setModes(m);
      setDefaultMode(dm);
      setPrompts(p);
      setDefaultPrompts(dp);
    });
  }, []);

  useEffect(() => {
    if (provider === 'claude' && claudeStatus === null) refreshClaudeStatus();
  }, [provider]);

  // Each CLI call spawns Claude Code, which can take a while — track one action at a time.
  function runClaudeAction<T>(kind: NonNullable<typeof claudeBusy>, action: () => Promise<T>): Promise<T | undefined> {
    setClaudeBusy(kind);
    setClaudeError('');
    return action()
      .catch((err: Error) => { setClaudeError(err.message.replace(/^Error invoking remote method '[^']+': /, '')); return undefined; })
      .finally(() => setClaudeBusy(null));
  }

  function refreshClaudeStatus(): void {
    runClaudeAction('status', () => window.api.getClaudeStatus()).then(s => { if (s) setClaudeStatus(s); });
  }

  function handleClaudeLogin(): void {
    runClaudeAction('login', () => window.api.claudeLogin()).then(refreshClaudeStatus);
  }

  function handleClaudeLogout(): void {
    runClaudeAction('logout', () => window.api.claudeLogout()).then(refreshClaudeStatus);
  }

  function handleLoadClaudeModels(): void {
    runClaudeAction('models', () => window.api.getClaudeModels()).then(list => {
      if (!list || list.length === 0) return;
      const loaded = list.map(m => ({ id: m.value, label: m.displayName }));
      setClaudeModels(loaded);
      const current = claudeModel === '__custom__' ? claudeCustomModel.trim() : claudeModel;
      if (loaded.some(m => m.id === current)) { setClaudeModel(current); }
      else { setClaudeModel('__custom__'); setClaudeCustomModel(current); }
    });
  }

  function handleSave(): void {
    const finalModel = model === '__custom__' ? customModel.trim() : model;
    const finalClaudeModel = claudeModel === '__custom__' ? claudeCustomModel.trim() : claudeModel;
    Promise.all([
      window.api.saveSettings({ apiKey: apiKey || undefined, provider, model: finalModel, claudeModel: finalClaudeModel, hotkey }),
      window.api.saveModes({ modes, defaultMode, prompts, deletedModeIds }),
    ]).then(() => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      setApiKey('');
      setDeletedModeIds([]);
      if (data) setData({ ...data, hasApiKey: true });
    });
  }

  function handleToggleEnabled(id: string): void {
    const enabledCount = modes.filter(m => m.enabled).length;
    setModes(prev => prev.map(m => {
      if (m.id !== id) return m;
      if (m.enabled && enabledCount <= 1) return m; // prevent disabling last
      const nowEnabled = !m.enabled;
      if (!nowEnabled && id === defaultMode) {
        const next = modes.find(x => x.id !== id && x.enabled);
        if (next) setDefaultMode(next.id);
      }
      return { ...m, enabled: nowEnabled };
    }));
  }

  function handleMoveMode(idx: number, dir: 'up' | 'down'): void {
    const next = [...modes];
    const swap = dir === 'up' ? idx - 1 : idx + 1;
    if (swap < 0 || swap >= next.length) return;
    [next[idx], next[swap]] = [next[swap], next[idx]];
    setModes(next);
  }

  function handleUpdateMode(id: string, updates: Partial<ModeConfig>): void {
    setModes(prev => prev.map(m => m.id === id ? { ...m, ...updates } : m));
  }

  function handleDeleteMode(id: string): void {
    setModes(prev => prev.filter(m => m.id !== id));
    setPrompts(prev => {
      const { [id]: _drop, ...rest } = prev;
      return rest;
    });
    setDeletedModeIds(prev => prev.includes(id) ? prev : [...prev, id]);
    if (id === defaultMode) {
      const first = modes.find(m => m.id !== id && m.enabled);
      if (first) setDefaultMode(first.id);
    }
    if (expandedModeId === id) setExpandedModeId(null);
  }

  function handleAddMode(): void {
    if (!newModeForm) return;
    const label = newModeForm.label.trim();
    if (!label) return;
    const id = `custom_${Date.now()}`;
    const newMode: ModeConfig = {
      id,
      label: label.toUpperCase(),
      placeholder: newModeForm.placeholder.trim() || label,
      enabled: true,
      isBuiltIn: false,
    };
    setModes(prev => [...prev, newMode]);
    setPrompts(prev => ({ ...prev, [id]: newModeForm.prompt.trim() }));
    setDeletedModeIds(prev => prev.filter(x => x !== id));
    setNewModeForm(null);
    setExpandedModeId(id);
  }

  return (
    <div style={{
      height: '100vh',
      background: 'var(--bg)',
      backgroundImage:
        'linear-gradient(rgba(0,255,157,0.03) 1px, transparent 1px), ' +
        'linear-gradient(90deg, rgba(0,255,157,0.03) 1px, transparent 1px)',
      backgroundSize: '24px 24px',
      color: 'var(--fg)',
      fontFamily: 'var(--font)',
      padding: '20px 22px',
      display: 'flex',
      flexDirection: 'column',
      gap: '0',
      boxSizing: 'border-box',
      overflowY: 'auto',
    } as React.CSSProperties}>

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
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

        <Field label="PROVIDER" hint="where requests go">
          <TermSelect value={provider} onChange={e => setProvider(e.target.value as Provider)}>
            <option value="openrouter">OpenRouter (API key)</option>
            <option value="claude">Claude subscription (Claude Code login)</option>
          </TermSelect>
        </Field>

        {provider === 'openrouter' && (<>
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
        </>)}

        {provider === 'claude' && (<>
          <Field label="CLAUDE_ACCOUNT" hint="via Claude Code CLI">
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 10px',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '2px',
              fontSize: '11px',
              letterSpacing: '0.03em',
            }}>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <ClaudeStatusText status={claudeStatus} busy={claudeBusy} />
              </span>
              {claudeStatus?.installed && !claudeStatus.loggedIn && (
                <MiniButton onClick={handleClaudeLogin} disabled={claudeBusy !== null} active title="Sign in with your Claude account in the browser">
                  LOGIN
                </MiniButton>
              )}
              {claudeStatus?.loggedIn && (
                <MiniButton onClick={handleClaudeLogout} disabled={claudeBusy !== null} title="Sign out of Claude Code (also signs out the CLI in your terminal)">
                  LOGOUT
                </MiniButton>
              )}
              <MiniButton onClick={refreshClaudeStatus} disabled={claudeBusy !== null} title="Refresh status">
                ↻
              </MiniButton>
            </div>
            {claudeError && (
              <div style={{ fontSize: '10px', color: 'rgba(255,80,80,0.8)', letterSpacing: '0.03em' }}>
                ✕ {claudeError}
              </div>
            )}
          </Field>

          <Field label="MODEL" hint="uses your Claude plan's usage limits">
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <TermSelect value={claudeModel} onChange={e => setClaudeModel(e.target.value)}>
                {claudeModels.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                <option value="__custom__">Custom model ID…</option>
              </TermSelect>
              <MiniButton onClick={handleLoadClaudeModels} disabled={claudeBusy !== null} title="Load the models available to your account">
                {claudeBusy === 'models' ? '…' : 'LOAD'}
              </MiniButton>
            </div>
          </Field>

          {claudeModel === '__custom__' && (
            <Field label="CUSTOM_MODEL_ID" hint="alias or full model ID">
              <TermInput
                type="text"
                placeholder="e.g. claude-sonnet-5-5"
                value={claudeCustomModel}
                onChange={e => setClaudeCustomModel(e.target.value)}
              />
            </Field>
          )}
        </>)}

        <Field label="HOTKEY" hint="global shortcut">
          <TermInput
            type="text"
            value={hotkey}
            onChange={e => setHotkey(e.target.value)}
            placeholder="Option+Space"
          />
        </Field>

      </div>

      {/* Modes section */}
      <div style={{ margin: '18px 0 0' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '10px' }}>
          <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)', letterSpacing: '0.1em' }}>
            MODES
          </span>
          <span style={{ fontSize: '10px', color: 'var(--fg-dim)', letterSpacing: '0.04em' }}>
            // input box modes · TAB cycles enabled modes
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {modes.map((m, idx) => (
            <div key={m.id}>
              {/* Mode row */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 8px',
                background: 'var(--surface)',
                border: expandedModeId === m.id ? '1px solid var(--border-hi)' : '1px solid var(--border)',
                borderRadius: expandedModeId === m.id ? '2px 2px 0 0' : '2px',
                transition: 'border-color 0.12s',
              }}>
                {/* Label */}
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  color: m.enabled ? 'var(--fg-bright)' : 'var(--fg-dim)',
                  flex: 1,
                  minWidth: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}>
                  {m.label}
                </span>

                {/* Default badge */}
                {defaultMode === m.id && (
                  <span style={{
                    fontSize: '9px',
                    letterSpacing: '0.08em',
                    color: 'var(--accent)',
                    border: '1px solid var(--accent)',
                    borderRadius: '2px',
                    padding: '1px 5px',
                    opacity: 0.8,
                  }}>
                    DEFAULT
                  </span>
                )}

                {/* Set default */}
                {defaultMode !== m.id && m.enabled && (
                  <MiniButton onClick={() => setDefaultMode(m.id)} title="Set as default">
                    ◎
                  </MiniButton>
                )}

                {/* Toggle enabled */}
                <MiniButton
                  onClick={() => handleToggleEnabled(m.id)}
                  active={m.enabled}
                  title={m.enabled ? 'Disable' : 'Enable'}
                >
                  {m.enabled ? 'ON' : 'OFF'}
                </MiniButton>

                {/* Move up */}
                <MiniButton onClick={() => handleMoveMode(idx, 'up')} disabled={idx === 0} title="Move up">
                  ▲
                </MiniButton>

                {/* Move down */}
                <MiniButton onClick={() => handleMoveMode(idx, 'down')} disabled={idx === modes.length - 1} title="Move down">
                  ▼
                </MiniButton>

                {/* Edit toggle */}
                <MiniButton
                  onClick={() => setExpandedModeId(prev => prev === m.id ? null : m.id)}
                  active={expandedModeId === m.id}
                  title="Edit"
                >
                  {expandedModeId === m.id ? 'DONE' : 'EDIT'}
                </MiniButton>

                {/* Reset to default (built-in only, shown when expanded) */}
                {m.isBuiltIn && expandedModeId === m.id && defaultPrompts[m.id] !== undefined && (
                  <MiniButton
                    onClick={() => setPrompts(prev => ({ ...prev, [m.id]: defaultPrompts[m.id] ?? '' }))}
                    title="Reset to default prompt"
                  >
                    RESET
                  </MiniButton>
                )}

                {/* Delete (custom only) */}
                {!m.isBuiltIn && (
                  <MiniButton onClick={() => handleDeleteMode(m.id)} danger title="Delete">
                    ✕
                  </MiniButton>
                )}
              </div>

              {/* Expanded editor */}
              {expandedModeId === m.id && (
                <div style={{
                  border: '1px solid var(--border-hi)',
                  borderTop: 'none',
                  borderRadius: '0 0 2px 2px',
                  padding: '10px 10px 12px',
                  background: 'rgba(0,255,157,0.02)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}>
                  <InlineField label="LABEL">
                    <TermInput
                      type="text"
                      value={m.label}
                      onChange={e => handleUpdateMode(m.id, { label: e.target.value.toUpperCase() })}
                      placeholder="MODE NAME"
                    />
                  </InlineField>
                  <InlineField label="PLACEHOLDER">
                    <TermInput
                      type="text"
                      value={m.placeholder}
                      onChange={e => handleUpdateMode(m.id, { placeholder: e.target.value })}
                      placeholder="hint text shown in input box"
                    />
                  </InlineField>
                  <InlineField label="PROMPT">
                    <textarea
                      value={prompts[m.id] ?? ''}
                      onChange={e => setPrompts(prev => ({ ...prev, [m.id]: e.target.value }))}
                      rows={5}
                      style={{
                        width: '100%',
                        padding: '6px 10px',
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: '2px',
                        color: 'var(--fg-bright)',
                        fontFamily: 'var(--font)',
                        fontSize: '11px',
                        letterSpacing: '0.02em',
                        outline: 'none',
                        caretColor: 'var(--accent)',
                        resize: 'vertical',
                        lineHeight: 1.5,
                        boxSizing: 'border-box',
                        transition: 'border-color 0.12s, box-shadow 0.12s',
                      }}
                      onFocus={e => { e.target.style.borderColor = 'rgba(0,255,157,0.55)'; e.target.style.boxShadow = '0 0 8px rgba(0,255,157,0.25)'; }}
                      onBlur={e => { e.target.style.borderColor = 'var(--border)'; e.target.style.boxShadow = 'none'; }}
                    />
                  </InlineField>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Add new mode */}
        {newModeForm === null ? (
          <button
            onClick={() => setNewModeForm({ label: '', placeholder: '', prompt: '' })}
            style={{
              marginTop: '8px',
              fontFamily: 'var(--font)',
              fontSize: '10px',
              letterSpacing: '0.08em',
              padding: '4px 10px',
              border: '1px dashed var(--fg-dim)',
              borderRadius: '2px',
              background: 'transparent',
              color: 'var(--fg-dim)',
              cursor: 'pointer',
              display: 'block',
              width: '100%',
              textAlign: 'left',
              transition: 'all 0.12s',
            }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)'; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--fg-dim)'; e.currentTarget.style.color = 'var(--fg-dim)'; }}
          >
            + ADD MODE
          </button>
        ) : (
          <div style={{
            marginTop: '8px',
            border: '1px solid var(--border-hi)',
            borderRadius: '2px',
            padding: '10px 10px 12px',
            background: 'rgba(0,255,157,0.02)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}>
            <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--accent)', letterSpacing: '0.1em', marginBottom: '2px' }}>
              NEW MODE
            </div>
            <InlineField label="LABEL">
              <TermInput
                type="text"
                value={newModeForm.label}
                onChange={e => setNewModeForm(f => f && { ...f, label: e.target.value })}
                placeholder="e.g. SUMMARIZE"
                autoFocus
              />
            </InlineField>
            <InlineField label="PLACEHOLDER">
              <TermInput
                type="text"
                value={newModeForm.placeholder}
                onChange={e => setNewModeForm(f => f && { ...f, placeholder: e.target.value })}
                placeholder="hint text for the input box (optional)"
              />
            </InlineField>
            <InlineField label="PROMPT">
              <textarea
                value={newModeForm.prompt}
                onChange={e => setNewModeForm(f => f && { ...f, prompt: e.target.value })}
                rows={5}
                placeholder="System prompt for this mode…"
                style={{
                  width: '100%',
                  padding: '6px 10px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: '2px',
                  color: 'var(--fg-bright)',
                  fontFamily: 'var(--font)',
                  fontSize: '11px',
                  letterSpacing: '0.02em',
                  outline: 'none',
                  caretColor: 'var(--accent)',
                  resize: 'vertical',
                  lineHeight: 1.5,
                  boxSizing: 'border-box',
                  transition: 'border-color 0.12s, box-shadow 0.12s',
                }}
                onFocus={e => { e.target.style.borderColor = 'rgba(0,255,157,0.55)'; e.target.style.boxShadow = '0 0 8px rgba(0,255,157,0.25)'; }}
                onBlur={e => { e.target.style.borderColor = 'var(--border)'; e.target.style.boxShadow = 'none'; }}
              />
            </InlineField>
            <div style={{ display: 'flex', gap: '6px' }}>
              <TermButton accent onClick={handleAddMode}>
                + CREATE
              </TermButton>
              <TermButton onClick={() => setNewModeForm(null)}>
                CANCEL
              </TermButton>
            </div>
          </div>
        )}
      </div>

      {/* Divider */}
      <div style={{ margin: '16px 0 12px', height: '1px', background: 'var(--border)' }} />

      {/* Action buttons */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <TermButton accent onClick={handleSave}>
          {saved ? '✓ CONFIG WRITTEN' : '> WRITE CONFIG' }
        </TermButton>
        <TermButton onClick={() => window.api.openAccessibilitySettings()}>
          {'> ACCESSIBILITY'}
        </TermButton>
        <TermButton onClick={() => window.api.openConfigDir()}>
          {'> OPEN CONFIG DIR'}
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

function ClaudeStatusText({ status, busy }: { status: ClaudeStatus | null; busy: string | null }) {
  if (busy === 'login') return <span style={{ color: 'var(--fg-dim)' }}>waiting for browser sign-in…</span>;
  if (busy === 'status' || busy === 'logout' || !status) return <span style={{ color: 'var(--fg-dim)' }}>checking…</span>;
  if (!status.installed) return <span style={{ color: 'rgba(255,80,80,0.8)' }}>✕ Claude Code CLI not installed</span>;
  if (!status.loggedIn) return <span style={{ color: 'var(--fg-dim)' }}>○ not logged in</span>;
  const plan = status.subscriptionType ? ` · ${status.subscriptionType}` : '';
  return (
    <span style={{ color: 'var(--fg-bright)' }}>
      <span style={{ color: 'var(--accent)' }}>●</span> {status.email ?? status.authMethod}{plan}
    </span>
  );
}

function InlineField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
      <span style={{ fontSize: '9px', fontWeight: 700, color: 'var(--fg-dim)', letterSpacing: '0.1em' }}>
        {label}
      </span>
      {children}
    </div>
  );
}

function MiniButton({
  children, onClick, active, danger, disabled, title,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        fontFamily: 'var(--font)',
        fontSize: '9px',
        letterSpacing: '0.06em',
        fontWeight: 700,
        padding: '2px 6px',
        border: `1px solid ${danger ? 'rgba(255,80,80,0.5)' : active ? 'var(--accent)' : 'var(--fg-dim)'}`,
        borderRadius: '2px',
        background: active && !danger ? 'var(--accent-dim)' : 'transparent',
        color: danger ? 'rgba(255,80,80,0.7)' : active ? 'var(--accent)' : 'var(--fg-dim)',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.3 : 1,
        transition: 'all 0.1s',
        flexShrink: 0,
      }}
    >
      {children}
    </button>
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
  boxSizing: 'border-box',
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
