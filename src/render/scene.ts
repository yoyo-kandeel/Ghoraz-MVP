import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeCar } from './carModel';
import { createEffects, lightCone } from './effects';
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

const SPAN = 300;
const wrap = (z: number) => (((z % SPAN) + SPAN) % SPAN) - 30;

const pbr = (color: number, roughness = 0.85, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const glow = (color: number) => new THREE.MeshBasicMaterial({ color });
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

export function createScene() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  document.body.appendChild(renderer.domElement);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  const scene = new THREE.Scene();
  // بيئة انعكاس: من غيرها المعدن والإزاز بيبانوا مطفيين
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environmentIntensity = 0.45;
  createSky(scene);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 500);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const desert = createDesert();
  scene.add(desert);
  // أسفلت: حبيبات عشوائية للون والبروز
  const grain = canvasTexture(256, 256, g => {
    for (let px = 0; px < 256; px += 2) {
      for (let py = 0; py < 256; py += 2) {
        const v = 190 + Math.random() * 40;
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(px, py, 2, 2);
      }
    }
  });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.repeat.set(4, 150); // كل بلاطة حوالي 4 متر
  grain.anisotropy = renderer.capabilities.getMaxAnisotropy();
  // Normal Map محسوبة من نفس حبيبات الأسفلت
  const src = grain.image as HTMLCanvasElement;
  const heights = src.getContext('2d')!.getImageData(0, 0, 256, 256).data;
  const h = (x: number, y: number) => heights[(((y + 256) % 256) * 256 + ((x + 256) % 256)) * 4] / 255;
  const normals = canvasTexture(256, 256, g => {
    const img = g.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const n = new THREE.Vector3((h(x - 1, y) - h(x + 1, y)) * 2, (h(x, y + 1) - h(x, y - 1)) * 2, 1).normalize();
        img.data.set([(n.x + 1) * 127.5, (n.y + 1) * 127.5, (n.z + 1) * 127.5, 255], (y * 256 + x) * 4);
      }
    }
    g.putImageData(img, 0, 0);
  });
  normals.colorSpace = THREE.NoColorSpace;
  normals.wrapS = normals.wrapT = THREE.RepeatWrapping;
  normals.repeat.copy(grain.repeat);
  normals.anisotropy = grain.anisotropy;
  const asphalt = new THREE.MeshStandardMaterial({
    color: 0x4a4d55, map: grain, normalMap: normals, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.92,
  });
  box(scene, ROAD_HALF * 2 + 1.6, 0.1, 600, asphalt, 0, -0.05, 200);
  const white = glow(0xe8e8e8), yellow = glow(0xf2b705), steel = pbr(0x9aa1ad, 0.35, 1);
  for (const side of [-1, 1]) {
    box(scene, 0.18, 0.02, 600, yellow, side * (ROAD_HALF + 0.15), 0.01, 200);
    box(scene, 0.12, 0.3, 600, steel, side * (ROAD_HALF + 0.9), 0.65, 200);
  }

  // كل ما يتحرك مع الطريق يتسجل هنا بموقعه الأصلي
  const scroll: { o: THREE.Object3D; z: number }[] = [];
  const move = (o: THREE.Object3D, z: number) => { scene.add(o); scroll.push({ o, z }); return o; };

  for (let lane = 1; lane < HIGHWAY_DEFAULTS.laneCount; lane++) {
    for (let i = 0; i < 30; i++) {
      const d = new THREE.Group();
      box(d, 0.15, 0.02, 4, white, -ROAD_HALF + lane * HIGHWAY_DEFAULTS.laneWidthMeters, 0.01);
      move(d, i * 10);
    }
  }
  for (let i = 0; i < 10; i++) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Group();
      const x = side * (ROAD_HALF + 1.4);
      box(lamp, 0.15, 7, 0.15, steel, x, 3.5);
      box(lamp, 1.6, 0.1, 0.15, steel, x - side * 0.8, 7);
      box(lamp, 0.5, 0.14, 0.3, new THREE.MeshStandardMaterial({ emissive: 0xfff3c4, emissiveIntensity: 2 }), x - side * 1.5, 6.9);
      const shaft = lightCone(1.8, 6.8, 0.012);
      shaft.position.set(x - side * 1.5, 3.45, 0);
      lamp.add(shaft);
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

  const world = createWorld(scene);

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

  let camX = 0;
  const setCar = (url: string, length: number, width: number) => useModel(player, url, [[0, 0]], length, width);

  function render(sim: Simulation, alpha: number, input: { brake: number; steer: number; signal: number; hazard: boolean; flash: boolean }) {
    const a = sim.previous, b = sim.player;
    const lerp = (p: number, q: number) => p + (q - p) * alpha;
    const z = lerp(a.z, b.z), x = lerp(a.x, b.x);
    player.car.position.set(x, 0, 0);
    player.car.rotation.y = lerp(a.yaw, b.yaw);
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
      const cx = lerp(c.px, c.x), cz = lerp(c.pz, c.z) - z, cyaw = lerp(c.pyaw, c.yaw);
      rig.car.position.set(cx, 0, cz);
      rig.car.rotation.y = cyaw;
      t.motion(rig, c.z, c.speed, (c.yaw - c.pyaw) * 60, dt);
      t.lamps(c.spec, cx, cz, cyaw, { signal: c.signal, hazard: c.crashed || c.event === 'broken' || c.event === 'wrong', braking: c.braking, reverse: false, flash: false }, rig.car);
    });
    driftFx(sim.drifting, sim.spec, x, z, player.car.rotation.y, dt);
    playerMotion(player, z, b.speedKmh / 3.6, b.angularVel, dt, input.steer);
    playerLamps(sim.spec, x, 0, player.car.rotation.y, {
      signal: input.signal, hazard: input.hazard, flash: input.flash,
      braking: input.brake > 0 && !b.isReversing, reverse: b.isReversing,
    }, player.car);
    grain.offset.y = -(z / 4) % 1;
    normals.offset.y = grain.offset.y;
    for (const s of scroll) s.o.position.z = wrap(s.z - z);

    // كاميرا سينمائية: V بيبدل بين المطاردة، والواطية، والجانبية
    const [cx, cy, cz, lz, base] = [[0, 2.7, -8.2, 9, 50], [1.3, 1.1, -6.2, 12, 55], [6.5, 1.8, -5, 3, 44], [0, 0, 0, 0, 66]][view];
    const fov = base + Math.min(1, b.speedKmh / 240) * 14;
    camera.fov += (fov - camera.fov) * Math.min(1, 3 * dt);
    camera.updateProjectionMatrix();
    camX += (x - camX) * Math.min(1, 4 * dt);
    const shake = sim.impact * 0.3 + Math.max(0, b.speedKmh - 120) * 0.00012;
    const extra = Math.max(0, sim.spec.len - 4.6); // العربية الطويلة محتاجة كاميرا أبعد وأعلى
    camera.position.set(camX + cx + (Math.random() - 0.5) * shake, cy + extra * 0.4 + (Math.random() - 0.5) * shake, cz - extra * 0.9);
    camera.lookAt(camX * 0.9 + Math.sin(player.car.rotation.y) * (sim.drifting ? 6 : 3), 1, lz);
    const inside = view === 3;
    const cabin = cockpit(inside, sim.spec, player.car, input.steer);
    const near = inside ? 0.03 : 0.1;
    if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
    if (cabin) {
      const j = () => (Math.random() - 0.5) * (b.speedKmh * 0.00002 + (sim.drifting ? 0.006 : 0) + sim.impact * 0.05);
      camera.position.set(cabin.eye.x + j(), cabin.eye.y + j(), cabin.eye.z);
      camera.lookAt(cabin.look);
    }
    world(z, dt);
    desert.position.z = 150 - (z % 300);
    draw(z, inside ? 0 : b.speedKmh);
  }

  return Object.assign(render, { setCar });
}
