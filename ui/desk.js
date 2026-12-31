/* One check-in desk. It draws itself into any element and talks to whatever keeps the log. */
(() => {
  const TYPES = {
    Visitor: ["Customer", "Partner", "Other"],
    Contractor: ["Doing work", "Quoting work", "Delivering"],
    Employee: ["First day", "Lost badge"]
  };
  let count = 0;

  // keeper: { now(), refresh(), signIn(people), signOut(visitIds) }
  window.Desk = function Desk(root, { site, desk, keeper, every = 3000 }) {
    const n = ++count, $ = s => root.querySelector(s);
    root.classList.add("desk");
    root.innerHTML = `
      <header><p class="site"></p><p class="where"></p><time></time></header>
      <nav>${[["in", "Sign in"], ["out", "Sign out"], ["who", "Who’s inside"]].map(([k, t]) => `<button type="button" data-go="${k}">${t}${k === "who" ? " <b class=count>0</b>" : ""}</button>`).join("")}</nav>
      <p class="offline" role="status" hidden></p>
      <main>
        <form class="in" novalidate>
          <fieldset class="types"><legend>I’m a</legend>${Object.keys(TYPES).map(t => `<label><input type="radio" name="type${n}" value="${t}"${t === "Visitor" ? " checked" : ""}>${t}</label>`).join("")}</fieldset>
          <label>Full name<input name="name" autocomplete="off" maxlength="80" required></label>
          <label>Phone<input name="phone" type="tel" autocomplete="off" maxlength="24" required></label>
          <label>Here for<select name="kind"></select></label>
          <label class="company">Company<input name="company" autocomplete="off" maxlength="80"></label>
          <label class="host">Who are you seeing?<input name="host" autocomplete="off" maxlength="80"></label>
          <label class="area">Work area, if you know it<input name="area" autocomplete="off" maxlength="80"></label>
          <label class="wide reason">What brings you in?<input name="reason" autocomplete="off" maxlength="200"></label>
          <div class="wide crew"><ul></ul><button type="button" class="link add">Add someone in my group</button></div>
          <p class="wide error" role="alert"></p>
          <button class="go wide">Sign in</button>
        </form>
        <form class="out" novalidate hidden>
          <label class="wide">Phone number you signed in with<input name="phone" type="tel" autocomplete="off" maxlength="24" required></label>
          <p class="wide error" role="alert"></p>
          <fieldset class="wide leaving" hidden><legend>Who’s leaving?</legend><ul></ul></fieldset>
          <button class="go wide">Find me</button>
        </form>
        <section class="who" hidden>
          <div class="bar"><h2></h2><button type="button" class="link print">Print roll call</button><button type="button" class="link save">Save today’s log</button></div>
          <table><thead><tr><th>Name</th><th>Company</th><th>Seeing</th><th>Area</th><th>Since</th><th class="tel">Phone</th><th class="tick">Safe</th><td></td></tr></thead><tbody></tbody></table>
        </section>
        <section class="done" role="status" tabindex="-1" hidden><h2></h2><p></p><button type="button" class="go">Done</button></section>
      </main>`;
    $(".site").textContent = site; $(".where").textContent = desk;
    const arriving = $("form.in"), going = $("form.out"), field = (f, k) => f.elements[k];
    let visits = [], found = null, view = "in", timer = 0, idle = 0;

    const clock = () => $("time").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    clock(); setInterval(clock, 5000);

    function show(next) {
      view = next; clearTimeout(timer);
      for (const [k, el] of [["in", arriving], ["out", going], ["who", $(".who")], ["done", $(".done")]]) el.hidden = k !== next;
      root.querySelectorAll("nav button").forEach(b => b.setAttribute("aria-pressed", b.dataset.go === next));
      if (next !== "in") resetIn();
      if (next !== "out") resetOut();
    }
    const type = () => arriving.querySelector(".types :checked").value;
    function kinds() {
      const t = type();
      field(arriving, "kind").replaceChildren(...TYPES[t].map(k => new Option(k)));
      $(".company").hidden = t === "Employee"; $(".area").hidden = t !== "Contractor"; $(".crew").hidden = t === "Employee";
      $(".host").hidden = $(".reason").hidden = t === "Employee";
      field(arriving, "company").required = t === "Contractor"; field(arriving, "host").required = t !== "Employee";
    }
    function resetIn() { arriving.reset(); arriving.querySelector(".crew ul").replaceChildren(); arriving.querySelector(".error").textContent = ""; kinds(); }
    function resetOut() { going.reset(); lose(); going.querySelector(".error").textContent = ""; }
    function lose() { found = null; $(".leaving").hidden = true; $(".leaving ul").replaceChildren(); going.querySelector(".go").textContent = "Find me"; }
    function done(title, text) {
      show("done"); $(".done h2").textContent = title; $(".done p").textContent = text; $(".done").focus({ preventScroll: true });
      timer = setTimeout(() => show("in"), 8000);
    }
    // Point at the first empty box, in words
    function missing(form) {
      const bad = [...form.querySelectorAll("input")].find(i => !i.closest("[hidden]") && ((i.required && !i.value.trim()) || (i.type === "tel" && Log.digits(i.value).length < 7)));
      if (!bad) return false;
      form.querySelector(".error").textContent = bad.type === "tel" ? "Please enter a phone number we can reach you on." : bad.closest(".crew") ? "Add their name, or remove them." : { name: "Please enter your name.", company: "Please enter your company.", host: "Please enter who you’re here to see." }[bad.name];
      bad.focus(); return true;
    }
    async function busy(form, job) {
      const go = form.querySelector(".go");
      if (go.disabled) return;
      go.disabled = true;
      try { await job(); } catch { form.querySelector(".error").textContent = "That didn’t save. Please tell the front desk."; }
      go.disabled = false;
    }
    root.addEventListener("input", e => {
      e.target.closest("form")?.querySelector(".error").replaceChildren();
      if (e.target.type === "tel") {
        const d = e.target.value.replace(/\D/g, "");
        if (d.length === 10 && !e.target.value.startsWith("+") && e.target.selectionStart === e.target.value.length) e.target.value = `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
        if (e.target.form === going) lose();
      }
      if (e.target.closest(".types")) kinds();
    });

    arriving.addEventListener("submit", e => {
      e.preventDefault();
      if (missing(arriving)) return;
      busy(arriving, async () => {
        const v = k => { const f = field(arriving, k); return f.closest("[hidden]") ? "" : f.value; };
        const kind = field(arriving, "kind").value, reason = v("reason").trim();
        const base = { phone: v("phone"), type: type(), reason: reason ? `${kind}: ${reason}` : kind, company: v("company"), host: v("host"), area: v("area") };
        const names = [v("name"), ...[...arriving.querySelectorAll(".crew input")].map(i => i.value)].map(Log.clean);
        await refresh();
        const here = Log.inside(visits).find(x => Log.digits(x.phone) === Log.digits(base.phone) && names.some(m => m.toLowerCase() === x.name.toLowerCase()));
        if (here) { arriving.querySelector(".error").textContent = `${here.name} is already signed in.`; return; }
        await keeper.signIn(names.map(name => ({ ...base, name })));
        await look();
        done(names.length > 1 ? `You’re all in, ${names[0].split(" ")[0]}.` : `You’re in, ${names[0].split(" ")[0]}.`, "Sign out with your phone number when you leave, at any desk.");
      });
    });
    arriving.querySelector(".add").addEventListener("click", () => {
      const li = document.createElement("li"), label = document.createElement("label"), input = document.createElement("input"), drop = document.createElement("button");
      input.required = true; input.maxLength = 80; input.autocomplete = "off"; label.append("Their name", input);
      drop.type = "button"; drop.className = "link"; drop.textContent = "Remove"; drop.addEventListener("click", () => { li.remove(); arriving.querySelector(".add").focus(); });
      li.append(label, drop); arriving.querySelector(".crew ul").append(li); input.focus();
    });

    going.addEventListener("submit", e => {
      e.preventDefault();
      if (missing(going)) return;
      busy(going, async () => {
        if (!found) {
          await refresh();
          const phone = Log.digits(field(going, "phone").value);
          found = Log.inside(visits).filter(v => Log.digits(v.phone) === phone);
          if (!found.length) { lose(); going.querySelector(".error").textContent = "Nobody is signed in with that number. Check it, or ask the front desk."; return; }
          if (found.length > 1) {
            $(".leaving ul").replaceChildren(...found.map(v => { const li = document.createElement("li"), l = document.createElement("label"), i = document.createElement("input"); i.type = "checkbox"; i.checked = true; i.value = v.id; l.append(i, v.name); li.append(l); return li; }));
            $(".leaving").hidden = false; going.querySelector(".go").textContent = "Sign out"; return;
          }
        }
        const ids = found.length > 1 ? [...going.querySelectorAll(".leaving :checked")].map(i => i.value) : [found[0].id];
        if (!ids.length) { going.querySelector(".error").textContent = "Choose at least one person."; return; }
        const first = found.find(v => v.id === ids[0]).name.split(" ")[0];
        await keeper.signOut(ids); await look();
        done(ids.length > 1 ? `${ids.length} people signed out.` : `Goodbye, ${first}.`, "You’re signed out. Travel safely.");
      });
    });

    const at = iso => { const d = new Date(iso), today = d.toDateString() === new Date().toDateString(); return d.toLocaleString([], today ? { hour: "numeric", minute: "2-digit" } : { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); };
    let drawn = "";
    function draw(state) {
      visits = state.visits;
      const list = Log.inside(visits), off = $(".offline");
      $(".count").textContent = list.length;
      off.hidden = state.online && !state.waiting;
      const text = state.online ? "" : `Can’t reach the shared folder. Keep going: sign-ins are safe on this computer${state.waiting ? ` (${state.waiting} waiting)` : ""} and will be sent when it’s back. Other desks may not match until then.`;
      if (state.online) off.hidden = true; else if (off.textContent !== text) off.textContent = text;
      const key = JSON.stringify([list, new Date().toDateString()]);
      if (key === drawn) return;
      drawn = key;
      $(".who h2").textContent = list.length === 1 ? "1 person inside" : `${list.length || "Nobody"} ${list.length ? "people " : ""}inside`;
      $(".who table").hidden = !list.length;
      $(".who tbody").replaceChildren(...list.map(v => {
        const tr = document.createElement("tr");
        [v.name, v.company, v.host, v.area, at(v.in), v.phone, ""].forEach((t, i) => { const td = document.createElement(i ? "td" : "th"); td.textContent = t; if (i === 5) td.className = "tel"; if (i === 6) td.className = "tick"; if (!i) td.scope = "row"; tr.append(td); });
        const td = document.createElement("td"), b = document.createElement("button");
        b.type = "button"; b.className = "link"; b.textContent = "Sign out"; b.setAttribute("aria-label", `Sign out ${v.name}`);
        b.addEventListener("click", async () => { b.disabled = true; try { await keeper.signOut([v.id]); await look(); } catch { b.disabled = false; } });
        td.append(b); tr.append(td); return tr;
      }));
    }
    const look = async () => draw(await keeper.now());
    async function refresh() {
      // A slow network never holds up the person at the desk for long
      await Promise.race([keeper.refresh().catch(() => {}), new Promise(ok => setTimeout(ok, 1500))]);
      await look();
    }
    $(".print").addEventListener("click", () => { document.querySelectorAll(".desk").forEach(d => d.classList.toggle("printing", d === root)); print(); });
    $(".save").addEventListener("click", () => {
      const day = Log.stamp().slice(0, 10), a = document.createElement("a");
      const rows = visits.filter(v => v.in.slice(0, 10) === day || !v.out || v.out.slice(0, 10) === day);
      a.href = URL.createObjectURL(new Blob(["\ufeff" + Log.report(rows)], { type: "text/csv" })); a.download = `Visitors ${day}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    });
    root.querySelector("nav").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { show(b.dataset.go); if (b.dataset.go === "who") refresh(); } });
    $(".done .go").addEventListener("click", () => show("in"));
    // Someone who walks away shouldn't leave their details on the screen
    const awake = () => { clearTimeout(idle); idle = setTimeout(() => { if (view !== "who") show("in"), resetIn(); }, 120000); };
    for (const e of ["input", "pointerdown", "keydown"]) root.addEventListener(e, awake);

    show("in"); kinds(); refresh();
    if (every) (async function again() { setTimeout(async () => { await refresh().catch(() => {}); again(); }, every); })();
    return { refresh };
  };
})();
