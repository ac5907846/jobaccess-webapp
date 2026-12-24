/* Shared helpers: elements, number formats, motion, the tooltip. */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";

  const CLASS_COLOR = { "-2": "#0B5C6E", "-1": "#7FBAC2", "0": "#E3E3DE", "1": "#F0B37E", "2": "#B8501B" };
  const CLASS_LABEL = { "-2": "2 or more lower", "-1": "1 lower", "0": "same", "1": "1 higher", "2": "2 or more higher" };
  const reduce = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function svg(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function el(tag, cls, text, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---- numbers, in the style of the paper: 5%, .58, -.12, 1,204 */
  const int = (n) => Math.round(n).toLocaleString("en-US");
  function pct(x) {
    const v = 100 * x;
    if (v > 0 && v < 0.5) return "<1%";
    return Math.round(v) + "%";
  }
  function dec(x, d) {
    let s = Math.abs(x).toFixed(d == null ? 2 : d);
    const zero = Number(s) === 0;
    if (s.startsWith("0.")) s = s.slice(1);
    if (zero) return "0";
    return (x < 0 ? "-" : "") + s;
  }
  function growth(dln) {
    return Math.round(100 * (Math.exp(dln) - 1)) + "%";
  }
  function classText(diff) {
    if (diff === 0) return "Same quintile on both measures";
    const n = Math.abs(diff);
    return `Industry access ${n} quintile${n > 1 ? "s" : ""} ${diff > 0 ? "higher" : "lower"} than aggregate access`;
  }

  /* ---- motion: a frame loop that also ends when frames do not come (hidden page, virtual time) */
  function animate(ms, step, done) {
    if (reduce || ms <= 0) { step(1); if (done) done(); return () => {}; }
    const t0 = performance.now();
    let over = false, raf = 0;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    function end() {
      if (over) return;
      over = true; cancelAnimationFrame(raf); clearTimeout(guard);
      step(1); if (done) done();
    }
    function tick(now) {
      if (over) return;
      const t = Math.min(1, (now - t0) / ms);
      if (t >= 1) return end();
      step(ease(t));
      raf = requestAnimationFrame(tick);
    }
    const guard = setTimeout(end, ms + 250);
    raf = requestAnimationFrame(tick);
    return () => { if (!over) { over = true; cancelAnimationFrame(raf); clearTimeout(guard); } };
  }

  /* A number that moves from the value it shows to the next one. */
  function count(node, value, format) {
    const from = typeof node._v === "number" ? node._v : value;
    if (node._stop) node._stop();
    node._v = value;
    node._stop = animate(from === value ? 0 : 500, (t) => { node.textContent = format(from + (value - from) * t); });
  }

  /* ---- one tooltip for the whole figure; every label goes in as text */
  const Tip = (function () {
    let box = null;
    function show(x, y, c) {
      box = box || document.getElementById("tip");
      box.textContent = "";
      el("div", "h", c.title, box);
      if (c.sub) el("div", "s", c.sub, box);
      if (c.rows && c.rows.length) {
        const t = el("table", null, null, box);
        for (const r of c.rows) {
          const tr = el("tr", null, null, t), k = el("td", "k", null, tr);
          if (r[2]) { const key = el("i", null, null, k); key.style.background = r[2]; }
          k.appendChild(document.createTextNode(r[0]));
          el("td", "v", r[1], tr);
        }
      }
      if (c.cls != null) {
        const line = el("div", "c", null, box), sw = el("i", null, null, line);
        sw.style.background = CLASS_COLOR[Math.max(-2, Math.min(2, c.cls))];
        el("span", null, classText(c.cls), line);
      }
      box.hidden = false;
      const w = box.offsetWidth, h = box.offsetHeight, W = root.innerWidth, H = root.innerHeight;
      let left = x + 14, top = y + 14;
      if (left + w > W - 6) left = x - w - 12;
      if (top + h > H - 6) top = y - h - 12;
      box.style.left = Math.max(6, left) + "px";
      box.style.top = Math.max(6, top) + "px";
    }
    function hide() { if (box) box.hidden = true; }
    function at(node) {
      const r = node.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    }
    return { show, hide, at };
  })();

  root.U = { svg, el, int, pct, dec, growth, classText, animate, count, Tip, CLASS_COLOR, CLASS_LABEL, reduce };
})(window);
