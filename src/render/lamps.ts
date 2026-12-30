import * as THREE from 'three';
import type { CarSpec } from '../game/specs';

/** كل قناة مستقلة: إشارة شمال/يمين، فرامل، مارش، كشاف عالي */
type Channel = 'turn' | 'brake' | 'reverse' | 'head';
interface Lamp { channel: Channel; side: number; on: (color: THREE.Color | null) => void }
const NAMES = /lamp|light|lens|indicator|blinker|signal|brake|tail|head|revers|led/i;
const SKIP = /interior|cabin|dash|seat|sign(?!al)|route|screen|trunk|boot|plate/i;
const AMBER = new THREE.Color(0xff8c00), RED = new THREE.Color(0xff1010), WHITE = new THREE.Color(0xfff6e0);
const strip = new THREE.BoxGeometry(0.13, 0.035, 0.02);

function channelOf(label: string, m: THREE.MeshStandardMaterial, front: boolean): Channel | null {
  const c = m.emissive.getHex() ? m.emissive : m.color;
  const { h, s } = c.getHSL({ h: 0, s: 0, l: 0 });
  if (/indicator|blinker|turn|signal/i.test(label) || (s > 0.6 && h > 0.04 && h < 0.14)) return 'turn';
  if (front) return 'head';
  if (/revers|backup/i.test(label)) return 'reverse';
  return s > 0.5 && (h < 0.035 || h > 0.93) ? 'brake' : null;
}

const cache = new Map<string, THREE.BufferGeometry>();
/** 4 مجموعات مثلثات: (ورا/قدام) × (يمين/شمال) */
function split(mesh: THREE.Mesh, car: THREE.Object3D) {
  const src = mesh.geometry;
  let out = cache.get(src.uuid);
  if (out) return out;
  const pos = src.attributes.position, count = src.index ? src.index.count : pos.count;
  const at = (i: number) => (src.index ? src.index.getX(i) : i);
  const bins: number[][] = [[], [], [], []], p = new THREE.Vector3(), mid = new THREE.Vector3();
  for (let i = 0; i < count; i += 3) {
    mid.set(0, 0, 0);
    for (let k = 0; k < 3; k++) mid.add(p.fromBufferAttribute(pos, at(i + k)));
    car.worldToLocal(mid.divideScalar(3).applyMatrix4(mesh.matrixWorld));
    bins[(mid.z > 0 ? 2 : 0) + (mid.x > 0 ? 1 : 0)].push(at(i), at(i + 1), at(i + 2));
  }
  out = new THREE.BufferGeometry();
  for (const name in src.attributes) out.setAttribute(name, src.attributes[name]);
  out.setIndex(bins.flat());
  let start = 0;
  bins.forEach((b, i) => { out!.addGroup(start, b.length, i); start += b.length; });
  cache.set(src.uuid, out);
  cache.set(out.uuid, out);
  return out;
}

function fromModel(model: THREE.Object3D, car: THREE.Object3D, lamps: Lamp[]) {
  model.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    const label = `${mesh.name} ${m.name}`;
    if (!m.emissive || SKIP.test(label) || !(NAMES.test(label) || m.emissive.getHex())) return;
    mesh.geometry = split(mesh, car);
    mesh.material = mesh.geometry.groups.map((g, i) => {
      const mat = m.clone(), base = m.emissive.clone(), map = m.emissiveMap, power = m.emissiveIntensity;
      const channel = g.count ? channelOf(label, m, i >= 2) : null;
      if (channel) lamps.push({ channel, side: i % 2 ? 1 : -1, on: color => {
        mat.emissive.copy(color ?? base);
        mat.emissiveIntensity = color ? 3.5 : power;
        const next = color ? null : map;
        if (mat.emissiveMap !== next) { mat.emissiveMap = next; mat.needsUpdate = true; }
      } });
      return mat;
    });
  });
}

export function createLamps(_parent: THREE.Object3D) {
  let lamps: Lamp[] = [], extras: THREE.Mesh[] = [], fitted: THREE.LOD | null = null;

  function fit(spec: CarSpec, car: THREE.Object3D, lod: THREE.LOD) {
    for (const e of extras) e.removeFromParent();
    lamps = [];
    extras = [];
    car.updateMatrixWorld(true);
    for (const level of lod.levels) fromModel(level.object, car, lamps);
    // لو الموديل مالوش لمبة إشارة أو مارش منفصلة، نضيف لمبة صغيرة مستقلة على ركنها
    const ray = new THREE.Raycaster(), body = lod.levels[lod.levels.length - 1].object;
    const add = (channel: Channel, side: number, end: number, inset: number, y: number) => {
      const mat = new THREE.MeshBasicMaterial();
      const mesh = new THREE.Mesh(strip, mat);
      // ندخل لجوه لحد ما طرف اللمبة الخارجي يبقى فعلاً على جسم العربية
      const dir = new THREE.Vector3(0, 0, -end).transformDirection(car.matrixWorld);
      let x = 0, z = (end * spec.len) / 2;
      for (let extra = 0; extra <= 0.42; extra += 0.06) {
        x = side * (spec.wid / 2 - inset - extra);
        ray.set(car.localToWorld(new THREE.Vector3(x + side * 0.09, y, end * (spec.len / 2 + 1))), dir);
        const hit = ray.intersectObject(body, true)[0];
        if (hit && hit.distance < 1.6) {
          z = car.worldToLocal(hit.point.clone()).z + end * 0.012;
          break;
        }
      }
      mesh.position.set(x, y, z);
      mesh.visible = false;
      car.add(mesh);
      extras.push(mesh);
      lamps.push({ channel, side, on: color => {
        mesh.visible = color !== null;
        if (color) mat.color.copy(color).multiplyScalar(1.8);
      } });
    };
    const has = (c: Channel) => lamps.some(l => l.channel === c);
    if (!has('turn')) for (const side of [-1, 1]) for (const end of [-1, 1]) add('turn', side, end, 0.26, 0.7);
    if (!has('reverse')) for (const side of [-1, 1]) add('reverse', side, -1, 0.55, 0.6);
  }

  return (spec: CarSpec, _x: number, _z: number, _yaw: number,
    state: { signal: number; hazard: boolean; braking: boolean; reverse: boolean; flash: boolean }, car: THREE.Object3D) => {
    const lod = car.userData.model as THREE.LOD | null | undefined;
    if (lod !== fitted) {
      fitted = lod ?? null;
      if (lod) fit(spec, car, lod);
      else { for (const e of extras) e.removeFromParent(); lamps = []; extras = []; }
    }
    const blink = Math.floor(performance.now() / 350) % 2 === 0;
    for (const l of lamps) {
      const turning = blink && (state.hazard || state.signal === l.side);
      l.on(l.channel === 'turn' ? (turning ? AMBER : null)
        : l.channel === 'brake' ? (state.braking ? RED : null)
        : l.channel === 'reverse' ? (state.reverse ? WHITE : null)
        : (state.flash ? WHITE : null));
    }
  };
}
