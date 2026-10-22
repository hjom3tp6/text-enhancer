import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('api', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (data: { apiKey?: string; provider: string; model: string; claudeModel: string; hotkey: string }) =>
    ipcRenderer.invoke('settings:save', data),
  getClaudeStatus: () => ipcRenderer.invoke('claude:status'),
  claudeLogin: () => ipcRenderer.invoke('claude:login'),
  claudeLogout: () => ipcRenderer.invoke('claude:logout'),
  getClaudeModels: () => ipcRenderer.invoke('claude:models'),
  openAccessibilitySettings: () => ipcRenderer.invoke('permissions:openSettings'),
  openConfigDir: () => ipcRenderer.invoke('config:openDir'),
  getModes: () => ipcRenderer.invoke('modes:get'),
  saveModes: (data: {
    modes: unknown[];
    defaultMode: string;
    prompts: Record<string, string>;
    deletedModeIds?: string[];
  }) => ipcRenderer.invoke('modes:save', data),
  onToast: (cb: (payload: { status: string; message: string }) => void) => {
    ipcRenderer.on('toast', (_event, payload) => cb(payload));
    return () => ipcRenderer.removeAllListeners('toast');
  },
  onInputReset: (cb: () => void) => {
    ipcRenderer.on('input:reset', () => cb());
    return () => ipcRenderer.removeAllListeners('input:reset');
  },
  submitInput: (text: string, mode: string) => ipcRenderer.invoke('input:submit', text, mode),
  setInputMode: (mode: string) => ipcRenderer.invoke('input:mode', mode),
  cancelInput: () => ipcRenderer.invoke('input:cancel'),
});
