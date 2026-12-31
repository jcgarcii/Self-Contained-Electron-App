/* The desktop app: set the desk up once, then run it. */
(async () => {
  const form = document.getElementById("setup"), start = s => { form.hidden = true; const el = document.getElementById("desk"); el.hidden = false; Desk(el, { ...s, keeper: api }); };
  const saved = await api.settings();
  if (saved) return start(saved);
  form.hidden = false;
  let folder = "";
  const error = form.querySelector(".error");
  document.getElementById("choose").addEventListener("click", async () => { const f = await api.choose(); if (f) { folder = f; document.getElementById("folder").textContent = f; error.textContent = ""; } });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!folder) { error.textContent = "Choose the shared folder first."; return; }
    const r = await api.setup({ site: form.elements.site.value.trim(), desk: form.elements.desk.value.trim(), folder });
    if (r.error) error.textContent = r.error; else start(r);
  });
})();
