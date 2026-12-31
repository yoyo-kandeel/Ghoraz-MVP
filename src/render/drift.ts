import * as THREE from 'three';
import type { CarSpec } from '../game/specs';
import { projectX, tangent } from '../game/roadNetwork';

/** دخان وآثار كاوتش من مجموعة ثابتة بتتعاد (من غير تسريب ذاكرة) */
export function createDriftFx(scene: THREE.Scene) {
  const markGeo = new THREE.PlaneGeometry(0.3, 1.3).rotateX(-Math.PI / 2);
  const markMat = new THREE.MeshBasicMaterial({ color: 0x050506, transparent: true, opacity: 0.55, depthWrite: false });
  const marks = Array.from({ length: 240 }, () => {
    const m = new THREE.Mesh(markGeo, markMat.clone());
    m.visible = false;
    scene.add(m);
    return { m, x:0,z: 0,life:0,yaw:0 };
  });
  const smoke = Array.from({ length: 50 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xbfc3cc, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(s);
    return { s,x:0,z: 0, life: 0 };
  });
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c);
  for (const p of smoke) p.s.material.map = map;

  let nextMark = 0, nextSmoke = 0, lastZ = 0;
  return (on: boolean, spec: CarSpec, x: number, z: number, yaw: number, dt: number) => {
    if (on && Math.abs(z - lastZ) > 0.9) {
      lastZ = z;
      for (const side of [-1, 1]) {
        const lx = side * (spec.wid / 2 - 0.2), lz = -spec.len * 0.33;
        const wx = x + lx * Math.cos(yaw) + lz * Math.sin(yaw);
        const wz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
        const mark = marks[nextMark++ % marks.length];
        mark.z = wz;mark.x=wx;mark.life=12;mark.yaw=yaw;
        mark.m.visible = true;
        mark.m.position.set(wx, 0.028, 0);
        mark.m.rotation.y = yaw;
        const puff = smoke[nextSmoke++ % smoke.length];
        puff.z = wz;puff.x=wx;
        puff.life = 1;
        puff.s.position.set(wx, 0.35, 0);
      }
    }
    for (const mark of marks){mark.life=Math.max(0,mark.life-dt);mark.m.visible=mark.life>0;mark.m.material.opacity=.55*Math.min(1,mark.life/3);mark.m.position.set(projectX(mark.x,mark.z,z),.028,mark.z-z);mark.m.rotation.y=mark.yaw+tangent(mark.z);}
    for (const p of smoke) {
      p.life = Math.max(0, p.life - dt * 1.3);
      p.s.position.z = p.z - z;p.s.position.x=projectX(p.x,p.z,z);
      p.s.position.y += dt * 0.8;
      p.s.scale.setScalar(0.6 + (1 - p.life) * 2.2);
      p.s.material.opacity = p.life * 0.4;
      p.s.visible = p.life > 0;
    }
  };
}
