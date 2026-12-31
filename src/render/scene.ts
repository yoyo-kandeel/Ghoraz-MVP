import * as THREE from 'three';
import {gameViewport,watchViewport,mobilePixelRatio} from '../ui/device';
import { surface } from './surfaces';
import {createMobileLights} from './mobileLights';
import {createMobileTraffic} from './mobileTraffic';
import { makeCar } from './carModel';
import { createEffects } from './effects';
import { createDesert } from './desert';
import { useModel } from './models';
import { CARS } from './library';
import { createLamps } from './lamps';
import { createMotion } from './motion';
import { createDriftFx } from './drift';
import { createCabinDisplays } from './cabinDisplays';
import type { DrivetrainFrame } from '../game/drivetrain';
import { createCockpit } from './cockpit';
import { createWorld } from './world';
import { createSky } from './sky';
import type { Simulation } from '../game/simulation';
import { ROAD_HALF } from '../game/traffic';
import { projectX, tangent, junctionAt, ROADS } from '../game/roadNetwork';
import { createRoadNetwork } from './roadNetwork';
import { createSpecialTraffic } from './specialTraffic';
import { createCustomization } from './customization';
import { SPECIAL_SPECS } from '../game/traffic';
import { HIGHWAY_DEFAULTS } from '../game/constants';
import type { StartupProgress } from '../ui/loading';

const SPAN = 300;
const wrap = (z: number) => (((z + SPAN/2) % SPAN + SPAN) % SPAN) - SPAN/2;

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

