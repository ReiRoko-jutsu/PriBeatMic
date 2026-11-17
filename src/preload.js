'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pribeatmic', {
  saveWav: (name, data) => ipcRenderer.invoke('save-wav', { name, data }),
});
