/* Two desks and a pretend shared folder, all in this page. The desks and the log format are the real ones. */
(() => {
  const files = { "Front gate": [], "Loading dock": [] }, held = { "Front gate": [], "Loading dock": [] }, down = new Set(), last = {};
  const shared = () => Log.parse(Log.header + Object.values(files).flat().join(""));
  const desks = [];

  function keeper(desk) {
    const refresh = async () => { if (down.has(desk)) return; files[desk].push(...held[desk].splice(0)); last[desk] = shared(); paint(); };
    const add = async events => { held[desk].push(...events.map(Log.line)); await refresh(); paint(); if (!down.has(desk)) desks.forEach(d => d.refresh()); };
    return {
      refresh,
      now: async () => ({ online: !down.has(desk), waiting: held[desk].length, visits: Log.visits([...(last[desk] ?? []), ...Log.parse(held[desk].join(""))]) }),
      signIn: people => add(people.map(p => Log.arrive(p, desk))),
      signOut: ids => add(ids.map(id => Log.leave(id, desk)))
    };
  }
  function paint() {
    const names = new Map([...shared(), ...Object.values(held).flatMap(h => Log.parse(h.join("")))].filter(e => e.action === "in").map(e => [e.visit, e.name]));
    document.getElementById("files").replaceChildren(...Object.keys(files).map(desk => {
      const div = document.createElement("div"), h = document.createElement("h3"), ol = document.createElement("ol");
      h.textContent = `${Log.stamp().slice(0, 7)} ${desk}.csv`;
      const row = (l, waiting) => {
        const [e] = Log.parse(l), li = document.createElement("li");
        if (waiting) li.className = "held";
        for (const t of [new Date(e.when).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), e.action, names.get(e.visit) ?? "someone"]) li.appendChild(document.createElement("span")).textContent = t;
        return li;
      };
      ol.append(...files[desk].slice(-8).map(l => row(l)), ...held[desk].map(l => row(l, true)));
      div.append(h, ol); return div;
    }));
  }
  const ago = min => Log.stamp(new Date(Date.now() - min * 60000));
  const seed = (desk, min, p) => { const e = { ...Log.arrive(p, desk), when: ago(min) }; files[desk].push(Log.line(e)); return e.visit; };
  seed("Front gate", 94, { name: "Priya Raman", phone: "217-555-0143", type: "Visitor", reason: "Customer", company: "Raman Foods", host: "Dana Cole" });
  for (const name of ["Marcus Bell", "Tess Okafor"]) seed("Loading dock", 61, { name, phone: "309-555-0178", type: "Contractor", reason: "Doing work: Dock door 3", company: "Bell Mechanical", host: "Sam Ortiz", area: "Dock 3" });
  const gone = seed("Loading dock", 48, { name: "Lou Hart", phone: "618-555-0112", type: "Contractor", reason: "Delivering", company: "Hart Freight", host: "Receiving" });
  files["Front gate"].push(Log.line({ ...Log.leave(gone, "Front gate"), when: ago(12) }));

  for (const [id, desk] of [["a", "Front gate"], ["b", "Loading dock"]]) desks.push(Desk(document.getElementById(id), { site: "Riverside Plant", desk, keeper: keeper(desk), every: 0 }));
  const cut = document.getElementById("cut");
  cut.addEventListener("click", () => {
    const off = !down.has("Front gate");
    off ? down.add("Front gate") : down.delete("Front gate");
    cut.textContent = off ? "Reconnect the front gate" : "Cut the front gate’s network";
    // Reconnecting sends what was held, and then the other desk can read it
    desks[0].refresh().then(() => desks[1].refresh());
  });
  paint();
})();
