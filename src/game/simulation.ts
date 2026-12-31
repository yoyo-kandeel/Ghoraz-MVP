import { createInitialCarState, stepArcadeCarPhysics, type ArcadeCarState, type CarInputState } from './arcadeCarController';
import { physicsFor } from './vehicleProfiles';
import { NearMissTracker, type TrafficVehicleSample } from './nearMissTracker';
import { halfExtents, overlap } from './collision';
import { createEvents, type ChaosLevel } from './events';
import { specOf } from './specs';
import { createTraffic, stepTraffic } from './traffic';
import { constrainRoad, driveBands, junctionAt, routeAt, ROADS } from './roadNetwork';
import { DEFAULT_CAR_TUNING, tunedPhysics, type CarTuningConfig } from './config/garageTuningSpec';

export type DriveInput = CarInputState & { readonly flash?: boolean; readonly horn?: boolean };
export class Simulation {
  player: ArcadeCarState = createInitialCarState(1.8, 0, 0);
  previous = this.player;
  spec = specOf('flagship-luxury-saloon');
  traffic = createTraffic();
  impact = 0;
  drifting = false;
  steeringScale=1;
  warning = '';
  chaos: ChaosLevel = 'normal';
  tuning: CarTuningConfig = {...DEFAULT_CAR_TUNING};
  private passDirection = 1;
  get road() { return routeAt(this.player.x); }
  get junction() { return junctionAt(this.player.z); }
  get shoulder() { return !this.junction && Math.abs(this.player.x-ROADS[this.road].center)+this.spec.wid/2>ROADS[this.road].half; }
  get physics() { return tunedPhysics(physicsFor(this.spec.id),this.tuning); }
  private events = createEvents();
  readonly tracker = new NearMissTracker();

  setPlayerSpec(id: string): void { this.spec = specOf(id); }

  step(input: DriveInput, dt: number): void {
    this.previous = this.player;
    const previous = this.player;
    const base = Math.cos(previous.yaw)>=0?0:Math.PI;
    // At manoeuvring speeds or substantial steering angles the player drives freely.
    // Reintroduce the gentle straightening aid only when already near a highway heading.
    const free = previous.speedKmh<35 || junctionAt(previous.z)!==null || Math.abs(Math.sin(previous.yaw))>.48 || Math.abs(input.steer)>.01;
    const p = this.physics;
    const limit = this.junction ? p.maxSpeedKmh : this.road==='service'?Math.min(p.maxSpeedKmh,65):p.maxSpeedKmh;
    let next = stepArcadeCarPhysics(previous, input, dt, {...p,maxSpeedKmh:limit,lateralAccel:p.lateralAccel*this.steeringScale}, free?null:base);
    const dir = Math.abs(next.vz)>1?Math.sign(next.vz):this.passDirection;
    if(dir!==this.passDirection){for(const c of this.traffic){c.armed=false;c.minGap=Infinity;}this.passDirection=dir;}
    const yaw = next.yaw;

    this.impact *= Math.exp(-5 * dt);
    this.tracker.update(dt, next.speedKmh);
    stepTraffic(this.traffic, { x: next.x, z: next.z, yaw, spec: this.spec, speed: next.vz }, Boolean(input.flash || input.horn), dt);

    this.warning = this.events(this.traffic, next.z, dt,next.x,dir,this.chaos);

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
          const sign=car.event==='wrong'?-1:ROADS[car.route].direction;
          car.speed=sign*Math.max(0,sign*(car.speed-(j*hit.nz)/m2));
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
      const dz = (car.z - next.z)*dir, reach = a.z + b.z;
      if (dz > reach) { car.armed = !car.crashed && Math.abs(car.x-next.x)<8; car.minGap = Infinity; }
      else if (dz >= -reach) car.minGap = Math.min(car.minGap, Math.max(0, Math.abs(car.x - next.x) - a.x - b.x));
      else if (car.armed) {
        car.armed = false;
        samples.push({ id: car.id, lateralGapMeters: car.minGap, isPassComplete: true, collided: false });
      }
    }
    const half=halfExtents({x:next.x,z:next.z,yaw:next.yaw,spec:this.spec}).x;
    if(junctionAt(previous.z)&&!junctionAt(next.z)&&!driveBands(next.z).some(b=>next.x>=b.min+half&&next.x<=b.max-half)){next={...next,z:previous.z,vz:0,speedKmh:Math.abs(next.vx)*3.6};}
    const bound=constrainRoad(next.x,previous.x,next.z,half,previous.z);
    if(bound!==next.x)next={...next,x:bound,vx:0,speedKmh:Math.abs(next.vz)*3.6};
    this.tracker.evaluateTrafficSamples(samples, next.speedKmh);
    // دريفت حقيقي: هاندبريك على سرعة، أو زاوية انزلاق واضحة (اللف العادي مش دريفت)
    const slip = Math.abs(Math.atan2(Math.sin(Math.atan2(next.vx,next.vz)-next.yaw),Math.cos(Math.atan2(next.vx,next.vz)-next.yaw)));
    this.drifting = !next.isReversing && next.speedKmh > 30 && (input.handbrake || (next.speedKmh > 45 && slip > 0.2));
    this.tracker.updateDrift(dt,next.isReversing?0:next.speedKmh,slip,samples.some(s=>s.collided));
    this.player = next;
  }
}
