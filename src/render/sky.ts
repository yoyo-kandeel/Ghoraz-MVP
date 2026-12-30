import * as THREE from 'three';

/** ليل / غروب / نهار: سماء وضباب وإضاءة. زر T بيبدل */
const TIMES = [
  { sky: ['#141b3c', '#5a3d6e', '#e8825a'], fog: 0xc4735f, hemi: 0.8, sun: 1.6, sunColor: 0xffb27a, env: 0.25 },
  { sky: ['#02040c', '#0a1024', '#1b2444'], fog: 0x151c36, hemi: 0.45, sun: 0.35, sunColor: 0x9fb4ff, env: 0.16 },
  { sky: ['#3f7fd0', '#8fbdea', '#dfe9f2'], fog: 0xd8d4c8, hemi: 1.3, sun: 2.4, sunColor: 0xfff4e0, env: 0.55 },
];

export function createSky(scene: THREE.Scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const g = canvas.getContext('2d')!, map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const fog = new THREE.Fog(0, 70, 260);
  const hemi = new THREE.HemisphereLight(0xffe3cc, 0x2a2d4a, 1), sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.position.set(-20, 15, 30);
  scene.add(hemi, sun);
  scene.background = map;
  scene.fog = fog;
  let index = 0;
  const apply = () => {
    const t = TIMES[index], grad = g.createLinearGradient(0, 0, 0, 256);
    [0, 0.32, 0.5].forEach((stop, i) => grad.addColorStop(stop, t.sky[i]));
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 256);
    map.needsUpdate = true;
    fog.color.set(t.fog);
    hemi.intensity = t.hemi;
    sun.intensity = t.sun;
    sun.color.set(t.sunColor);
    scene.environmentIntensity = t.env; // لمعان الدهان على قد وقت اليوم
  };
  apply();
  addEventListener('keydown', e => { if (e.code === 'KeyT' && !e.repeat) { index = (index + 1) % TIMES.length; apply(); } });
}
