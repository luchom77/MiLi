// ================= inks (spot colour library) =================
// Each die line ink is a named spot colour; the name tells the cutting table what tool to use.
const DEFAULT_INKS = [
  { name: 'corte', fold: 'cut', cmyk: [1, 0, 0, 0], use: 'die', label: 'Cut' },
  { name: 'hendido', fold: 'fold', cmyk: [0, 1, 0, 0], use: 'die', label: 'Crease', dash: true },
  { name: 'semicorte', fold: 'fold', cmyk: [0, 1, 1, 0], use: 'die', label: 'Half cut (kiss cut)' },
  { name: 'orificio', fold: 'cut', cmyk: [1, 0, 1, 0], use: 'die', label: 'Hole' },
  { name: 'corteV', fold: 'vcut', cmyk: [0, 0.5, 1, 0], use: 'die', label: 'V-cut' },
  { name: 'fresar', fold: 'fold', cmyk: [0, 0, 1, 0], use: 'die', label: 'Milling / routing' },
  { name: 'biselado', fold: 'cut', cmyk: [0, 0, 0, 0.5], use: 'die', label: 'Bevel cut' },
  { name: 'grabado', fold: 'none', cmyk: [1, 0.5, 0, 0.5], use: 'die', label: 'Engraving' },
  { name: 'Costura', fold: 'none', cmyk: [0.5, 0.5, 0, 0], use: 'die', label: 'Seam / stitching' },
  { name: 'Area Segura', fold: 'none', cmyk: [0, 0.5, 0.5, 0.5], use: 'die', label: 'Safe area (guide)' },
  { name: 'Blanco', cmyk: [0, 0, 0, 0], use: 'print', label: 'Process white' },
  { name: 'Negro', cmyk: [0, 0, 0, 1], use: 'print', label: 'Process black' },
  { name: 'White_Ink', cmyk: [0, 1, 0, 0], use: 'print', label: 'White ink' },
  { name: 'Magenta1', cmyk: [0, 1, 0, 0], use: 'print', label: 'Print ink' },
  { name: 'BARNIZ 1', cmyk: [0, 1, 0, 0], use: 'print', label: 'Varnish 1' },
  { name: 'BARNIZ 2', cmyk: [1, 0, 1, 0], use: 'print', label: 'Varnish 2' },
  { name: 'BLANCO 1', cmyk: [0, 0, 1, 0], use: 'print', label: 'White 1' },
  { name: 'BLANCO 2', cmyk: [1, 0, 0, 0], use: 'print', label: 'White 2' },
];
const INK_KEY = 'boxlib.inks.v1';
let INKSET = null;   // { inks, cutInk, creaseInk }
function loadInks() {
  try { INKSET = JSON.parse(localStorage.getItem(INK_KEY) || 'null'); } catch (e) { INKSET = null; }
  if (!INKSET || !Array.isArray(INKSET.inks) || !INKSET.inks.length) INKSET = { inks: JSON.parse(JSON.stringify(DEFAULT_INKS)), cutInk: 'corte', creaseInk: 'hendido' };
}
function saveInks() { try { localStorage.setItem(INK_KEY, JSON.stringify(INKSET)); } catch (e) { } }
loadInks();
const inkByName = n => n == null ? null : INKSET.inks.find(i => i.name.toLowerCase() === String(n).toLowerCase()) || null;
const dieInks = () => INKSET.inks.filter(i => i.use === 'die');
// inks the built-in designs use: the first die ink that cuts / folds (a design without folds simply has no crease layer)
function builtinInk(kind, stored) {
  const ok = i => i && i.use === 'die' && inkKind(i.name) === kind;
  if (ok(inkByName(stored))) return inkByName(stored).name;
  const f = INKSET.inks.find(ok); return f ? f.name : stored;
}
const cutInkName = () => builtinInk('cut', INKSET.cutInk);
const creaseInkName = () => builtinInk('fold', INKSET.creaseInk);
function inkColor(name) {
  const i = inkByName(name);
  if (!i) return '#7a7a7a';
  const [c, m, y, k] = i.cmyk;
  let r = 255 * (1 - c) * (1 - k), g = 255 * (1 - m) * (1 - k), b = 255 * (1 - y) * (1 - k);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum > 0.72) { const f = 0.72 / lum; r *= f; g *= f; b *= f; }   // keep light inks visible on white
  return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}
