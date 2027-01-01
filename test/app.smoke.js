/* Opens the built app twice, as two desks on one shared folder, and signs someone in at one and out at the other.
   Usage: node test/app.smoke.js "path/to/Security Check-In.exe" */
const { _electron } = require("playwright-core"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const Log = require("../lib/log");
(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "check-in-app-")), folder = path.join(root, "shared");
  fs.mkdirSync(folder);
  const open = async (desk, deskId) => {
    const home = path.join(root, deskId); fs.mkdirSync(home);
    fs.writeFileSync(path.join(home, "desk.json"), JSON.stringify({ site: "Test", desk, folder, deskId }));
    const app = await _electron.launch({ executablePath: path.resolve(process.argv[2]), args: process.platform === "linux" ? ["--no-sandbox"] : [], env: { ...process.env, CHECK_IN_HOME: home } });
    return { app, page: await app.firstWindow() };
  };
  const [a, b] = [await open("Gate", "aa"), await open("Dock", "bb")];
  const inside = (d, n) => d.page.waitForFunction(x => document.querySelector(".count")?.textContent === x, String(n), { timeout: 15000 });
  await a.page.getByLabel("Full name").fill("Ana Ruiz");
  await a.page.locator("form.in [name=phone]").fill("2175550101");
  await a.page.getByLabel("Who are you seeing?").fill("Lee");
  await a.page.click("form.in .go");
  await Promise.all([inside(a, 1), inside(b, 1)]);
  await b.page.click("[data-go=out]");
  await b.page.locator("form.out [name=phone]").fill("2175550101");
  await b.page.click("form.out .go");
  await Promise.all([inside(a, 0), inside(b, 0)]);
  const files = fs.readdirSync(folder);
  assert.equal(files.length, 2);
  assert.equal(files.flatMap(f => Log.parse(fs.readFileSync(path.join(folder, f), "utf8"))).length, 2);
  await Promise.all([a.app.close(), b.app.close()]);
  console.log("In at one desk, out at the other, on", process.platform);
})().catch(e => { console.error(e); process.exit(1); });
