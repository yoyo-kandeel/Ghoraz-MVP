import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { StartupProgress } from '../ui/loading';

const TIMES = [
  { hdr: 'qwantani_sunset_puresky', top: '#536e9c', horizon: '#e9b18b', fog: 0xd8aa8e, hemi: 0.85, sun: 2.0, sunColor: 0xffc28f, env: 0.85, bg: 0.75, dir: [-0.8, 0.24, -0.6] },
  { hdr: 'moonless_golf', top: '#080e22', horizon: '#303d59', fog: 0x28334b, hemi: 0.78, sun: 0.45, sunColor: 0xb4caff, env: 0.55, bg: 0.38, dir: [-0.3, 0.5, -0.7] },
  { hdr: 'kloppenheim_06_puresky', top: '#4885bc', horizon: '#d8d4c3', fog: 0xc9c9be, hemi: 1.15, sun: 2.8, sunColor: 0xfff4dc, env: 0.85, bg: 0.75, dir: [-0.7, 0.65, 0.6] },
];

type Time = typeof TIMES[number];

// A complete local fallback; the actual equirectangular HDR replaces it after loading.
function fallback(t: Time, index: number) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d')!;
  const gradient = g.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, t.top); gradient.addColorStop(0.5, t.horizon);
  gradient.addColorStop(0.8, t.horizon); gradient.addColorStop(1, '#5c5145');
  g.fillStyle = gradient; g.fillRect(0, 0, 1024, 512);
  let seed = 43;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
  for (let i = 0; i < 100; i++) {
    const x = rand()*1024, y = 85+rand()*155, r = 10+rand()*72;
    const cloud = g.createRadialGradient(x,y,0,x,y,r);
    cloud.addColorStop(0, index === 1 ? 'rgba(150,170,206,.06)' : 'rgba(255,239,219,.23)');
    cloud.addColorStop(1, 'rgba(255,255,255,0)');
    g.save(); g.translate(x,y); g.scale(1,.24); g.translate(-x,-y);
    g.fillStyle=cloud; g.fillRect(x-r,y-r,r*2,r*2); g.restore();
  }
  if (index === 1) for (let i=0; i<170; i++) {
    g.fillStyle = 'rgba(230,240,255,'+(0.15+rand()*.55)+')';
    g.fillRect(rand()*1024, rand()*210, 1, 1);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.mapping = THREE.EquirectangularReflectionMapping;
  return map;
}

function sunDirection(texture: THREE.DataTexture, fallbackDir: number[]) {
  const { data, width, height } = texture.image;
  let best = -1, bx = 0, by = 0;
  // Ignore the ground and horizon; find the brightest sky texel in linear HDR data.
  for (let y = 0; y < height * .49; y++) for (let x = 0; x < width; x++) {
    const i = (y*width+x)*4;
    const l = data[i]*.2126 + data[i+1]*.7152 + data[i+2]*.0722;
    if (l > best) { best=l; bx=x; by=y; }
  }
  if (best <= 0) return new THREE.Vector3(...fallbackDir).normalize();
  const az = ((bx+.5)/width-.5)*Math.PI*2, el = (.5-(by+.5)/height)*Math.PI;
  return new THREE.Vector3(Math.cos(az)*Math.cos(el), Math.sin(el), Math.sin(az)*Math.cos(el)).normalize();
}

export function createSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer, startup?: StartupProgress, mobile=false) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const initial = mobile ? (()=>{const tex=fallback(TIMES[0],0);const env=pmrem.fromEquirectangular(tex);tex.dispose();return env;})() : (()=>{const room=new RoomEnvironment();const env=pmrem.fromScene(room,.04);room.dispose();return env;})();
  scene.environment = initial.texture;
  const fog = new THREE.FogExp2(0, .007);
  const hemi = new THREE.HemisphereLight(0xc5dbff, 0xb69772, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = !mobile;
  const shadow = sun.shadow;
  shadow.mapSize.set(1024, 1024);
  Object.assign(shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 115 });
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -0.00015; shadow.normalBias = .035; shadow.radius = 3;
  scene.add(hemi, sun, sun.target);
  scene.fog = fog;
  const cached = new Map<number, Promise<{map: THREE.DataTexture; env: THREE.WebGLRenderTarget; dir: THREE.Vector3} | null>>();
  let index = 0, request = 0, backup: THREE.Texture | null = null;
  let direction = new THREE.Vector3();
  const apply = () => {
    const t = TIMES[index], ticket = ++request, slot = index;
    backup?.dispose(); backup = fallback(t, index);
    scene.background = backup; scene.backgroundIntensity = 1;
    scene.environment = initial.texture;
    fog.color.set(t.fog); fog.density = index === 1 ? .009 : .006;
    hemi.intensity = t.hemi; sun.intensity = t.sun; sun.color.set(t.sunColor);
    scene.environmentIntensity = t.env;
    direction = new THREE.Vector3(...t.dir).normalize();
    if(mobile)return Promise.resolve();
    let load = cached.get(slot);
    if (!load) {
      const key = t.hdr + '.hdr';
      const task = (report: (loaded:number,total?:number)=>void) => new RGBELoader().setDataType(THREE.FloatType)
        .loadAsync(import.meta.env.BASE_URL + 'realistic/' + key, e => report(e.loaded,e.total)).then(map => {
          const dir = sunDirection(map, t.dir);
          // Very hot sun pixels exceed half-float render target range after bloom.
          // A bounded HDR range keeps both the PMREM convolution and ACES finite.
          const data=map.image.data;
          for(let i=0;i<data.length;i+=4) for(let c=0;c<3;c++)
            data[i+c]=Math.min(32,Math.max(0,Number.isFinite(data[i+c])?data[i+c]:0));
          map.needsUpdate=true;
          map.mapping = THREE.EquirectangularReflectionMapping;
          // PMREM projects the same panorama into roughness-aware car reflections.
          return { map, env: pmrem.fromEquirectangular(map), dir };
        });
      load = (slot === 0 && startup ? startup.track(key, task) : task(() => {}))
        .catch(() => { console.warn('تعذر تحميل السماء؛ تم استخدام السماء الاحتياطية.'); return null; });
      cached.set(slot, load);
    }
    return load.then(result => {
      if (!result || ticket !== request) return;
      scene.background = result.map; scene.backgroundIntensity = t.bg;
      scene.environment = result.env.texture;
      if (slot !== 1) direction = result.dir;
    });
  };
  const ready = apply();
  const cycle=()=>{index=(index+1)%TIMES.length;void apply();};
  addEventListener('keydown',e=>{if(e.code==='KeyT'&&!e.repeat&&!document.body.classList.contains('garage-open'))cycle();});
  return {
    ready,cycle,
    get night() { return index === 1; },
    update(x: number) {
      // Texel-snapped, small shadow volume follows the car instead of the infinite road.
      const step = 50/1024;
      const center = Math.round(x/step)*step;
      sun.target.position.set(center, 0, 9);
      sun.position.copy(sun.target.position).addScaledVector(direction, 55);
    },
  };
}
