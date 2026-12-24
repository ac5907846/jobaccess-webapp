/* The parts beside the map: the industries, the quintile matrix, the profile of one ZCTA. */
(function (root) {
  "use strict";
  const U = root.U, KS = [-2, -1, 0, 1, 2];

  /* ---- twenty industries: the share of resident jobs by class, ordered by the share whose quintiles differ */
  function Industries(list, D, on) {
    const ROW = 30, rows = {};
    list.style.height = D.industries.length * ROW + "px";
    for (const ind of D.industries) {
      const b = U.el("button", "ind", null, list);
      b.type = "button";
      U.el("span", "nm", ind.label, b);
      const bar = U.el("span", "bar", null, b), segs = {};
      for (const k of KS) { segs[k] = U.el("i", null, null, bar); segs[k].style.background = U.CLASS_COLOR[k]; }
      const val = U.el("span", "val", null, b);
      rows[ind.code] = { b, segs, val, item: null };
      b.addEventListener("click", () => on.pick(ind.code));
      const tip = (x, y) => {
        const it = rows[ind.code].item;
        if (!it) return;
        U.Tip.show(x, y, {
          title: ind.name, sub: `${U.int(it.jobs)} resident jobs, 2023`,
          rows: KS.map((k) => [U.CLASS_LABEL[k], U.pct(it.share[k]), U.CLASS_COLOR[k]]).concat([["rank correlation", U.dec(it.rho)]]),
        });
      };
      b.addEventListener("pointermove", (e) => tip(e.clientX, e.clientY));
      b.addEventListener("pointerleave", U.Tip.hide);
      b.addEventListener("focus", () => { if (b.matches(":focus-visible")) tip(...U.Tip.at(b)); });
      b.addEventListener("blur", U.Tip.hide);
    }
    function update(items, code) {
      const order = items.slice().sort((a, b) => b.differ - a.differ || a.code.localeCompare(b.code));
      order.forEach((it, k) => {
        const r = rows[it.code];
        r.item = it;
        r.b.style.transform = `translateY(${k * ROW}px)`;
        r.b.setAttribute("aria-pressed", it.code === code ? "true" : "false");
        r.b.setAttribute("aria-label", `${it.name}: ${U.pct(it.differ)} of resident jobs in a ZCTA whose quintiles differ`);
        for (const k2 of KS) {
          r.segs[k2].style.flex = `${it.share[k2]} 1 0`;
          r.segs[k2].style.display = it.share[k2] > 0 ? "" : "none";
        }
        r.val.textContent = U.pct(it.differ);
      });
    }
    return { update };
  }

  /* ---- five by five: quintile of aggregate access across, quintile of the industry’s access up */
  function Matrix(host, on) {
    const X0 = 62, Y0 = 6, C = 44, W = 310, H = Y0 + 5 * C + 42;
    const svg = U.svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": "ZCTAs by quintile of aggregate access and of the industry’s access" }, host);
    const cells = [];
    for (let qi = 5; qi >= 1; qi--) {
      for (let qa = 1; qa <= 5; qa++) {
        const x = X0 + (qa - 1) * C, y = Y0 + (5 - qi) * C;
        const g = U.svg("g", { class: "mx-cell", tabindex: 0, role: "img" }, svg);
        U.svg("rect", { class: "mx-bg", x: x + 1, y: y + 1, width: C - 2, height: C - 2, rx: 3 }, g);
        const dot = U.svg("circle", { cx: x + C / 2, cy: y + 16, r: 0, stroke: "rgba(0,0,0,.3)", "stroke-width": 0.7, fill: U.CLASS_COLOR[Math.max(-2, Math.min(2, qi - qa))] }, g);
        const n = U.svg("text", { class: "mx-n", x: x + C / 2, y: y + C - 8 }, g);
        const cell = { qa, qi, g, dot, n, count: 0, jobs: 0 };
        cells.push(cell);
        const enter = (px, py) => on.cell(cell, px, py);
        g.addEventListener("pointermove", (e) => enter(e.clientX, e.clientY));
        g.addEventListener("pointerleave", () => on.cell(null));
        g.addEventListener("focus", () => enter(...U.Tip.at(g)));
        g.addEventListener("blur", () => on.cell(null));
      }
    }
    for (let q = 1; q <= 5; q++) {
      U.svg("text", { class: "ax mid", x: X0 + (q - 0.5) * C, y: Y0 + 5 * C + 16 }, svg).textContent = "Q" + q;
      U.svg("text", { class: "ax end", x: X0 - 7, y: Y0 + (5.5 - q) * C + 4 }, svg).textContent = "Q" + q;
    }
    U.svg("text", { class: "ax mid", x: X0 + 2.5 * C, y: Y0 + 5 * C + 34 }, svg).textContent = "Quintile of aggregate access (Q1 lowest)";
    const yt = U.svg("text", { class: "ax mid", transform: `translate(14 ${Y0 + 2.5 * C}) rotate(-90)` }, svg);
    yt.textContent = "Quintile of the industry’s access";

    function update(R, total) {
      for (const c of cells) { c.count = 0; c.jobs = 0; }
      for (const r of R) { const c = cells[(5 - r.qInd) * 5 + (r.qAll - 1)]; c.count++; c.jobs += r.res; }
      const max = Math.max(1, ...cells.map((c) => c.count));
      for (const c of cells) {
        c.total = total;
        c.dot.setAttribute("r", c.count ? Math.max(2, Math.sqrt(c.count / max) * 13) : 0);
        c.n.textContent = c.count || "";
        c.g.setAttribute("aria-label", `Aggregate access quintile ${c.qa}, industry access quintile ${c.qi}: ${c.count} ZCTAs`);
      }
    }
    return { update };
  }

  /* ---- one ZCTA: where it stands on each industry’s access, against where it stands on aggregate access */
  function Profile(host, on) {
    const W = 310, LAB = 140, X0 = 150, X1 = 302, TOP = 20, ROW = 17;
    const x = (p) => X0 + ((X1 - X0) * p) / 100;
    function update(pf, code) {
      host.textContent = "";
      const n = pf.rows.length, H = TOP + n * ROW + 30;
      const svg = U.svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": "Percentile of access within the region, by industry" }, host);
      for (const p of [0, 50, 100]) {
        U.svg("line", { class: "pf-grid", x1: x(p), x2: x(p), y1: TOP, y2: TOP + n * ROW }, svg);
        U.svg("text", { class: "ax mid", x: x(p), y: TOP + n * ROW + 13 }, svg).textContent = p;
      }
      U.svg("text", { class: "ax mid", x: (X0 + X1) / 2, y: TOP + n * ROW + 27 }, svg).textContent = "percentile within the region";
      pf.rows.forEach((r, k) => {
        const y = TOP + k * ROW + ROW / 2;
        const g = U.svg("g", { class: "pf-row" + (r.code === code ? " on" : ""), tabindex: 0, role: "button", "aria-label": `${r.name}: quintile ${r.qInd}, aggregate access quintile ${pf.qAll}` }, svg);
        U.svg("rect", { x: 0, y: y - ROW / 2, width: W, height: ROW, rx: 3 }, g);
        U.svg("text", { x: LAB, y, "text-anchor": "end" }, g).textContent = r.label;
        U.svg("line", { class: "pf-link", x1: x(pf.pAll), x2: x(r.pInd), y1: y, y2: y }, g);
        U.svg("circle", { class: "pf-dot", cx: x(r.pInd), cy: y, r: 4.2, fill: U.CLASS_COLOR[r.cls] }, g);
        const tip = (px, py) => on.hover(r, px, py);
        g.addEventListener("pointermove", (e) => tip(e.clientX, e.clientY));
        g.addEventListener("pointerleave", () => on.hover(null));
        g.addEventListener("focus", () => { if (g.matches(":focus-visible")) tip(...U.Tip.at(g)); });
        g.addEventListener("blur", () => on.hover(null));
        g.addEventListener("click", () => on.pick(r.code));
        g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); on.pick(r.code); } });
      });
      U.svg("line", { class: "pf-ref", x1: x(pf.pAll), x2: x(pf.pAll), y1: TOP - 4, y2: TOP + n * ROW + 2 }, svg);
      const left = pf.pAll > 55;
      U.svg("text", { class: "ax", x: x(pf.pAll) + (left ? -5 : 5), y: 11, "text-anchor": left ? "end" : "start" }, svg).textContent = "aggregate access";
    }
    return { update };
  }

  root.Panels = { Industries, Matrix, Profile };
})(window);
