import * as THREE from 'three';

/** يسحب شكل جانبي (z, y) بعرض العربية ويدوّر الحواف */
function extrude(s: THREE.Shape, width: number, bevel: number, simple=false) {
  const depth = width - bevel * 2;
  return new THREE.ExtrudeGeometry(s, {
    depth, bevelThickness: bevel, bevelSize: bevel * 0.6, bevelSegments: simple?1:5, curveSegments: simple?5:24,
  }).rotateY(-Math.PI / 2).translate(depth / 2, 0, 0);
}

const bodyShape = new THREE.Shape()
  .moveTo(-2.06, 0.38)
  .absarc(-1.4, 0.38, 0.54, Math.PI, 0, true)
  .absarc(1.4, 0.38, 0.54, Math.PI, 0, true)
  .lineTo(2.06, 0.38)
  .quadraticCurveTo(2.14, 0.76, 1.7, 0.83)
  .quadraticCurveTo(1.2, 0.97, 0.85, 0.98)
  .lineTo(-1.55, 1.02)
  .quadraticCurveTo(-2.14, 1.02, -2.06, 0.38);
const cabinShape = new THREE.Shape()
  .moveTo(-1.45, 0.98)
  .bezierCurveTo(-1.0, 1.52, -0.6, 1.57, -0.1, 1.55)
  .bezierCurveTo(0.35, 1.52, 0.7, 1.26, 1.05, 0.98);
const roofShape = new THREE.Shape()
  .moveTo(-0.95, 1.49)
  .quadraticCurveTo(-0.3, 1.68, 0.3, 1.47)
  .quadraticCurveTo(-0.3, 1.58, -0.95, 1.49);

const bodyGeo = extrude(bodyShape, 1.86, 0.18);
export const simpleBody=extrude(bodyShape,1.86,.10,true),simpleCabin=extrude(cabinShape,1.56,.06,true),simpleTyre=new THREE.CylinderGeometry(.38,.38,.3,10).rotateZ(Math.PI/2);
export const simpleRoof=extrude(roofShape,1.46,.05,true);
const cabinGeo = extrude(cabinShape, 1.56, 0.14);
const roofGeo = extrude(roofShape, 1.46, 0.1);
const tyreGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 32).rotateZ(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.31, 24).rotateZ(Math.PI / 2);
const lampGeo = new THREE.SphereGeometry(.5, 16, 8);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

const glass = new THREE.MeshPhysicalMaterial({
  color: 0x9fc4d8, metalness: 0, roughness: 0.04, transparent: true,
  opacity: 0.28, depthWrite: false, clearcoat: 1, envMapIntensity: 0.6,
});
const tyre = new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.9 });
const chrome = new THREE.MeshStandardMaterial({ color: 0xd5d9df, metalness: 1, roughness: 0.22 });
const seat = new THREE.MeshStandardMaterial({ color: 0x23232a, roughness: 0.8 });
const head = new THREE.MeshStandardMaterial({ emissive: 0xfff3c4, emissiveIntensity: 1.2 });

// Contact Shadow: بقعة ناعمة تحت العربية (أرخص بكتير من الظلال الحقيقية)
const shadowCanvas = document.createElement('canvas');
shadowCanvas.width = shadowCanvas.height = 128;
const g = shadowCanvas.getContext('2d')!;
const fade = g.createRadialGradient(64, 64, 14, 64, 64, 64);
fade.addColorStop(0, 'rgba(0,0,0,0.8)');
fade.addColorStop(0.65, 'rgba(0,0,0,0.5)');
fade.addColorStop(1, 'rgba(0,0,0,0)');
g.fillStyle = fade;
g.fillRect(0, 0, 128, 128);
const shadowGeo = new THREE.PlaneGeometry(2.7, 5.6).rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({
  map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false,
});

export function makeCar(color: number, simple=false) {
  const car = new THREE.Group();
  const body = new THREE.Group();
  car.add(body);
  const paint = simple?new THREE.MeshStandardMaterial({color,metalness:.25,roughness:.48}):new THREE.MeshPhysicalMaterial({
    color, metalness: 0.65, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08,
  });
  const tail = new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff1a1a, emissiveIntensity: 0.8 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, p: THREE.Object3D = body) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    p.add(mesh);
    return mesh;
  };
  add(shadowGeo, shadowMat, 0, 0.03, 0, car);
  add(simple?simpleBody:bodyGeo, paint).castShadow = !simple;
  if(!simple)add(roofGeo, paint).castShadow = true;
  add(simple?simpleCabin:cabinGeo, simple?seat:glass);
  if(!simple) for (const x of [-0.4, 0.4]) add(boxGeo, seat, x, 1.2, -0.35).scale.set(0.5, 0.45, 0.18);
  for (const x of [-0.6, 0.6]) {
    add(lampGeo, head, x, 0.68, 2.15).scale.set(0.4, 0.11, 0.08);
    add(lampGeo, tail, x, 0.78, -2.13).scale.set(0.48, 0.1, 0.08);
  }
  const wheels = [-0.82, 0.82].flatMap(x => [-1.4, 1.4].map(z => {
    const w = add(simple?simpleTyre:tyreGeo, tyre, x, 0.38, z, car);
    w.castShadow = !simple;
    if(!simple){add(rimGeo, chrome, 0, 0, 0, w);
    add(boxGeo, tyre, 0, 0, 0, w).scale.set(0.33, 0.07, 0.44);} // يبيّن دوران العجلة
    return w;
  }));
  return { car, body, wheels, tail };
}
