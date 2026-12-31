import { MVP_CAR_PHYSICS, type ArcadeCarPhysicsConstants } from './constants';

export interface CarInputState {
  readonly throttle: number;
  readonly brake: number;
  readonly steer: number;
  readonly handbrake: boolean;
}
export interface ArcadeCarState {
  x: number; z: number; vx: number; vz: number;
  yaw: number; angularVel: number; speedKmh: number;
  isDrifting: boolean; isReversing: boolean;
  wheelAngle: number; throttlePedal: number; brakePedal: number;
  reverseHold: number; travelled: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const approach = (v: number, target: number, change: number) => v + clamp(target - v, -change, change);
const angle = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));

export function createInitialCarState(x = 0, z = 0, yaw = 0): ArcadeCarState {
  return { x, z, vx: 0, vz: 0, yaw, angularVel: 0, speedKmh: 0, isDrifting: false, isReversing: false,
    wheelAngle: 0, throttlePedal: 0, brakePedal: 0, reverseHold: 0, travelled: 0 };
}

/** SI units; power-limited acceleration, progressive pedals and speed-dependent bicycle steering. */
export function stepArcadeCarPhysics(state: ArcadeCarState, input: CarInputState, dt: number,
  physics: ArcadeCarPhysicsConstants = MVP_CAR_PHYSICS, highwayHeading: number | null = 0): ArcadeCarState {
  const h = clamp(dt, 0, .05);
  if (!h) return state;
  const steer = clamp(input.steer, -1, 1);
  const braking = input.brake > 0;
  const throttle = approach(state.throttlePedal, braking ? 0 : clamp(input.throttle, 0, 1), h / .28);
  const brake = approach(state.brakePedal, clamp(input.brake, 0, 1), h / .16);
  const fX = Math.sin(state.yaw), fZ = Math.cos(state.yaw);
  let v = state.vx * fX + state.vz * fZ;
  let lateral = state.vx * fZ - state.vz * fX;
  const oldV = v;
  const speed = Math.abs(v), top = physics.maxSpeedKmh / 3.6;
  const drag = .12 + physics.aeroDrag * speed * speed;
  const drive = Math.min(physics.tractionAccel, physics.wheelPowerKw * 1000 / (physics.massKg * Math.max(speed, 2)));
  const governor = clamp((top - speed) / 5, 0, 1);
  let reverseHold = braking && v <= 0 ? state.reverseHold + h : 0;

  // Braking is not an instant gear change; hold at rest before engaging R.
  let longitudinal = 0;
  if (brake > .01 && v > 0) longitudinal = -brake * physics.brakeForce;
  else if (throttle > .01 && v < 0) longitudinal = throttle * physics.brakeForce * .65;
  else if (braking && reverseHold >= .45) longitudinal = -brake * Math.min(2.2, physics.tractionAccel) * clamp((physics.reverseMaxSpeedKmh / 3.6 - speed) / 2, 0, 1);
  else if (!braking && throttle > .01) longitudinal = throttle * drive * governor;

  const drift = input.handbrake && speed > 8;
  if (input.handbrake) longitudinal -= Math.sign(v) * 3.4;
  // Arcade tyre limits: quicker lateral response but still class-dependent.
  const allowance = physics.lateralAccel * (drift ? 1.10 : 2.65) *
    Math.sqrt(Math.max(.55, 1 - (Math.abs(longitudinal) / (physics.brakeForce + 1.5)) ** 2));
  // Curvature limit prevents abrupt lateral movement at highway speed.
  const maxAngle = Math.min(.90, Math.atan(physics.wheelbase * allowance / Math.max(5, speed * speed)));
  // Only the straight-highway heading assist acts on release, never against active input.
  const correction = Math.abs(steer) < .01 && !drift && highwayHeading !== null
    ? (speed > .5 ? clamp(-angle(state.yaw - highwayHeading!) * 4.5, -1, 1) * (v < 0 ? -1 : 1) : 0)
    : steer;
  const target = correction * maxAngle;
  // Fast, frame-rate-independent steering. Rate scales with the permitted angle,
  // so a small high-speed steering range is not subjected to unnecessary lag.
  const previousAngle = clamp(state.wheelAngle, -maxAngle, maxAngle);
  const response = Math.abs(steer) < .01 ? 70 : 68;
  const actualAngle = previousAngle + (target - previousAngle) * (1 - Math.exp(-h * response));
  // At full lock from low speed, avoid accelerating out of the tight-turn regime.
  // The limiter does not brake or limit a fast lane change.
  if(Math.abs(steer)>.85 && speed<5.5 && longitudinal>0){
    const turnSpeed=5.1;
    longitudinal=speed>turnSpeed? -Math.min(2.2,(speed-turnSpeed)*1.2)
      : longitudinal*clamp((turnSpeed-speed)/1.1,0,1);
  }
  const net = longitudinal - Math.sign(v) * drag;
  v += net * h;
  if (oldV > 0 && v < 0 || oldV < 0 && v > 0) v = 0;
  if (longitudinal === 0 && Math.abs(v) < .06) v = 0;
  v = clamp(v, -physics.reverseMaxSpeedKmh / 3.6, top);
  // The heading assist only helps on release. No hard yaw clamp: a held steering input can rotate through 360 degrees.
  const targetRate = v / physics.wheelbase * Math.tan(actualAngle);
  const yawRate = state.angularVel + (targetRate - state.angularVel) * (1 - Math.exp(-h * 60));
  const maxRate = allowance / Math.max(2, Math.abs(v));
  const proposed = angle(state.yaw + clamp(yawRate, -maxRate, maxRate) * h);
  const yaw = proposed;
  const delta = angle(yaw - state.yaw);
  const angularVel = delta / h;
  const forward = v * Math.cos(delta) + lateral * Math.sin(delta);
  lateral = (lateral * Math.cos(delta) - v * Math.sin(delta)) * Math.exp(-(drift ? physics.driftLateralGrip : physics.lateralGrip*1.7) * h);
  const vx = Math.sin(yaw) * forward + Math.cos(yaw) * lateral;
  const vz = Math.cos(yaw) * forward - Math.sin(yaw) * lateral;
  return { x: state.x + vx * h, z: state.z + vz * h, vx, vz, yaw, angularVel,
    speedKmh: Math.hypot(vx, vz) * 3.6, isDrifting: drift, isReversing: forward < -.15,
    wheelAngle: actualAngle, throttlePedal: throttle, brakePedal: brake, reverseHold,
    travelled: state.travelled + forward * h };
}

export function applyCollisionImpact(state: ArcadeCarState, physics: ArcadeCarPhysicsConstants = MVP_CAR_PHYSICS): ArcadeCarState {
  const retention = clamp(1 - physics.collisionSpeedPenalty, .1, 1);
  const vx = state.vx * retention, vz = state.vz * retention;
  return { ...state, vx, vz, angularVel: state.angularVel * .4, speedKmh: Math.hypot(vx, vz) * 3.6, isDrifting: false };
}
