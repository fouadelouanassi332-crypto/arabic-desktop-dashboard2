const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const CsvIO = require('./csv-io.js');

const MAX_DATA_BYTES = 10 * 1024 * 1024;
const MAX_CSV_BYTES = 25 * 1024 * 1024;
let mainWindow;

function getDataFilePath() {
  return path.join(app.getPath('userData'), 'dashboard-data.json');
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 920,
    minHeight: 620,
    title: 'لوحة القيادة المكتبية',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

ipcMain.on('open-subpage-window', (event, pageInfo = {}) => {
  if (event.sender !== mainWindow?.webContents || !pageInfo || typeof pageInfo !== 'object') return;

  const title = typeof pageInfo.title === 'string' ? pageInfo.title.slice(0, 200) : 'نافذة فرعية';
  const childWin = new BrowserWindow({
    width: 820,
    height: 600,
    parent: mainWindow,
    title,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  childWin.setMenuBarVisibility(false);
  childWin.loadFile(path.join(__dirname, 'subpage.html'), {
    query: {
      section: String(pageInfo.section || 'general').slice(0, 200),
      title,
      status: String(pageInfo.status || '').slice(0, 500),
      notes: String(pageInfo.notes || '').slice(0, 2000)
    }
  });
});

ipcMain.handle('load-data', async () => {
  const filePath = getDataFilePath();
  try {
    if (!fs.existsSync(filePath)) return { ok: true, data: null, path: filePath };
    const stat = fs.statSync(filePath);
    if (stat.size > MAX_DATA_BYTES) return { ok: false, error: 'ملف البيانات أكبر من الحد المسموح.' };
    const raw = fs.readFileSync(filePath, 'utf8');
    return { ok: true, data: JSON.parse(raw), path: filePath };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});

ipcMain.handle('save-data', async (event, records) => {
  if (event.sender !== mainWindow?.webContents) return { ok: false, error: 'مصدر الطلب غير مسموح.' };
  if (!CsvIO.validateRecords(records)) return { ok: false, error: 'صيغة السجلات غير صالحة.' };

  const filePath = getDataFilePath();
  const tempPath = `${filePath}.tmp`;
  try {
    const content = JSON.stringify(records, null, 2);
    if (Buffer.byteLength(content, 'utf8') > MAX_DATA_BYTES) {
      return { ok: false, error: 'حجم البيانات أكبر من الحد المسموح.' };
    }
    fs.writeFileSync(tempPath, content, 'utf8');
    fs.renameSync(tempPath, filePath);
    return { ok: true, path: filePath };
  } catch (error) {
    try { if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath); } catch {}
    return { ok: false, error: error.message };
  }
});

ipcMain.handle('export-csv-dialog', async (event, csvContent) => {
  if (event.sender !== mainWindow?.webContents) return { ok: false, error: 'مصدر الطلب غير مسموح.' };
  if (typeof csvContent !== 'string' || Buffer.byteLength(csvContent, 'utf8') > MAX_CSV_BYTES) {
    return { ok: false, error: 'محتوى CSV غير صالح أو أكبر من الحد المسموح.' };
  }

  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'تصدير البيانات إلى CSV',
    defaultPath: 'dashboard-records.csv',
    filters: [{ name: 'ملفات CSV', extensions: ['csv'] }]
  });
  if (canceled || !filePath) return { canceled: true };
  try {
    fs.writeFileSync(filePath, '\uFEFF' + csvContent, 'utf8');
    return { ok: true, filePath };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});

ipcMain.handle('import-csv-dialog', async (event) => {
  if (event.sender !== mainWindow?.webContents) return { ok: false, error: 'مصدر الطلب غير مسموح.' };
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'استيراد بيانات من CSV',
    filters: [{ name: 'ملفات CSV', extensions: ['csv', 'txt'] }],
    properties: ['openFile']
  });
  if (canceled || !filePaths?.length) return { canceled: true };
  try {
    const stat = fs.statSync(filePaths[0]);
    if (stat.size > MAX_CSV_BYTES) return { ok: false, error: 'ملف CSV أكبر من الحد المسموح.' };
    const content = fs.readFileSync(filePaths[0], 'utf8').replace(/^\uFEFF/, '');
    return { ok: true, content, filePath: filePaths[0] };
  } catch (error) {
    return { ok: false, error: error.message };
  }
});

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
