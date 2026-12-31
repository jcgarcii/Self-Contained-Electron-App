/* The log format. Every arrival and departure is one line, and no line is ever changed.
   Who is inside is worked out by reading the lines, so two desks can write at once without a database.
   Shared by the desktop app, the browser demo and the tests. */
(root => {
  const COLUMNS = ["Event", "Visit", "Action", "When", "Desk", "Name", "Phone", "Type", "Reason", "Company", "Host", "Area"];
  const FIELDS = ["name", "phone", "type", "reason", "company", "host", "area"];

  // One event is always one line, and a spreadsheet must never mistake a name for a formula
  const clean = v => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const cell = v => { v = clean(v); if (/^'*[=+\-@]/.test(v)) v = "'" + v; return /[",]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v; };
  const line = event => COLUMNS.map(c => cell(event[c.toLowerCase()])).join(",") + "\r\n";
  const header = COLUMNS.join(",") + "\r\n";

  function cells(text) {
    const out = []; let v = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c !== '"') v += c; else if (text[i + 1] === '"') { v += c; i++; } else quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === ",") { out.push(v); v = ""; }
      else v += c;
    }
    return quoted ? [] : [...out, v];
  }
  // A line without an ending is still being written, or was cut off by a power failure, so it doesn't count yet
  function parse(text) {
    const events = [], lines = text.slice(0, text.lastIndexOf("\n") + 1).split(/\r?\n/);
    for (const l of lines) {
      const c = cells(l);
      if (c.length !== COLUMNS.length || (c[2] !== "in" && c[2] !== "out") || !c[0] || !c[1]) continue;
      events.push(Object.fromEntries(COLUMNS.map((k, i) => [k.toLowerCase(), c[i].replace(/^'(?='*[=+\-@])/, "")])));
    }
    return events;
  }

  // Lines can arrive in any order, and the same line can arrive twice. The answer comes out the same.
  function visits(events) {
    const all = new Map(), seen = new Set();
    for (const e of events) {
      if (seen.has(e.event)) continue;
      seen.add(e.event);
      const v = all.get(e.visit) ?? { id: e.visit, in: null, out: null };
      all.set(e.visit, v);
      if (e.action === "in") { v.in = e.when; v.desk = e.desk; for (const f of FIELDS) v[f] = e[f]; }
      else if (!v.out || Date.parse(e.when) < Date.parse(v.out)) { v.out = e.when; v.outDesk = e.desk; }
    }
    return [...all.values()].filter(v => v.in).sort((a, b) => Date.parse(a.in) - Date.parse(b.in));
  }
  const inside = list => list.filter(v => !v.out);

  // Local time with its offset, so a person can read it and a computer can't misread it
  function stamp(d = new Date()) {
    const two = n => String(Math.trunc(Math.abs(n))).padStart(2, "0"), off = -d.getTimezoneOffset();
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}${off < 0 ? "-" : "+"}${two(off / 60)}:${two(off % 60)}`;
  }
  const id = () => globalThis.crypto.randomUUID();
  const arrive = (person, desk) => ({ event: id(), visit: id(), action: "in", when: stamp(), desk, ...Object.fromEntries(FIELDS.map(f => [f, clean(person[f])])) });
  const leave = (visit, desk) => ({ event: id(), visit, action: "out", when: stamp(), desk });

  const digits = phone => String(phone ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  const report = list => ["Name", "Phone", "Type", "Reason", "Company", "Host", "Area", "In", "In at", "Out", "Out at"].join(",") + "\r\n" +
    list.map(v => [v.name, v.phone, v.type, v.reason, v.company, v.host, v.area, v.in, v.desk, v.out, v.outDesk].map(cell).join(",") + "\r\n").join("");

  const Log = { COLUMNS, header, line, parse, visits, inside, arrive, leave, digits, clean, report, stamp };
  if (typeof module !== "undefined" && module.exports) module.exports = Log; else root.Log = Log;
})(globalThis);
