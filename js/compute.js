/* The arithmetic of the app, apart from the drawing, so that tools/check_app.js can run it in Node against the
   values the paper prints. Input: data/planning.json. */
(function (root) {
  "use strict";

  const CLASSES = [-2, -1, 0, 1, 2];

  /* The quintile rule of the analysis: 1 + floor(5 (rank - 1) / n), ranks within the region, rank 1 the lowest. */
  function quintile(rank, n) {
    return 1 + Math.floor((5 * (rank - 1)) / n);
  }

  /* The rows of one industry and one measure ("growth" or "level"); region is an index, or -1 for all five. */
  function rows(D, region, code, measure) {
    const out = [];
    const a = D.z[measure], b = D.ind[code][measure], res = D.ind[code].res;
    for (let i = 0; i < D.z.id.length; i++) {
      const r = D.z.reg[i];
      if (region !== -1 && r !== region) continue;
      const n = D.regions[r].n;
      const qAll = quintile(a.rank[i], n), qInd = quintile(b.rank[i], n);
      const diff = qInd - qAll;
      out.push({
        i, region: r, n, rankAll: a.rank[i], rankInd: b.rank[i], qAll, qInd, diff,
        cls: Math.max(-2, Math.min(2, diff)),
        pAll: (100 * (a.rank[i] - 0.5)) / n, pInd: (100 * (b.rank[i] - 0.5)) / n,
        vAll: a.v[i], vInd: b.v[i], res: res[i],
      });
    }
    return out;
  }

  function averageRanks(v) {
    const order = v.map((x, k) => [x, k]).sort((p, q) => p[0] - q[0]);
    const r = new Array(v.length);
    for (let s = 0; s < order.length;) {
      let e = s;
      while (e + 1 < order.length && order[e + 1][0] === order[s][0]) e++;
      for (let k = s; k <= e; k++) r[order[k][1]] = (s + e) / 2 + 1;
      s = e + 1;
    }
    return r;
  }

  function pearson(x, y) {
    const n = x.length;
    let mx = 0, my = 0;
    for (let k = 0; k < n; k++) { mx += x[k]; my += y[k]; }
    mx /= n; my /= n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let k = 0; k < n; k++) {
      sxy += (x[k] - mx) * (y[k] - my); sxx += (x[k] - mx) ** 2; syy += (y[k] - my) ** 2;
    }
    return sxy / Math.sqrt(sxx * syy);
  }

  function spearman(x, y) {
    return pearson(averageRanks(x), averageRanks(y));
  }

  /* Shares of the industry’s resident jobs, and of the ZCTAs, by class; the rank correlation of the two measures
     (of the measures themselves in one region, of the percentile ranks within regions when regions are pooled). */
  function summary(R, pooled) {
    const jobs = { "-2": 0, "-1": 0, "0": 0, "1": 0, "2": 0 }, areas = { "-2": 0, "-1": 0, "0": 0, "1": 0, "2": 0 };
    let total = 0;
    for (const r of R) { jobs[r.cls] += r.res; areas[r.cls] += 1; total += r.res; }
    const share = {}, shareAreas = {};
    for (const k of CLASSES) { share[k] = total ? jobs[k] / total : 0; shareAreas[k] = areas[k] / R.length; }
    return {
      n: R.length, jobs: total, share, shareAreas,
      differ: 1 - share[0], twoOrMore: share[-2] + share[2],
      differAreas: 1 - shareAreas[0], twoOrMoreAreas: shareAreas[-2] + shareAreas[2],
      rho: pooled ? pearson(R.map((r) => r.pAll), R.map((r) => r.pInd)) : spearman(R.map((r) => r.vAll), R.map((r) => r.vInd)),
    };
  }

  /* One line for every industry: the left part of the figure. */
  function industries(D, region, measure) {
    return D.industries.map((ind) => {
      const s = summary(rows(D, region, ind.code, measure), region === -1);
      return { code: ind.code, label: ind.label, name: ind.name, share: s.share, differ: s.differ, twoOrMore: s.twoOrMore, rho: s.rho, jobs: s.jobs };
    });
  }

  const api = { CLASSES, quintile, rows, summary, industries, spearman, pearson };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Compute = api;
})(typeof window !== "undefined" ? window : globalThis);
