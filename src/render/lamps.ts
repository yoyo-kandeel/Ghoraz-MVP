import * as THREE from 'three';
import type { CarSpec } from '../game/specs';

type Channel = 'turn' | 'brake' | 'reverse' | 'head';
interface Surface {
  material: THREE.MeshStandardMaterial;
  name: string; end: number; side: number; outer: boolean; mirror: boolean; channel?: Channel;
}
const AMBER = new THREE.Color(0xff8500), RED = new THREE.Color(0xff1616), WHITE = new THREE.Color(0xfff4e1);
const LAMP = /^(Lamp_Amber|Lamp_Red|LED_Red|LED|Lens|Lens_Red|Lens_Dim)$/i;
const splitCache = new Map<string, THREE.BufferGeometry>();

/** Split only existing lens triangles; never add a floating mesh or a rectangular light. */
function split(mesh: THREE.Mesh, car: THREE.Object3D, spec: CarSpec, name: string) {
  const src = mesh.geometry;
  const relative = new THREE.Matrix4().copy(car.matrixWorld).invert().multiply(mesh.matrixWorld);
  const key = [src.uuid, spec.len, spec.wid, name, ...relative.elements.map(v => Math.round(v * 1000))].join(':');
  const cached = splitCache.get(key);
  if (cached) return cached;
  const pos = src.attributes.position, count = src.index ? src.index.count : pos.count;
  const at = (i: number) => src.index ? src.index.getX(i) : i;
  // bin zero holds geometry away from the lamp clusters. 1–8: rear/front, left/right, inner/outer.
  const bins: number[][] = Array.from({ length: 11 }, () => []);
  const p = new THREE.Vector3(), mid = new THREE.Vector3();
  for (let i = 0; i < count; i += 3) {
    mid.set(0, 0, 0);
    for (let k = 0; k < 3; k++) mid.add(p.fromBufferAttribute(pos, at(i + k)));
    mid.divideScalar(3).applyMatrix4(relative);
    const atEnd = Math.abs(mid.z) > spec.len * .29;
    const amberMirror = name === 'Lamp_Amber' && Math.abs(mid.x) > spec.wid * .29;
    const center = Math.abs(mid.x) < spec.wid * .06;
    const bin = amberMirror && !atEnd ? (mid.x > 0 ? 10 : 9) : atEnd && (!center || /red/i.test(name))
      ? 1 + ((mid.z > 0 || amberMirror && !atEnd) ? 4 : 0) + (mid.x > 0 ? 2 : 0) + (Math.abs(mid.x) > spec.wid * .33 ? 1 : 0) : 0;
    bins[bin].push(at(i), at(i + 1), at(i + 2));
  }
  const out = new THREE.BufferGeometry();
  for (const name in src.attributes) out.setAttribute(name, src.attributes[name]);
  out.setIndex(bins.flat());
  let start = 0;
  bins.forEach((b, i) => { out.addGroup(start, b.length, i); start += b.length; });
  splitCache.set(key, out);
  return out;
}

function fitLevel(model: THREE.Object3D, car: THREE.Object3D, spec: CarSpec) {
  const surfaces: Surface[] = [];
  model.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (!m.emissive || !LAMP.test(m.name)) return;
    mesh.geometry = split(mesh, car, spec, m.name);
    mesh.material = mesh.geometry.groups.map((g, i) => {
      if (!i || !g.count) return m;
      const material = m.clone(), j = i - 1;
      const mirror = i >= 9;
      const end = j >= 4 ? 1 : -1, side = mirror ? (i === 10 ? 1 : -1) : j % 4 >= 2 ? 1 : -1, outer = j % 2 === 1;
      let channel: Channel | undefined;
      if (m.name === 'Lamp_Amber') channel = 'turn';
      else if (end < 0 && /^(LED_Red|Lamp_Red)$/.test(m.name)) channel = 'brake';
      else if (end > 0 && m.name === 'LED') channel = 'head';
      else if (end < 0 && m.name === 'Lens_Dim') channel = 'reverse';
      surfaces.push({ material, name: m.name, end, side, outer, mirror, channel });
      return material;
    });
  });
  // Choose existing lens segments independently for each side and end.
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    const options = surfaces.filter(s => s.side === side && s.end === end && !s.mirror);
    const assign = (channel: Channel, score: (s: Surface) => number) => {
      if (options.some(s => s.channel === channel)) return;
      const candidate = options.filter(s => !s.channel && score(s) > 0).sort((a, b) => score(b) - score(a))[0];
      if (candidate) candidate.channel = channel;
    };
    assign('turn', s => /Lens/.test(s.name) ? (s.outer ? 8 : 2) + (s.name === 'Lens_Dim' ? 2 : 0) : 0);
    if (end < 0) {
      assign('reverse', s => /Lens/.test(s.name) ? (s.outer ? 1 : 8) + (s.name !== 'Lens_Red' ? 3 : 0) : 0);
      assign('brake', s => s.name === 'Lens_Red' ? 5 : 0);
      // Some models have one shared tail lens: share its actual segment with reverse/turn.
    } else assign('head', s => /Lens/.test(s.name) ? (s.outer ? 1 : 5) : 0);
  }
  return surfaces.map(s => ({
    ...s, base: s.material.emissive.clone(), power: s.material.emissiveIntensity,
    color: s.material.color.clone(), opacity: s.material.opacity, active: false,
    // A combined lamp may have no separate reverse/indicator material; use its real lens.
    shared: (s.name === 'Lens_Red' || s.name === 'Lens') && !surfaces.some(o => o.side === s.side && o.end < 0 && o.channel === 'reverse'),
  }));
}

export function createLamps(_parent: THREE.Object3D) {
  let lamps: ReturnType<typeof fitLevel> = [], fitted: THREE.LOD | null = null;
  return (spec: CarSpec, _x: number, _z: number, _yaw: number,
    state: { signal: number; hazard: boolean; braking: boolean; reverse: boolean; flash: boolean }, car: THREE.Object3D) => {
    const lod = car.userData.model as THREE.LOD | null | undefined;
    if ((lod ?? null) !== fitted) {
      fitted = lod ?? null;
      car.updateMatrixWorld(true);
      lamps = lod ? lod.levels.flatMap(level => fitLevel(level.object, car, spec)) : [];
    }
    const blink = Math.floor(performance.now() / 350) % 2 === 0;
    for (const l of lamps) {
      const turning = blink && (state.hazard || state.signal === l.side);
      let color = l.channel === 'turn' && turning ? AMBER
        : l.channel === 'brake' && state.braking ? RED
        : l.channel === 'reverse' && state.reverse ? WHITE
        : l.channel === 'head' && state.flash ? WHITE : null;
      // Actual rear lens can act as a combined assembly when there is no distinct reverse material.
      if (!color && state.reverse && l.end < 0 && l.shared && l.channel === 'turn') color = WHITE;
      if (color) {
        l.material.emissive.copy(color);
        l.material.emissiveIntensity = l.channel === 'head' ? 3 : 2.3;
        l.material.color.copy(color).multiplyScalar(.8);
        l.material.opacity = Math.max(l.opacity, .85);
        l.active = true;
      } else if (l.active) {
        l.material.emissive.copy(l.base);
        l.material.emissiveIntensity = l.power;
        l.material.color.copy(l.color);
        l.material.opacity = l.opacity;
        l.active = false;
      }
    }
  };
}
