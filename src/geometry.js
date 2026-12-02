// ---------- Box geometry engine ----------
// Every box is a tree of flat panels (polygons in die-line coordinates, mm, y up).
// Each non-root panel hangs off its parent on a hinge (crease). The same model
// produces the die line (cuts + creases) and the folded 3D model.

const STYLES = {
  rsc: {
    group: 'Shipping boxes (corrugated)',
    name: 'Shipping box – flaps meet (FEFCO 0201)',
    short: 'FEFCO 0201',
    params: [
      { key: 'L', label: 'Length', def: 300, min: 20, max: 2000 },
      { key: 'W', label: 'Width', def: 200, min: 20, max: 2000 },
      { key: 'H', label: 'Height', def: 150, min: 10, max: 2000 },
      { key: 'T', label: 'Board thickness', def: 3, min: 0.2, max: 15, step: 0.1 },
      { key: 'glue', label: 'Glue flap width', def: 30, min: 10, max: 80 },
    ],
    build: buildRSC,
  },
  hsc: {
    group: 'Shipping boxes (corrugated)',
    name: 'Half slotted box – open top (FEFCO 0200)', short: 'FEFCO 0200',
    params: [
      { key: 'L', label: 'Length', def: 300, min: 20, max: 2000 },
      { key: 'W', label: 'Width', def: 200, min: 20, max: 2000 },
      { key: 'H', label: 'Height', def: 150, min: 10, max: 2000 },
      { key: 'T', label: 'Board thickness', def: 3, min: 0.2, max: 15, step: 0.1 },
      { key: 'glue', label: 'Glue flap width', def: 30, min: 10, max: 80 },
    ],
    build: p => buildSlotted(p, '0200'),
  },
  fol: {
    group: 'Shipping boxes (corrugated)',
    name: 'Full overlap box (FEFCO 0203)', short: 'FEFCO 0203',
    params: [
      { key: 'L', label: 'Length', def: 400, min: 20, max: 2000 },
      { key: 'W', label: 'Width', def: 250, min: 20, max: 2000 },
      { key: 'H', label: 'Height', def: 200, min: 10, max: 2000 },
      { key: 'T', label: 'Board thickness', def: 4, min: 0.2, max: 15, step: 0.1 },
      { key: 'glue', label: 'Glue flap width', def: 35, min: 10, max: 80 },
    ],
    build: p => buildSlotted(p, '0203'),
  },
  cssc: {
    group: 'Shipping boxes (corrugated)',
    name: 'Centre special box – all flaps meet (FEFCO 0204)', short: 'FEFCO 0204',
    params: [
      { key: 'L', label: 'Length', def: 300, min: 20, max: 2000 },
      { key: 'W', label: 'Width', def: 200, min: 20, max: 2000 },
      { key: 'H', label: 'Height', def: 150, min: 10, max: 2000 },
      { key: 'T', label: 'Board thickness', def: 3, min: 0.2, max: 15, step: 0.1 },
      { key: 'glue', label: 'Glue flap width', def: 30, min: 10, max: 80 },
    ],
    build: p => buildSlotted(p, '0204'),
  },
  tuck: {
    group: 'Folding cartons',
    name: 'Tuck-end box (reverse tuck)',
    short: 'Tuck end',
    params: [
      { key: 'L', label: 'Length', def: 80, min: 15, max: 800 },
      { key: 'W', label: 'Width', def: 40, min: 10, max: 800 },
      { key: 'H', label: 'Height', def: 120, min: 10, max: 800 },
      { key: 'T', label: 'Board thickness', def: 0.5, min: 0.2, max: 3, step: 0.1 },
      { key: 'glue', label: 'Glue flap width', def: 15, min: 6, max: 40 },
      { key: 'tuck', label: 'Tuck flap depth', def: 15, min: 5, max: 80 },
      { key: 'dust', label: 'Dust flap depth', def: 0, min: 0, max: 400, hint: '0 = auto' },
    ],
    build: buildTuck,
  },
  ste: {
    group: 'Folding cartons',
    name: 'Tuck-end box (straight tuck)', short: 'Straight tuck',
    params: [
      { key: 'L', label: 'Length', def: 80, min: 15, max: 800 },
      { key: 'W', label: 'Width', def: 40, min: 10, max: 800 },
      { key: 'H', label: 'Height', def: 120, min: 10, max: 800 },
      { key: 'T', label: 'Board thickness', def: 0.5, min: 0.2, max: 3, step: 0.1 },
      { key: 'glue', label: 'Glue flap width', def: 15, min: 6, max: 40 },
      { key: 'tuck', label: 'Tuck flap depth', def: 15, min: 5, max: 80 },
      { key: 'dust', label: 'Dust flap depth', def: 0, min: 0, max: 400, hint: '0 = auto' },
    ],
    build: p => buildTuck(p, 'straight'),
  },
  snap: {
    group: 'Folding cartons',
    name: 'Snap-lock bottom (1-2-3) with tuck top', short: 'Snap-lock bottom',
    params: [
      { key: 'L', label: 'Length', def: 100, min: 30, max: 800 },
      { key: 'W', label: 'Width', def: 60, min: 20, max: 800 },
      { key: 'H', label: 'Height', def: 150, min: 20, max: 800 },
      { key: 'T', label: 'Board thickness', def: 0.6, min: 0.2, max: 3, step: 0.1 },
      { key: 'glue', label: 'Glue flap width', def: 15, min: 6, max: 40 },
      { key: 'tuck', label: 'Top tuck flap depth', def: 15, min: 5, max: 80 },
      { key: 'dust', label: 'Top dust flap depth', def: 0, min: 0, max: 400, hint: '0 = auto' },
    ],
    build: p => buildTuck(p, 'snaplock'),
  },
  sleeve: {
    group: 'Folding cartons',
    name: 'Sleeve (open both ends)', short: 'Sleeve',
    params: [
      { key: 'L', label: 'Length (along the sleeve)', def: 200, min: 10, max: 2000 },
      { key: 'W', label: 'Width', def: 120, min: 10, max: 1500 },
      { key: 'H', label: 'Height', def: 40, min: 5, max: 1500 },
      { key: 'T', label: 'Board thickness', def: 0.6, min: 0.2, max: 10, step: 0.1 },
      { key: 'glue', label: 'Glue flap width', def: 15, min: 6, max: 60 },
    ],
    build: buildSleeve,
  },
  mailer: {
    group: 'Shipping boxes (corrugated)',
    name: 'Mailer box (FEFCO 0427)',
    short: 'FEFCO 0427',
    params: [
      { key: 'L', label: 'Length', def: 250, min: 40, max: 1000 },
      { key: 'W', label: 'Width', def: 180, min: 40, max: 1000 },
      { key: 'H', label: 'Height', def: 70, min: 15, max: 500 },
      { key: 'T', label: 'Board thickness', def: 1.5, min: 0.3, max: 8, step: 0.1 },
      { key: 'tuck', label: 'Lid tuck depth', def: 0, min: 0, max: 400, hint: '0 = auto' },
      { key: 'ear', label: 'Ear width', def: 0, min: 0, max: 400, hint: '0 = auto' },
    ],
    build: buildMailer,
  },
  tray: {
    group: 'Trays & displays',
    name: 'Tray with lid',
    short: 'Tray + lid',
    params: [
      { key: 'L', label: 'Length', def: 220, min: 20, max: 1500 },
      { key: 'W', label: 'Width', def: 160, min: 20, max: 1500 },
      { key: 'H', label: 'Tray height', def: 60, min: 10, max: 800 },
      { key: 'T', label: 'Board thickness', def: 1.5, min: 0.2, max: 10, step: 0.1 },
      { key: 'ear', label: 'Corner flap width', def: 0, min: 0, max: 400, hint: '0 = auto' },
      { key: 'withLid', label: 'Include lid', def: 1, type: 'bool' },
      { key: 'lidH', label: 'Lid height', def: 25, min: 5, max: 800 },
    ],
    build: buildTray,
  },
  display: {
    group: 'Trays & displays',
    name: 'Display / shelf tray (open front)', short: 'Display tray',
    params: [
      { key: 'L', label: 'Length', def: 300, min: 40, max: 1500 },
      { key: 'W', label: 'Depth', def: 200, min: 40, max: 1500 },
      { key: 'H', label: 'Back height', def: 100, min: 15, max: 800 },
      { key: 'Hf', label: 'Front height', def: 40, min: 5, max: 800 },
      { key: 'T', label: 'Board thickness', def: 1.5, min: 0.2, max: 10, step: 0.1 },
      { key: 'ear', label: 'Corner flap width', def: 0, min: 0, max: 400, hint: '0 = auto' },
      { key: 'notch', label: 'Finger cut-out', def: 1, type: 'bool' },
    ],
    build: buildDisplay,
  },
};

