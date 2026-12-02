// ---------- Binary FBX 7.4 writer (meshes, materials, hierarchy, transform animation) ----------
const FBXW = (() => {
  const enc = new TextEncoder();
  class Buf {
    constructor() { this.b = new Uint8Array(1 << 20); this.dv = new DataView(this.b.buffer); this.n = 0; }
    need(k) { if (this.n + k > this.b.length) { const nb = new Uint8Array(Math.max(this.b.length * 2, this.n + k + 1024)); nb.set(this.b); this.b = nb; this.dv = new DataView(nb.buffer); } }
    u8(v) { this.need(1); this.dv.setUint8(this.n, v); this.n += 1; }
    u32(v) { this.need(4); this.dv.setUint32(this.n, v, true); this.n += 4; }
    i16(v) { this.need(2); this.dv.setInt16(this.n, v, true); this.n += 2; }
    i32(v) { this.need(4); this.dv.setInt32(this.n, v, true); this.n += 4; }
    i64(v) { this.need(8); this.dv.setBigInt64(this.n, BigInt(v), true); this.n += 8; }
    f32(v) { this.need(4); this.dv.setFloat32(this.n, v, true); this.n += 4; }
    f64(v) { this.need(8); this.dv.setFloat64(this.n, v, true); this.n += 8; }
    bytes(a) { this.need(a.length); this.b.set(a, this.n); this.n += a.length; }
    setU32(at, v) { this.dv.setUint32(at, v, true); }
  }
  // property constructors
  const I = v => ({ t: 'I', v }), L = v => ({ t: 'L', v }), D = v => ({ t: 'D', v }), S = v => ({ t: 'S', v }), C = v => ({ t: 'C', v });
  const ad = a => ({ t: 'd', v: a }), ai = a => ({ t: 'i', v: a }), al = a => ({ t: 'l', v: a }), af = a => ({ t: 'f', v: a });
  const N = (name, props = [], children = []) => ({ name, props, children });
  const P = (name, type, label, flags, ...vals) => N('P', [S(name), S(type), S(label), S(flags), ...vals]);
  function prop(w, p) {
    w.u8(p.t.charCodeAt(0));
    switch (p.t) {
      case 'C': w.u8(p.v ? 1 : 0); break;
      case 'Y': w.i16(p.v); break;
      case 'I': w.i32(p.v); break;
      case 'L': w.i64(p.v); break;
      case 'F': w.f32(p.v); break;
      case 'D': w.f64(p.v); break;
      case 'S': case 'R': { const by = typeof p.v === 'string' ? enc.encode(p.v) : p.v; w.u32(by.length); w.bytes(by); break; }
      default: {   // arrays, uncompressed
        const a = p.v, size = { d: 8, f: 4, i: 4, l: 8, b: 1 }[p.t];
        w.u32(a.length); w.u32(0); w.u32(a.length * size);
        for (const v of a) { if (p.t === 'd') w.f64(v); else if (p.t === 'f') w.f32(v); else if (p.t === 'i') w.i32(v); else if (p.t === 'l') w.i64(v); else w.u8(v ? 1 : 0); }
      }
    }
  }
  const ALWAYS = new Set(['AnimationStack', 'AnimationLayer']);
  function node(w, nd) {
    const start = w.n;
    w.u32(0); w.u32(nd.props.length); w.u32(0);
    const nm = enc.encode(nd.name); w.u8(nm.length); w.bytes(nm);
    const ps = w.n;
    for (const p of nd.props) prop(w, p);
    const plen = w.n - ps;
    if (nd.children.length || !nd.props.length || ALWAYS.has(nd.name)) {
      for (const c of nd.children) node(w, c);
      w.bytes(new Uint8Array(13));
    }
    w.setU32(start, w.n); w.setU32(start + 8, plen);
  }
  function write(top, version = 7400) {
    const w = new Buf();
    w.bytes(enc.encode('Kaydara FBX Binary  ')); w.u8(0); w.u8(0x1a); w.u8(0);
    w.u32(version);
    for (const nd of top) node(w, nd);
    w.bytes(new Uint8Array(13));
    w.bytes(new Uint8Array([0xfa, 0xbc, 0xab, 0x09, 0xd0, 0xc8, 0xd4, 0x66, 0xb1, 0x76, 0xfb, 0x83, 0x1c, 0xf7, 0x26, 0x7e]));
    w.bytes(new Uint8Array(4));
    let pad = ((w.n + 15) & ~15) - w.n; if (pad === 0) pad = 16;
    w.bytes(new Uint8Array(pad));
    w.u32(version);
    w.bytes(new Uint8Array(120));
    w.bytes(new Uint8Array([0xf8, 0x5a, 0x8c, 0x6a, 0xde, 0xf5, 0xd9, 0x7e, 0xec, 0xe9, 0x0c, 0xe3, 0x75, 0x8f, 0x29, 0x0b]));
    return w.b.slice(0, w.n);
  }

  // scene: { name, fps, frames, materials:[{name, color:[r,g,b]}], models:[{ name, parent (index|-1), mesh?:{verts:[], polys:[[i..]], mats:[]}, keys:[{t:[x,y,z], r:[x,y,z]}] }] }
  const SEC = 46186158000;
  function build(scene) {
    let nextId = 1000000;
    const id = () => nextId++;
    const objects = [], conns = [];
    const OO = (c, p) => conns.push(N('C', [S('OO'), L(c), L(p)]));
    const OP = (c, p, prop) => conns.push(N('C', [S('OP'), L(c), L(p), S(prop)]));
    const nF = scene.frames, tStop = Math.round((nF - 1) / scene.fps * SEC);
    const keyTimes = Array.from({ length: nF }, (_, i) => BigInt(Math.round(i / scene.fps * SEC)));
    // materials
    const matIds = scene.materials.map(m => {
      const mid = id();
      objects.push(N('Material', [L(mid), S(m.name + '\x00\x01Material'), S('')], [
        N('Version', [I(102)]), N('ShadingModel', [S('phong')]), N('MultiLayer', [I(0)]),
        N('Properties70', [], [
          P('DiffuseColor', 'Color', '', 'A', D(m.color[0]), D(m.color[1]), D(m.color[2])),
          P('Diffuse', 'Vector3D', 'Vector', '', D(m.color[0]), D(m.color[1]), D(m.color[2])),
          P('SpecularFactor', 'Number', '', 'A', D(0.05)), P('ShininessExponent', 'Number', '', 'A', D(4)),
        ]),
      ]));
      return mid;
    });
    // animation stack + layer
    const stackId = id(), layerId = id();
    objects.push(N('AnimationStack', [L(stackId), S((scene.take || 'Fold') + '\x00\x01AnimStack'), S('')], [N('Properties70', [], [
      P('LocalStart', 'KTime', 'Time', '', L(0)), P('LocalStop', 'KTime', 'Time', '', L(tStop)),
      P('ReferenceStart', 'KTime', 'Time', '', L(0)), P('ReferenceStop', 'KTime', 'Time', '', L(tStop)),
    ])]));
    objects.push(N('AnimationLayer', [L(layerId), S('BaseLayer\x00\x01AnimLayer'), S('')]));
    OO(layerId, stackId);
    let nModels = 0, nGeo = 0, nCN = 0, nCurve = 0;
    const modelIds = [];
    for (const m of scene.models) {
      const mid = id(); modelIds.push(mid); nModels++;
      const k0 = m.keys[0];
      objects.push(N('Model', [L(mid), S(m.name + '\x00\x01Model'), S(m.mesh ? 'Mesh' : 'Null')], [
        N('Version', [I(232)]),
        N('Properties70', [], [
          P('RotationActive', 'bool', '', '', I(1)),
          P('InheritType', 'enum', '', '', I(1)),
          P('DefaultAttributeIndex', 'int', 'Integer', '', I(0)),
          P('Lcl Translation', 'Lcl Translation', '', 'A', D(k0.t[0]), D(k0.t[1]), D(k0.t[2])),
          P('Lcl Rotation', 'Lcl Rotation', '', 'A', D(k0.r[0]), D(k0.r[1]), D(k0.r[2])),
          P('Lcl Scaling', 'Lcl Scaling', '', 'A', ...(k0.s || [1, 1, 1]).map(D)),
        ]),
        N('Shading', [C(true)]), N('Culling', [S('CullingOff')]),
      ]));
      if (m.mesh) {
        const gid = id(); nGeo++;
        const pvi = [];
        for (const poly of m.mesh.polys) poly.forEach((v, i) => pvi.push(i === poly.length - 1 ? ~v : v));
        objects.push(N('Geometry', [L(gid), S(m.name + '\x00\x01Geometry'), S('Mesh')], [
          N('Vertices', [ad(m.mesh.verts)]),
          N('PolygonVertexIndex', [ai(pvi)]),
          N('GeometryVersion', [I(124)]),
          N('LayerElementMaterial', [I(0)], [
            N('Version', [I(101)]), N('Name', [S('')]),
            N('MappingInformationType', [S('ByPolygon')]), N('ReferenceInformationType', [S('IndexToDirect')]),
            N('Materials', [ai(m.mesh.mats)]),
          ]),
          ...(m.mesh.normals ? [N('LayerElementNormal', [I(0)], [
            N('Version', [I(101)]), N('Name', [S('')]),
            N('MappingInformationType', [S('ByPolygonVertex')]), N('ReferenceInformationType', [S('Direct')]),
            N('Normals', [ad(m.mesh.normals)]),
          ])] : []),
          N('Layer', [I(0)], [N('Version', [I(100)]),
            N('LayerElement', [], [N('Type', [S('LayerElementMaterial')]), N('TypedIndex', [I(0)])]),
            ...(m.mesh.normals ? [N('LayerElement', [], [N('Type', [S('LayerElementNormal')]), N('TypedIndex', [I(0)])])] : []),
          ]),
        ]));
        OO(gid, mid);
        for (const mi of matIds) OO(mi, mid);
      }
      // animation: translation + rotation curves when the model moves
      const moving = ch => k0[ch] && m.keys.some(k => Math.abs(k[ch][0] - k0[ch][0]) + Math.abs(k[ch][1] - k0[ch][1]) + Math.abs(k[ch][2] - k0[ch][2]) > 1e-6);
      for (const [ch, propName, short] of [['t', 'Lcl Translation', 'T'], ['r', 'Lcl Rotation', 'R'], ['s', 'Lcl Scaling', 'S']]) {
        if (!moving(ch)) continue;
        const cn = id(); nCN++;
        objects.push(N('AnimationCurveNode', [L(cn), S(short + '\x00\x01AnimCurveNode'), S('')], [N('Properties70', [], [
          P('d|X', 'Number', '', 'A', D(k0[ch][0])), P('d|Y', 'Number', '', 'A', D(k0[ch][1])), P('d|Z', 'Number', '', 'A', D(k0[ch][2])),
        ])]));
        OO(cn, layerId); OP(cn, mid, propName);
        ['X', 'Y', 'Z'].forEach((axis, ai2) => {
          const cv = id(); nCurve++;
          const vals = m.keys.map(k => k[ch][ai2]);
          objects.push(N('AnimationCurve', [L(cv), S('\x00\x01AnimCurve'), S('')], [
            N('Default', [D(vals[0])]), N('KeyVer', [I(4009)]),
            N('KeyTime', [al(keyTimes)]), N('KeyValueFloat', [af(vals)]),
            N('KeyAttrFlags', [ai([0x00000104])]),           // linear interpolation
            N('KeyAttrDataFloat', [af([0, 0, 0, 0])]),
            N('KeyAttrRefCount', [ai([nF])]),
          ]));
          OP(cv, cn, 'd|' + axis);
        });
      }
    }
    scene.models.forEach((m, i) => OO(modelIds[i], m.parent < 0 ? 0 : modelIds[m.parent]));
    const now = new Date();
    const top = [
      N('FBXHeaderExtension', [], [
        N('FBXHeaderVersion', [I(1003)]), N('FBXVersion', [I(7400)]),
        N('CreationTimeStamp', [], [N('Version', [I(1000)]), N('Year', [I(now.getFullYear())]), N('Month', [I(now.getMonth() + 1)]), N('Day', [I(now.getDate())]), N('Hour', [I(now.getHours())]), N('Minute', [I(now.getMinutes())]), N('Second', [I(now.getSeconds())]), N('Millisecond', [I(0)])]),
        N('Creator', [S('Box Library')]),
      ]),
      N('GlobalSettings', [], [N('Version', [I(1000)]), N('Properties70', [], [
        P('UpAxis', 'int', 'Integer', '', I(1)), P('UpAxisSign', 'int', 'Integer', '', I(1)),
        P('FrontAxis', 'int', 'Integer', '', I(2)), P('FrontAxisSign', 'int', 'Integer', '', I(1)),
        P('CoordAxis', 'int', 'Integer', '', I(0)), P('CoordAxisSign', 'int', 'Integer', '', I(1)),
        P('OriginalUpAxis', 'int', 'Integer', '', I(1)), P('OriginalUpAxisSign', 'int', 'Integer', '', I(1)),
        P('UnitScaleFactor', 'double', 'Number', '', D(0.1)), P('OriginalUnitScaleFactor', 'double', 'Number', '', D(0.1)),
        P('TimeMode', 'enum', '', '', I(scene.fps === 30 ? 6 : 14)),
        P('TimeSpanStart', 'KTime', 'Time', '', L(0)), P('TimeSpanStop', 'KTime', 'Time', '', L(tStop)),
        P('CustomFrameRate', 'double', 'Number', '', D(scene.fps)),
      ])]),
      N('Documents', [], [N('Count', [I(1)]), N('Document', [L(id()), S('Scene'), S('Scene')], [N('Properties70', [], [P('ActiveAnimStackName', 'KString', '', '', S(scene.take || 'Fold'))]), N('RootNode', [L(0)])])]),
      N('References'),
      N('Definitions', [], [
        N('Version', [I(100)]), N('Count', [I(1 + nModels + nGeo + matIds.length + 2 + nCN + nCurve)]),
        N('ObjectType', [S('GlobalSettings')], [N('Count', [I(1)])]),
        N('ObjectType', [S('Model')], [N('Count', [I(nModels)])]),
        N('ObjectType', [S('Geometry')], [N('Count', [I(nGeo)])]),
        N('ObjectType', [S('Material')], [N('Count', [I(matIds.length)])]),
        N('ObjectType', [S('AnimationStack')], [N('Count', [I(1)])]),
        N('ObjectType', [S('AnimationLayer')], [N('Count', [I(1)])]),
        N('ObjectType', [S('AnimationCurveNode')], [N('Count', [I(nCN)])]),
        N('ObjectType', [S('AnimationCurve')], [N('Count', [I(nCurve)])]),
      ]),
      N('Objects', [], objects),
      N('Connections', [], conns),
      N('Takes', [], [N('Current', [S(scene.take || 'Fold')]), N('Take', [S(scene.take || 'Fold')], [
        N('FileName', [S((scene.take || 'Fold') + '.tak')]), N('LocalTime', [L(0), L(tStop)]), N('ReferenceTime', [L(0), L(tStop)]),
      ])]),
    ];
    return write(top);
  }
  return { build };
})();
if (typeof module !== 'undefined') module.exports = { FBXW };
