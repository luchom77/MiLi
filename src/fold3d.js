// ---------- Automatic 3D folding of an imported die line ----------
// 1) build a planar graph from cut + fold lines (closing tiny gaps, splitting at crossings)
// 2) find the enclosed faces = board panels
// 3) panels that share a fold line are hinged; a spanning tree from a base panel gives the folding order
// Input: lines = [{ kind: 'cut'|'fold', segs: [[[x,y],[x,y]], ...] }]

function buildPanels(lines) {
  const SNAP = 0.35;                    // mm – endpoints closer than this are the same point
  let segs = [];
  for (const L of lines) for (const s of L.segs) {
    const a = s[0], b = s[1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-6) continue;
    if (L.kind === 'fold' || L.kind === 'vcut') {   // extend creases slightly so they reach the cut they end on
      const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, e = 0.8;
      segs.push({ a: [a[0] - ux * e, a[1] - uy * e], b: [b[0] + ux * e, b[1] + uy * e], kind: L.kind });
    } else segs.push({ a: a.slice(), b: b.slice(), kind: 'cut' });
  }
  if (!segs.length) return null;

  // --- bridge small gaps: nicks in cut lines, dashed creases drawn as separate dashes ---
  {
    const ends = [];
    segs.forEach((s, i) => { ends.push({ p: s.a, i, o: s.b }); ends.push({ p: s.b, i, o: s.a }); });
    const cell = 6, grid = new Map(), k = (x, y) => x + ',' + y;
    ends.forEach((e, j) => { const key = k(Math.floor(e.p[0] / cell), Math.floor(e.p[1] / cell)); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(j); });
    const extra = [];
    ends.forEach((e, j) => {
      const cx = Math.floor(e.p[0] / cell), cy = Math.floor(e.p[1] / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j2 of grid.get(k(cx + dx, cy + dy)) || []) {
        if (j2 <= j) continue;
        const f = ends[j2]; if (f.i === e.i) continue;
        const d = Math.hypot(f.p[0] - e.p[0], f.p[1] - e.p[1]);
        if (d <= SNAP) continue;
        const s1 = segs[e.i], s2 = segs[f.i];
        if (s1.kind !== 'cut' && s2.kind !== 'cut' && d < 5) {
          // only bridge dashes that continue the same straight line
          const d1 = [e.p[0] - e.o[0], e.p[1] - e.o[1]], d2 = [f.o[0] - f.p[0], f.o[1] - f.p[1]], g = [f.p[0] - e.p[0], f.p[1] - e.p[1]];
          const n1 = Math.hypot(...d1), n2 = Math.hypot(...d2);
          if ((d1[0] * d2[0] + d1[1] * d2[1]) / (n1 * n2) > 0.999 && (d1[0] * g[0] + d1[1] * g[1]) / (n1 * d) > 0.999) extra.push({ a: e.p.slice(), b: f.p.slice(), kind: s1.kind });
        } else if (s1.kind === 'cut' && s2.kind === 'cut' && d < 1.2) extra.push({ a: e.p.slice(), b: f.p.slice(), kind: 'cut' });
      }
    });
    segs = segs.concat(extra);
  }

  // --- split at intersections (uniform grid to find candidate pairs) ---
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of segs) for (const p of [s.a, s.b]) { minX = Math.min(minX, p[0]); minY = Math.min(minY, p[1]); maxX = Math.max(maxX, p[0]); maxY = Math.max(maxY, p[1]); }
  const span = Math.max(maxX - minX, maxY - minY, 1), G = Math.max(8, Math.min(200, Math.round(Math.sqrt(segs.length) * 2))), cs = span / G + 1e-9;
  const cells = new Map();
  segs.forEach((s, i) => {
    s.t = [0, 1];
    const x0 = Math.floor((Math.min(s.a[0], s.b[0]) - minX - SNAP) / cs), x1 = Math.floor((Math.max(s.a[0], s.b[0]) - minX + SNAP) / cs);
    const y0 = Math.floor((Math.min(s.a[1], s.b[1]) - minY - SNAP) / cs), y1 = Math.floor((Math.max(s.a[1], s.b[1]) - minY + SNAP) / cs);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const key = x * 100003 + y; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(i); }
  });
  const tested = new Set();
  const onSeg = (p, s) => {   // param t of p's projection if p lies on s
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], L2 = dx * dx + dy * dy;
    const t = ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / L2;
    if (t <= 0 || t >= 1) return null;
    const qx = s.a[0] + dx * t, qy = s.a[1] + dy * t;
    return Math.hypot(p[0] - qx, p[1] - qy) <= SNAP ? t : null;
  };
  for (const list of cells.values()) {
    for (let m = 0; m < list.length; m++) for (let n = m + 1; n < list.length; n++) {
      const i = list[m], j = list[n], key = i < j ? i * 1e7 + j : j * 1e7 + i;
      if (tested.has(key)) continue; tested.add(key);
      const s = segs[i], r = segs[j];
      const d1x = s.b[0] - s.a[0], d1y = s.b[1] - s.a[1], d2x = r.b[0] - r.a[0], d2y = r.b[1] - r.a[1];
      const den = d1x * d2y - d1y * d2x;
      if (Math.abs(den) > 1e-9) {
        const t = ((r.a[0] - s.a[0]) * d2y - (r.a[1] - s.a[1]) * d2x) / den;
        const u = ((r.a[0] - s.a[0]) * d1y - (r.a[1] - s.a[1]) * d1x) / den;
        const L1 = Math.hypot(d1x, d1y), L2 = Math.hypot(d2x, d2y);
        if (t > -SNAP / L1 && t < 1 + SNAP / L1 && u > -SNAP / L2 && u < 1 + SNAP / L2) {
          if (t > 0 && t < 1) s.t.push(t);
          if (u > 0 && u < 1) r.t.push(u);
        }
      }
      // endpoints touching the other segment (T-junctions, collinear overlaps)
      for (const p of [r.a, r.b]) { const t = onSeg(p, s); if (t != null) s.t.push(t); }
      for (const p of [s.a, s.b]) { const t = onSeg(p, r); if (t != null) r.t.push(t); }
    }
  }

  // --- vertices (snapped) and edges ---
  const verts = [], vgrid = new Map();
  const vid = p => {
    const gx = Math.round(p[0] / SNAP), gy = Math.round(p[1] / SNAP);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const id of vgrid.get((gx + dx) + ',' + (gy + dy)) || []) if (Math.hypot(verts[id][0] - p[0], verts[id][1] - p[1]) <= SNAP) return id;
    }
    const id = verts.length; verts.push([p[0], p[1]]);
    const key = gx + ',' + gy; if (!vgrid.has(key)) vgrid.set(key, []); vgrid.get(key).push(id);
    return id;
  };
  const edges = new Map();   // "u,v" (u<v) → kind
  for (const s of segs) {
    const ts = [...new Set(s.t.map(t => Math.round(t * 1e6) / 1e6))].sort((a, b) => a - b);
    let prev = vid(s.a);
    for (let q = 1; q < ts.length; q++) {
      const t = ts[q], p = [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t];
      const id = q === ts.length - 1 ? vid(s.b) : vid(p);
      if (id !== prev) {
        const key = prev < id ? prev + ',' + id : id + ',' + prev;
        if (!edges.has(key) || s.kind === 'cut') edges.set(key, s.kind);
      }
      prev = id;
    }
  }
  // adjacency + prune dangling edges
  const adj = verts.map(() => new Set());
  for (const key of edges.keys()) { const [u, v] = key.split(',').map(Number); adj[u].add(v); adj[v].add(u); }
  const stack = []; adj.forEach((s, i) => { if (s.size === 1) stack.push(i); });
  while (stack.length) {
    const u = stack.pop(); if (adj[u].size !== 1) continue;
    const v = [...adj[u]][0]; adj[u].delete(v); adj[v].delete(u);
    edges.delete(u < v ? u + ',' + v : v + ',' + u);
    if (adj[v].size === 1) stack.push(v);
  }
  // --- faces by walking half-edges (face on the left) ---
  const order = adj.map((s, i) => [...s].sort((a, b) => Math.atan2(verts[a][1] - verts[i][1], verts[a][0] - verts[i][0]) - Math.atan2(verts[b][1] - verts[i][1], verts[b][0] - verts[i][0])));
  const faceOf = new Map();  // "u>v" → face index
  const faces = [];
  for (const key of edges.keys()) {
    const [p, q] = key.split(',').map(Number);
    for (const [u0, v0] of [[p, q], [q, p]]) {
      if (faceOf.has(u0 + '>' + v0)) continue;
      const fi = faces.length, loop = [];
      let u = u0, v = v0, guard = 0;
      while (!faceOf.has(u + '>' + v) && guard++ < 200000) {
        faceOf.set(u + '>' + v, fi); loop.push(u);
        const nb = order[v], i = nb.indexOf(u), w = nb[(i - 1 + nb.length) % nb.length];
        u = v; v = w;
      }
      let A = 0; for (let k2 = 0; k2 < loop.length; k2++) { const a = verts[loop[k2]], b = verts[loop[(k2 + 1) % loop.length]]; A += a[0] * b[1] - b[0] * a[1]; }
      faces.push({ loop, area: A / 2 });
    }
  }
  const panels = [];
  faces.forEach((f, i) => {
    if (f.area <= 1) return;
    const poly = f.loop.map(id => verts[id]);
    let cx = 0, cy = 0, A6 = 0;
    for (let k2 = 0; k2 < poly.length; k2++) { const a = poly[k2], b = poly[(k2 + 1) % poly.length], c = a[0] * b[1] - b[0] * a[1]; cx += (a[0] + b[0]) * c; cy += (a[1] + b[1]) * c; A6 += 3 * c; }
    f.pi = panels.length;
    panels.push({ face: i, poly, area: f.area, c: [cx / A6, cy / A6], holes: [] });
  });
  // --- hinges: fold edges with a panel on each side ---
  const hmap = new Map();
  for (const [key, kind] of edges) {
    if (kind === 'cut') continue;
    const [u, v] = key.split(',').map(Number);
    const f1 = faces[faceOf.get(u + '>' + v)], f2 = faces[faceOf.get(v + '>' + u)];
    if (!f1 || !f2 || f1.pi == null || f2.pi == null || f1.pi === f2.pi) continue;
    const a = Math.min(f1.pi, f2.pi), b = Math.max(f1.pi, f2.pi), hk = a + '|' + b;
    if (!hmap.has(hk)) hmap.set(hk, { p: a, q: b, pts: [], len: 0, vlen: 0, dir: null, best: 0 });
    const h = hmap.get(hk), A = verts[u], B = verts[v], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    h.pts.push(A, B); h.len += len; if (kind === 'vcut') h.vlen += len;
    (h.pieces = h.pieces || []).push({ A, B, kind });
    if (len > h.best) { h.best = len; h.dir = [(B[0] - A[0]) / len, (B[1] - A[1]) / len]; h.o = A; }
  }
  const hinges = [...hmap.values()].map(h => {
    // hinge axis = the line of the longest crease piece, spanning all pieces of this crease
    const o = h.o; let tmin = Infinity, tmax = -Infinity;
    for (const p of h.pts) { const t = (p[0] - o[0]) * h.dir[0] + (p[1] - o[1]) * h.dir[1]; tmin = Math.min(tmin, t); tmax = Math.max(tmax, t); }
    let pmin = [o[0] + h.dir[0] * tmin, o[1] + h.dir[1] * tmin], pmax = [o[0] + h.dir[0] * tmax, o[1] + h.dir[1] * tmax];
    // creases within 1° of horizontal/vertical are made exactly straight (avoids tiny tilts from snapping)
    if (Math.abs(h.dir[0]) < 0.0175) { const x = (pmin[0] + pmax[0]) / 2; pmin = [x, pmin[1]]; pmax = [x, pmax[1]]; }
    else if (Math.abs(h.dir[1]) < 0.0175) { const y = (pmin[1] + pmax[1]) / 2; pmin = [pmin[0], y]; pmax = [pmax[0], y]; }
    const mid = [(pmin[0] + pmax[0]) / 2, (pmin[1] + pmax[1]) / 2];
    // V-groove and crease pieces of this fold line, merged where they continue each other
    const pieceSegs = kind => {
      const iv = h.pieces.filter(pc => (pc.kind === 'vcut') === (kind === 'vcut')).map(pc => {
        const t1 = (pc.A[0] - o[0]) * h.dir[0] + (pc.A[1] - o[1]) * h.dir[1], t2 = (pc.B[0] - o[0]) * h.dir[0] + (pc.B[1] - o[1]) * h.dir[1];
        return [Math.min(t1, t2), Math.max(t1, t2)];
      }).sort((u, v) => u[0] - v[0]);
      const m = []; for (const s of iv) { if (m.length && s[0] <= m[m.length - 1][1] + 0.05) m[m.length - 1][1] = Math.max(m[m.length - 1][1], s[1]); else m.push(s.slice()); }
      return m.map(([u, v]) => [[pmin[0] + h.dir[0] * (u - tmin), pmin[1] + h.dir[1] * (u - tmin)], [pmin[0] + h.dir[0] * (v - tmin), pmin[1] + h.dir[1] * (v - tmin)]]);
    };
    return { p: h.p, q: h.q, a: pmin, b: pmax, mid, vcut: h.vlen > 0.5, vsegs: h.vlen > 0.5 ? pieceSegs('vcut') : [], csegs: pieceSegs('fold'), key: Math.round(mid[0] * 2) / 2 + ',' + Math.round(mid[1] * 2) / 2 };
  });
  return { panels, hinges };
}

function pointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

// cfg: { root: [x,y] | null, angles: {key: deg}, flip: bool (drawing shows the outside), upright: deg }
function foldModel(graph, cfg) {
  const { panels, hinges } = graph;
  const notes = [];
  if (!panels.length) return { panels: [], upright: -90, notes: ['No closed panels found – check that the outline is assigned to a cut ink.'], faces: [], hinges: [] };
  const nb = panels.map(() => []);
  hinges.forEach((h, i) => { nb[h.p].push(i); nb[h.q].push(i); });
  // connected pieces
  const comp = panels.map(() => -1); let nc = 0;
  for (let i = 0; i < panels.length; i++) if (comp[i] < 0) {
    const st = [i]; comp[i] = nc;
    while (st.length) { const u = st.pop(); for (const hi of nb[u]) { const h = hinges[hi], v = h.p === u ? h.q : h.p; if (comp[v] < 0) { comp[v] = nc; st.push(v); } } }
    nc++;
  }
  const pieces = Array.from({ length: nc }, (_, c) => ({ c, ids: [], area: 0 }));
  panels.forEach((p, i) => { pieces[comp[i]].ids.push(i); pieces[comp[i]].area += p.area; });
  const biggest = Math.max(...pieces.map(p => p.area));
  // single panels lying inside another panel are holes; tiny loose pieces are scrap
  const holeOf = new Map(), keep = new Set();
  for (const pc of pieces) {
    if (pc.ids.length === 1) {
      const me = panels[pc.ids[0]];
      const host = panels.findIndex((q, j) => j !== pc.ids[0] && comp[j] !== pc.c && q.area > me.area && pointInPoly(me.c, q.poly) && pointInPoly(me.poly[0], q.poly));
      if (host >= 0) { holeOf.set(pc.ids[0], host); continue; }
    }
    if (pc.area >= biggest * 0.03) keep.add(pc.c);
  }
  // base panel of each piece: the chosen one, otherwise the largest
  const rootOf = new Map();
  let chosen = -1;
  if (cfg.root) chosen = panels.findIndex((p, i) => keep.has(comp[i]) && !holeOf.has(i) && pointInPoly(cfg.root, p.poly));
  for (const c of keep) {
    const ids = pieces[c].ids.filter(i => !holeOf.has(i));
    // default base: among the biggest panels, the one with the most fold lines (the box bottom)
    const maxA = Math.max(...ids.map(i => panels[i].area));
    const big = ids.filter(i => panels[i].area >= maxA * 0.85);
    const score = i => nb[i].reduce((t, hi) => { const h = hinges[hi]; return t + panels[h.p === i ? h.q : h.p].area; }, 0);
    const best = big.reduce((a, b) => score(b) > score(a) ? b : a);
    rootOf.set(c, chosen >= 0 && comp[chosen] === c ? chosen : best);
  }
  // BFS spanning tree
  const parent = panels.map(() => null), depth = panels.map(() => -1), via = panels.map(() => null);
  for (const [, r] of rootOf) {
    depth[r] = 0; const q = [r];
    while (q.length) {
      const u = q.shift();
      for (const hi of nb[u]) {
        const h = hinges[hi], v = h.p === u ? h.q : h.p;
        if (depth[v] >= 0 || holeOf.has(v)) continue;
        depth[v] = depth[u] + 1; parent[v] = u; via[v] = h; q.push(v);
      }
    }
  }
  const D = Math.max(1, ...depth);
  // default fold: 90°, except walls that roll over inside (same size as the wall they hang from,
  // hinged parallel to it, at the end of the chain) → 180°
  const hdir = h => { const dx = h.b[0] - h.a[0], dy = h.b[1] - h.a[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L, L]; };
  const depthAcross = (poly, h) => { const [ux, uy] = hdir(h); const d = poly.map(q => (q[0] - h.a[0]) * -uy + (q[1] - h.a[1]) * ux); return Math.max(...d) - Math.min(...d); };
  const kids = panels.map(() => []); parent.forEach((pa, i) => { if (pa != null) kids[pa].push(i); });
  const defAngle = new Map();
  panels.forEach((p, i) => {
    const pa = parent[i]; if (pa == null || parent[pa] == null) return;
    const h = via[i], hp = via[pa], a = hdir(h), b = hdir(hp);
    if (Math.abs(a[0] * b[1] - a[1] * b[0]) > 0.02) return;                       // hinges not parallel
    if (Math.abs(a[2] - b[2]) > 0.15 * b[2]) return;                                // different wall length
    const d1 = depthAcross(p.poly, h), d2 = depthAcross(panels[pa].poly, hp);
    if (Math.abs(d1 - d2) > 0.15 * d2) return;                                      // different wall height
    const gp = parent[pa];
    if (parent[gp] != null) { const g = hdir(via[gp]); if (Math.abs(a[0] * g[1] - a[1] * g[0]) < 0.02) return; }   // third parallel fold in a row = tube
    if (nb[i].some(hi => { const hh = hinges[hi]; if (hh === h) return false; const c = hdir(hh); return Math.abs(a[0] * c[1] - a[1] * c[0]) < 0.02; })) return;   // part of a tube
    defAngle.set(h.key, 180);
  });
  // confirm: folded at 90° the candidate would sit on a box face already covered by another full panel
  if (defAngle.size && typeof THREE !== 'undefined') {
    const tmp = [];
    panels.forEach((p, i) => { if (depth[i] >= 0) tmp.push({ id: 'f' + i, src: i, parent: parent[i] == null ? null : 'f' + parent[i], hinge: via[i] ? [via[i].a, via[i].b] : null, angle: via[i] && cfg.angles && cfg.angles[via[i].key] != null ? cfg.angles[via[i].key] : 90, poly: p.poly }); });
    const fr = foldFrames({ panels: tmp });
    const sub = i => { const out = new Set([i]); let grow = true; while (grow) { grow = false; parent.forEach((pa, k) => { if (pa != null && out.has(pa) && !out.has(k)) { out.add(k); grow = true; } }); } return out; };
    const placed = tmp.map(t => {
      const M = fr.get(t.id), R3 = new THREE.Matrix3().setFromMatrix4(M), n = new THREE.Vector3(0, 0, 1).applyMatrix3(R3).toArray().map(Math.abs);
      const ax = n.indexOf(Math.max(...n)); if (n[ax] < 0.95) return null;
      const pts = t.poly.map(q => new THREE.Vector3(q[0], q[1], 0).applyMatrix4(M).toArray());
      const u = (ax + 1) % 3, w = (ax + 2) % 3;
      return { src: t.src, ax, c: pts[0][ax], u0: Math.min(...pts.map(q => q[u])), u1: Math.max(...pts.map(q => q[u])), w0: Math.min(...pts.map(q => q[w])), w1: Math.max(...pts.map(q => q[w])), area: panels[t.src].area };
    }).filter(Boolean);
    for (const [key] of [...defAngle]) {
      const i = panels.findIndex((p, k) => via[k] && via[k].key === key); const me = placed.find(q => q.src === i);
      if (!me) { defAngle.delete(key); continue; }
      const mine = sub(i);
      const hit = placed.some(o => {
        if (mine.has(o.src) || o.ax !== me.ax || Math.abs(o.c - me.c) > 3 || comp[o.src] !== comp[i]) return false;
        const ov = Math.max(0, Math.min(o.u1, me.u1) - Math.max(o.u0, me.u0)) * Math.max(0, Math.min(o.w1, me.w1) - Math.max(o.w0, me.w0));
        return ov > 0.5 * me.area && o.area > 0.5 * me.area;
      });
      if (!hit) defAngle.delete(key);
    }
  }
  const angleOf = h => cfg.angles && cfg.angles[h.key] != null ? cfg.angles[h.key] : (defAngle.get(h.key) || 90);
  const sx = cfg.flip ? -1 : 1;
  const MAP = cfg.remap || (p => p);
  const P = p => { const q = MAP(p); return [q[0] * sx, q[1]]; };
  const out = [];
  panels.forEach((p, i) => {
    if (depth[i] < 0 || !keep.has(comp[i])) return;
    const holes = [...holeOf].filter(([, host]) => host === i).map(([h]) => panels[h].poly.map(P));
    // V-grooves on this panel's edges (the viewer bevels those edges at 45°)
    const vlines = hinges.filter(h => h.vcut && (h.p === i || h.q === i)).flatMap(h => h.vsegs.map(([a, b]) => [P(a), P(b)]));
    const jsegs = hinges.filter(h => h.p === i || h.q === i).flatMap(h => h.csegs.map(([a, b]) => [P(a), P(b)]));
    const o = { id: 'f' + i, src: i, piece: comp[i], poly: p.poly.map(P), holes, vlines, jsegs, parent: parent[i] == null ? null : 'f' + parent[i], layer: vlines.length ? 0 : ((i % 3) - 1) * 0.4, kind: 'wall' };
    if (parent[i] != null) {
      const h = via[i], d = depth[i];
      o.hinge = [P(h.a), P(h.b)];
      o.angle = angleOf(h);
      o.stage = [(d - 1) / D * 0.92, d / D * 0.92 + 0.08];
      o.hingeKey = h.key;
      o.hingeV = !!h.vcut;
    }
    out.push(o);
  });
  const dropped = pieces.filter(pc => !keep.has(pc.c) && !pc.ids.some(i => holeOf.has(i))).length;
  if (dropped) notes.push(`${dropped} small loose piece${dropped > 1 ? 's' : ''} left out of the 3D view.`);
  if (keep.size > 1) notes.push(`${keep.size} separate pieces found – each folds on its own.`);
  if (!hinges.length) notes.push('No fold lines connect the panels – check that creases are assigned to a fold ink.');
  return {
    panels: out, upright: cfg.upright != null ? cfg.upright : -90, notes,
    faces: panels.map((p, i) => ({ poly: p.poly.map(MAP), c: p.c, used: depth[i] >= 0 && keep.has(comp[i]), root: [...rootOf.values()].includes(i) })),
    hinges: hinges.filter(h => depth[h.p] >= 0 && depth[h.q] >= 0 && (via[h.p] === h || via[h.q] === h)).map(h => ({ key: h.key, a: MAP(h.a), b: MAP(h.b), mid: MAP(h.mid), angle: angleOf(h) })),
  };
}



