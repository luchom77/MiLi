// ---------- Die line importers (DXF + PDF) ----------
// Both return { groups: [{ key, label, swatch, role, segs:[x1,y1,x2,y2,...] }], ... } in source units.
// Roles: 'cut' | 'crease' | 'ignore'.

const CREASE_RE = /crease|fold|rill|score|hend|plieg|doblez|creas|nut|rillen|falz|cordon|pli\b|bend/i;
const IGNORE_RE = /dim|cota|text|txt|anot|annot|bleed|sangr|print|impres|graphic|grafic|artwork|marco|frame|border|title|cartouche|info|defpoints|registr|guide|guia/i;
const CUT_RE = /cut|corte|stanz|schnitt|coupe|knife|die|troquel|perf/i;

function guessRoleByName(name, dashed) {
  if (IGNORE_RE.test(name)) return 'ignore';
  if (CREASE_RE.test(name)) return 'crease';
  if (CUT_RE.test(name)) return 'cut';
  return dashed ? 'crease' : 'cut';
}

function flattenCubic(out, x0, y0, x1, y1, x2, y2, x3, y3) {
  const len = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
  const n = Math.max(2, Math.min(64, Math.ceil(len / 1.5)));
  let px = x0, py = y0;
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
    const y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
    out.push(px, py, x, y); px = x; py = y;
  }
}
function flattenArc(out, cx, cy, r, a0, a1, ccw = true) {
  // angles in radians; draws from a0 to a1 in the given direction
  let sweep = a1 - a0;
  if (ccw) { while (sweep <= 0) sweep += 2 * Math.PI; } else { while (sweep >= 0) sweep -= 2 * Math.PI; }
  const n = Math.max(4, Math.min(256, Math.ceil(Math.abs(sweep) / (Math.PI / 48) + r * Math.abs(sweep) / 20)));
  let px = cx + r * Math.cos(a0), py = cy + r * Math.sin(a0);
  for (let i = 1; i <= n; i++) {
    const a = a0 + sweep * i / n, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    out.push(px, py, x, y); px = x; py = y;
  }
}

