// ---------- Wooden boxes (laser / CNC sheet material, finger joints) ----------
// Each part is a flat polygon laid out on the sheet; parts are assembled into the box in 3D
// (no folding). Cut outlines are offset by half the kerf.

const WOODS = {
  mdf:      { name: 'MDF',                        th: [2.5, 3, 4, 5, 6, 9, 12, 16, 18], def: 3,  face: '#b78d5e', edge: '#8c6438', look: 'mdf',   density: 750, kerf: 0.15 },
  mdfblack: { name: 'Black MDF (dyed through)',   th: [3, 6, 9, 12, 16, 18],          def: 3,  face: '#2e2c2a', edge: '#1f1e1d', look: 'mdf',   density: 750, kerf: 0.15 },
  hdf:      { name: 'HDF / hardboard',            th: [2.5, 3, 4, 5, 6],              def: 3,  face: '#6f4c2f', edge: '#54371f', look: 'mdf',   density: 900, kerf: 0.12 },
  birch:    { name: 'Birch plywood',              th: [1.5, 3, 4, 6, 9, 12, 15, 18],  def: 4,  face: '#e2cb9e', edge: '#d3b685', look: 'ply',   density: 680, kerf: 0.15 },
  poplar:   { name: 'Poplar plywood',             th: [3, 4, 5, 6, 9, 12, 15, 18],    def: 4,  face: '#e8dbb4', edge: '#d6c597', look: 'ply',   density: 450, kerf: 0.2 },
  okoume:   { name: 'Okoumé plywood',             th: [3, 4, 5, 6, 9, 12, 15, 18],    def: 4,  face: '#c8916c', edge: '#b47f5a', look: 'ply',   density: 500, kerf: 0.18 },
  pine:     { name: 'Pine (solid wood)',          th: [6, 9, 12, 15, 18, 20],         def: 12, face: '#e4c58c', edge: '#d0aa6e', look: 'solid', density: 500, kerf: 0.25 },
  oak:      { name: 'Oak (solid wood)',           th: [6, 9, 12, 15, 18, 20],         def: 12, face: '#c09662', edge: '#a37a48', look: 'solid', density: 700, kerf: 0.25 },
  walnut:   { name: 'Walnut (solid wood)',        th: [6, 9, 12, 15, 18],             def: 9,  face: '#6b4a33', edge: '#563a27', look: 'solid', density: 650, kerf: 0.25 },
};

const woodParams = (def) => [
  { key: 'mat', label: 'Material', def: def.mat || 'mdf', type: 'select', options: () => Object.entries(WOODS).map(([k, w]) => [k, w.name]) },
  { key: 'L', label: 'Length', def: def.L, min: 20, max: 2000 },
  { key: 'W', label: 'Width', def: def.W, min: 20, max: 2000 },
  { key: 'H', label: 'Height', def: def.H, min: 10, max: 2000 },
  { key: 'T', label: 'Thickness', def: def.T || 3, min: 1, max: 40, step: 0.5 },
  { key: 'inside', label: 'Sizes are inside sizes', def: 1, type: 'bool' },
  { key: 'fw', label: 'Finger width', def: 0, min: 0, max: 200, hint: '0 = auto (2.5 × thickness)' },
  { key: 'tool', label: 'Cut with', def: 'laser', type: 'select', options: () => [['laser', 'Laser cutter'], ['cnc', 'CNC router']] },
  { key: 'kerf', label: 'Kerf compensation', def: 0.15, min: 0, max: 3, step: 0.01, hint: 'cut width – laser ≈ 0.1–0.25 · CNC: 0 if your CAM offsets' },
  { key: 'bit', label: 'Router bit Ø', def: 6, min: 0, max: 25, step: 0.5, hint: 'CNC only: dog-bone reliefs in inside corners' },
  ...(def.extra || []),
  { key: 'sheetW', label: 'Sheet width for layout', def: 600, min: 100, max: 3000, hint: 'parts are laid out in rows' },
];