// ---------- measuring the folded box ----------
// frames: fold-frame matrix of every panel at full fold (no layer offsets)
function foldFrames(fm) {
  const byId = new Map(fm.panels.map(p => [p.id, p])), M = new Map();
  const get = p => {
    if (M.has(p.id)) return M.get(p.id);
    let m = new THREE.Matrix4();
    if (p.parent) {
      let [a, b] = p.hinge;
      const cx = p.poly.reduce((s, q) => s + q[0], 0) / p.poly.length, cy = p.poly.reduce((s, q) => s + q[1], 0) / p.poly.length;
      if ((b[0] - a[0]) * (cy - a[1]) - (b[1] - a[1]) * (cx - a[0]) < 0) [a, b] = [b, a];
      const axis = new THREE.Vector3(b[0] - a[0], b[1] - a[1], 0).normalize();
      m = get(byId.get(p.parent)).clone().multiply(new THREE.Matrix4().makeTranslation(a[0], a[1], 0))
        .multiply(new THREE.Matrix4().makeRotationAxis(axis, p.angle * Math.PI / 180))
        .multiply(new THREE.Matrix4().makeTranslation(-a[0], -a[1], 0));
    }
    M.set(p.id, m); return m;
  };
  fm.panels.forEach(get);
  return M;
}
const polyArea = q => { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };

