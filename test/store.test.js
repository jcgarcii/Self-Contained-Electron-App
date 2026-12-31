const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs/promises"), os = require("node:os"), path = require("node:path"), { fork } = require("node:child_process");
const Log = require("../lib/log"), Store = require("../lib/store");
const place = async () => { const root = await fs.mkdtemp(path.join(os.tmpdir(), "check-in-")); for (const d of ["shared", "a", "b"]) await fs.mkdir(path.join(root, d)); return root; };
const desk = (root, n, folder = "shared") => new Store({ folder: path.join(root, folder), desk: `Desk ${n}`, deskId: n, local: path.join(root, n), patience: 1500 });
const names = s => Log.inside(s.visits).map(v => v.name).sort();

if (process.argv[2] === "desk") {
  // A desk in a process of its own: signs people in and out as fast as it can
  const [, , , root, n, count] = process.argv, store = desk(root, n);
  (async () => {
    for (let i = 0; i < count; i++) {
      const e = Log.arrive({ name: `${n}${i}` }, n);
      await store.add([e]);
      if (i % 2) await store.add([Log.leave(e.visit, n)]);
    }
    await store.read();
    process.exit(0);
  })();
} else {
  test("two desks writing at once lose nothing", async () => {
    const root = await place(), count = 300;
    await Promise.all(["a", "b"].map(n => new Promise((ok, no) => fork(__filename, ["desk", root, n, count]).on("exit", c => c ? no(c) : ok()))));
    const s = await desk(root, "a").read();
    assert.equal(s.visits.length, count * 2); assert.equal(Log.inside(s.visits).length, count);
  });
  test("sign in at one desk, out at the other", async () => {
    const root = await place(), a = desk(root, "a"), b = desk(root, "b"), e = Log.arrive({ name: "Ana" }, "a");
    await a.add([e]); await a.sending; assert.deepEqual(names(await b.read()), ["Ana"]);
    await b.add([Log.leave(e.visit, "b")]); await b.sending; assert.deepEqual(names(await a.read()), []);
  });
  test("a lost network keeps the desk working, then catches up", async () => {
    const root = await place(), a = desk(root, "a"), b = desk(root, "b"), shared = path.join(root, "shared");
    await b.add([Log.arrive({ name: "Bo" }, "b")]); await b.sending; await a.read();
    await fs.rename(shared, shared + "-gone");
    await a.add([Log.arrive({ name: "Ana" }, "a")]);
    let s = await a.read();
    assert.equal(s.online, false); assert.equal(s.waiting, 1); assert.deepEqual(names(s), ["Ana", "Bo"]);
    s = await desk(root, "a").read(); assert.deepEqual(names(s), ["Ana"], "still there after a restart");
    await fs.rename(shared + "-gone", shared);
    s = await a.read(); assert.equal(s.online, true); assert.equal(s.waiting, 0);
    assert.deepEqual(names(await b.read()), ["Ana", "Bo"]);
  });
  test("a send repeated after a crash counts once", async () => {
    const root = await place(), a = desk(root, "a"), e = Log.arrive({ name: "Ana" }, "a");
    await a.add([e]); await a.sending; await Store.append(a.pending, Log.line(e));
    assert.equal((await a.read()).visits.length, 1);
  });
  test("a line cut off by a power failure doesn't damage the next one", async () => {
    const root = await place(), a = desk(root, "a");
    await a.add([Log.arrive({ name: "Ana" }, "a")]); await a.sending;
    const [file] = await fs.readdir(path.join(root, "shared"));
    await fs.appendFile(path.join(root, "shared", file), "half,a,li");
    await a.add([Log.arrive({ name: "Bo" }, "a")]);
    assert.deepEqual(names(await a.read()), ["Ana", "Bo"]);
  });
  test("a drive that hangs doesn't hold up the desk", async () => {
    const root = await place(), a = desk(root, "a");
    a.soon = () => new Promise((_, no) => setTimeout(() => no(new Error("slow")), 1000));
    a.refresh();
    const start = Date.now();
    await a.add([Log.arrive({ name: "Ana" }, "a")]); assert.deepEqual(names(await a.now()), ["Ana"]);
    assert.ok(Date.now() - start < 500); assert.equal((await a.read()).online, false);
  });
  test("other files in the folder are left alone", async () => {
    const root = await place(); await fs.writeFile(path.join(root, "shared", "budget.csv"), "x"); await fs.writeFile(path.join(root, "shared", "2020-01 Old z.csv"), "x");
    assert.equal((await desk(root, "a").read()).visits.length, 0);
  });
}
