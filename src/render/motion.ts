import type { makeCar } from './carModel';
import type { WheelRig } from './wheels';

type Rig = ReturnType<typeof makeCar>;
function spring(s: { v: number; d: number }, target: number, dt: number) {
  s.d += ((target - s.v) * 70 - s.d * 13) * dt;
  s.v += s.d * dt;
  return s.v;
}
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));

export function createMotion() {
  const roll = { v: 0, d: 0 }, pitch = { v: 0, d: 0 };
  let speed = 0, accel = 0, steer = 0;
  // travelled: المسافة بالإشارة، فالعجل بيلف لورا وقت الرجوع
  return (rig: Rig, travelled: number, mps: number, yawRate: number, dt: number, input?: number) => {
    accel += (clamp((mps - speed) / Math.max(dt, 0.001), 15) - accel) * Math.min(1, 8 * dt);
    speed = mps;
    const target = input === undefined
      ? clamp(Math.atan((2.8 * yawRate) / Math.max(mps, 4)) , 0.5)
      : input;
    // Player input is already smoothed and limited by physics; NPCs retain visual damping.
    steer = input === undefined ? steer + (target - steer) * (1 - Math.exp(-10 * dt)) : target;
    const r = spring(roll, clamp(yawRate * mps * 0.004, 0.06), dt);
    const p = spring(pitch, clamp(-accel * 0.0028, 0.035), dt);
    for (const part of [rig.body, rig.car.userData.model]) if (part) { part.rotation.z = r; part.rotation.x = p; }
    const wheels = rig.car.userData.model ? (rig.car.userData.wheels as WheelRig[] | undefined) : undefined;
    for (const w of wheels ?? []) {
      w.spin.rotation.x = travelled / w.radius % (Math.PI*2);
      w.steer.rotation.y = w.front ? clamp(Math.atan2(Math.tan(steer),Math.max(.30,1-w.steer.position.x/(w.wheelbase??2.8)*Math.tan(steer))),.95) : 0;
    }
    for (const w of rig.wheels) {
      w.rotation.order = 'YXZ';
      w.rotation.x = travelled / 0.38 % (Math.PI*2);
      w.rotation.y = w.position.z > 0 ? steer : 0;
    }
  };
}
