global.STYLES = require('../src/geometry.js').STYLES;
const W = require('../src/wood.js');
function pip(poly, x, y) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function inv(M) { // affine 4x4 colmajor, rotation orthonormal
  const R = [[M[0], M[4], M[8]], [M[1], M[5], M[9]], [M[2], M[6], M[10]]], t = [M[12], M[13], M[14]];
  return p => { const d = [p[0] - t[0], p[1] - t[1], p[2] - t[2]]; return [0, 1, 2].map(i => R[0][i] * d[0] + R[1][i] * d[1] + R[2][i] * d[2]); };
}
for (const [kind, extra] of [['closed', {}], ['open', {}], ['lid', {}], ['dividers', { cols: 3, rows: 2 }]]) {
  const p = Object.assign({ mat: 'mdf', L: 100, W: 70, H: 50, T: 3, inside: 1, fw: 0, kerf: 0.15, tool: 'laser', bit: 6, sheetW: 600 }, extra);
  const m = W.buildWood(p, kind);
  const parts = m.panels.map(q => ({ id: q.id, poly: q.poly, f: inv(q.assemble.final) }));
  const bx = m.panels[0].assemble.final[12] - 0; // not used
  let [Lo, Wo, Ho] = m.wood.outer; let over = 0, holes = 0, n = 0;
  // find box offset: bottom part maps (u,v,0)->(x+bx,...)
  const off = (() => { let mn = Infinity; for (const q of m.panels) { const F = q.assemble.final; for (const [x, y] of q.poly) mn = Math.min(mn, F[0] * x + F[4] * y + F[12]); } return mn; })();
  const st = 0.37;
  for (let x = -1; x < Lo + 1; x += st) for (let y = -1; y < Wo + 1; y += st) for (let z = -1; z < Ho + 1; z += 0.73) {
    let c = 0;
    for (const q of parts) { const [u, v, w] = q.f([x + off, y, z]); if (w > 0 && w < p.T && pip(q.poly, u, v)) c++; }
    if (c > 1) over++;
    const T = p.T, shell = x > 0 && x < Lo && y > 0 && y < Wo && z > 0 && z < (kind === 'closed' ? Ho : Ho) && (x < T || x > Lo - T || y < T || y > Wo - T || z < T || (kind === 'closed' && z > Ho - T));
    if (shell && c === 0) holes++;
    n++;
  }
  console.log(kind, m.panels.length, 'parts', 'outer', m.wood.outer.map(v => v.toFixed(1)), 'overlaps', over, 'holes', holes, 'weight', m.wood.weight.toFixed(3), m.notes);
}
// dogbones / kerf sanity
const m2 = W.buildWood({ mat: 'birch', L: 123, W: 57, H: 41, T: 6, inside: 0, fw: 15, kerf: 0, tool: 'cnc', bit: 6, sheetW: 400 }, 'closed');
console.log('cnc pts', m2.panels.map(q => q.poly.length + '/' + q.cut.length).join(' '), m2.notes);
const sq = W.offsetPoly([[0,0],[10,0],[10,10],[0,10]], 0.5); console.log(JSON.stringify(sq));
