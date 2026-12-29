import type { Body } from './traffic';

// تقاطع مستطيلين مايلين (SAT): أقل اتجاه وعمق للتداخل من b إلى a
export function overlap(a: Body, b: Body) {
  const axes = (o: Body) => [[Math.cos(o.yaw), -Math.sin(o.yaw)], [Math.sin(o.yaw), Math.cos(o.yaw)]];
  const radius = (o: Body, x: number, z: number) => {
    const [r, f] = axes(o);
    return (Math.abs(r[0] * x + r[1] * z) * o.spec.wid + Math.abs(f[0] * x + f[1] * z) * o.spec.len) / 2;
  };
  let best: { nx: number; nz: number; depth: number } | null = null;
  for (const [x, z] of [...axes(a), ...axes(b)]) {
    const d = (a.x - b.x) * x + (a.z - b.z) * z;
    const depth = radius(a, x, z) + radius(b, x, z) - Math.abs(d);
    if (depth <= 0) return null;
    const sign = d < 0 ? -1 : 1;
    if (!best || depth < best.depth) best = { nx: x * sign, nz: z * sign, depth };
  }
  return best;
}
export const halfExtents = (o: Body) => {
  const c = Math.abs(Math.cos(o.yaw)), s = Math.abs(Math.sin(o.yaw));
  return { x: (c * o.spec.wid + s * o.spec.len) / 2, z: (c * o.spec.len + s * o.spec.wid) / 2 };
};