function defaultParams(style) {
  const p = {};
  for (const d of STYLES[style].params) p[d.key] = d.def;
  return p;
}

// ---- helpers ----
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
function P(list, id, poly, o = {}) {
  const panel = Object.assign({ id, poly, parent: null, hinge: null, angle: 90, stage: [0, 1], layer: 0, kind: 'wall' }, o);
  list.push(panel);
  return panel;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- FEFCO 0201 regular slotted carton ----------
function buildRSC(p) { return buildSlotted(p, '0201'); }
// FEFCO 02xx slotted containers: 0200 (no top flaps), 0201 (flaps meet), 0203 (full overlap), 0204 (all flaps meet)
function buildSlotted(p, kind) {
  const T = p.T, Lp = p.L + T, Wp = p.W + T, Hp = p.H + T;
  let fMaj, fMin;                        // flap depth on the long (major) and short (minor) walls
  if (kind === '0203') { fMaj = Wp; fMin = Math.min(Wp, Lp); }
  else if (kind === '0204') { fMaj = Wp / 2; fMin = Lp / 2; }
  else fMaj = fMin = Math.min(Lp, Wp) / 2;
  const fb = Math.max(fMaj, fMin);
  const s = Math.max(T, 2);              // slot width
  const g = p.glue;
  const xs = [0, Lp, Lp + Wp, 2 * Lp + Wp, 2 * Lp + 2 * Wp];
  const y0 = fb, y1 = fb + Hp;
  const out = [];
  for (let i = 0; i < 4; i++) {
    const o = i === 0 ? {} : { parent: 'p' + (i - 1), hinge: [[xs[i], y0], [xs[i], y1]], angle: 90, stage: [0, 0.45] };
    P(out, 'p' + i, rect(xs[i], y0, xs[i + 1], y1), o);
  }
  // glue flap on the right of the last panel
  const X = xs[4], tap = Math.min(g * 0.45, Hp * 0.2);
  P(out, 'glue', [[X, y0], [X + g, y0 + tap], [X + g, y1 - tap], [X, y1]],
    { parent: 'p3', hinge: [[X, y0], [X, y1]], angle: 90, stage: [0, 0.45], layer: 1, kind: 'glue' });
  // flaps: minor flaps close first, major flaps on top (0203: the second major flap overlaps the first)
  for (let i = 0; i < 4; i++) {
    const a = xs[i] + (i === 0 ? 0 : s / 2), b = xs[i + 1] - s / 2;
    const major = i % 2 === 0, f = major ? fMaj : fMin;
    let stage = major ? [0.72, 0.95] : [0.5, 0.72], layer = major ? -1 : 0;
    if (kind === '0203') {
      if (major) { stage = i === 0 ? [0.68, 0.84] : [0.84, 1]; layer = i === 0 ? -1 : -2; }
      else if (i === 3) layer = 1;
    }
    if (kind !== '0200') P(out, 't' + i, rect(a, y1, b, y1 + f), { parent: 'p' + i, hinge: [[a, y1], [b, y1]], angle: 90, stage, layer, kind: 'flap' });
    P(out, 'b' + i, rect(a, y0 - f, b, y0), { parent: 'p' + i, hinge: [[a, y0], [b, y0]], angle: 90, stage, layer, kind: 'flap' });
  }
  const notes = [];
  if (kind === '0203' && Wp > Lp) notes.push('Full-overlap flaps are meant for boxes whose width is smaller than the length.');
  return { panels: out, upright: 0, notes };
}

// ---------- Reverse tuck end folding carton ----------
function buildTuck(p, variant = 'reverse') {
  const T = p.T, Lp = p.L + T, Wp = p.W + T, Hp = p.H + T;
  const tk = Math.min(p.tuck, Hp * 0.9);
  const d = p.dust > 0 ? Math.min(p.dust, Lp - T) : Math.min(Wp * 0.6, Lp * 0.48);
  const c = Math.max(T, 1);               // clearance between neighbouring flaps
  const g = p.glue;
  const xs = [0, Lp, Lp + Wp, 2 * Lp + Wp, 2 * Lp + 2 * Wp];
  // 1-2-3 snap-lock bottom flap sizes
  const d0 = Wp * 0.55, tab = Math.min(Wp * 0.2, 20), dm = Math.min(Lp * 0.45, Wp * 0.9);
  const B = variant === 'snaplock' ? Math.max(d0 + tab, dm) : Wp + tk;   // body bottom
  const y0 = B, y1 = B + Hp;
  const out = [];
  for (let i = 0; i < 4; i++) {
    const o = i === 0 ? {} : { parent: 'p' + (i - 1), hinge: [[xs[i], y0], [xs[i], y1]], angle: 90, stage: [0, 0.45] };
    P(out, 'p' + i, rect(xs[i], y0, xs[i + 1], y1), o);
  }
  const X = xs[4], tap = Math.min(g * 0.5, Hp * 0.15);
  P(out, 'glue', [[X, y0], [X + g, y0 + tap], [X + g, y1 - tap], [X, y1]],
    { parent: 'p3', hinge: [[X, y0], [X, y1]], angle: 90, stage: [0, 0.45], layer: 1, kind: 'glue' });

  const a = Math.max(T * 2, 1), ch = Math.min(tk * 0.5, 6);
  // top lid on panel 0, tuck folds into panel 2
  P(out, 'lidT', rect(0, y1, Lp, y1 + Wp), { parent: 'p0', hinge: [[0, y1], [Lp, y1]], angle: 90, stage: [0.7, 0.92], layer: -1, kind: 'lid' });
  const yt = y1 + Wp;
  P(out, 'tuckT', [[a, yt], [Lp - a, yt], [Lp - a, yt + tk - ch], [Lp - a - ch, yt + tk], [a + ch, yt + tk], [a, yt + tk - ch]],
    { parent: 'lidT', hinge: [[a, yt], [Lp - a, yt]], angle: 90, stage: [0.72, 0.95], layer: 1, kind: 'flap' });
  if (variant !== 'snaplock') {
    // bottom lid: reverse tuck → on panel 2 (tuck into panel 0); straight tuck → on panel 0, like the top
    const bi = variant === 'straight' ? 0 : 2, bx0 = xs[bi], bx1 = xs[bi + 1];
    P(out, 'lidB', rect(bx0, y0 - Wp, bx1, y0), { parent: 'p' + bi, hinge: [[bx0, y0], [bx1, y0]], angle: 90, stage: [0.7, 0.92], layer: -1, kind: 'lid' });
    const yb = y0 - Wp;
    P(out, 'tuckB', [[bx0 + a, yb], [bx1 - a, yb], [bx1 - a, yb - tk + ch], [bx1 - a - ch, yb - tk], [bx0 + a + ch, yb - tk], [bx0 + a, yb - tk + ch]],
      { parent: 'lidB', hinge: [[bx0 + a, yb], [bx1 - a, yb]], angle: 90, stage: [0.72, 0.95], layer: 1, kind: 'flap' });
  } else {
    // 1-2-3 bottom: side flaps (1), then the flap with the locking tab (2), then the flap with the notch (3)
    const s2 = Math.max(T, 1);
    for (const i of [1, 3]) {
      const x0 = xs[i] + s2, x1 = xs[i + 1] - s2, w = x1 - x0, k = Math.min(dm * 0.45, w * 0.35);
      P(out, 'sb' + i, [[x0, y0], [x0, y0 - dm + k], [x0 + k, y0 - dm], [x1 - k, y0 - dm], [x1, y0 - dm + k], [x1, y0]],
        { parent: 'p' + i, hinge: [[x0, y0], [x1, y0]], angle: 90, stage: [0.45, 0.6], kind: 'flap' });
    }
    const tw = Lp * 0.36, cx0 = Lp / 2, cx2 = xs[2] + Lp / 2, e = Math.min(tab * 0.45, tw * 0.2);
    P(out, 'lock', [[0, y0], [0, y0 - d0], [cx0 - tw / 2, y0 - d0], [cx0 - tw / 2 + e, y0 - d0 - tab], [cx0 + tw / 2 - e, y0 - d0 - tab], [cx0 + tw / 2, y0 - d0], [Lp - s2, y0 - d0], [Lp - s2, y0]],
      { parent: 'p0', hinge: [[0, y0], [Lp - s2, y0]], angle: 90, stage: [0.6, 0.76], layer: -1, kind: 'flap' });
    const nw = tw * 0.95, nd = tab * 0.7;
    P(out, 'notch', [[xs[2] + s2, y0], [xs[2] + s2, y0 - d0], [cx2 - nw / 2, y0 - d0], [cx2 - nw / 2, y0 - d0 + nd], [cx2 + nw / 2, y0 - d0 + nd], [cx2 + nw / 2, y0 - d0], [xs[3] - s2, y0 - d0], [xs[3] - s2, y0]],
      { parent: 'p2', hinge: [[xs[2] + s2, y0], [xs[3] - s2, y0]], angle: 90, stage: [0.76, 0.92], layer: -2, kind: 'flap' });
  }
  // dust flaps on panels 1 and 3
  for (const i of [1, 3]) {
    const x0 = xs[i] + c, x1 = xs[i + 1] - c, w = x1 - x0;
    const top = [[x0, y1], [x1, y1], [x1, y1 + d * 0.35], [x0 + w * 0.72, y1 + d], [x0 + w * 0.12, y1 + d], [x0, y1 + d * 0.6]];
    const bot = top.map(([x, y]) => [x, y0 - (y - y1)]);
    P(out, 'dT' + i, top, { parent: 'p' + i, hinge: [[x0, y1], [x1, y1]], angle: 90, stage: [0.5, 0.7], kind: 'flap' });
    if (variant !== 'snaplock') P(out, 'dB' + i, bot, { parent: 'p' + i, hinge: [[x0, y0], [x1, y0]], angle: 90, stage: [0.5, 0.7], kind: 'flap' });
  }
  const notes = [];
  if (p.tuck > Hp * 0.9) notes.push('Tuck depth limited to 90% of height.');
  return { panels: out, upright: 0, notes };
}

// ---------- FEFCO 0427 style roll-end tuck-top mailer ----------
function buildMailer(p) {
  const T = p.T, Lp = p.L + T, Wp = p.W + T, Hp = p.H + T;
  const c = Math.max(T, 1.5);
  const tk = p.tuck > 0 ? Math.min(p.tuck, Hp - 2 * T) : Math.min(Hp * 0.75, 60);
  const e = p.ear > 0 ? Math.min(p.ear, Wp * 0.48) : Math.min(Wp * 0.35, Hp * 1.2, 70);
  const dd = Math.min(Hp * 0.8, 60);
  const Hi = Hp - 2 * T;                  // inner (rolled) wall height
  const out = [];
  P(out, 'base', rect(0, 0, Lp, Wp));
  // front wall (double, rolled over inside)
  P(out, 'front', rect(0, -Hp, Lp, 0), { parent: 'base', hinge: [[0, 0], [Lp, 0]], stage: [0, 0.22] });
  P(out, 'frontIn', rect(c, -Hp - Hi, Lp - c, -Hp), { parent: 'front', hinge: [[c, -Hp], [Lp - c, -Hp]], angle: 180, stage: [0.55, 0.72], layer: -2 });
  // back wall + lid + lid tuck + lid dust flaps
  P(out, 'back', rect(0, Wp, Lp, Wp + Hp), { parent: 'base', hinge: [[0, Wp], [Lp, Wp]], stage: [0, 0.22] });
  const yl = Wp + Hp, yl2 = yl + Wp;
  P(out, 'lid', rect(0, yl, Lp, yl2), { parent: 'back', hinge: [[0, yl], [Lp, yl]], stage: [0.72, 0.92], layer: -1, kind: 'lid' });
  const a = c, ch = Math.min(tk * 0.4, 8);
  P(out, 'lidTuck', [[a, yl2], [Lp - a, yl2], [Lp - a, yl2 + tk - ch], [Lp - a - ch, yl2 + tk], [a + ch, yl2 + tk], [a, yl2 + tk - ch]],
    { parent: 'lid', hinge: [[a, yl2], [Lp - a, yl2]], stage: [0.8, 0.98], layer: 2, kind: 'flap' });
  for (const side of [-1, 1]) {
    const xh = side < 0 ? 0 : Lp;
    const ya = yl + c, yb = yl2 - c, tp = Math.min(dd * 0.5, (yb - ya) * 0.25);
    const poly = [[xh, ya], [xh, yb], [xh + side * dd, yb - tp], [xh + side * dd, ya + tp * 0.4]];
    P(out, 'lidDust' + side, poly, { parent: 'lid', hinge: [[xh, ya], [xh, yb]], stage: [0.8, 0.98], layer: 3, kind: 'flap' });
  }
  // ears on front and back walls (fold inside the side walls)
  for (const side of [-1, 1]) {
    const xh = side < 0 ? 0 : Lp, xe = xh + side * e;
    const tp = Math.min(e * 0.35, Hp * 0.25);
    P(out, 'earF' + side, [[xh, -c], [xh, -Hp], [xe, -Hp + tp * 0.3], [xe, -c - tp]],
      { parent: 'front', hinge: [[xh, -c], [xh, -Hp]], stage: [0.22, 0.38], layer: 1, kind: 'flap' });
    P(out, 'earB' + side, [[xh, Wp + c], [xh, Wp + Hp], [xe, Wp + Hp - tp * 0.3], [xe, Wp + c + tp]],
      { parent: 'back', hinge: [[xh, Wp + c], [xh, Wp + Hp]], stage: [0.22, 0.38], layer: 1, kind: 'flap' });
  }
  // side walls (double, rolled over the ears)
  for (const side of [-1, 1]) {
    const xh = side < 0 ? 0 : Lp, xo = xh + side * Hp, xi = xo + side * Hi;
    P(out, 'side' + side, side < 0 ? rect(xo, 0, xh, Wp) : rect(xh, 0, xo, Wp),
      { parent: 'base', hinge: [[xh, 0], [xh, Wp]], stage: [0.38, 0.55] });
    P(out, 'sideIn' + side, side < 0 ? rect(xi, c, xo, Wp - c) : rect(xo, c, xi, Wp - c),
      { parent: 'side' + side, hinge: [[xo, c], [xo, Wp - c]], angle: 180, stage: [0.55, 0.72], layer: -3 });
  }
  return { panels: out, upright: -90, notes: [] };
}

// ---------- Tray (glued corners) with optional lid ----------
function trayPanels(out, pre, x0, y0, Lp, Wp, Hp, e, c, stageOff, rootOpts) {
  P(out, pre + 'base', rect(x0, y0, x0 + Lp, y0 + Wp), rootOpts);
  const X1 = x0 + Lp, Y1 = y0 + Wp;
  P(out, pre + 'front', rect(x0, y0 - Hp, X1, y0), { parent: pre + 'base', hinge: [[x0, y0], [X1, y0]], stage: [0, 0.3].map(v => v * stageOff) });
  P(out, pre + 'back', rect(x0, Y1, X1, Y1 + Hp), { parent: pre + 'base', hinge: [[x0, Y1], [X1, Y1]], stage: [0, 0.3].map(v => v * stageOff) });
  P(out, pre + 'left', rect(x0 - Hp, y0, x0, Y1), { parent: pre + 'base', hinge: [[x0, y0], [x0, Y1]], stage: [0.5, 0.8].map(v => v * stageOff) });
  P(out, pre + 'right', rect(X1, y0, X1 + Hp, Y1), { parent: pre + 'base', hinge: [[X1, y0], [X1, Y1]], stage: [0.5, 0.8].map(v => v * stageOff) });
  const tp = Math.min(e * 0.3, Hp * 0.3);
  for (const side of [-1, 1]) {
    const xh = side < 0 ? x0 : X1, xe = xh + side * e;
    P(out, pre + 'earF' + side, [[xh, y0 - c], [xh, y0 - Hp], [xe, y0 - Hp], [xe, y0 - c - tp]],
      { parent: pre + 'front', hinge: [[xh, y0 - c], [xh, y0 - Hp]], stage: [0.3, 0.5].map(v => v * stageOff), layer: 1, kind: 'flap' });
    P(out, pre + 'earB' + side, [[xh, Y1 + c], [xh, Y1 + Hp], [xe, Y1 + Hp], [xe, Y1 + c + tp]],
      { parent: pre + 'back', hinge: [[xh, Y1 + c], [xh, Y1 + Hp]], stage: [0.3, 0.5].map(v => v * stageOff), layer: 1, kind: 'flap' });
  }
}
function buildTray(p) {
  const T = p.T, Lp = p.L + T, Wp = p.W + T, Hp = p.H + T;
  const c = Math.max(T, 1);
  const e = p.ear > 0 ? Math.min(p.ear, Wp * 0.48) : Math.min(Wp * 0.3, 40);
  const out = [];
  const withLid = !!p.withLid;
  trayPanels(out, '', 0, 0, Lp, Wp, Hp, e, c, withLid ? 0.85 : 1, {});
  if (withLid) {
    const gap = 1;                                   // fitting clearance
    const Ll = Lp + 2 * T + gap, Wl = Wp + 2 * T + gap, Hl = Math.min(p.lidH + T, Hp + 2 * T);
    const el = Math.min(Wl * 0.3, 40);
    const lx = Lp + Hp + 25 + Hl, ly = (Wp - Wl) / 2;
    // lid lies next to the tray on the sheet; when assembled it flips over and drops on the tray
    trayPanels(out, 'L', lx, ly, Ll, Wl, Hl, el, c, 0.85,
      { assemble: { from: [lx + Ll / 2, ly + Wl / 2], to: [Lp / 2, Wp / 2], z: Hp + T, stage: [0.85, 1] } });
  }
  return { panels: out, upright: -90, notes: [] };
}

// ---------- Sleeve: four panels and a glue flap, open at both ends ----------
function buildSleeve(p) {
  const T = p.T, Lp = p.L, Wp = p.W + T, Hp = p.H + T, g = p.glue;
  const xs = [0, Wp, Wp + Hp, 2 * Wp + Hp, 2 * Wp + 2 * Hp];
  const out = [];
  for (let i = 0; i < 4; i++) {
    const o = i === 0 ? {} : { parent: 'p' + (i - 1), hinge: [[xs[i], 0], [xs[i], Lp]], angle: 90, stage: [0, 1] };
    P(out, 'p' + i, rect(xs[i], 0, xs[i + 1], Lp), o);
  }
  const X = xs[4], tap = Math.min(g * 0.45, Lp * 0.1);
  P(out, 'glue', [[X, 0], [X + g, tap], [X + g, Lp - tap], [X, Lp]], { parent: 'p3', hinge: [[X, 0], [X, Lp]], angle: 90, stage: [0, 1], layer: 1, kind: 'glue' });
  return { panels: out, upright: -90, notes: [] };
}

// ---------- Display / shelf tray: open front with sloped sides and a finger cut-out ----------
function buildDisplay(p) {
  const T = p.T, Lp = p.L + T, Wp = p.W + T, Hp = p.H + T, Hf = Math.min(p.Hf + T, Hp);
  const c = Math.max(T, 1), e = p.ear > 0 ? Math.min(p.ear, Wp * 0.48) : Math.min(Wp * 0.3, 40);
  const out = [];
  P(out, 'base', rect(0, 0, Lp, Wp));
  // front wall (low) with an optional semicircular finger cut-out in its top edge
  const front = [[0, 0], [Lp, 0], [Lp, -Hf]];
  const r = p.notch ? Math.min(Lp / 6, Hf * 0.6) : 0;
  if (r > 2) { const n = 18; for (let k = 0; k <= n; k++) { const t = Math.PI * k / n; front.push([Lp / 2 + r * Math.cos(t), -Hf + r * Math.sin(t)]); } }
  front.push([0, -Hf]);
  P(out, 'front', front, { parent: 'base', hinge: [[0, 0], [Lp, 0]], stage: [0, 0.3] });
  P(out, 'back', rect(0, Wp, Lp, Wp + Hp), { parent: 'base', hinge: [[0, Wp], [Lp, Wp]], stage: [0, 0.3] });
  // sloped side walls: low at the front, full height from half way back
  const ys = Math.min(Wp * 0.5, Wp - 5);
  P(out, 'left', [[0, 0], [0, Wp], [-Hp, Wp], [-Hp, ys], [-Hf, 0]], { parent: 'base', hinge: [[0, 0], [0, Wp]], stage: [0.5, 0.8] });
  P(out, 'right', [[Lp, 0], [Lp + Hf, 0], [Lp + Hp, ys], [Lp + Hp, Wp], [Lp, Wp]], { parent: 'base', hinge: [[Lp, 0], [Lp, Wp]], stage: [0.5, 0.8] });
  // glued corner ears on the front and back walls
  const ef = Math.min(e, Hf * 2), tp = Math.min(e * 0.3, Hf * 0.3);
  for (const side of [-1, 1]) {
    const xh = side < 0 ? 0 : Lp, xe = xh + side * ef, xb = xh + side * e;
    P(out, 'earF' + side, [[xh, -c], [xh, -Hf], [xe, -Hf + Math.min(Hf * 0.3, ef * 0.2)], [xe, -c - Math.min(tp, Hf * 0.2)]],
      { parent: 'front', hinge: [[xh, -c], [xh, -Hf]], stage: [0.3, 0.5], layer: 1, kind: 'flap' });
    P(out, 'earB' + side, [[xh, Wp + c], [xh, Wp + Hp], [xb, Wp + Hp], [xb, Wp + c + tp]],
      { parent: 'back', hinge: [[xh, Wp + c], [xh, Wp + Hp]], stage: [0.3, 0.5], layer: 1, kind: 'flap' });
  }
  const notes = [];
  if (p.Hf + T > Hp) notes.push('Front height limited to the back height.');
  return { panels: out, upright: -90, notes };
}

// ---------- die line extraction ----------
function dieline(model) {
  const EPS = 1e-6;
  const hinges = model.panels.filter(p => p.hinge).map(p => p.hinge);
  const cuts = [], creases = hinges.map(h => [h[0], h[1]]);
  const onLine = (a, b, q) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    const cross = (q[0] - a[0]) * dy - (q[1] - a[1]) * dx;
    return Math.abs(cross) / len < 1e-4;
  };
  for (const pan of model.panels) {
    const poly = pan.cut || pan.poly;     // wooden parts: outline offset by half the kerf
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
      if (len2 < EPS) continue;
      // intervals (param 0..1 along a→b) covered by collinear hinges
      const cov = [];
      for (const h of hinges) {
        if (!onLine(a, b, h[0]) || !onLine(a, b, h[1])) continue;
        let t0 = ((h[0][0] - a[0]) * dx + (h[0][1] - a[1]) * dy) / len2;
        let t1 = ((h[1][0] - a[0]) * dx + (h[1][1] - a[1]) * dy) / len2;
        if (t0 > t1) [t0, t1] = [t1, t0];
        t0 = clamp(t0, 0, 1); t1 = clamp(t1, 0, 1);
        if (t1 - t0 > 1e-6) cov.push([t0, t1]);
      }
      cov.sort((u, v) => u[0] - v[0]);
      let t = 0;
      const pt = s => [a[0] + dx * s, a[1] + dy * s];
      for (const [u, v] of cov) {
        if (u > t + 1e-6) cuts.push([pt(t), pt(u)]);
        t = Math.max(t, v);
      }
      if (t < 1 - 1e-6) cuts.push([pt(t), pt(1)]);
    }
  }
  // de-duplicate identical segments
  const key = s => {
    const r = q => q.map(v => v.toFixed(3)).join(',');
    const k1 = r(s[0]), k2 = r(s[1]);
    return k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1;
  };
  const uniq = arr => { const m = new Map(); for (const s of arr) m.set(key(s), s); return [...m.values()]; };
  const C = uniq(cuts), K = uniq(creases);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const pan of model.panels) for (const [x, y] of pan.poly) {
    minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  let cutLen = 0, creaseLen = 0;
  for (const s of C) cutLen += Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]);
  for (const s of K) creaseLen += Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]);
  let area = 0;
  for (const pan of model.panels) {
    const q = pan.poly; let s = 0;
    for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; }
    area += Math.abs(s) / 2;
  }
  return { cuts: C, creases: K, bbox: { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }, cutLen, creaseLen, area };
}

if (typeof module !== 'undefined') module.exports = { STYLES, defaultParams, dieline };
