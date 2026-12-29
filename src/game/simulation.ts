import { createInitialCarState, stepArcadeCarPhysics, type ArcadeCarState, type CarInputState } from './arcadeCarController';
import { MVP_CAR_PHYSICS } from './constants';
import { NearMissTracker, type TrafficVehicleSample } from './nearMissTracker';
import { halfExtents, overlap } from './collision';
import { createEvents } from './events';
import { specOf } from './specs';
import { ROAD_HALF, createTraffic, stepTraffic } from './traffic';

export type DriveInput = CarInputState & { readonly flash?: boolean; readonly horn?: boolean };
const MAX_YAW = 0.3;
// كاوتش ماسك: من غير عوم، ولفة أهدى
const HEAVY = { ...MVP_CAR_PHYSICS, lateralGrip: 24, steerRateRadPerSec: 1.5, highSpeedSteerFactor: 0.4 };

export class Simulation {
  player: ArcadeCarState = createInitialCarState(1.8, 0, 0);
  previous = this.player;
  spec = specOf('flagship-luxury-saloon');
  traffic = createTraffic();
  impact = 0;
  drifting = false;
  warning = '';
  private events = createEvents();
  private steer = 0;
  readonly tracker = new NearMissTracker();

  setPlayerSpec(id: string): void { this.spec = specOf(id); }

  step(input: DriveInput, dt: number): void {
    this.previous = this.player;
    // الدركسيون بيلف بالتدريج ويرجع أسرع شوية
    const rate = (input.steer === 0 ? 8 : 4) * dt;
    this.steer += Math.max(-rate, Math.min(rate, input.steer - this.steer));
    let next = stepArcadeCarPhysics(this.player, { ...input, steer: this.steer }, dt, HEAVY);
    let yaw = Math.max(-MAX_YAW, Math.min(MAX_YAW, next.yaw));
    if (input.steer === 0 && !input.handbrake) yaw *= Math.exp(-5 * dt);
    next = { ...next, yaw };

    this.impact *= Math.exp(-5 * dt);
    this.tracker.update(dt, next.speedKmh);
    stepTraffic(this.traffic, { x: next.x, z: next.z, yaw, spec: this.spec, speed: next.vz }, Boolean(input.flash || input.horn), dt);

    this.warning = this.events(this.traffic, next.z, dt);

    const samples: TrafficVehicleSample[] = [];
    for (const car of this.traffic) {
      const me = { x: next.x, z: next.z, yaw: next.yaw, spec: this.spec };
      const hit = overlap(me, car);
      if (hit) {
        const m1 = this.spec.mass, m2 = car.spec.mass, share = m2 / (m1 + m2);
        next = { ...next, x: next.x + hit.nx * hit.depth * share, z: next.z + hit.nz * hit.depth * share };
        car.x -= hit.nx * hit.depth * (1 - share);
        car.z -= hit.nz * hit.depth * (1 - share);
        const closing = (next.vx - car.push) * hit.nx + (next.vz - car.speed) * hit.nz;
        if (closing < 0) {
          const j = (-1.25 * closing) / (1 / m1 + 1 / m2);
          const vx = next.vx + (j * hit.nx) / m1, vz = next.vz + (j * hit.nz) / m1;
          car.push -= (j * hit.nx) / m2;
          car.speed = Math.max(0, car.speed - (j * hit.nz) / m2);
          next = { ...next, vx, vz, speedKmh: Math.hypot(vx, vz) * 3.6,
            angularVel: next.angularVel + hit.nx * Math.min(1.5, -closing * 0.12) };
          if (-closing > 2 && !car.crashed) {
            car.crashed = true;
            car.spin = -hit.nx * Math.min(1.2, -closing * 0.08);
            this.impact = Math.min(1, -closing / 20);
            samples.push({ id: car.id, lateralGapMeters: 0, isPassComplete: false, collided: true });
          }
        }
        car.armed = false;
      }
      const a = halfExtents(me), b = halfExtents(car);
      const dz = car.z - next.z, reach = a.z + b.z;
      if (dz > reach) { car.armed = !car.crashed; car.minGap = Infinity; }
      else if (dz >= -reach) car.minGap = Math.min(car.minGap, Math.max(0, Math.abs(car.x - next.x) - a.x - b.x));
      else if (car.armed) {
        car.armed = false;
        samples.push({ id: car.id, lateralGapMeters: car.minGap, isPassComplete: true, collided: false });
      }
    }
    const limit = ROAD_HALF - this.spec.wid / 2;
    if (Math.abs(next.x) > limit) next = { ...next, x: Math.sign(next.x) * limit, vx: 0 };
    this.tracker.evaluateTrafficSamples(samples, next.speedKmh);
    // دريفت حقيقي: هاندبريك على سرعة، أو زاوية انزلاق واضحة (اللف العادي مش دريفت)
    const slip = Math.abs(Math.atan2(next.vx, Math.max(1, Math.abs(next.vz))) - next.yaw);
    this.drifting = next.speedKmh > 30 && (input.handbrake || (next.speedKmh > 45 && slip > 0.2));
    this.player = next;
  }
}
