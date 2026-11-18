'use strict';

const { app, BrowserWindow, ipcMain, dialog, session, systemPreferences } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

// Self-test mode: uses Chromium's fake microphone, runs hidden, prints a JSON
// result and exits. Used to verify the audio pipeline without real hardware.
const SELFTEST = process.env.PRIBEATMIC_SELFTEST === '1';
if (SELFTEST) {
  app.commandLine.appendSwitch('use-fake-device-for-media-stream');
  app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
}

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 860,
    minWidth: 920,
    minHeight: 600,
    show: !SELFTEST,
    backgroundColor: '#12151a',
    autoHideMenuBar: true,
    title: 'PriBeatMic',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  if (SELFTEST) {
    win.webContents.on('console-message', (event) => {
      console.error('[renderer]', event.message);
    });
    win.webContents.once('did-finish-load', async () => {
      try {
        const result = await win.webContents.executeJavaScript('window.__selftest()');
        if (process.env.PRIBEATMIC_SHOT) {
          const image = await win.webContents.capturePage();
          await fs.writeFile(process.env.PRIBEATMIC_SHOT, image.toPNG());
        }
        console.log(JSON.stringify(result, null, 2));
        app.exit(result.ok ? 0 : 1);
      } catch (err) {
        console.error('selftest failed:', err);
        app.exit(1);
      }
    });
  }
}

app.whenReady().then(() => {
  // The app only ever needs the microphone: allow audio capture, deny the rest.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback, details) => {
    const types = details.mediaTypes || [];
    callback(permission === 'media' && !types.includes('video'));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media');

  ipcMain.handle('save-wav', async (_event, { name, data }) => {
    let dir;
    try {
      dir = app.getPath('music');
    } catch {
      dir = app.getPath('home');
    }
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: 'Save recording',
      defaultPath: path.join(dir, path.basename(String(name || 'pribeatmic.wav'))),
      filters: [{ name: 'WAV audio', extensions: ['wav'] }],
    });
    if (canceled || !filePath) return null;
    await fs.writeFile(filePath, Buffer.from(data));
    return filePath;
  });

  // macOS only hands out the microphone after its own system prompt.
  if (process.platform === 'darwin' && !SELFTEST) {
    systemPreferences.askForMediaAccess('microphone').catch(() => {}).finally(createWindow);
  } else {
    createWindow();
  }
});

app.on('window-all-closed', () => app.quit());
