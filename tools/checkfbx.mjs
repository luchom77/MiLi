import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import fs from 'fs';
for (const f of process.argv.slice(2)) {
  const buf = fs.readFileSync(f);
  const g = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');
  let meshes = 0, tris = 0; g.traverse(o => { if (o.isMesh) { meshes++; tris += o.geometry.attributes.position.count / 3; } });
  const clip = g.animations[0];
  const mixer = new THREE.AnimationMixer(g); mixer.clipAction(clip).play();
  const size = t => { mixer.setTime(t); g.updateMatrixWorld(true); const s = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()); return s.toArray().map(v => v.toFixed(1)).join(' x '); };
  console.log(f, 'meshes', meshes, 'tris', tris, 'clip', clip && clip.name, clip && clip.duration.toFixed(2) + 's', 'tracks', clip && clip.tracks.length, '| size t=0:', size(0), '| t=end:', size(clip.duration - 1e-3));
}
