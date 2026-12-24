/* The map: every ZCTA of the sample, colored by its class; it moves to a region and names its counties. */
(function (root) {
  "use strict";
  const U = root.U;
  const SIDE = [-1, 1, -1, 1, 1];          // where a region’s name sits: over the Gulf (-1) or toward the Atlantic (1)
  const BAR_KM = [200, 100, 50, 20, 10, 5, 2];

  function MapView(box, G, D, on) {
    const svg = U.svg("svg", { role: "img", "aria-label": "Map of the ZCTAs of the five regions, colored by class", preserveAspectRatio: "xMidYMid meet" });
    const gCounty = U.svg("g", null, svg), gCtx = U.svg("g", null, svg), gZ = U.svg("g", null, svg);
    const sel = U.svg("path", { class: "sel" }, svg), hov = U.svg("path", { class: "hov" }, svg);
    const gReg = U.svg("g", null, svg), gCty = U.svg("g", null, svg);
    const scale = document.getElementById("scale");

    for (const pass of [false, true]) {
      for (const c of G.counties) {
        if ((c.reg >= 0) === pass) U.svg("path", { d: c.d, class: pass ? "county in" : "county" }, gCounty);
      }
    }
    for (const d of G.context) U.svg("path", { d, class: "ctx" }, gCtx);
    const paths = G.z.map((z, i) => U.svg("path", { d: z.d, class: "z", "data-i": i }, gZ));

    /* the box of each region, and of the five together */
    const boxes = D.regions.map(() => [Infinity, Infinity, -Infinity, -Infinity]);
    const all = [Infinity, Infinity, -Infinity, -Infinity];
    G.z.forEach((z, i) => {
      for (const b of [boxes[D.z.reg[i]], all]) {
        b[0] = Math.min(b[0], z.b[0]); b[1] = Math.min(b[1], z.b[1]); b[2] = Math.max(b[2], z.b[2]); b[3] = Math.max(b[3], z.b[3]);
      }
    });

    const regLabels = D.regions.map((r, k) => {
      const b = boxes[k], t = U.svg("text", { class: "lab reg", y: (b[1] + b[3]) / 2 }, gReg);
      const lines = r.name.split(" ");                       // a name of two words takes two lines, to fit a narrow screen
      lines.forEach((word, j) => {
        const span = U.svg("tspan", { "data-r": k, dy: lines.length === 1 ? "0.35em" : j === 0 ? "-0.2em" : "1.15em" }, t);
        span.textContent = word;
      });
      t._x = SIDE[k] < 0 ? b[0] : b[2];
      t.style.textAnchor = SIDE[k] < 0 ? "end" : "start";
      return t;
    });
    const ctyLabels = G.counties.filter((c) => c.reg >= 0).map((c) => {
      const t = U.svg("text", { class: "lab cty", x: c.c[0], y: c.c[1] }, gCty);
      t.textContent = c.name;
      t._reg = c.reg;
      return t;
    });

    let view = null, region = -1, stop = null;

    function target(r) {
      const b = r === -1 ? all : boxes[r], w = b[2] - b[0], h = b[3] - b[1];
      const px = r === -1 ? 0.3 : 0.07, py = 0.06;         // room at the sides of the state for the names of the regions
      return [b[0] - w * px, b[1] - h * py, w * (1 + 2 * px), h * (1 + 2 * py)];
    }

    function unitsPerPx() {
      const w = box.clientWidth || 1, h = box.clientHeight || 1;
      return Math.max(view[2] / w, view[3] / h);
    }

    function dress() {
      const k = unitsPerPx(), narrow = box.clientWidth < 420;
      gReg.setAttribute("font-size", (narrow ? 12 : 13) * k); gReg.setAttribute("stroke-width", 3.5 * k);
      gCty.setAttribute("font-size", 11 * k); gCty.setAttribute("stroke-width", 3 * k);
      regLabels.forEach((t, j) => { for (const span of t.children) span.setAttribute("x", t._x + SIDE[j] * (narrow ? 3 : 8) * k); });
      const km = BAR_KM.find((v) => (v * 10) / k <= 130) || 2;
      scale.hidden = false;
      scale.firstElementChild.style.width = (km * 10) / k + "px";
      scale.lastElementChild.textContent = km + " km";
    }

    function setView(v) {
      view = v;
      svg.setAttribute("viewBox", v.map((x) => x.toFixed(1)).join(" "));
      dress();
    }

    function names() {
      gReg.style.display = region === -1 ? "" : "none";
      ctyLabels.forEach((t) => { t.style.display = t._reg === region ? "" : "none"; });
    }

    function zoom(r, instant) {
      region = r;
      const to = target(r), from = view;
      if (stop) stop();
      names();
      paths.forEach((p, i) => p.classList.toggle("off", r !== -1 && D.z.reg[i] !== r));
      if (!from || instant) return setView(to);
      stop = U.animate(750, (t) => setView(from.map((a, j) => a + (to[j] - a) * t)));
    }

    function paint(rows) {
      for (const r of rows) paths[r.i].setAttribute("fill", U.CLASS_COLOR[r.cls]);
    }

    function highlight(test, rows) {
      svg.classList.toggle("dim", !!test);
      if (!test) return;
      for (const r of rows) paths[r.i].classList.toggle("hit", test(r));
    }

    function select(i) {
      if (i == null) sel.removeAttribute("d"); else sel.setAttribute("d", G.z[i].d);
    }

    gZ.addEventListener("pointermove", (e) => {
      const i = e.target.dataset.i;
      if (i == null) return;
      hov.setAttribute("d", G.z[+i].d);
      on.hover(+i, e.clientX, e.clientY);
    });
    gZ.addEventListener("pointerleave", () => { hov.removeAttribute("d"); on.hover(null); });
    gZ.addEventListener("click", (e) => { if (e.target.dataset.i != null) on.pick(+e.target.dataset.i); });
    gReg.addEventListener("click", (e) => { if (e.target.dataset.r != null) on.region(+e.target.dataset.r); });
    if (root.ResizeObserver) new ResizeObserver(() => { if (view) dress(); }).observe(box);

    box.insertBefore(svg, box.firstChild);
    return { zoom, paint, highlight, select };
  }

  root.MapView = MapView;
})(window);