// ---- helpers ----
const polyAreaW = q => { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
function cleanPoly(pts) {
  const out = [];
  for (const p of pts) { const l = out[out.length - 1]; if (!l || Math.abs(l[0] - p[0]) > 1e-9 || Math.abs(l[1] - p[1]) > 1e-9) out.push(p); }
  if (out.length > 1) { const a = out[0], b = out[out.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) out.pop(); }
  // drop collinear points
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
      if (Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) < 1e-9) { out.splice(i, 1); changed = true; break; }
    }
  }
  return out;
}
// outward offset (miter) of a simple polygon – used for kerf compensation
function offsetPoly(poly, d) {
  if (!d) return poly.map(p => p.slice());
  let P = cleanPoly(poly.map(p => p.slice()));
  if (polyAreaW(P) < 0) P = P.reverse();
  const n = P.length, L = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = dy / len, ny = -dx / len;    // outward normal (right side) for a counter-clockwise polygon
    L.push({ p: [a[0] + nx * d, a[1] + ny * d], d: [dx / len, dy / len] });
  }
  return L.map((l2, i) => {
    const l1 = L[(i - 1 + n) % n], den = l1.d[0] * l2.d[1] - l1.d[1] * l2.d[0];
    if (Math.abs(den) < 1e-9) return l2.p;
    const t = ((l2.p[0] - l1.p[0]) * l2.d[1] - (l2.p[1] - l1.p[1]) * l2.d[0]) / den;
    return [l1.p[0] + l1.d[0] * t, l1.p[1] + l1.d[1] * t];
  });
}

// A rectangular panel Lu × Lv with finger joints.
// edges[i]: null (free edge) or { high: bool } – the higher-priority panel owns the odd-numbered fingers' gaps (see below)
// corners[i]: true when this panel owns the t×t×t corner cube at corner i (start of edge i)
function fingerPanel(Lu, Lv, t, fw, edges, corners) {
  const S = [[0, 0], [Lu, 0], [Lu, Lv], [0, Lv]], D = [[1, 0], [0, 1], [-1, 0], [0, -1]], N = [[0, 1], [-1, 0], [0, -1], [1, 0]], LEN = [Lu, Lv, Lu, Lv];
  const pts = [];
  const P = (i, pos, off) => [S[i][0] + D[i][0] * pos + N[i][0] * off, S[i][1] + D[i][1] * pos + N[i][1] * off];
  for (let i = 0; i < 4; i++) {
    const len = LEN[i], e = edges[i];
    const zones = [];
    if (!e) zones.push([t, len - t, true]);
    else {
      const lin = len - 2 * t;
      let n = Math.max(1, Math.round(lin / fw)); if (n % 2 === 0) n += 1;
      const w = lin / n;
      for (let k = 0; k < n; k++) zones.push([t + k * w, t + (k + 1) * w, e.high ? k % 2 === 0 : k % 2 === 1]);
    }
    // corner at the start of this edge
    if (corners[i]) { pts.push(P(i, 0, 0)); if (!zones[0][2]) pts.push(P(i, t, 0)); }
    else pts.push(P(i, t, t));
    for (const [a, b, outer] of zones) { const off = outer ? 0 : t; pts.push(P(i, a, off), P(i, b, off)); }
    // towards the corner at the end of this edge
    const last = zones[zones.length - 1], ni = (i + 1) % 4;
    if (corners[ni] && !last[2]) pts.push(P(i, len - t, 0));
  }
  return cleanPoly(pts);
}

