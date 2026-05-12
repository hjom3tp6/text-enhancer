import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('api', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (data: { apiKey?: string; model: string; hotkey: string }) =>
    ipcRenderer.invoke('settings:save', data),
  openAccessibilitySettings: () => ipcRenderer.invoke('permissions:openSettings'),
  onToast: (cb: (payload: { status: string; message: string }) => void) => {
    ipcRenderer.on('toast', (_event, payload) => cb(payload));
    return () => ipcRenderer.removeAllListeners('toast');
  },
  submitInput: (text: string, mode: string) => ipcRenderer.invoke('input:submit', text, mode),
  cancelInput: () => ipcRenderer.invoke('input:cancel'),
});