const inkDash = name => { const i = inkByName(name); return !!(i && i.dash); };
const inkTitle = name => { const i = inkByName(name); return i ? `${i.name}${i.label ? ' – ' + i.label : ''}` : String(name); };
// map an imported group (PDF spot name / DXF layer name + guess) to an ink or 'ignore'
function resolveRole(g) {
  const ink = inkByName(g.inkName);
  if (ink) return ink.use === 'die' ? ink.name : 'ignore';
  if (g.role === 'cut') return cutInkName();
  if (g.role === 'crease') return creaseInkName();
  if (inkByName(g.role)) return g.role;
  return 'ignore';
}
// older saved boxes used 'cut' / 'crease'
function normalizeBox(b) {
  if (b && b.imp) for (const g of b.imp.groups) if (g.role === 'cut' || g.role === 'crease') g.role = resolveRole({ role: g.role });
  return b;
}

// Adobe Swatch Exchange (.ase) reader
function parseASE(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x41534546) throw new Error('Not an .ase swatch file');
  const n = dv.getUint32(8); let p = 12; const out = [];
  for (let e = 0; e < n && p < buf.byteLength; e++) {
    const type = dv.getUint16(p), len = dv.getUint32(p + 2), start = p + 6; p = start + len;
    if (type !== 0x0001) continue;
    const nl = dv.getUint16(start); let name = '';
    for (let j = 0; j < nl; j++) { const c = dv.getUint16(start + 2 + j * 2); if (c) name += String.fromCharCode(c); }
    let q = start + 2 + nl * 2;
    const model = String.fromCharCode(dv.getUint8(q), dv.getUint8(q + 1), dv.getUint8(q + 2), dv.getUint8(q + 3)); q += 4;
    const cnt = { 'CMYK': 4, 'RGB ': 3, 'LAB ': 3, 'Gray': 1 }[model] || 0;
    const v = []; for (let j = 0; j < cnt; j++) v.push(dv.getFloat32(q + j * 4));
    const colorType = dv.getUint16(q + cnt * 4);
    let cmyk = [0, 0, 0, 1];
    if (model === 'CMYK') cmyk = v;
    else if (model === 'RGB ') { const k = 1 - Math.max(...v); cmyk = k >= 1 ? [0, 0, 0, 1] : v.map(x => (1 - x - k) / (1 - k)).concat(k); }
    else if (model === 'Gray') cmyk = [0, 0, 0, 1 - v[0]];
    out.push({ name, cmyk, spot: colorType === 1 });
  }
  return out;
}
const DIE_WORDS = /cort|cut|hend|creas|fold|score|rill|semic|kiss|orific|hole|fres|mill|rout|bisel|bevel|grab|engrav|costur|seam|stitch|perf|area|safe|segur|guide|v-?cut/i;

// when a PDF uses spot inks, plain RGB/CMYK lines are usually artwork or info → ignore them
function resolveGroups(groups) {
  const hasSpot = groups.some(g => String(g.key).startsWith('spot:'));
  for (const g of groups) g.role = (hasSpot && !String(g.key).startsWith('spot:')) ? 'ignore' : resolveRole(g);
}

// how an ink behaves when folding in 3D: 'cut' (panel edge), 'fold' (hinge) or 'none'
function inkKind(name) {
  const i = inkByName(name); if (!i) return 'cut';
  if (i.fold === 'fold' && /^cortev$|v-?groove|v-?cut/i.test(i.name) && !i.foldSet) return 'vcut';   // older saved setting
  if (i.fold) return i.fold;
  const d = DEFAULT_INKS.find(x => x.name.toLowerCase() === i.name.toLowerCase());
  if (d && d.fold) return d.fold;
  if (/cortev|v-?groove|v-?cut|v-?notch/i.test(i.name)) return 'vcut';
  return i.dash || /hend|creas|fold|score|rill|semic|kiss|v-?cut|fres|mill/i.test(i.name) ? 'fold' : /area|safe|segur|guide|grab|engrav/i.test(i.name) ? 'none' : 'cut';
}
