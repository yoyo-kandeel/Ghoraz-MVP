import * as THREE from 'three';

export interface WheelRig { steer: THREE.Group; spin: THREE.Group; radius: number; front: boolean }

const IS_WHEEL = /wheel|tyre|tire/i, NOT_ROAD = /steering|arch|well|spare|house|^col_|collision/i;

/** لكل عجلة: محور توجيه (Y) جواه محور دوران (X) جواه موديل العجلة نفسه */
export function rigWheels(root: THREE.Group): WheelRig[] {
  root.updateMatrixWorld(true);
  const found: THREE.Object3D[] = [];
  root.traverse(o => {
    if (!IS_WHEEL.test(o.name) || NOT_ROAD.test(o.name)) return;
    for (let p = o.parent; p && p !== root; p = p.parent) if (IS_WHEEL.test(p.name) && !NOT_ROAD.test(p.name)) return;
    found.push(o);
  });
  return found.flatMap(node => {
    const box = new THREE.Box3().setFromObject(node);
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    const radius = size.y / 2;
    // جروب بيضم العجلتين أو محور كامل ما ينفعش يتلف كعجلة واحدة
    if (box.isEmpty() || radius < 0.2 || radius > 0.9 || size.x > 1 || size.z > radius * 2.6) return [];
    const steer = new THREE.Group(), spin = new THREE.Group();
    steer.position.copy(center);
    steer.add(spin);
    root.add(steer);
    steer.updateMatrixWorld(true);
    spin.attach(node);
    return [{ steer, spin, radius, front: center.z > 0 }];
  });
}
