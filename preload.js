const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', Object.freeze({
  openSubpageWindow: (payload) => ipcRenderer.send('open-subpage-window', payload),
  loadData: () => ipcRenderer.invoke('load-data'),
  saveData: (records) => ipcRenderer.invoke('save-data', records),
  exportCSV: (csvContent) => ipcRenderer.invoke('export-csv-dialog', csvContent),
  importCSV: () => ipcRenderer.invoke('import-csv-dialog')
}));