// CNC: a round cutter cannot reach into an inside corner, so each inside corner gets a dog-bone relief
function dogbones(poly, r) {
  if (!(r > 0)) return poly;
  let P = cleanPoly(poly.map(p => p.slice()));
  if (polyAreaW(P) < 0) P = P.reverse();
  const n = P.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], V = P[i], b = P[(i + 1) % n];
    const l1 = Math.hypot(V[0] - a[0], V[1] - a[1]), l2 = Math.hypot(b[0] - V[0], b[1] - V[1]);
    const d1 = [(V[0] - a[0]) / l1, (V[1] - a[1]) / l1], d2 = [(b[0] - V[0]) / l2, (b[1] - V[1]) / l2];
    const cr = d1[0] * d2[1] - d1[1] * d2[0], dot = d1[0] * d2[0] + d1[1] * d2[1];
    // only square inside corners with room for the relief
    if (cr > -0.99 || Math.abs(dot) > 0.01 || l1 < r * 1.5 || l2 < r * 1.5) { out.push(V); continue; }
    const w = [(d2[0] - d1[0]) / Math.SQRT2, (d2[1] - d1[1]) / Math.SQRT2], C = [V[0] + w[0] * r, V[1] + w[1] * r];
    const P1 = [V[0] - d1[0] * r * Math.SQRT2, V[1] - d1[1] * r * Math.SQRT2], P2 = [V[0] + d2[0] * r * Math.SQRT2, V[1] + d2[1] * r * Math.SQRT2];
    const ang = q => Math.atan2(q[1] - C[1], q[0] - C[0]);
    let a1 = ang(P1), a2 = ang(P2), av = ang(V);
    const norm = x => ((x % 6.283185307) + 6.283185307) % 6.283185307;
    // sweep the way that passes the corner point
    const ccw = norm(av - a1) < norm(a2 - a1), sweep = ccw ? norm(a2 - a1) : -norm(a1 - a2), seg = 10;
    out.push(P1);
    for (let k = 1; k < seg; k++) { const t = a1 + sweep * k / seg; out.push([C[0] + Math.cos(t) * r, C[1] + Math.sin(t) * r]); }
    out.push(P2);
  }
  return out;
}

// 4×4 column-major matrix: local (u, v, w) → box (x, y, z): x = cu·u + cv·v + cw·w + o
const place = (cu, cv, cw, o) => [cu[0], cu[1], cu[2], 0, cv[0], cv[1], cv[2], 0, cw[0], cw[1], cw[2], 0, o[0], o[1], o[2], 1];
const withLayout = (M, ox, oy) => { const m = M.slice(); m[12] -= M[0] * ox + M[4] * oy; m[13] -= M[1] * ox + M[5] * oy; m[14] -= M[2] * ox + M[6] * oy; return m; };

// shelf layout of parts on the sheet (largest first), returns offsets
function layoutParts(parts, sheetW, gap) {
  const order = parts.map((p, i) => i).sort((a, b) => parts[b].h - parts[a].h || parts[b].w - parts[a].w);
  const width = Math.max(sheetW, ...parts.map(p => p.w));
  let x = 0, y = 0, rowH = 0; const off = [];
  for (const i of order) {
    const p = parts[i];
    if (x > 0 && x + p.w > width) { x = 0; y += rowH + gap; rowH = 0; }
    off[i] = [x, y]; x += p.w + gap; rowH = Math.max(rowH, p.h);
  }
  return off;
}

