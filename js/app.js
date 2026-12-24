/* State of the figure, its controls, the tour through the regions. */
(function () {
  "use strict";
  const U = window.U, C = window.Compute;
  const SLUG = ["swfl", "miami", "tampa", "orlando", "jacksonville"];
  const MEASURES = [["growth", "Growth, 2012 to 2023"], ["level", "Level, 2023"]];
  const STEP_MS = 5500;
  const $ = (id) => document.getElementById(id);

  const state = { region: -1, code: "CNS04", measure: "growth", zcta: null };
  const tour = { on: false, t: 0 };
  let D, G, map, industries, matrix, profile, all = [], scope = [], shown = null, drawnRegion = null;

  const industry = () => D.industries.find((x) => x.code === state.code);
  const regionName = (r) => (r === -1 ? "five regions" : D.regions[r].name);
  const inScope = (r) => state.region === -1 || r.region === state.region;
  function place(i) {
    const county = D.z.county[i], reg = D.regions[D.z.reg[i]].name;
    return county ? `${county} County, ${reg}` : reg;
  }

  /* ---- drawing */
  function render(instant) {
    all = C.rows(D, -1, state.code, state.measure);
    scope = all.filter(inScope);
    const s = C.summary(scope, state.region === -1), ind = industry();

    $("r-title").textContent = `${ind.name}, ${regionName(state.region)}: ` +
      (state.measure === "growth" ? "growth of access, 2012 to 2023" : "level of access, 2023");
    U.count($("r-differ"), s.differ, U.pct);
    U.count($("r-two"), s.twoOrMore, U.pct);
    U.count($("r-rho"), s.rho, U.dec);
    U.count($("r-jobs"), s.jobs, U.int);
    $("r-jobs-label").textContent = `resident jobs in the industry, 2023, in ${s.n} ZCTAs`;

    map.paint(all);
    if (drawnRegion !== state.region) { map.zoom(state.region, instant); drawnRegion = state.region; }
    industries.update(C.industries(D, state.region, state.measure), state.code);
    $("ind-cap").textContent = `share of each industry’s resident jobs in 2023, ${regionName(state.region)}`;
    matrix.update(scope, s.jobs);

    const pinned = state.zcta != null && inScope(all[state.zcta]);
    shown = pinned ? state.zcta : scope.reduce((best, r) => (r.res > best.res ? r : best), scope[0]).i;
    map.select(shown);
    drawProfile();

    for (const b of $("c-region").children) b.setAttribute("aria-pressed", +b.dataset.r === state.region ? "true" : "false");
    for (const b of $("c-measure").children) b.setAttribute("aria-pressed", b.dataset.m === state.measure ? "true" : "false");
  }

  function drawProfile() {
    const i = shown, n = D.regions[D.z.reg[i]].n, a = D.z[state.measure];
    const qAll = C.quintile(a.rank[i], n);
    const rows = D.industries.map((ind) => {
      const b = D.ind[ind.code][state.measure], qInd = C.quintile(b.rank[i], n), diff = qInd - qAll;
      return { code: ind.code, label: ind.label, name: ind.name, rankInd: b.rank[i], qInd, diff, cls: Math.max(-2, Math.min(2, diff)),
               pInd: (100 * (b.rank[i] - 0.5)) / n, res: D.ind[ind.code].res[i] };
    }).sort((x, y) => y.pInd - x.pInd || x.code.localeCompare(y.code));
    $("pf-title").textContent = `ZCTA ${D.z.id[i]}, ${place(i)}`;
    $("pf-cap").textContent = `aggregate access: quintile ${qAll}, rank ${a.rank[i]} of ${n}`;
    profile.update({ qAll, rankAll: a.rank[i], n, pAll: (100 * (a.rank[i] - 0.5)) / n, rows }, state.code);
  }

  /* ---- tooltips */
  function tipZcta(i, x, y) {
    if (i == null) return U.Tip.hide();
    const r = all[i], lab = industry().label, g = state.measure === "growth";
    U.Tip.show(x, y, {
      title: `ZCTA ${D.z.id[i]}`, sub: place(i), cls: r.diff,
      rows: [
        ["Aggregate access", `quintile ${r.qAll} (rank ${r.rankAll} of ${r.n})`],
        [`${lab} access`, `quintile ${r.qInd} (rank ${r.rankInd} of ${r.n})`],
        [g ? "Growth of aggregate access" : "Aggregate access, weighted jobs", g ? U.growth(r.vAll) : U.int(r.vAll)],
        [g ? `Growth of ${lab.toLowerCase()} access` : `${lab} access, weighted jobs`, g ? U.growth(r.vInd) : U.int(r.vInd)],
        ["Resident jobs in the industry, 2023", U.int(r.res)],
      ],
    });
  }

  function tipCell(c, x, y) {
    if (!c) { map.highlight(null); return U.Tip.hide(); }
    map.highlight((r) => inScope(r) && r.qAll === c.qa && r.qInd === c.qi, all);
    U.Tip.show(x, y, {
      title: `${c.count} ZCTA${c.count === 1 ? "" : "s"}`, cls: c.qi - c.qa,
      sub: `aggregate access quintile ${c.qa}, ${industry().label.toLowerCase()} access quintile ${c.qi}`,
      rows: [["Resident jobs in the industry, 2023", U.int(c.jobs)], ["Share of the industry’s resident jobs", U.pct(c.total ? c.jobs / c.total : 0)]],
    });
  }

  function tipProfile(r, x, y) {
    if (!r) return U.Tip.hide();
    const n = D.regions[D.z.reg[shown]].n;
    U.Tip.show(x, y, {
      title: r.name, sub: `ZCTA ${D.z.id[shown]}`, cls: r.diff,
      rows: [["Industry access", `quintile ${r.qInd} (rank ${r.rankInd} of ${n})`], ["Resident jobs in the industry, 2023", U.int(r.res)]],
    });
  }

  /* ---- what the reader chooses */
  function set(change, keepTour) {
    Object.assign(state, change);
    tour.t = 0;
    if (!keepTour) stopTour();
    render(false);
    writeHash();
  }

  function pickZcta(i) {
    $("c-zcta").value = D.z.id[i];
    $("c-note").textContent = "";
    const change = { zcta: i };
    if (state.region !== -1 && D.z.reg[i] !== state.region) change.region = D.z.reg[i];
    set(change, false);
  }

  function find(text) {
    const i = D.z.id.indexOf(text);
    if (i === -1) { $("c-note").textContent = `${text} is not among the 565 ZCTAs shown`; return; }
    $("c-note").textContent = "";
    set({ zcta: i, region: D.z.reg[i] }, false);
  }

  /* ---- the address keeps the view, once the reader has chosen something */
  function writeHash() {
    const q = new URLSearchParams({ r: state.region === -1 ? "all" : SLUG[state.region], i: state.code, m: state.measure });
    if (state.zcta != null) q.set("z", D.z.id[state.zcta]);
    history.replaceState(null, "", "#" + q.toString());
  }

  function readHash() {
    if (location.hash.length < 2) return false;
    const q = new URLSearchParams(location.hash.slice(1));
    const r = SLUG.indexOf(q.get("r"));
    if (r !== -1) state.region = r;
    if (D.ind[q.get("i")]) state.code = q.get("i");
    if (q.get("m") === "level" || q.get("m") === "growth") state.measure = q.get("m");
    const z = D.z.id.indexOf(q.get("z"));
    if (z !== -1) { state.zcta = z; $("c-zcta").value = D.z.id[z]; }
    return true;
  }

  /* ---- the tour: one region after another, until its button or a click on the map stops it */
  function stopTour() { tour.on = false; $("tour").textContent = "Play"; }
  function startTour() { tour.on = true; tour.t = 0; $("tour").textContent = "Pause"; }
  function clock() {
    if (!tour.on || document.hidden) return;
    tour.t += 250;
    if (tour.t < STEP_MS) return;
    tour.t = 0;
    state.region = state.region === D.regions.length - 1 ? -1 : state.region + 1;
    render(false);
    if (location.hash.length > 1) writeHash();
  }

  /* ---- start */
  function controls() {
    const reg = $("c-region"), mea = $("c-measure");
    [["Five regions", -1]].concat(D.regions.map((r, k) => [r.name, k])).forEach(([name, k]) => {
      const b = U.el("button", "key", name, reg);
      b.type = "button"; b.dataset.r = k;
      b.addEventListener("click", () => set({ region: k }, true));
    });
    MEASURES.forEach(([m, name]) => {
      const b = U.el("button", "key", name, mea);
      b.type = "button"; b.dataset.m = m;
      b.addEventListener("click", () => set({ measure: m }, true));
    });
    $("c-find").addEventListener("submit", (e) => { e.preventDefault(); const v = $("c-zcta").value.trim(); if (v) find(v); });
    $("c-zcta").addEventListener("input", (e) => {
      const v = e.target.value.trim();
      if (/^\d{5}$/.test(v)) find(v); else $("c-note").textContent = "";
    });

    const legend = $("legend");
    U.el("span", "ttl", "Quintile of industry access against quintile of aggregate access:", legend);
    for (const k of C.CLASSES) {
      const b = U.el("button", null, null, legend);
      b.type = "button";
      U.el("i", null, null, b).style.background = U.CLASS_COLOR[k];
      U.el("span", null, U.CLASS_LABEL[k], b);
      const on = () => map.highlight((r) => inScope(r) && r.cls === k, all), off = () => map.highlight(null);
      b.addEventListener("pointerenter", on); b.addEventListener("pointerleave", off);
      b.addEventListener("focus", on); b.addEventListener("blur", off);
    }
    const none = U.el("button", "none", null, legend);
    none.type = "button";
    U.el("i", null, null, none);
    U.el("span", null, "fewer than 300 resident jobs in 2012", none);
  }

  function start(data) {
    [D, G] = data;
    controls();
    map = window.MapView($("map"), G, D, { hover: tipZcta, pick: pickZcta, region: (k) => set({ region: k }, false) });
    industries = window.Panels.Industries($("ind-list"), D, { pick: (code) => set({ code }, true) });
    matrix = window.Panels.Matrix($("matrix"), { cell: tipCell });
    profile = window.Panels.Profile($("profile"), { hover: tipProfile, pick: (code) => set({ code }, true) });
    $("boot").remove();

    const landing = !readHash();
    render(true);
    $("tour").hidden = false;
    if (landing && !U.reduce) startTour(); else stopTour();
    $("tour").addEventListener("click", () => (tour.on ? stopTour() : startTour()));
    $("map").addEventListener("click", (e) => { if (!e.target.closest("#tour")) stopTour(); });
    setInterval(clock, 250);
    window.addEventListener("hashchange", () => { if (readHash()) { stopTour(); render(false); } });
  }

  const get = (name) => fetch(`data/${name}?v=8`).then((r) => { if (!r.ok) throw new Error(name); return r.json(); });
  Promise.all([get("planning.json"), get("geometry.json")]).then(start).catch((e) => {
    $("boot").textContent = "The data could not be loaded";
    console.error(e);
  });
})();
