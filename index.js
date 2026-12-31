/* Security Check-In, by José Carlos Garcia. The desktop side: windows, settings and the shared folder. */
const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const Log = require("./lib/log");
const Store = require("./lib/store");

if (process.env.CHECK_IN_HOME) app.setPath("userData", process.env.CHECK_IN_HOME);   // for tests
let win, store, settings;
const file = () => path.join(app.getPath("userData"), "desk.json");
const open = s => { settings = s; store = new Store({ ...s, local: app.getPath("userData") }); };
const visible = () => settings && { site: settings.site, desk: settings.desk };

const handlers = {
  settings: visible,
  async choose() {
    const r = await dialog.showOpenDialog(win, { title: "Choose the shared folder", properties: ["openDirectory", "createDirectory"] });
    return r.canceled ? "" : r.filePaths[0];
  },
  async setup({ site, desk, folder }) {
    site = Log.clean(site); desk = Log.clean(desk);
    if (!site || !desk) return { error: "Please name the site and this desk." };
    try {                                                                  // prove we can write there before anyone relies on it
      const probe = path.join(folder, `check-in-test-${crypto.randomUUID()}.tmp`);
      await fs.writeFile(probe, "ok"); await fs.rm(probe);
    } catch { return { error: "This computer can’t save to that folder. Choose another, or ask for write access." }; }
    const s = { site, desk, folder, deskId: settings?.deskId ?? crypto.randomBytes(3).toString("hex") };
    await fs.writeFile(file(), JSON.stringify(s, null, 2));
    open(s);
    return visible();
  },
  now: () => store.now(),
  refresh: () => store.refresh(),
  signIn: people => store.add(people.map(p => Log.arrive(p, settings.desk))),
  signOut: ids => store.add(ids.map(id => Log.leave(id, settings.desk)))
};

async function start() {
  try { open(JSON.parse(await fs.readFile(file(), "utf8"))); } catch { /* first run */ }
  for (const [name, run] of Object.entries(handlers)) ipcMain.handle(name, (_, ...args) => run(...args));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "Desk", submenu: [
      { label: "Open the shared folder", click: () => settings && shell.openPath(settings.folder) },
      { label: "Set up this desk again", async click() {
        const r = await dialog.showMessageBox(win, { message: "Set up this desk again?", detail: "The log stays where it is. You’ll choose the names and folder again.", buttons: ["Cancel", "Set up again"], cancelId: 0 });
        if (r.response !== 1) return;
        const waiting = store ? (await store.now()).waiting : 0;
        if (waiting) return dialog.showMessageBox(win, { message: "Some sign-ins haven’t been sent yet.", detail: "Reconnect to the shared folder first, so they aren’t sent to the wrong place." });
        settings = undefined; store = undefined; await fs.rm(file(), { force: true }); win.reload();
      } },
      { role: "togglefullscreen" }, { role: "quit" }
    ] },
    { role: "editMenu" }
  ]));
  win = new BrowserWindow({ width: 1180, height: 860, minWidth: 420, minHeight: 560, backgroundColor: "#E9B44C", webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", e => e.preventDefault());
  win.loadFile("ui/index.html");
}

// Two copies on one computer would share a file, so there is only ever one
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
  app.whenReady().then(start);
  app.on("window-all-closed", () => app.quit());
}
