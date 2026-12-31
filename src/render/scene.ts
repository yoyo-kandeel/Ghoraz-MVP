import * as THREE from 'three';
import { surface } from './surfaces';
import { makeCar } from './carModel';
import { createEffects } from './effects';
import { createDesert } from './desert';
import { useModel } from './models';
import { CARS } from './library';
import { createLamps } from './lamps';
import { createMotion } from './motion';
import { createDriftFx } from './drift';
import { createCockpit } from './cockpit';
import { createWorld } from './world';
import { createSky } from './sky';
import type { Simulation } from '../game/simulation';
import { ROAD_HALF } from '../game/traffic';
import { HIGHWAY_DEFAULTS } from '../game/constants';
import type { StartupProgress } from '../ui/loading';

const SPAN = 300;
const wrap = (z: number) => (((z % SPAN) + SPAN) % SPAN) - 30;

const pbr = (color: number, roughness = 0.85, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const unit = new THREE.BoxGeometry(1, 1, 1);
function box(parent: THREE.Object3D, w: number, h: number, l: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(unit, mat);
  m.scale.set(w, h, l);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createScene(startup?: StartupProgress) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  const scene = new THREE.Scene();
  const sky = createSky(scene, renderer,startup);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 500);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const desert = createDesert(startup);
  scene.add(desert.group, desert.distant);
  const asphalt = surface('asphalt_02', [(ROAD_HALF*2+1.6)/3, 200], Math.min(8, renderer.capabilities.getMaxAnisotropy()),startup);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF*2+1.6,600).rotateX(-Math.PI/2), asphalt.material);
  road.position.set(0,0,200); road.receiveShadow=true; scene.add(road);
  const white = pbr(0xdedbd1,.89), yellow = pbr(0xe5ae38,.86), steel = pbr(0x8b939b,0.46,.82);
  const reflect = pbr(0xd5c3a0,.35,.15);
  for (const side of [-1, 1]) {
    box(scene, 0.18, 0.02, 600, yellow, side * (ROAD_HALF + 0.15), 0.01, 200);
    const rail = box(scene, .16, .32, 600, steel, side * (ROAD_HALF + .9), .65, 200);
    rail.receiveShadow = true;
  }

  // كل ما يتحرك مع الطريق يتسجل هنا بموقعه الأصلي
  const scroll: { o: THREE.Object3D; z: number }[] = [];
  const move = (o: THREE.Object3D, z: number) => { scene.add(o); scroll.push({ o, z }); return o; };

  const markTexture=canvasTexture(64,64,g=>{
    g.fillStyle='#ddd';g.fillRect(0,0,64,64);
    for(let i=0;i<850;i++){g.fillStyle=i%3?'#aaa':'#777';g.globalAlpha=.14+Math.random()*.24;g.fillRect(Math.random()*64,Math.random()*64,1+Math.random()*2,1+Math.random()*3);}
  });
  white.map=markTexture;yellow.map=markTexture;
  const posts=new THREE.InstancedMesh(unit,steel,120);
  const reflectors=new THREE.InstancedMesh(unit,reflect,120);
  const marks=new THREE.InstancedMesh(unit,white,(HIGHWAY_DEFAULTS.laneCount-1)*30);
  const tmp=new THREE.Object3D();
  function instance(mesh:THREE.InstancedMesh,i:number,x:number,y:number,z:number,w:number,h:number,l:number){
    tmp.position.set(x,y,z);tmp.scale.set(w,h,l);tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);
  }
  for(const mesh of [posts,reflectors,marks]) { mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(mesh); }
  const updateRoadside=(z:number)=>{
    let i=0;
    for(let j=0;j<60;j++)for(const side of [-1,1]){
      const x=side*(ROAD_HALF+.9), p=wrap(j*5-z);
      instance(posts,i,x,.425,p,.14,.85,.18);
      instance(reflectors,i++,x,.72,p-.105,.19,.09,.08);
    }
    i=0;
    for(let lane=1;lane<HIGHWAY_DEFAULTS.laneCount;lane++)for(let j=0;j<30;j++)
      instance(marks,i++,-ROAD_HALF+lane*HIGHWAY_DEFAULTS.laneWidthMeters,.01,wrap(j*10-z),.15,.02,4);
    for(const mesh of [posts,reflectors,marks])mesh.instanceMatrix.needsUpdate=true;
  };
  const lightMap=canvasTexture(128,128,g=>{
    const grad=g.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'rgba(255,214,153,.46)');grad.addColorStop(.35,'rgba(255,214,153,.24)');grad.addColorStop(1,'rgba(255,214,153,0)');
    g.fillStyle=grad;g.fillRect(0,0,128,128);
  });
  const poolMaterial=new THREE.MeshBasicMaterial({map:lightMap,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const poolGeometry=new THREE.PlaneGeometry(10,17).rotateX(-Math.PI/2);
  const lightFixtures: {pool: THREE.Mesh; bulb: THREE.MeshStandardMaterial}[]=[];
  for (let i = 0; i < 10; i++) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Group();
      const x = side * (ROAD_HALF + 1.4);
      box(lamp, 0.15, 7, 0.15, steel, x, 3.5);
      box(lamp, 1.6, 0.1, 0.15, steel, x - side * 0.8, 7);
      const bulb = new THREE.MeshStandardMaterial({color:0x9a9a96, emissive:0xffe2ad, emissiveIntensity:0});
      box(lamp,.5,.14,.3,bulb,x-side*1.5,6.9);
      const pool=new THREE.Mesh(poolGeometry,poolMaterial);
      pool.position.set(x-side*4,.018,0); pool.visible=false;lamp.add(pool);
      lightFixtures.push({pool,bulb});
      box(lamp, 0.12, 0.9, 0.12, steel, side * (ROAD_HALF + 0.9), 0.45);
      move(lamp, i * 30);
    }
  }
  ['أعلن هنا', 'سوق بأمان'].forEach((text, i) => {
    const map = canvasTexture(512, 256, g => {
      g.fillStyle = '#0f766e';
      g.fillRect(0, 0, 512, 256);
      g.fillStyle = '#fff';
      g.font = 'bold 80px system-ui';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.direction = 'rtl';
      g.fillText(text, 256, 128);
    });
    const board = new THREE.Group();
    const x = (i ? 1 : -1) * (ROAD_HALF + 7);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshBasicMaterial({ map }));
    face.position.set(x, 6, 0);
    face.rotation.y = Math.PI;
    board.add(face);
    box(board, 0.3, 4, 0.3, steel, x, 2, 0.2);
    move(board, 90 + i * 150);
  });

  const world = createWorld(scene, asphalt.material);

  const player = makeCar(0xf2b705);
  scene.add(player.car);
  const draw = createEffects(renderer, scene, camera, ROAD_HALF * 2);
  const colors = [0xd64545, 0x3f7fd6, 0xe9e9ee, 0x2f9e75, 0x8b919c];
  const traffic: { rig: ReturnType<typeof makeCar>; lamps: ReturnType<typeof createLamps>; spec: string; motion: ReturnType<typeof createMotion> }[] = [];
  const playerMotion = createMotion();
  const driftFx = createDriftFx(scene);
  const cockpit = createCockpit();
  let last = performance.now(), view = 0;
  addEventListener('keydown', e => { if (e.code === 'KeyV' && !e.repeat) view = (view + 1) % 4; });
  const playerLamps = createLamps(scene);
  const headlights = [-1,1].map(side => {
    const light = new THREE.SpotLight(0xfff0d0,0,75,Math.PI/7,.65,1.7);
    player.car.add(light, light.target);
    return {side, light};
  });

  let camX = 0;
  const setCar = (url: string, length: number, width: number) => useModel(player, url, [[0, 0]], length, width);

  function render(sim: Simulation, alpha: number, input: { brake: number; steer: number; signal: number; hazard: boolean; flash: boolean }) {
    const a = sim.previous, b = sim.player;
    const lerp = (p: number, q: number) => p + (q - p) * alpha;
    const lerpAngle = (p: number, q: number) => p + Math.atan2(Math.sin(q - p), Math.cos(q - p)) * alpha;
    const z = lerp(a.z, b.z), x = lerp(a.x, b.x);
    player.car.position.set(x, 0, 0);
    player.car.rotation.y = lerpAngle(a.yaw, b.yaw);
    // ميلان الجسم في اللفة وأنوار الفرامل (شكل فقط)
    const roll = b.angularVel * Math.min(1, b.speedKmh / 100) * 0.06;
    player.body.rotation.z += (roll - player.body.rotation.z) * 0.15;
    player.tail.emissiveIntensity = b.speedKmh < a.speedKmh - 0.4 ? 2.5 : 0.8;
    for (const w of player.wheels) w.rotation.x = z / 0.38;

    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    sim.traffic.forEach((c, i) => {
      if (!traffic[i]) {
        const rig = makeCar(colors[i % colors.length]);
        scene.add(rig.car);
        traffic[i] = { rig, lamps: createLamps(scene), spec: '', motion: createMotion() };
      }
      const t = traffic[i], rig = t.rig;
      if (t.spec !== c.spec.id) {
        t.spec = c.spec.id;
        if (rig.car.userData.model) rig.car.remove(rig.car.userData.model);
        rig.car.userData.model = null;
        rig.car.userData.wanted = '';
        rig.body.visible = true;
        rig.wheels.length = 4;
        for (const w of rig.wheels) w.visible = true;
        rig.car.scale.set(c.spec.wid / 1.86, 1, c.spec.len / 4.4);
        const model = CARS.find(m => m.id === c.spec.id) ?? CARS[i % CARS.length];
        if (model) useModel(rig, model.url, [[1, 0], [2, 40]], c.spec.len, c.spec.wid);
      }
      // interpolation بين خطوتين: ده اللي بيمنع التقطيع في حركة المرور
      const cx = lerp(c.px, c.x), cz = lerp(c.pz, c.z) - z, cyaw = lerpAngle(c.pyaw, c.yaw);
      rig.car.position.set(cx, 0, cz);
      rig.car.rotation.y = cyaw;
      t.motion(rig, c.travelled, Math.abs(c.speed), Math.atan2(Math.sin(c.yaw - c.pyaw), Math.cos(c.yaw - c.pyaw)) * 60, dt);
      t.lamps(c.spec, cx, cz, cyaw, { signal: c.signal, hazard: c.crashed || c.event === 'broken' || c.event === 'wrong', braking: c.braking, reverse: false, flash: false }, rig.car);
    });
    driftFx(sim.drifting, sim.spec, x, z, player.car.rotation.y, dt);
    playerMotion(player, lerp(a.travelled, b.travelled), b.speedKmh / 3.6, b.angularVel, dt, lerp(a.wheelAngle, b.wheelAngle));
    playerLamps(sim.spec, x, 0, player.car.rotation.y, {
      signal: input.signal, hazard: input.hazard, flash: input.flash,
      braking: b.brakePedal > .05 && !b.isReversing, reverse: b.isReversing,
    }, player.car);
    for (const {side,light} of headlights) {
      light.position.set(side*sim.spec.wid*.34,.68,sim.spec.len*.5);
      light.target.position.set(side*sim.spec.wid*.65,.1,sim.spec.len*.5+30);
      light.intensity = input.flash ? 220 : sky.night ? 95 : 0;
    }
    asphalt.update(z, 3);
    sky.update(x);
    for (const f of lightFixtures) { f.pool.visible = sky.night; f.bulb.emissiveIntensity = sky.night ? 4 : 0; }
    updateRoadside(z);
    for (const s of scroll) s.o.position.z = wrap(s.z - z);

    // كاميرا سينمائية: V بيبدل بين المطاردة، والواطية، والجانبية
    const [cx, cy, cz, lz, base] = [[0, 2.7, -8.2, 9, 50], [1.3, 1.1, -6.2, 12, 55], [6.5, 1.8, -5, 3, 44], [0, 0, 0, 0, 66]][view];
    const fov = base + Math.min(1, b.speedKmh / 240) * 14;
    camera.fov += (fov - camera.fov) * Math.min(1, 3 * dt);
    camera.updateProjectionMatrix();
    camX += (x - camX) * (1 - Math.exp(-10 * dt));
    const shake = sim.impact * 0.3 + Math.max(0, b.speedKmh - 120) * 0.00012;
    const extra = Math.max(0, sim.spec.len - 4.6); // العربية الطويلة محتاجة كاميرا أبعد وأعلى
    camera.position.set(camX + cx + (Math.random() - 0.5) * shake, cy + extra * 0.4 + (Math.random() - 0.5) * shake, cz - extra * 0.9);
    camera.lookAt(camX * 0.9 + Math.sin(player.car.rotation.y) * (sim.drifting ? 6 : 3), 1, lz);
    const inside = view === 3;
    const cabin = cockpit(inside, sim.spec, player.car, lerp(a.wheelAngle, b.wheelAngle));
    const near = inside ? 0.03 : 0.1;
    if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
    if (cabin) {
      const j = () => (Math.random() - 0.5) * (b.speedKmh * 0.00002 + (sim.drifting ? 0.006 : 0) + sim.impact * 0.05);
      camera.position.set(cabin.eye.x + j(), cabin.eye.y + j(), cabin.eye.z);
      camera.lookAt(cabin.look);
    }
    world(z, dt);
    desert.update(z);
    draw(z, inside ? 0 : b.speedKmh);
  }

  return Object.assign(render, { setCar, ready: Promise.all([sky.ready, desert.ready, asphalt.ready]) });
}