// ================= DXF =================
const ACI = { 1: '#e0201b', 2: '#e2c400', 3: '#1fa83a', 4: '#16b3c4', 5: '#1f50d6', 6: '#c61fc6', 7: '#222222', 8: '#808080', 9: '#b0b0b0' };
function parseDXF(text) {
  const lines = text.split(/\r\n|\r|\n/);
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([parseInt(lines[i].trim(), 10), lines[i + 1].trim()]);
  let i = 0;
  const layers = {}, blocks = {}, entities = [];
  let insunits = 0;
  // generic entity reader: collects codes until the next 0-code
  const readEntity = () => {
    const type = pairs[i][1]; i++;
    const codes = [];
    while (i < pairs.length && pairs[i][0] !== 0) { codes.push(pairs[i]); i++; }
    return { type, codes };
  };
  while (i < pairs.length) {
    const [c, v] = pairs[i];
    if (c === 0 && v === 'SECTION') {
      const name = pairs[i + 1] && pairs[i + 1][1]; i += 2;
      if (name === 'HEADER') {
        while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === 'ENDSEC')) {
          if (pairs[i][0] === 9 && pairs[i][1] === '$INSUNITS' && pairs[i + 1]) insunits = parseInt(pairs[i + 1][1], 10);
          i++;
        }
      } else if (name === 'TABLES') {
        while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === 'ENDSEC')) {
          if (pairs[i][0] === 0 && pairs[i][1] === 'LAYER') {
            const e = readEntity(); let nm = null, col = 7, lt = '';
            for (const [k, val] of e.codes) { if (k === 2) nm = val; else if (k === 62) col = Math.abs(parseInt(val, 10)); else if (k === 6) lt = val; }
            if (nm !== null) layers[nm] = { color: col, ltype: lt };
          } else i++;
        }
      } else if (name === 'BLOCKS') {
        while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === 'ENDSEC')) {
          if (pairs[i][0] === 0 && pairs[i][1] === 'BLOCK') {
            const b = readEntity(); let nm = '', bx = 0, by = 0;
            for (const [k, val] of b.codes) { if (k === 2) nm = val; else if (k === 10) bx = +val; else if (k === 20) by = +val; }
            const ents = [];
            while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === 'ENDBLK')) {
              if (pairs[i][0] === 0) ents.push(readEntity()); else i++;
            }
            blocks[nm] = { base: [bx, by], ents };
          } else i++;
        }
      } else if (name === 'ENTITIES') {
        while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === 'ENDSEC')) {
          if (pairs[i][0] === 0) entities.push(readEntity()); else i++;
        }
      } else {
        while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === 'ENDSEC')) i++;
      }
    }
    i++;
  }

  const groups = new Map();
  let curved = 0;
  const groupFor = (layer, color, ltype) => {
    const L = layers[layer] || { color: 7, ltype: '' };
    const col = color === 256 || color == null ? L.color : color === 0 ? 7 : color;
    const lt = (!ltype || /bylayer/i.test(ltype)) ? L.ltype : ltype;
    const dashed = /dash|hidden|center|dot|phantom|divide|border/i.test(lt || '');
    const key = layer;
    if (!groups.has(key)) {
      const role = guessRoleByName(layer, dashed || col === 5 || col === 3);
      groups.set(key, { key, label: 'Layer “' + layer + '”', swatch: ACI[col] || '#555', role, inkName: layer, segs: [] });
    }
    return groups.get(key);
  };
  const tf = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
  const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  const pushT = (g, M, local) => { for (let k = 0; k < local.length; k += 4) { const a = tf(M, local[k], local[k + 1]), b = tf(M, local[k + 2], local[k + 3]); g.segs.push(a[0], a[1], b[0], b[1]); } };

  function bulgeSeg(out, x0, y0, x1, y1, b) {
    if (!b) { out.push(x0, y0, x1, y1); return; }
    curved++;
    const d = Math.hypot(x1 - x0, y1 - y0); if (d < 1e-9) return;
    const r = d * (1 + b * b) / (4 * Math.abs(b)), h = d * (1 - b * b) / (4 * b);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, ux = -(y1 - y0) / d, uy = (x1 - x0) / d;
    const cx = mx + ux * h, cy = my + uy * h;
    flattenArc(out, cx, cy, r, Math.atan2(y0 - cy, x0 - cx), Math.atan2(y1 - cy, x1 - cx), b > 0);
  }

  function emit(ents, M, inheritLayer, depth) {
    if (depth > 8) return;
    let k = 0;
    while (k < ents.length) {
      const e = ents[k]; k++;
      const get = (code, def) => { const p = e.codes.find(q => q[0] === code); return p ? p[1] : def; };
      const all = code => e.codes.filter(q => q[0] === code).map(q => +q[1]);
      let layer = get(8, '0'); if (layer === '0' && inheritLayer) layer = inheritLayer;
      const color = e.codes.some(q => q[0] === 62) ? parseInt(get(62), 10) : 256;
      const g = () => groupFor(layer, color, get(6, ''));
      const local = [];
      switch (e.type) {
        case 'LINE': local.push(+get(10, 0), +get(20, 0), +get(11, 0), +get(21, 0)); pushT(g(), M, local); break;
        case 'LWPOLYLINE': {
          const flags = parseInt(get(70, 0), 10);
          const verts = []; let cur = null;
          for (const [c, v] of e.codes) {
            if (c === 10) { cur = { x: +v, y: 0, b: 0 }; verts.push(cur); }
            else if (c === 20 && cur) cur.y = +v; else if (c === 42 && cur) cur.b = +v;
          }
          const n = verts.length, closed = flags & 1;
          for (let j = 0; j < (closed ? n : n - 1); j++) { const a = verts[j], b = verts[(j + 1) % n]; bulgeSeg(local, a.x, a.y, b.x, b.y, a.b); }
          pushT(g(), M, local); break;
        }
        case 'POLYLINE': {
          const flags = parseInt(get(70, 0), 10); const verts = [];
          while (k < ents.length && ents[k].type !== 'SEQEND') {
            const v = ents[k]; k++;
            if (v.type === 'VERTEX') { const gv = c => { const p = v.codes.find(q => q[0] === c); return p ? +p[1] : 0; }; verts.push({ x: gv(10), y: gv(20), b: gv(42) }); }
          }
          k++;
          const n = verts.length, closed = flags & 1;
          for (let j = 0; j < (closed ? n : n - 1); j++) { const a = verts[j], b = verts[(j + 1) % n]; bulgeSeg(local, a.x, a.y, b.x, b.y, a.b); }
          pushT(g(), M, local); break;
        }
        case 'ARC': curved++; flattenArc(local, +get(10, 0), +get(20, 0), +get(40, 0), +get(50, 0) * Math.PI / 180, +get(51, 360) * Math.PI / 180, true); pushT(g(), M, local); break;
        case 'CIRCLE': curved++; flattenArc(local, +get(10, 0), +get(20, 0), +get(40, 0), 0, 2 * Math.PI, true); pushT(g(), M, local); break;
        case 'ELLIPSE': {
          curved++;
          const cx = +get(10, 0), cy = +get(20, 0), mx = +get(11, 1), my = +get(21, 0), ratio = +get(40, 1);
          let t0 = +get(41, 0), t1 = +get(42, 2 * Math.PI); if (t1 <= t0) t1 += 2 * Math.PI;
          const n = Math.max(16, Math.ceil((t1 - t0) / (Math.PI / 48)));
          const pt = t => [cx + mx * Math.cos(t) - my * ratio * Math.sin(t), cy + my * Math.cos(t) + mx * ratio * Math.sin(t)];
          let p = pt(t0); for (let j = 1; j <= n; j++) { const q = pt(t0 + (t1 - t0) * j / n); local.push(p[0], p[1], q[0], q[1]); p = q; }
          pushT(g(), M, local); break;
        }
        case 'SPLINE': {
          curved++;
          const deg = parseInt(get(71, 3), 10), knots = all(40), cx = all(10), cy = all(20), fx = all(11), fy = all(21);
          const ctrl = cx.map((x, j) => [x, cy[j]]);
          let pts = [];
          if (ctrl.length > deg && knots.length === ctrl.length + deg + 1) {
            const lo = knots[deg], hi = knots[knots.length - deg - 1], n = Math.max(24, ctrl.length * 12);
            for (let s = 0; s <= n; s++) {
              const t = Math.min(hi - 1e-9, lo + (hi - lo) * s / n);
              let span = deg; while (span < ctrl.length - 1 && knots[span + 1] <= t) span++;
              const d = []; for (let j = 0; j <= deg; j++) d.push(ctrl[span - deg + j].slice());
              for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
                const kk = span - deg + j, a = (t - knots[kk]) / ((knots[kk + deg - r + 1] - knots[kk]) || 1);
                d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1]];
              }
              pts.push(d[deg]);
            }
          } else pts = fx.length ? fx.map((x, j) => [x, fy[j]]) : ctrl;
          for (let j = 0; j + 1 < pts.length; j++) local.push(pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]);
          pushT(g(), M, local); break;
        }
        case 'INSERT': {
          const b = blocks[get(2, '')]; if (!b) break;
          const sx = +get(41, 1), sy = +get(42, 1), rot = +get(50, 0) * Math.PI / 180;
          const cs = Math.cos(rot), sn = Math.sin(rot);
          const ins = [cs * sx, sn * sx, -sn * sy, cs * sy, +get(10, 0), +get(20, 0)];
          const base = [1, 0, 0, 1, -b.base[0], -b.base[1]];
          emit(b.ents, mul(M, mul(ins, base)), layer, depth + 1); break;
        }
      }
    }
  }
  emit(entities, [1, 0, 0, 1, 0, 0], null, 0);
  const UNITS = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 };
  return { groups: [...groups.values()].filter(g => g.segs.length), unitToMm: UNITS[insunits] || null, curved };
}

