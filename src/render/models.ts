import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

/** Reduce repeated primitives without losing material identities, wheel/steering nodes,
 * transparent glass sorting or per-light geometry. Merge only compatible siblings. */
function batchMobile(root:THREE.Group,wheels:WheelRig[]){
  root.updateMatrixWorld(true);
  const buckets=new Map<string,{mesh:THREE.Mesh;container:THREE.Object3D;family:string|null}[]>();
  const spins=new Set(wheels.map(w=>w.spin));
  const preserve=/paint|rim|alloy|lamp|lens|led|glass|window|mirror|projector|reflector|livery/i;
  root.traverse(o=>{
    if(!(o instanceof THREE.Mesh)||Array.isArray(o.material)||o.material.transparent||o.children.length||o.geometry.morphAttributes.position?.length)return;
    let container:THREE.Object3D=root;
    for(let p:THREE.Object3D|null=o;p&&p!==root;p=p.parent){
      if(spins.has(p as THREE.Group)){container=p;break;}
      if(/steer/i.test(p.name))return; // keep the actual steering wheel separately animatable
    }
    const m=o.material,g=o.geometry as THREE.BufferGeometry;
    const plain=m instanceof THREE.MeshStandardMaterial&&!preserve.test(m.name)&&!m.map&&!m.normalMap&&!m.roughnessMap&&!m.metalnessMap&&!m.aoMap&&!m.emissiveMap&&!m.alphaMap&&!m.vertexColors&&m.emissive.getHex()===0;
    const family=plain?(m.metalness>.5?'metal':'matte'):null;
    const attrs=Object.entries(g.attributes).map(([k,a])=>k+':'+a.itemSize+':'+a.normalized+':'+a.array.constructor.name).sort().join('|');
    const key=container.uuid+'|'+(family??m.uuid)+'|'+Boolean(g.index)+'|'+attrs;
    const list=buckets.get(key)??[];list.push({mesh:o,container,family});buckets.set(key,list);
  });
  for(const list of buckets.values()){
    if(list.length<2)continue;
    const {container,family}=list[0],inv=new THREE.Matrix4().copy(container.matrixWorld).invert();
    const geos=list.map(({mesh})=>{
      const g=mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,mesh.matrixWorld));
      if(family){const rgb=(mesh.material as THREE.MeshStandardMaterial).color;const a=new Float32Array(g.attributes.position.count*3);
        for(let i=0;i<a.length;i+=3){a[i]=rgb.r;a[i+1]=rgb.g;a[i+2]=rgb.b;}g.setAttribute('color',new THREE.BufferAttribute(a,3));}
      return g;
    });
    const merged=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());if(!merged)continue;
    const first=list[0].mesh,material=family?new THREE.MeshStandardMaterial({vertexColors:true,roughness:family==='metal'?.38:.78,metalness:family==='metal'?.75:.05}):first.material;
    const mesh=new THREE.Mesh(merged,material);mesh.name=family?'Mobile_'+family:first.name;container.add(mesh);for(const o of list)o.mesh.removeFromParent();
  }
}
/** levels: [رقم نسخة التفاصيل, المسافة اللي تبدأ عندها] */
export function useModel(rig: ReturnType<typeof makeCar>, url: string, levels: [number, number][], length: number, width = 1.9, mobile=false) {
  rig.car.userData.wanted = url;
  return load(url).then(scenes => {
    if (!scenes || rig.car.userData.wanted !== url) return;
    const lod = new THREE.LOD(), wheels: WheelRig[] = [];
    for (const [level, distance] of levels) {
      const model = fit(scenes[level] ?? scenes[0], length, width);
      const levelWheels=rigWheels(model);wheels.push(...levelWheels);
      if(mobile)batchMobile(model,levelWheels);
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
