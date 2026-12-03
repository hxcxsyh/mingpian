const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopAPI", {
  isDesktop: true,
  loadProjectsIndex: () => ipcRenderer.invoke("load-projects-index"),
  saveProjectsIndex: (data) => ipcRenderer.invoke("save-projects-index", data),
  loadProjectData: (projectId) => ipcRenderer.invoke("load-project-data", projectId),
  saveProjectData: (projectId, data) => ipcRenderer.invoke("save-project-data", { projectId, data }),
  deleteProjectData: (projectId) => ipcRenderer.invoke("delete-project-data", projectId),
  openViewWindow: (viewName) => ipcRenderer.send("open-view-window", viewName),
  focusCharInCards: (charId) => ipcRenderer.send("focus-char-in-cards", charId),
  onProjectsIndexUpdated: (cb) => ipcRenderer.on("projects-index-updated", (_e, data) => cb(data)),
  onProjectDataUpdated: (cb) => ipcRenderer.on("project-data-updated", (_e, payload) => cb(payload)),
  onFocusChar: (cb) => ipcRenderer.on("focus-char", (_e, charId) => cb(charId))
});
