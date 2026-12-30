import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createLamps } from '../src/render/lamps';
const parent = new THREE.Group(), car = new THREE.Group(), lod = new THREE.LOD(), model = new THREE.Group();
parent.add(car); car.add(lod); lod.addLevel(model, 0); car.userData.model = lod;
const spec = {id:'test',len:4.4,wid:1.9,mass:1.5};
const geometry = new THREE.SphereGeometry(.07, 8, 6);
function lens(name: string, x: number, z: number) {
  const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({name, color:0xffffff}));
  m.position.set(x,.65,z); model.add(m); return m;
}
const rightTurn = lens('Lamp_Amber',-.8,-2), leftTurn = lens('Lamp_Amber',.8,-2);
const reverse = lens('Lens_Dim',.5,-2), brake = lens('LED_Red',.4,-2);
const front = lens('LED',.7,2), body = lens('Paint',.4,-2);
const update = createLamps(parent);
const count = () => { let n=0; car.traverse(o => {if((o as THREE.Mesh).isMesh)n++});return n; };
const before = count();
const active = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material : [m.material]).some(mat => (mat as THREE.MeshStandardMaterial).emissiveIntensity > 2);
const descriptor = Object.getOwnPropertyDescriptor(performance,'now');
Object.defineProperty(performance,'now',{configurable:true,value:()=>0});
try {
 update(spec,0,0,0,{signal:1,hazard:false,braking:false,reverse:false,flash:false},car);
 assert.equal(count(),before,'must not generate lamps outside model');
 assert.ok(active(leftTurn) && !active(rightTurn),'left/right material isolation including shared geometry');
 assert.ok(!active(body) && !active(reverse) && !active(brake));
 update(spec,0,0,0,{signal:0,hazard:true,braking:true,reverse:true,flash:true},car);
 assert.ok([leftTurn,rightTurn,reverse,brake,front].every(active),'all channels');
 update(spec,0,0,0,{signal:0,hazard:false,braking:false,reverse:false,flash:false},car);
 assert.ok(![leftTurn,rightTurn,reverse,brake,front].some(active),'restore original materials');
} finally { if(descriptor)Object.defineProperty(performance,'now',descriptor);else Reflect.deleteProperty(performance,'now'); }
console.log('Lamp material tests passed');
