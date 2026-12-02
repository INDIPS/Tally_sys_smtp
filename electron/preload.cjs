// Electron Preload Bridge (Context-Isolated)
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopBridge', {
  getWorkstationInfo: () => ipcRenderer.invoke('lan:get-workstation-info'),
});
