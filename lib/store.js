/* Keeps the log in a shared folder. Each desk adds lines to a file of its own, so desks can't overwrite each other.
   Every line is saved on this computer first. If the shared folder is out of reach, it waits here and is sent later. */
const fs = require("node:fs/promises");
const path = require("node:path");
const Log = require("./log");

const FILE = /^\d{4}-\d{2} .+\.csv$/;
const month = (back = 0) => { const d = new Date(); return Log.stamp(new Date(d.getFullYear(), d.getMonth() - back, 1)).slice(0, 7); };

class Store {
  constructor({ folder, desk, deskId, local, patience = 5000 }) {
    Object.assign(this, { folder, desk, patience });
    this.name = `${desk.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 40) || "Desk"} ${deskId}.csv`;
    this.pending = path.join(local, "waiting.csv");
    this.known = [];
  }
  // Work on this computer and work over the network each run one job at a time, and neither waits for the other
  turn(kind, job) { const next = (this[kind] ?? Promise.resolve()).then(job); this[kind] = next.catch(() => {}); return next; }
  // A dead network drive can hang for a minute, and nobody at the gate should wait for it
  soon(work) {
    let timer;
    return Promise.race([work, new Promise((_, no) => { timer = setTimeout(() => no(new Error("The shared folder isn't answering")), this.patience); })]).finally(() => clearTimeout(timer));
  }
  static async append(file, text) {
    const f = await fs.open(file, "a+");
    try {
      const { size } = await f.stat();
      let lead = size ? "" : Log.header;
      if (size) { const last = Buffer.alloc(1); await f.read(last, 0, 1, size - 1); if (last[0] !== 10) lead = "\r\n"; }
      await f.appendFile(lead + text);
      await f.sync();
    } finally { await f.close(); }
  }
  async waiting() { try { return Log.parse(await fs.readFile(this.pending, "utf8")); } catch (e) { if (e.code === "ENOENT") return []; throw e; } }

  // Done as soon as it's safe on this computer. Sending carries on in the background.
  async add(events) {
    await this.turn("here", () => Store.append(this.pending, events.map(Log.line).join("")));
    this.sending = this.turn("there", () => this.send());
  }
  // If this is interrupted halfway, a line may be sent twice. Reading ignores the repeat.
  async send() {
    const events = await this.turn("here", () => this.waiting());
    if (!events.length) return true;
    try {
      await this.soon((async () => {
        await fs.access(this.folder);
        await Store.append(path.join(this.folder, `${month()} ${this.name}`), events.map(Log.line).join(""));
      })());
    } catch { return false; }
    this.known.push(...events);
    const sent = new Set(events.map(e => e.event));
    await this.turn("here", async () => {
      const left = (await this.waiting()).filter(e => !sent.has(e.event));
      if (!left.length) return fs.rm(this.pending, { force: true });
      await fs.writeFile(this.pending + ".new", Log.header + left.map(Log.line).join(""));
      await fs.rename(this.pending + ".new", this.pending);
    });
    return true;
  }
  // Catch up with the shared folder
  refresh() {
    return this.turn("there", async () => {
      this.online = await this.send();
      if (!this.online) return;
      try {
        const recent = [month(), month(1)];
        this.known = await this.soon((async () => {
          const files = (await fs.readdir(this.folder)).filter(f => FILE.test(f) && recent.includes(f.slice(0, 7)));
          return (await Promise.all(files.map(f => fs.readFile(path.join(this.folder, f), "utf8")))).flatMap(Log.parse);
        })());
      } catch { this.online = false; }
    });
  }
  // What this desk knows right now, without waiting for the network
  async now() {
    const waiting = await this.turn("here", () => this.waiting());
    return { online: this.online ?? true, waiting: waiting.length, visits: Log.visits([...this.known, ...waiting]) };
  }
  async read() { await this.refresh(); return this.now(); }
}
module.exports = Store;
