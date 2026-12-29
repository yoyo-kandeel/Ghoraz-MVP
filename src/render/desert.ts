import * as THREE from 'three';

const TAU = Math.PI * 2;
function tex(draw: (x: number, y: number) => number[], color: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!, img = g.createImageData(512, 512);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) img.data.set([...draw(x / 512, y / 512), 255], (y * 512 + x) * 4);
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(40, 90); // بلاطة 10 متر
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** رملة ناعمة بتموجات ريح وكثبان بعيدة عن الطريق (تتكرر كل 300 متر) */
export function createDesert() {
  const map = tex((u, v) => {
    const n = Math.sin(TAU * (u + 2 * v)) * 5 + Math.sin(TAU * (3 * u - v)) * 4 + (Math.random() - 0.5) * 14;
    return [205 + n, 165 + n, 112 + n];
  }, true);
  const phase = (u: number, v: number) => TAU * (9 * u) + 2.2 * Math.sin(TAU * 2 * v) + Math.sin(TAU * (3 * v + u));
  const normalMap = tex((u, v) => {
    const slope = Math.cos(phase(u, v)) * 0.5;
    const n = new THREE.Vector3(-slope, 0, 1).normalize();
    return [(n.x + 1) * 127.5, 127.5, (n.z + 1) * 127.5];
  }, false);

  const geo = new THREE.PlaneGeometry(400, 900, 160, 300).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const h = 2.4 + 1.7 * Math.sin(x * 0.07 + (TAU * 2 * z) / 300) + 1.2 * Math.sin(x * 0.031 - (TAU * 3 * z) / 300);
    p.setY(i, -0.12 + THREE.MathUtils.smoothstep(Math.abs(x), 30, 70) * Math.max(0, h));
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map, normalMap, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 1,
  }));
}