// ================= PDF (vector paths via pdf.js) =================
let pdfReady = null;
function initPdfJs() {
  if (pdfReady) return pdfReady;
  pdfReady = (async () => {
    const src = document.getElementById('pdfworker').textContent;
    pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    return pdfjsLib;
  })();
  return pdfReady;
}
async function openPDF(buf) {
  const lib = await initPdfJs();
  return lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true }).promise;
}
async function parsePDFPage(doc, pageNo) {
  const lib = pdfjsLib, OPS = lib.OPS;
  const page = await doc.getPage(pageNo);
  const ol = await page.getOperatorList();
  const groups = new Map();
  let st = { m: [1, 0, 0, 1, 0, 0], stroke: [0, 0, 0], dash: false, lw: 1, spot: null };
  let spotPending = false, spotNext = null;
  const stack = [];
  const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  let path = [];            // pending flattened segments (already transformed)
  const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const colorName = ([r, g, b]) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx - mn < 40) return mx < 70 ? 'Black' : mx > 220 ? 'White' : 'Grey';
    if (r >= g && r >= b) return b > 150 && g < 120 ? 'Magenta' : g > 150 ? (g > 200 && b < 100 ? 'Yellow' : 'Orange') : 'Red';
    if (g >= r && g >= b) return b > 160 ? 'Cyan' : 'Green';
    return r > 140 ? 'Purple' : 'Blue';
  };
  const flush = (stroked) => {
    if (!path.length) return;
    let key, label, swatch, role;
    let inkName = null;
    if (!stroked) { key = 'fill'; label = 'Filled shapes (artwork, text)'; swatch = '#bbbbbb'; role = 'ignore'; }
    else if (st.spot) {
      key = 'spot:' + st.spot; label = 'Spot ink “' + st.spot + '”'; swatch = hex(st.stroke); inkName = st.spot;
      role = guessRoleByName(st.spot, st.dash);
    } else {
      const nm = colorName(st.stroke);
      key = hex(st.stroke) + (st.dash ? '-dash' : '');
      label = nm + (st.dash ? ' dashed' : ' solid') + ' lines';
      swatch = hex(st.stroke);
      role = st.dash ? 'crease' : (nm === 'Blue' || nm === 'Green' || nm === 'Cyan') ? 'crease' : (nm === 'White' || nm === 'Grey') ? 'ignore' : 'cut';
    }
    if (!groups.has(key)) groups.set(key, { key, label, swatch, role, inkName, segs: [] });
    const g = groups.get(key);
    for (const v of path) g.segs.push(v);
    path = [];
  };
  const P = (x, y) => [st.m[0] * x + st.m[2] * y + st.m[4], st.m[1] * x + st.m[3] * y + st.m[5]];
  for (let n = 0; n < ol.fnArray.length; n++) {
    const fn = ol.fnArray[n], a = ol.argsArray[n];
    switch (fn) {
      case OPS.save: stack.push({ ...st, m: st.m.slice(), stroke: st.stroke.slice() }); break;
      case OPS.restore: if (stack.length) st = stack.pop(); break;
      case OPS.transform: st.m = mul(st.m, a); break;
      case OPS.paintFormXObjectBegin: stack.push({ ...st, m: st.m.slice(), stroke: st.stroke.slice() }); if (a[0]) st.m = mul(st.m, a[0]); break;
      case OPS.paintFormXObjectEnd: if (stack.length) st = stack.pop(); break;
      case OPS.setStrokeColorSpace: spotNext = a[0]; spotPending = true; break;
      case OPS.setStrokeRGBColor:
        st.spot = spotPending ? spotNext : null; spotPending = false;
        if (typeof a[0] === 'string') { const h = a[0].replace('#', ''); st.stroke = [0, 2, 4].map(o => parseInt(h.substr(o, 2), 16)); }
        else st.stroke = [a[0], a[1], a[2]];
        break;
      case OPS.setDash: st.dash = Array.isArray(a[0]) && a[0].length > 0 && a[0].some(v => v > 0); break;
      case OPS.setLineWidth: st.lw = a[0]; break;
      case OPS.constructPath: {
        const ops = a[0], args = a[1];
        let j = 0, cx = 0, cy = 0, sx = 0, sy = 0;
        const seg = (x0, y0, x1, y1) => { const p = P(x0, y0), q = P(x1, y1); path.push(p[0], p[1], q[0], q[1]); };
        for (const op of ops) {
          if (op === OPS.moveTo) { cx = sx = args[j++]; cy = sy = args[j++]; }
          else if (op === OPS.lineTo) { const x = args[j++], y = args[j++]; seg(cx, cy, x, y); cx = x; cy = y; }
          else if (op === OPS.curveTo || op === OPS.curveTo2 || op === OPS.curveTo3) {
            let x1, y1, x2, y2, x3, y3;
            if (op === OPS.curveTo) { x1 = args[j++]; y1 = args[j++]; x2 = args[j++]; y2 = args[j++]; x3 = args[j++]; y3 = args[j++]; }
            else if (op === OPS.curveTo2) { x1 = cx; y1 = cy; x2 = args[j++]; y2 = args[j++]; x3 = args[j++]; y3 = args[j++]; }
            else { x1 = args[j++]; y1 = args[j++]; x2 = x3 = args[j++]; y2 = y3 = args[j++]; }
            const p0 = P(cx, cy), p1 = P(x1, y1), p2 = P(x2, y2), p3 = P(x3, y3);
            flattenCubic(path, p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
            cx = x3; cy = y3;
          }
          else if (op === OPS.closePath) { if (cx !== sx || cy !== sy) seg(cx, cy, sx, sy); cx = sx; cy = sy; }
          else if (op === OPS.rectangle) {
            const x = args[j++], y = args[j++], w = args[j++], h = args[j++];
            seg(x, y, x + w, y); seg(x + w, y, x + w, y + h); seg(x + w, y + h, x, y + h); seg(x, y + h, x, y); cx = sx = x; cy = sy = y;
          }
        }
        break;
      }
      case OPS.stroke: case OPS.closeStroke: case OPS.fillStroke: case OPS.eoFillStroke: case OPS.closeFillStroke: case OPS.closeEOFillStroke:
        flush(true); break;
      case OPS.fill: case OPS.eoFill:
        flush(false); break;
      case OPS.endPath: path = []; break;
    }
  }
  const PT = 25.4 / 72;
  const out = [...groups.values()].filter(g => g.segs.length);
  for (const g of out) g.segs = g.segs.map(v => v * PT);
  return { groups: out, unitToMm: 1, numPages: doc.numPages };
}

if (typeof module !== 'undefined') module.exports = { parseDXF, guessRoleByName };