function buildWood(p, kind) {
  const mat = WOODS[p.mat] || WOODS.mdf, t = p.T, fw = p.fw > 0 ? p.fw : Math.max(t * 2.5, 4), kerf = p.kerf || 0;
  const closed = kind === 'closed';
  const Lo = p.inside ? p.L + 2 * t : p.L, Wo = p.inside ? p.W + 2 * t : p.W;
  const Ho = p.inside ? p.H + (closed ? 2 : 1) * t : p.H;
  const notes = [];
  if (!mat.th.includes(t)) notes.push(`${mat.name} usually comes in ${mat.th.join(', ')} mm – check that ${t} mm is available.`);
  if (fw < t * 1.5) notes.push('Fingers narrower than 1.5 × the thickness are fragile.');
  const PR = { B: 1, T: 1, F: 2, K: 2, Lf: 3, Rt: 3 };
  const present = new Set(['B', 'F', 'K', 'Lf', 'Rt']); if (closed) present.add('T');
  const NB = { B: ['F', 'Rt', 'K', 'Lf'], T: ['K', 'Rt', 'F', 'Lf'], F: ['B', 'Lf', 'T', 'Rt'], K: ['B', 'Rt', 'T', 'Lf'], Lf: ['B', 'K', 'T', 'F'], Rt: ['B', 'F', 'T', 'K'] };
  const SIZE = { B: [Lo, Wo], T: [Lo, Wo], F: [Lo, Ho], K: [Lo, Ho], Lf: [Wo, Ho], Rt: [Wo, Ho] };
  const PLACE = {
    B: place([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]),
    T: place([1, 0, 0], [0, -1, 0], [0, 0, -1], [0, Wo, Ho]),
    F: place([-1, 0, 0], [0, 0, 1], [0, 1, 0], [Lo, 0, 0]),
    K: place([1, 0, 0], [0, 0, 1], [0, -1, 0], [0, Wo, 0]),
    Lf: place([0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 0, 0]),
    Rt: place([0, -1, 0], [0, 0, 1], [-1, 0, 0], [Lo, Wo, 0]),
  };
  const STAGE = { B: [0, 0.22], F: [0.22, 0.44], K: [0.3, 0.52], Lf: [0.52, 0.72], Rt: [0.58, 0.78], T: [0.8, 1] };
  const NAME = { B: 'Bottom', T: 'Top', F: 'Front', K: 'Back', Lf: 'Left side', Rt: 'Right side' };
  const parts = [];
  for (const id of ['B', 'F', 'K', 'Lf', 'Rt', 'T']) {
    if (!present.has(id)) continue;
    const nb = NB[id].map(q => present.has(q) ? q : null);
    const edges = nb.map(q => q ? { high: PR[id] < PR[q] } : null);
    const corners = [0, 1, 2, 3].map(i => {
      const a = nb[(i + 3) % 4], b = nb[i];
      return [id, a, b].filter(Boolean).reduce((m, q) => PR[q] < PR[m] ? q : m, id) === id;
    });
    const [Lu, Lv] = SIZE[id];
    parts.push({ id, name: NAME[id], poly: fingerPanel(Lu, Lv, t, fw, edges, corners), M: PLACE[id], stage: STAGE[id], lid: id === 'T' });
  }
  if (kind === 'lid') {
    // lift-off lid: a plate on top and a smaller plate glued under it that locates inside the rim
    const c = Math.max(0.5, kerf * 2);
    parts.push({ id: 'LidTop', name: 'Lid', poly: [[0, 0], [Lo, 0], [Lo, Wo], [0, Wo]], M: place([1, 0, 0], [0, -1, 0], [0, 0, -1], [0, Wo, Ho + t]), stage: [0.8, 1], lid: true });
    const li = Lo - 2 * t - c, wi = Wo - 2 * t - c;
    parts.push({ id: 'LidLip', name: 'Lid locator', poly: [[0, 0], [li, 0], [li, wi], [0, wi]], M: place([1, 0, 0], [0, -1, 0], [0, 0, -1], [t + c / 2, Wo - t - c / 2, Ho]), stage: [0.8, 1], lid: true });
  }
  if (kind === 'dividers') {
    const cols = Math.max(1, Math.round(p.cols || 1)), rows = Math.max(1, Math.round(p.rows || 1)), c = Math.max(0.3, kerf * 2);
    const Li = Lo - 2 * t, Wi = Wo - 2 * t, Hd = Ho - t, sw = t + c;
    const xs = Array.from({ length: cols - 1 }, (_, j) => (j + 1) * Li / cols), ys = Array.from({ length: rows - 1 }, (_, j) => (j + 1) * Wi / rows);
    // lengthwise dividers (slots from the top) and crosswise dividers (slots from the bottom) halve into each other
    ys.forEach((yc, k) => {
      const len = Li - c, pts = [[0, 0], [len, 0], [len, Hd]];
      for (const xc of xs.slice().reverse()) { const u = xc - c / 2; pts.push([u + sw / 2, Hd], [u + sw / 2, Hd / 2], [u - sw / 2, Hd / 2], [u - sw / 2, Hd]); }
      pts.push([0, Hd]);
      parts.push({ id: 'DL' + k, name: 'Divider', poly: cleanPoly(pts), M: place([1, 0, 0], [0, 0, 1], [0, -1, 0], [t + c / 2, t + yc + t / 2, t]), stage: [0.8, 0.95] });
    });
    xs.forEach((xc, k) => {
      const len = Wi - c, pts = [[0, 0]];
      for (const yc of ys) { const u = yc - c / 2; pts.push([u - sw / 2, 0], [u - sw / 2, Hd / 2], [u + sw / 2, Hd / 2], [u + sw / 2, 0]); }
      pts.push([len, 0], [len, Hd], [0, Hd]);
      parts.push({ id: 'DC' + k, name: 'Divider', poly: cleanPoly(pts), M: place([0, 1, 0], [0, 0, 1], [1, 0, 0], [t + xc - t / 2, t + c / 2, t]), stage: [0.85, 1] });
    });
    if (cols === 1 && rows === 1) notes.push('Set more than 1 column or row to add dividers.');
  }
  // lay the parts out on the sheet, with room for the kerf
  const gap = Math.max(4, t, kerf * 4);
  const sizes = parts.map(q => { const xs = q.poly.map(v => v[0]), ys = q.poly.map(v => v[1]); return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), x0: Math.min(...xs), y0: Math.min(...ys) }; });
  const off = layoutParts(sizes, p.sheetW || 600, gap);
  // the box is assembled beside the sheet, so parts still lying flat are not in the way
  const bx = Math.max(...sizes.map((z, i) => off[i][0] + z.w)) + Math.max(Lo, Wo) * 0.35 + 20;
  const panels = parts.map((q, i) => {
    const ox = off[i][0] - sizes[i].x0, oy = off[i][1] - sizes[i].y0;
    const poly = q.poly.map(([x, y]) => [x + ox, y + oy]);
    const cx = poly.reduce((s, v) => s + v[0], 0) / poly.length, cy = poly.reduce((s, v) => s + v[1], 0) / poly.length;
    const outline = p.tool === 'cnc' ? dogbones(poly, (p.bit || 0) / 2) : poly;
    return { id: q.id, name: q.name, poly, cut: offsetPoly(outline, kerf / 2), parent: null, kind: 'wall',
      assemble: { final: (m => (m[12] += bx, m))(withLayout(q.M, ox, oy)), center: [cx, cy], stage: q.stage, lid: !!q.lid, openShift: q.lid ? [0, -(Wo + Math.max(20, Wo * 0.15)), -(Ho - t)] : null } };
  });
  const vol = panels.reduce((s, q) => s + Math.abs(polyAreaW(q.poly)) * t, 0);
  if (p.tool === 'cnc' && p.bit > fw * 0.6) notes.push('The router bit is wide for these fingers – make the fingers wider or use a smaller bit.');
  return { panels, upright: -90, notes, wood: { mat: p.mat, look: mat.look, burn: p.tool !== 'cnc', plies: Math.max(3, Math.round(t / 1.3) | 1), weight: vol * 1e-9 * mat.density, outer: [Lo, Wo, Ho + (kind === 'lid' ? t : 0)], parts: parts.length } };
}