export function createScene(startup?: StartupProgress,mobile=false) {
  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.id="game-canvas";document.body.appendChild(renderer.domElement);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  const scene = new THREE.Scene();
  const sky = createSky(scene, renderer,startup,mobile);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.1, mobile?310:500);
  let viewport=gameViewport();
  const resize = () => {
    viewport=gameViewport();
    const {width,height}=viewport;
    document.documentElement.style.setProperty('--game-w',width+'px');
    document.documentElement.style.setProperty('--game-h',height+'px');
    if(mobile)renderer.setPixelRatio(mobilePixelRatio(width,height,devicePixelRatio));
    renderer.setSize(width,height,false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  watchViewport(resize);
  resize();

  const desert = createDesert(startup,mobile);
  scene.add(desert.group, desert.distant);
  const asphalt = surface('asphalt_02', [(ROAD_HALF*2+1.6)/3, 200], Math.min(mobile?2:8, renderer.capabilities.getMaxAnisotropy()),startup,mobile);
  const updateRoad = createRoadNetwork(scene,asphalt.material,mobile);
  const steel=pbr(0x8b939b,.46,.82);
  const scroll: {o:THREE.Object3D;z:number;blocked?:'uturn'|'service'}[]=[];
  const move=(o:THREE.Object3D,z:number,blocked?:'uturn'|'service')=>{scene.add(o);scroll.push({o,z,blocked});return o;};
  const lightMap=canvasTexture(128,128,g=>{
    const grad=g.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'rgba(255,214,153,.46)');grad.addColorStop(.35,'rgba(255,214,153,.24)');grad.addColorStop(1,'rgba(255,214,153,0)');
    g.fillStyle=grad;g.fillRect(0,0,128,128);
  });
  const poolMaterial=new THREE.MeshBasicMaterial({map:lightMap,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const poolGeometry=new THREE.PlaneGeometry(10,17).rotateX(-Math.PI/2);
  const lightFixtures: {pool: THREE.Mesh; bulb: THREE.MeshStandardMaterial}[]=[];
  const mobileLights=mobile?createMobileLights(scene,()=>sky.night):null;
  if(!mobile)for (let i = 0; i < 10; i++) {
    for (const [center,half,side,blocked] of [[0,ROAD_HALF,-1,'service'],[0,ROAD_HALF,1,'uturn'],[ROADS.return.center,ROAD_HALF,1,undefined],[ROADS.service.center,ROADS.service.half,-1,undefined]] as const) {
      const lamp = new THREE.Group();
      const x = center + side * (half + 1.4);
      box(lamp, 0.15, 7, 0.15, steel, x, 3.5);
      box(lamp, 1.6, 0.1, 0.15, steel, x - side * 0.8, 7);
      const bulb = new THREE.MeshStandardMaterial({color:0x9a9a96, emissive:0xffe2ad, emissiveIntensity:0});
      box(lamp,.5,.14,.3,bulb,x-side*1.5,6.9);
      const pool=new THREE.Mesh(poolGeometry,poolMaterial);
      pool.position.set(x-side*4,.018,0); pool.visible=false;lamp.add(pool);
      lightFixtures.push({pool,bulb});
      if(!mobile)box(lamp, 0.12, 0.9, 0.12, steel, center + side * (half + 0.9), 0.45);
      move(lamp, i * 30,blocked);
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
    move(board, 90 + i * 150,i?'uturn':'service');
  });

  const world = createWorld(scene, asphalt.material,mobile);

  const player = makeCar(0xf2b705);
  const customization=createCustomization(player.car);
  scene.add(player.car);
  const draw = createEffects(renderer, scene, camera, ROAD_HALF * 2,mobile);
  const colors = [0xd64545, 0x3f7fd6, 0xe9e9ee, 0x2f9e75, 0x8b919c];
  const traffic: { rig: ReturnType<typeof makeCar>; lamps: ReturnType<typeof createLamps>; spec: string; motion: ReturnType<typeof createMotion>; special?:ReturnType<typeof createSpecialTraffic> }[] = [];
  const playerMotion = createMotion();
  const mobileTraffic=createMobileTraffic(scene);
  const mobileSpecials=new Map<string,ReturnType<typeof createSpecialTraffic>>();
  const driftFx = createDriftFx(scene);
  const cockpit = createCockpit();
  const cabinDisplays=createCabinDisplays(renderer,scene);
  let last = performance.now(), view = 0, garageAngle:number|null=null, shakeScale=1;
  addEventListener('keydown', e => { if (e.code === 'KeyV' && !e.repeat && garageAngle===null) view = (view + 1) % 4; });
  const playerLamps = createLamps(scene);
  const headlights = [-1,1].map(side => {
    const light = new THREE.SpotLight(0xfff0d0,0,75,Math.PI/7,.65,1.7);
    player.car.add(light, light.target);
    return {side, light};
  });

  let camX = 0;
  let qualityMode:'low'|'auto'|'high'='auto';
  let frameMean=16.7,lastStats=0, autoFrames=0, mobileLevel=1;
  let selected:{url:string;length:number;width:number}|null=null;
  const level=()=>!mobile?0:qualityMode==='low'?2:qualityMode==='high'?0:mobileLevel;
  const setCar = (url:string,length:number,width:number) => {
    selected={url,length,width};return useModel(player,url,[[level(),0]],length,width,mobile);
  };
  const updateQuality=(q:'auto'|'high'|'low')=>{
    const from=level();qualityMode=q;mobileLevel=1;autoFrames=0;draw.setQuality(q);cabinDisplays.setQuality(mobile?'low':q);
    if(mobile&&selected&&from!==level())void useModel(player,selected.url,[[level(),0]],selected.length,selected.width,true);
  };

  function render(sim: Simulation, alpha: number, input: { brake: number; steer: number; signal: number; hazard: boolean; flash: boolean; rearLook?: boolean }, drive?:DrivetrainFrame) {
    if(mobile){const current=gameViewport();if(current.width!==viewport.width||current.height!==viewport.height)resize();}
    const a = sim.previous, b = sim.player;
    const lerp = (p: number, q: number) => p + (q - p) * alpha;
    const lerpAngle = (p: number, q: number) => p + Math.atan2(Math.sin(q - p), Math.cos(q - p)) * alpha;
    const z = lerp(a.z, b.z), x = lerp(a.x, b.x);
    player.car.position.set(x, 0, 0);
    player.car.rotation.y = lerpAngle(a.yaw, b.yaw)+tangent(z);
    // ميلان الجسم في اللفة وأنوار الفرامل (شكل فقط)
    const roll = b.angularVel * Math.min(1, b.speedKmh / 100) * 0.06;
    player.body.rotation.z += (roll - player.body.rotation.z) * 0.15;
    player.tail.emissiveIntensity = b.speedKmh < a.speedKmh - 0.4 ? 2.5 : 0.8;


    const now = performance.now(), rawFrame=now-last, dt = Math.min(rawFrame / 1000, 0.05);
    frameMean=frameMean*.92+Math.min(rawFrame,200)*.08;
    if(mobile&&qualityMode==='auto'&&mobileLevel===1&&selected){
      autoFrames=rawFrame>70?autoFrames+1:Math.max(0,autoFrames-1);
      if(autoFrames>=8&&frameMean>65){
        mobileLevel=2;
        void useModel(player,selected.url,[[2,0]],selected.length,selected.width,true);
      }
    }
    const lightweight=mobile||qualityMode==='low'||qualityMode==='auto'&&frameMean>48;
    last = now;
    mobileTraffic(mobile?sim.traffic:lightweight?sim.traffic.filter(c=>!SPECIAL_SPECS.some(s=>s.id===c.spec.id)&&Math.hypot(c.x-x,c.z-z)>35):[],x,z,alpha);
    if(mobile){
      const seen=new Set<string>();
      for(const c of sim.traffic){
        if(!SPECIAL_SPECS.some(s=>s.id===c.spec.id)||Math.hypot(c.x-x,c.z-z)>65)continue;
        seen.add(c.id);let special=mobileSpecials.get(c.id);
        if(!special){special=createSpecialTraffic(c.spec.id);mobileSpecials.set(c.id,special);scene.add(special.root);}
        const sz=lerp(c.pz,c.z);special.root.position.set(projectX(lerp(c.px,c.x),sz,z),0,sz-z);special.root.rotation.y=lerpAngle(c.pyaw,c.yaw)+tangent(sz);special.update(c);
      }
      for(const [id,special] of mobileSpecials)if(!seen.has(id)){scene.remove(special.root);special.dispose();mobileSpecials.delete(id);}
    }
    else sim.traffic.forEach((c, i) => {
      if (!traffic[i]) {
        const rig = makeCar(colors[i % colors.length],mobile);
        scene.add(rig.car);
        traffic[i] = { rig, lamps: createLamps(scene), spec: '', motion: createMotion() };
      }
      const t = traffic[i], rig = t.rig;
      const dist=Math.hypot(c.x-x,c.z-z);
      const visible=dist<(mobile?155:lightweight?150:260);rig.car.visible=visible;if(!visible)return;
      const special=SPECIAL_SPECS.some(s=>s.id===c.spec.id);
      const proxy=!special&&lightweight&&dist>35;
      if(proxy){rig.car.visible=false;return;}
      const visualKey=c.spec.id+(proxy?':proxy':'');
      if (t.spec !== visualKey) {
        t.spec = visualKey;
        if(t.special){rig.car.remove(t.special.root);t.special.dispose();t.special=undefined;}
        if (rig.car.userData.model) rig.car.remove(rig.car.userData.model);
        rig.car.userData.model = null;
        rig.car.userData.wanted = '';
        rig.body.visible = true;
        rig.wheels.length = 4;
        for (const w of rig.wheels) w.visible = true;
        rig.car.scale.set(c.spec.wid / 1.86, mobile?Math.min(2.05,Math.max(1,c.spec.len/4.8)):1, c.spec.len / 4.4);
        if(special){
          rig.car.scale.setScalar(1);rig.body.visible=false;for(const w of rig.wheels)w.visible=false;
          t.special=createSpecialTraffic(c.spec.id);rig.car.add(t.special.root);
        }else if(!proxy){const model=CARS.find(m=>m.id===c.spec.id)??CARS[i%CARS.length];if(model)void useModel(rig,model.url,[[1,0],[2,40]],c.spec.len,c.spec.wid);}
      }
      // interpolation بين خطوتين: ده اللي بيمنع التقطيع في حركة المرور
      const absZ=lerp(c.pz,c.z),cx=projectX(lerp(c.px,c.x),absZ,z),cz=absZ-z,cyaw=lerpAngle(c.pyaw,c.yaw)+tangent(absZ);
      rig.car.position.set(cx, 0, cz);
      rig.car.rotation.y = cyaw;
      t.special?.update(c);
      rig.tail.emissiveIntensity=c.braking?2.5:.8;
      t.motion(rig, c.travelled, Math.abs(c.speed), Math.atan2(Math.sin(c.yaw - c.pyaw), Math.cos(c.yaw - c.pyaw)) * 60, dt);
      t.lamps(c.spec, cx, cz, cyaw, { signal: c.signal, hazard: c.crashed || ['broken','wrong','parked','accident','stop'].includes(c.event??''), braking: c.braking, reverse: false, flash: false }, rig.car);
    });
    if(!mobile)driftFx(sim.drifting || sim.shoulder, sim.spec, x, z, lerpAngle(a.yaw,b.yaw), dt);
    playerMotion(player, lerp(a.travelled, b.travelled), b.speedKmh / 3.6, b.angularVel, dt, lerp(a.wheelAngle, b.wheelAngle));
    customization(sim.tuning,sim.spec,b.speedKmh,sim.drifting,now/1000);
    playerLamps(sim.spec, x, 0, player.car.rotation.y, {
      signal: input.signal, hazard: input.hazard, flash: input.flash,
      braking: b.brakePedal > .05, reverse: b.reverseEngaged,
    }, player.car);
    for (const {side,light} of headlights) {
      light.position.set(side*sim.spec.wid*.34,.68,sim.spec.len*.5);
      light.target.position.set(side*sim.spec.wid*.65,.1,sim.spec.len*.5+30);
      light.intensity = input.flash ? 220 : sky.night ? 95 : 0;
    }
    asphalt.update(z, 3, false);
    sky.update(x);mobileLights?.(z);
    for (const f of lightFixtures) { f.pool.visible = sky.night; f.bulb.emissiveIntensity = sky.night ? 4 : 0; }
    updateRoad(z);
    for (const s of scroll) {const rel=wrap(s.z-z);s.o.position.set(projectX(0,z+rel,z),0,rel);s.o.rotation.y=tangent(z+rel);s.o.visible=(!mobile||Math.abs(rel)<145)&&(!s.blocked||junctionAt(z+rel)!==s.blocked);}

    // كاميرا سينمائية: V بيبدل بين المطاردة، والواطية، والجانبية
    const [cx, cy, cz, lz, base] = [[0, 2.7, -8.2, 9, 50], [1.3, 1.1, -6.2, 12, 55], [6.5, 1.8, -5, 3, 44], [0, 0, 0, 0, 66]][view];
    const rearLook=Boolean(input.rearLook)&&garageAngle===null;
    const portrait=viewport.height>viewport.width&&(mobile||document.body.classList.contains('touch-mode'));
    const fov = base+(portrait&&view!==3?18:0) + Math.min(1, b.speedKmh / 240) * 14;
    camera.fov += ((garageAngle!==null?50:fov) - camera.fov) * Math.min(1, 3 * dt);
    camera.filmOffset=garageAngle!==null&&viewport.width>720?9:0;
    camera.updateProjectionMatrix();
    camX = x;
    const shake = (sim.impact * 0.3 + Math.max(0, b.speedKmh - 120) * 0.00012)*shakeScale;
    const extra = Math.max(0, sim.spec.len - 4.6); // العربية الطويلة محتاجة كاميرا أبعد وأعلى
    // Fast highway steering should move across the screen, not turn the entire view immediately.
    // During low-speed turns, reverse and large heading changes the camera follows the actual car.
    const heading=Math.cos(b.yaw)>=0?0:Math.PI;
    const relative= Math.atan2(Math.sin(b.yaw-heading),Math.cos(b.yaw-heading));
    const blend=view===0&&!rearLook&&garageAngle===null
      ? THREE.MathUtils.smoothstep(b.speedKmh,35,65)*(1-THREE.MathUtils.smoothstep(Math.abs(relative),.25,.65))*.62:0;
    const track=player.car.rotation.y-relative*blend;
    const yaw=track;
    const reversing=b.reverseEngaged&&view!==3&&!rearLook&&garageAngle===null;
    const sin=Math.sin(yaw),cos=Math.cos(yaw),back=cz-extra*.9-(portrait&&view!==3?1.1:0)-(reversing?2.6:0);
    camera.position.set(camX+cx*cos+back*sin+(Math.random()-.5)*shake,cy+extra*.4+(reversing?2.1:0)+(portrait&&view!==3?1.0:0)+(Math.random()-.5)*shake,-cx*sin+back*cos);
    camera.lookAt(camX+sin*(reversing?-2:lz),1,cos*(reversing?-2:lz));
    const inside = view === 3 && garageAngle===null;
    const cabin = cockpit(inside, sim.spec, player.car, lerp(a.wheelAngle, b.wheelAngle));
    const near = inside ? 0.03 : 0.1;
    if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
    if (cabin) {
      const j = () => (Math.random() - 0.5) * (b.speedKmh * 0.00002 + (sim.drifting ? 0.006 : 0) + sim.impact * 0.05)*shakeScale;
      camera.position.set(cabin.eye.x + j(), cabin.eye.y + j(), cabin.eye.z);
      camera.lookAt(cabin.look);
    }
    if(rearLook&&garageAngle===null){camera.position.set(x+sin*(sim.spec.len*.6),Math.max(2, camera.position.y),cos*(sim.spec.len*.6));camera.lookAt(x-sin*25,1,-cos*25);}
    if(garageAngle!==null){
      const radius=Math.max(5,sim.spec.len*1.35),g=garageAngle+player.car.rotation.y;
      camera.position.set(x+Math.sin(g)*radius,Math.max(2,sim.spec.len*.42),Math.cos(g)*radius);
      camera.lookAt(x,viewport.width<=600?-.7:Math.max(.7,sim.spec.len*.15),0);
    }
    document.body.classList.toggle('cockpit',inside);
    document.body.classList.toggle('cabin-instruments',Boolean(inside&&cabin&&drive&&!rearLook));
    world(z, dt);
    desert.update(z);
    cabinDisplays.update(Boolean(inside&&cabin&&drive&&!rearLook),player.car,sim.spec,camera,{speed:b.speedKmh,drive:drive??{gear:1,rpm:850,load:0,boost:0,shifted:false,lifted:false},signal:input.signal,hazard:input.hazard,brake:b.brakePedal>.05,drifting:sim.drifting,night:sky.night,limit:sim.physics.maxSpeedKmh},now);
    draw(z, inside ? 0 : b.speedKmh);
    if(now-lastStats>1000){lastStats=now;renderer.domElement.dataset.profile=mobile?'mobile':'desktop';
      renderer.domElement.dataset.drawCalls=String(renderer.info.render.calls);renderer.domElement.dataset.triangles=String(renderer.info.render.triangles);
      renderer.domElement.dataset.renderRatio=renderer.getPixelRatio().toFixed(2);
    }
  }

  return Object.assign(render, { setCar, setGarageAngle:(v:number|null)=>{garageAngle=v;},setShake:(q:'normal'|'reduced'|'off')=>{shakeScale=q==='off'?0:q==='reduced'?.35:1;},cycleView:()=>{view=(view+1)%4;},cycleTime:sky.cycle, isInside:()=>view===3&&garageAngle===null, setQuality:updateQuality, ready: Promise.all([sky.ready, desert.ready, asphalt.ready]) });
}
