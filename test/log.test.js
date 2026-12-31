const test = require("node:test"), assert = require("node:assert/strict"), Log = require("../lib/log");
const person = { name: "Ana Ruiz", phone: "217-555-0101", type: "Contractor", reason: "Roof", company: "Ruiz, Inc.", host: "Lee", area: "North" };

test("a line survives the round trip, whatever people type", () => {
  for (const name of ['O"Neil, "Jo"', "=HYPERLINK(1)", "+1 217", "'=x", "''-x", "'quoted'", "-", "José Núñez", "a\nb\r\nc", "   "]) {
    const e = Log.arrive({ ...person, name }, "Gate"), [back] = Log.parse(Log.header + Log.line(e));
    assert.equal(back.name, e.name); assert.equal(back.company, "Ruiz, Inc."); assert.equal(back.when, e.when);
  }
});
test("a spreadsheet never sees a formula", () => {
  for (const bad of ["=1+1", "+1", "-1", "@x", "\t=1"]) assert.match(Log.line(Log.arrive({ name: bad }, "Gate")).split(",")[5], /^'/);
});
test("half-written and damaged lines are skipped", () => {
  const good = Log.line(Log.arrive(person, "Gate"));
  assert.equal(Log.parse(good + good.slice(0, -2)).length, 1);
  assert.equal(Log.parse(good + good.slice(0, 40) + "\r\n" + 'x,"y\r\n' + good).length, 2);
  assert.deepEqual(Log.parse(""), []);
});
test("order and repeats don't change who is inside", () => {
  const a = Log.arrive(person, "Gate"), b = Log.arrive({ ...person, name: "Bo" }, "Dock"), out = Log.leave(a.visit, "Dock");
  for (const events of [[a, b, out], [out, b, a], [a, out, a, out, b, b]]) assert.deepEqual(Log.inside(Log.visits(events)).map(v => v.name), ["Bo"]);
});
test("phone numbers match however they are written", () => {
  assert.equal(Log.digits("(217) 555-0101"), Log.digits("+1 217.555.0101"));
});
