import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { makeCar } from './carModel';
import { registerSpec } from '../game/specs';
import { physicsFor } from '../game/vehicleProfiles';
import { rigWheels, type WheelRig } from './wheels';
import type { StartupProgress } from '../ui/loading';

const cache = new Map<string, Promise<THREE.Group[] | null>>();

function load(url: string, startup?: StartupProgress, key?: string) {
  let p = cache.get(url);
  if (!p) {
    const task = (report: (loaded: number, total?: number) => void) => new GLTFLoader().loadAsync(url, e => report(e.loaded, e.total));
    const pending = startup && key ? startup.track(key, task) : task(() => {});
    p = pending.then(g => g.scenes).catch(err => {
      console.warn(`تعذر تحميل ${url}`, err);
      return null;
    });
    cache.set(url, p);
  }
  return p;
}

/** يضبط الموديل على صندوق التصادم (طول وعرض) ويوقفه على الأرض */
function fit(source: THREE.Group, length: number, width: number) {
  const model = source.clone(true);
  model.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = true; o.receiveShadow = true;
  });
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (size.x > size.z) model.rotation.y = Math.PI / 2;
  const inner = new THREE.Group(), root = new THREE.Group();
  inner.add(model);
  inner.scale.setScalar(length / Math.max(size.x, size.z));
  const k = length / Math.max(size.x, size.z);
  inner.scale.x = (width + 0.2) / Math.min(size.x, size.z); // +0.2 للمرايات
  inner.scale.y = k;
  const box = new THREE.Box3().setFromObject(inner);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  root.add(inner);
  return root;
}

/** levels: [رقم نسخة التفاصيل, المسافة اللي تبدأ عندها] */
export function useModel(rig: ReturnType<typeof makeCar>, url: string, levels: [number, number][], length: number, width = 1.9) {
  rig.car.userData.wanted = url;
  return load(url).then(scenes => {
    if (!scenes || rig.car.userData.wanted !== url) return;
    const lod = new THREE.LOD(), wheels: WheelRig[] = [];
    for (const [level, distance] of levels) {
      const model = fit(scenes[level] ?? scenes[0], length, width);
      wheels.push(...rigWheels(model));
      lod.addLevel(model, distance);
    }
    rig.car.userData.wheels = wheels;
    if (rig.car.userData.model) rig.car.remove(rig.car.userData.model);
    rig.car.userData.model = lod;
    rig.car.add(lod);
    rig.car.scale.set(1, 1, 1);
    rig.body.visible = false;
    for (let i = 0; i < 4; i++) rig.wheels[i].visible = false;
  });
}

/** يحمّل كل موديل ويسجّل مقاسه الحقيقي (المقطورات الأطول من 14 متر بتتشال) */
export async function measureCars<T extends { id: string; url: string }>(cars: T[], progress: (done: number) => void, startup?: StartupProgress) {
  const usable: T[] = [];
  let done = 0;
  for (const car of cars) {
    const scenes = await load(car.url, startup, car.id + ".glb");
    progress(++done);
    if (!scenes?.length) continue;
    const size = new THREE.Box3().setFromObject(scenes[0]).getSize(new THREE.Vector3());
    const len = Math.max(size.x, size.z), wid = Math.min(size.x, size.z) - 0.25; // من غير المرايات
    if (len < 2 || len > 14 || wid > 3.2) continue;
    // قاعدة المشروع: كل العربيات 1.9 × 4.4، والأتوبيس والنقل بمقاسهم الحقيقي
    registerSpec(len < 6.5 && physicsFor(car.id).massKg < 5000 ? { id: car.id, len: 4.4, wid: 1.9, mass: physicsFor(car.id).massKg / 1000 } : { id: car.id, len, wid, mass: physicsFor(car.id).massKg / 1000 });
    usable.push(car);
  }
  return usable;
}
