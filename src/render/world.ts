import * as THREE from 'three';
import { makeCar } from './carModel';
import { CARS } from './library';
import { useModel } from './models';
import { SPECS } from '../game/specs';
import { createMotion } from './motion';
import { random } from './surfaces';
import { ROAD_HALF } from '../game/traffic';

const SPAN = 600, OPPOSITE = 24; // مركز الاتجاه الراجع (+X = شمال الشاشة)
const wrap = (z: number) => (((z % SPAN) + SPAN) % SPAN) - 60;
const std = (color: number, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

export function createWorld(scene: THREE.Scene, asphalt: THREE.MeshStandardMaterial) {
  const scroll: { o: THREE.Object3D; z: number }[] = [];
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const box = (p: THREE.Object3D, w: number, h: number, l: number, m: THREE.Material, x: number, y: number, z = 0) => {
    const mesh = new THREE.Mesh(unit, m);
    mesh.scale.set(w, h, l);
    mesh.position.set(x, y, z);
    p.add(mesh);
    return mesh;
  };
  const move = (z: number) => {
    const g = new THREE.Group();
    scene.add(g);
    scroll.push({ o: g, z });
    return g;
  };
  const concrete = std(0xb9b2a6), steel = std(0x8d949f, 0.35, 1), white = std(0xe8e4da), band = std(0x1b2b3d, 0.15, 0.8);

  // الاتجاه الراجع وحاجز خرساني على ناحيته
  const oppositeRoad=new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF*2+1.6,600).rotateX(-Math.PI/2),asphalt);
  oppositeRoad.position.set(OPPOSITE,0,200); oppositeRoad.receiveShadow=true; scene.add(oppositeRoad);
  box(scene, 0.5, 0.8, 700, concrete, OPPOSITE - ROAD_HALF - 1.2, 0.4, 250);
  const paint = new THREE.MeshBasicMaterial({ color: 0xd8d8d8 });
  const laneMarks=new THREE.InstancedMesh(unit,paint,180), dummy=new THREE.Object3D();
  laneMarks.frustumCulled=false; laneMarks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(laneMarks);
  dummy.scale.set(.14,.02,4);
  const updateMarks=(z:number)=>{
    let i=0;
    for(let j=0;j<60;j++)for(const x of [-3.6,0,3.6]){
      dummy.position.set(OPPOSITE+x,.01,wrap(j*10-z));dummy.updateMatrix();laneMarks.setMatrixAt(i++,dummy.matrix);
    }
    laneMarks.instanceMatrix.needsUpdate=true;
  };

  // مباني على مجموعات، وبينها صحراء مفتوحة
  const tower = (x: number, z: number, w: number, h: number) => {
    const concreteWall=std(0xada598,.88);
    const mapCanvas=document.createElement('canvas');mapCanvas.width=128;mapCanvas.height=256;
    const ctx=mapCanvas.getContext('2d')!, rng=random(Math.round(x*z));
    ctx.fillStyle='#b6ad9e';ctx.fillRect(0,0,128,256);
    for(let r=0;r<8;r++)for(let col=0;col<3;col++){
      const a=8+col*42,b=7+r*32;
      ctx.fillStyle=['#455963','#596872','#6f8189','#33434d'][Math.floor(rng()*4)];ctx.fillRect(a,b,29,22);
      ctx.fillStyle='#a2a9a9';ctx.fillRect(a+13,b,2,22);
      ctx.fillStyle='#d3cec3';ctx.fillRect(a-2,b+22,33,2);
    }
    const texture=new THREE.CanvasTexture(mapCanvas);texture.colorSpace=THREE.SRGBColorSpace;
    const facade=new THREE.MeshStandardMaterial({map:texture,roughness:.72,metalness:.12});
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,w),[facade,facade,concreteWall,concreteWall,facade,facade]);
    const g = move(z);
    mesh.position.set(x, h / 2, 0);
    g.add(mesh);
    for(let y=3;y<h;y+=3) box(g,w+.18,.12,w+.18,concreteWall,x,y);
    box(g, w * 0.55, 3, w * 0.55, steel, x, h + 1.5);
    box(g, 0.15, 6, 0.15, steel, x, h + 6);
  };
  const glassGeo = new THREE.CylinderGeometry(4, 5, 34, 24);
  for (const [z, side] of [[60, -1], [240, 1], [420, -1]] as const) {
    const x = side < 0 ? -28 : 44;
    tower(x, z, 9, 24);
    tower(x + side * 14, z + 22, 12, 36);
    const g = move(z + 44);
    const cyl = new THREE.Mesh(glassGeo, std(0x6fa3c7, 0.08, 0.9));
    cyl.position.set(x + side * 4, 17, 0);
    g.add(cyl);
    for (let y = 4; y < 34; y += 4) box(g, 9.6, 0.15, 9.6, steel, x + side * 4, y);
    const low = move(z + 85);
    box(low, 12, 5, 20, white, x + side * 2, 2.5);
    for (const y of [1.6, 3.6]) box(low, 12.2, 0.8, 18, band, x + side * 2, y);
  }

  // لوحات إرشادية علوية فوق اتجاهك
  ['وسط المدينة ٥ كم', 'المطار ١٢ كم'].forEach((text, i) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const d = c.getContext('2d')!;
    d.fillStyle = '#0b5d3b';
    d.fillRect(0, 0, 512, 128);
    d.fillStyle = '#fff';
    d.font = 'bold 56px system-ui';
    d.textAlign = 'center';
    d.textBaseline = 'middle';
    d.direction = 'rtl';
    d.fillText(text, 256, 68);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const g = move(170 + i * 300);
    for (const x of [-ROAD_HALF - 1.2, ROAD_HALF + 1.2]) box(g, 0.35, 7.5, 0.35, steel, x, 3.75);
    box(g, ROAD_HALF * 2 + 2.6, 0.35, 0.35, steel, 0, 7.5);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map }));
    sign.position.set(0, 6.4, -0.2);
    sign.rotation.y = Math.PI;
    g.add(sign);
  });

  const bridge = move(330);
  for (const x of [-11, 11, 33]) box(bridge, 1.4, 8, 2, concrete, x, 4);
  box(bridge, 47, 1.2, 6, concrete, 11, 8.6);
  box(bridge, 47, 0.9, 0.25, steel, 11, 9.6, -2.9);
  for (const side of [-1, 1]) box(scene, 0.35, 0.18, 700, white, side * (ROAD_HALF + 0.65), 0.07, 250);

  const oncoming = Array.from({ length: 7 }, (_, i) => {
    const rig = makeCar([0xe9e9ee, 0x3f7fd6, 0x8b919c, 0xd64545][i % 4]);
    rig.car.rotation.y = Math.PI;
    scene.add(rig.car);
    return { rig, model: '', distance: 0, motion: createMotion(), x: OPPOSITE + [-5.4, -1.8, 1.8, 5.4][i % 4], z: i * 70, speed: 22 + (i % 3) * 6 };
  });

  // رمل بيزحف مع الريح (كله على كارت الشاشة)
  const pos = new Float32Array(900 * 3);
  for (let i = 0; i < pos.length; i += 3) pos.set([Math.random() * 30, Math.random() ** 3 * 0.8, Math.random() * 100], i);
  const uniforms = { wind: { value: 0 }, travel: { value: 0 } };
  const sand = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
    new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `uniform float wind, travel;
        void main() {
          vec3 p = position;
          p.x = mod(p.x + wind, 30.0) - 22.0;
          p.z = mod(p.z - travel, 100.0) - 8.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(60.0 / -mv.z, 1.0, 6.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `void main() {
          float a = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0);
          gl_FragColor = vec4(0.85, 0.68, 0.45, a * 0.09);
        }`,
    }),
  );
  sand.frustumCulled = false;
  scene.add(sand);

  return (playerZ: number, dt: number) => {
    updateMarks(playerZ);
    for (const s of scroll) s.o.position.z = wrap(s.z - playerZ);
    for (const [i, c] of oncoming.entries()) {
      if (!c.model && SPECS[0]?.id !== 'basic') {
        const available = SPECS.filter(s => s.len < 7);
        const spec = available[i % available.length];
        const model = CARS.find(m => m.id === spec?.id);
        if (model) {
          c.model = spec.id;
          void useModel(c.rig, model.url, [[2, 0]], spec.len, spec.wid);
        }
      }
      c.z -= c.speed * dt;
      c.distance += c.speed * dt;
      c.motion(c.rig, c.distance, c.speed, 0, dt);
      c.rig.car.position.set(c.x, 0, wrap(c.z - playerZ));
    }
    uniforms.wind.value = (uniforms.wind.value + dt * 2.5) % 30;
    uniforms.travel.value = playerZ % 100;
  };
}