const WOOD_STYLES = {
  wclosed: { group: 'Wooden boxes (laser / CNC)', wood: true, name: 'Finger-joint box – closed', short: 'Wood box', params: woodParams({ L: 150, W: 100, H: 80, T: 3 }), build: p => buildWood(p, 'closed') },
  wopen: { group: 'Wooden boxes (laser / CNC)', wood: true, name: 'Finger-joint box – open top', short: 'Open wood box', params: woodParams({ L: 200, W: 140, H: 70, T: 4, mat: 'birch' }), build: p => buildWood(p, 'open') },
  wlid: { group: 'Wooden boxes (laser / CNC)', wood: true, name: 'Finger-joint box with lift-off lid', short: 'Wood box + lid', params: woodParams({ L: 180, W: 120, H: 80, T: 4, mat: 'birch' }), build: p => buildWood(p, 'lid') },
  wdiv: { group: 'Wooden boxes (laser / CNC)', wood: true, name: 'Tray with dividers', short: 'Divider tray', params: woodParams({ L: 240, W: 160, H: 50, T: 3, extra: [{ key: 'cols', label: 'Compartments across', def: 3, min: 1, max: 20, unit: '' }, { key: 'rows', label: 'Compartments deep', def: 2, min: 1, max: 20, unit: '' }] }), build: p => buildWood(p, 'dividers') },
};
Object.assign(STYLES, WOOD_STYLES);

if (typeof module !== 'undefined') module.exports = { WOODS, WOOD_STYLES, fingerPanel, offsetPoly, buildWood };