// Analyse the folded main piece: its size along the 3 fold-frame axes, a sensible upright orientation,
// and which fold-frame axis each panel's flat x / y direction ends up on.
function analyzeFold(graph, fm) {
  if (!fm.panels.length) return null;
  const frames = foldFrames(fm);
  const pieceArea = new Map();
  for (const p of fm.panels) pieceArea.set(p.piece, (pieceArea.get(p.piece) || 0) + polyArea(p.poly));
  const main = [...pieceArea].sort((a, b) => b[1] - a[1])[0][0];
  const mainPanels = fm.panels.filter(p => p.piece === main);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], v = new THREE.Vector3();
  for (const p of mainPanels) for (const q of p.poly) { v.set(q[0], q[1], 0).applyMatrix4(frames.get(p.id)); const a = v.toArray(); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k]); hi[k] = Math.max(hi[k], a[k]); } }
  const ext = hi.map((h, k) => h - lo[k]);
  if (ext.filter(e => e > 1).length < 3) return null;       // not a 3D box (e.g. nothing folds)
  const axisOf = vec => { const a = vec.toArray().map(Math.abs); const k = a.indexOf(Math.max(...a)); return a[k] > 0.9 ? k : -1; };
  // which face of the box each panel lies on
  const faces = Array.from({ length: 6 }, () => ({ n: 0, full: 0, partial: 0 }));
  const dirs = new Map();
  for (const p of fm.panels) {
    const R = new THREE.Matrix3().setFromMatrix4(frames.get(p.id));
    dirs.set(p.src, { x: axisOf(new THREE.Vector3(1, 0, 0).applyMatrix3(R)), y: axisOf(new THREE.Vector3(0, 1, 0).applyMatrix3(R)) });
    if (p.piece !== main) continue;
    const n = new THREE.Vector3(0, 0, 1).applyMatrix3(R), ax = axisOf(n); if (ax < 0) continue;
    v.set(p.poly[0][0], p.poly[0][1], 0).applyMatrix4(frames.get(p.id));
    const c = v.toArray()[ax], tol = Math.max(2, ext[ax] * 0.04);
    const side = Math.abs(c - lo[ax]) <= tol ? 0 : Math.abs(c - hi[ax]) <= tol ? 1 : -1; if (side < 0) continue;
    const f = faces[ax * 2 + side], faceArea = ext[(ax + 1) % 3] * ext[(ax + 2) % 3];
    f.n++; if (polyArea(p.poly) >= faceArea * 0.8) f.full++; else f.partial++;
  }
  // upright: an open face goes on top (trays); otherwise the axis whose faces are made of flaps
  let up = -1, upSign = 1;
  const open = [0, 1, 2, 3, 4, 5].filter(i => faces[i].n === 0);
  if (open.length) { up = Math.floor(open[0] / 2); upSign = open[0] % 2 ? 1 : -1; }
  else {
    const cand = [0, 1, 2].filter(k => faces[k * 2].full < 2 && faces[k * 2 + 1].full < 2);
    const score = k => faces[k * 2].partial + faces[k * 2 + 1].partial;
    const pool = cand.length ? cand : [0, 1, 2];
    up = pool.reduce((a, b) => score(b) > score(a) ? b : a);
    if (score(up) === 0) up = 2;     // fallback: lie on the base panel
  }
  const hz = [0, 1, 2].filter(k => k !== up).sort((a, b) => ext[b] - ext[a]);
  const unit = k => new THREE.Vector3(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0);
  const U = unit(up).multiplyScalar(upSign), Lv = unit(hz[0]), Wv = new THREE.Vector3().crossVectors(Lv, U);
  const rot = new THREE.Matrix4().makeBasis(Lv, U, Wv).transpose();   // rows: L→x, up→y, W→z
  const q = new THREE.Quaternion().setFromRotationMatrix(rot);
  const closed = [0, 1, 2].map(k => (faces[k * 2].n > 0 ? 1 : 0) + (faces[k * 2 + 1].n > 0 ? 1 : 0));
  return { ext, dirs, defaultQ: q.toArray(), main, closed };
}
// which fold-frame axis is length / width / height for a given orientation
function axisLabels(ext, qArr) {
  const q = new THREE.Quaternion().fromArray(qArr);
  const world = [0, 1, 2].map(k => { const w = new THREE.Vector3(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0).applyQuaternion(q).toArray().map(Math.abs); return w.indexOf(Math.max(...w)); });
  const H = world.indexOf(1), hz = [0, 1, 2].filter(k => k !== H).sort((a, b) => ext[b] - ext[a]);
  return { L: hz[0], W: hz[1], H };
}
// Stretch map: split the flat die line at its straight creases and scale each strip
// according to the box axis it folds onto (full or half of that size); other strips keep their size.
function makeRemap(graph, an, target /* crease size per fold-frame axis */, overrides /* {x:{i:len}, y:{i:len}} */) {
  const info = {};
  const build = (coord, isBreak) => {
    const ov = (overrides && overrides[coord ? 'y' : 'x']) || {};
    const meta = [];
    const lo = Math.min(...graph.panels.flatMap(p => p.poly.map(q => q[coord]))), hi = Math.max(...graph.panels.flatMap(p => p.poly.map(q => q[coord])));
    const br = [];
    for (const h of graph.hinges) if (isBreak(h)) br.push(h.a[coord]);
    br.sort((a, b) => a - b);
    const pts = [lo]; for (const b of br) if (b - pts[pts.length - 1] > 0.5 && hi - b > 0.5) pts.push(b); pts.push(hi);
    const news = [lo];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], mid = (a + b) / 2, len = b - a, votes = [0, 0, 0];
      graph.panels.forEach((p, pi) => {
        const d = an.dirs.get(pi); if (!d) return;
        const xs = p.poly.map(q => q[coord]), os = p.poly.map(q => q[1 - coord]);
        if (Math.min(...xs) < mid && Math.max(...xs) > mid) { const ax = coord === 0 ? d.x : d.y; if (ax >= 0) votes[ax] += Math.max(...os) - Math.min(...os); }
      });
      const ax = votes.indexOf(Math.max(...votes));
      let f = 1, mode = 'const';
      if (votes[ax] > 0) {
        const E = an.ext[ax], r = len / E;
        if (Math.abs(r - 1) < 0.12) mode = 'full'; else if (Math.abs(r - 0.5) < 0.06) mode = 'half';
        if (mode !== 'const') f = target[ax] / E;
      }
      const nl = mode === 'const' && ov[i] > 0 ? ov[i] : len * f;   // strips that keep their size can be set directly
      meta.push({ axis: mode === 'const' ? -1 : ax, mode, len });
      news.push(news[news.length - 1] + nl);
    }
    info[coord ? 'y' : 'x'] = { pts, news, meta };
    return x => {
      if (x <= pts[0]) return news[0] + (x - pts[0]);
      for (let i = 0; i + 1 < pts.length; i++) if (x <= pts[i + 1]) return news[i] + (x - pts[i]) / (pts[i + 1] - pts[i] || 1) * (news[i + 1] - news[i]);
      return news[news.length - 1] + (x - pts[pts.length - 1]);
    };
  };
  const fx = build(0, h => Math.abs(h.a[0] - h.b[0]) < 0.3), fy = build(1, h => Math.abs(h.a[1] - h.b[1]) < 0.3);
  const fn = p => [fx(p[0]), fy(p[1])];
  fn.info = info;
  return fn;
}



// inside size per fold-frame axis. Creases sit in the middle of the board → minus one thickness;
// V-grooves mark the outside corner → minus one thickness for every closed side.
function insideSizes(an, T, vgroove) { return an.ext.map((e, k) => Math.max(0, e - (vgroove ? T * an.closed[k] : T))); }
function outsideFromInside(an, inside, T, vgroove) { return inside.map((v, k) => v + (vgroove ? T * an.closed[k] : T)); }

if (typeof module !== 'undefined') module.exports = { buildPanels, foldModel, analyzeFold, axisLabels, makeRemap, foldFrames, insideSizes };
