const { app, BrowserWindow, ipcMain, Menu } = require("electron");
const path = require("path");
const fs = require("fs");

// 隐藏默认英文菜单栏，保持界面纯净
Menu.setApplicationMenu(null);

let cardsWin = null;
let timelineWin = null;

function getDataDir() {
  // 便携版 exe 运行时，PORTABLE_EXECUTABLE_DIR 指向用户放置 exe 的真实目录
  const baseDir = process.env.PORTABLE_EXECUTABLE_DIR
    || (app.isPackaged ? path.dirname(process.execPath) : app.getAppPath());
  const dir = path.join(baseDir, "文件");
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
  } catch (e) {
    const fallback = path.join(app.getPath("userData"), "文件");
    if (!fs.existsSync(fallback)) fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch (e) {}
  return fallback;
}

function writeJsonSafe(filePath, data) {
  const tmpPath = filePath + ".tmp";
  try {
    const content = JSON.stringify(data, null, 2);
    fs.writeFileSync(tmpPath, content, "utf-8");
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch (e) {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (_) {}
    return false;
  }
}

function createCardsWindow() {
  if (cardsWin && !cardsWin.isDestroyed()) {
    if (cardsWin.isMinimized()) cardsWin.restore();
    cardsWin.focus();
    return cardsWin;
  }

  cardsWin = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: "人物卡工作台",
    backgroundColor: "#f1f5f9",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  cardsWin.loadFile(path.join(__dirname, "renderer", "index.html"), {
    query: { view: "cards" }
  });

  cardsWin.on("closed", () => {
    cardsWin = null;
  });
  return cardsWin;
}

function createTimelineWindow() {
  if (timelineWin && !timelineWin.isDestroyed()) {
    if (timelineWin.isMinimized()) timelineWin.restore();
    timelineWin.focus();
    return timelineWin;
  }

  timelineWin = new BrowserWindow({
    width: 980,
    height: 780,
    minWidth: 680,
    minHeight: 540,
    title: "主线时间线",
    backgroundColor: "#f1f5f9",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  timelineWin.loadFile(path.join(__dirname, "renderer", "index.html"), {
    query: { view: "timeline" }
  });

  timelineWin.on("closed", () => {
    timelineWin = null;
  });
  return timelineWin;
}

function broadcastToOthers(senderWebContents, channel, payload) {
  [cardsWin, timelineWin].forEach(win => {
    if (win && !win.isDestroyed() && win.webContents !== senderWebContents) {
      win.webContents.send(channel, payload);
    }
  });
}

// IPC 存储与跨窗口实时同步
ipcMain.handle("load-projects-index", () => {
  const indexPath = path.join(getDataDir(), "projects_index.json");
  return readJsonSafe(indexPath, null);
});

ipcMain.handle("save-projects-index", (event, data) => {
  const indexPath = path.join(getDataDir(), "projects_index.json");
  writeJsonSafe(indexPath, data);
  broadcastToOthers(event.sender, "projects-index-updated", data);
  return true;
});

ipcMain.handle("load-project-data", (event, projectId) => {
  const filePath = path.join(getDataDir(), `project_${projectId}.json`);
  return readJsonSafe(filePath, null);
});

ipcMain.handle("save-project-data", (event, { projectId, data }) => {
  const dataDir = getDataDir();
  const filePath = path.join(dataDir, `project_${projectId}.json`);
  writeJsonSafe(filePath, data);

  // 自动生成防断电备份文件（可直接用于“导入”恢复）
  const backupDir = path.join(dataDir, "自动备份");
  try {
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
    const indexPath = path.join(dataDir, "projects_index.json");
    const idx = readJsonSafe(indexPath, null);
    const proj = idx && Array.isArray(idx.list) ? idx.list.find(p => p.id === projectId) : null;
    const safeName = (proj ? proj.name : projectId).replace(/[\\/:*?"<>|]/g, "_");
    const backupPath = path.join(backupDir, `${safeName}_自动备份.json`);
    writeJsonSafe(backupPath, { name: proj ? proj.name : safeName, ...data });
  } catch (e) {}

  broadcastToOthers(event.sender, "project-data-updated", { projectId, data });
  return true;
});

ipcMain.handle("delete-project-data", (event, projectId) => {
  const filePath = path.join(getDataDir(), `project_${projectId}.json`);
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (e) {}
  return true;
});

// 唤起原生双窗口
ipcMain.on("open-view-window", (event, viewName) => {
  if (viewName === "cards") createCardsWindow();
  else if (viewName === "timeline") createTimelineWindow();
});

// 从时间线窗口点击人物，唤起并聚焦人物卡窗口打开对应人物
ipcMain.on("focus-char-in-cards", (event, charId) => {
  const win = createCardsWindow();
  const sendFocus = () => {
    if (win && !win.isDestroyed()) {
      win.webContents.send("focus-char", charId);
    }
  };
  if (win.webContents.isLoading()) {
    win.webContents.once("did-finish-load", sendFocus);
  } else {
    sendFocus();
  }
});

app.whenReady().then(() => {
  createCardsWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
