import * as THREE from 'three';
import type { CarSpec } from '../game/specs';

/** المنظور الداخلي من صالون الموديل نفسه: الكاميرا عند عين السائق، وطارة الموديل هي اللي بتلف */
interface Fitted { eye: THREE.Vector3; wheel: THREE.Group | null; axis: THREE.Vector3; glass: { mesh: THREE.Mesh; out: THREE.Material; inside: THREE.Material }[] }

function fit(model: THREE.LOD, car: THREE.Object3D, spec: CarSpec): Fitted {
  const root = model.levels[0].object;
  car.updateMatrixWorld(true);
  let node: THREE.Object3D | undefined;
  const names: string[] = [], glass: Fitted['glass'] = [];
  root.traverse(o => {
    names.push(o.name);
    if (!node && /steer/i.test(o.name)) node = o;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material) && /glass|window|windshield|windscreen/i.test(`${mesh.name} ${mesh.material.name}`)) {
      const inside = mesh.material.clone();
      inside.transparent = true;
      inside.opacity = 0.12;
      inside.depthWrite = false;
      glass.push({ mesh, out: mesh.material, inside });
    }
  });

  // عين تقريبية لو الموديل مالوش طارة منفصلة
  const height = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).y;
  const eye = new THREE.Vector3(spec.wid * 0.2, height * 0.8, spec.len > 6 ? spec.len * 0.32 : 0);
  let wheel: THREE.Group | null = null;
  const axis = new THREE.Vector3(0, -0.38, 0.92).normalize();
  if (node?.parent) {
    const center = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
    wheel = new THREE.Group();
    wheel.position.copy(root.worldToLocal(center.clone()));
    root.add(wheel);
    wheel.updateMatrixWorld(true);
    wheel.attach(node);
    eye.copy(car.worldToLocal(center)).add(new THREE.Vector3(0, 0.3, -0.42));
  }
  console.info(`صالون ${spec.id}: الطارة ${node?.name ?? 'مش موجودة'}`, names.filter(Boolean));
  return { eye, wheel, axis, glass };
}

export function createCockpit() {
  const cache = new WeakMap<THREE.LOD, Fitted>();
  let angle = 0;
  return (inside: boolean, spec: CarSpec, car: THREE.Object3D, steer: number) => {
    const model = car.userData.model as THREE.LOD | null | undefined;
    if (!model) return null;
    let f = cache.get(model);
    if (!f) cache.set(model, (f = fit(model, car, spec)));
    for (const g of f.glass) g.mesh.material = inside ? g.inside : g.out;
    angle += (-steer * 1.9 - angle) * 0.18;
    f.wheel?.quaternion.setFromAxisAngle(f.axis, angle);
    if (!inside) return null;
    model.autoUpdate = false;                // أعلى تفاصيل طول ما إنت جوه
    model.levels.forEach((l, i) => (l.object.visible = i === 0));
    car.updateMatrixWorld(true);
    return {
      eye: car.localToWorld(f.eye.clone()),
      look: car.localToWorld(f.eye.clone().add(new THREE.Vector3(-0.06, -0.9, 8))),
    };
  };
}
