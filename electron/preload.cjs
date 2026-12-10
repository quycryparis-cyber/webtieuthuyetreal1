/**
 * ============================================================================
 * 🔌 ELECTRON PRELOAD — CẦU NỐI AN TOÀN TỚI NHÂN XỬ LÝ FILE NỘI BỘ MÁY TÍNH
 * ============================================================================
 * Phơi bày duy nhất API `window.NoirDesktopLocalEngine` với contextIsolation: true
 * để ĐăngLovePDF gọi LibreOffice / qpdf / Ghostscript cài sẵn trên máy tính.
 * ============================================================================
 */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('NoirDesktopLocalEngine', {
  isDesktopElectron: true,
  detectEngines: () => ipcRenderer.invoke('danglovepdf:detect-engines'),
  runLocalTool: (payload) => ipcRenderer.invoke('danglovepdf:run-local-tool', payload),
  resolveSystemFont: (payload) => ipcRenderer.invoke('fonts:resolveSystemFont', payload),
  investFetch: (payload) => ipcRenderer.invoke('invest:http-fetch', payload),
  geminiFetch: (payload) => ipcRenderer.invoke('gemini:http-fetch', payload),
  getMachineStorageInfo: () => ipcRenderer.invoke('system:getMachineStorageInfo'),
  launchGiongDangSidecar: () => ipcRenderer.invoke('giongdang:launch-sidecar'),
  applyDeltaUpdate: (payload) => ipcRenderer.invoke('ota:apply-delta-update', payload),
  getDefaultWorkspaceFolder: () => ipcRenderer.invoke('workspace:ensure-default-folder'),
  onExitConfirmRequest: (cb) => {
    if (typeof cb !== 'function') return;
    ipcRenderer.removeAllListeners('app:request-exit-confirm');
    ipcRenderer.on('app:request-exit-confirm', () => cb());
  },
  approveExitClose: () => ipcRenderer.invoke('app:approve-exit-close'),
});
