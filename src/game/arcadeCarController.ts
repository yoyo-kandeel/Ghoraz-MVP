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
}

const MPS_TO_KMH = 3.6;
const KMH_TO_MPS = 1 / 3.6;

export function createInitialCarState(x = 0, z = 0, yaw = 0): ArcadeCarState {
  return { x, z, vx: 0, vz: 0, yaw, angularVel: 0, speedKmh: 0, isDrifting: false, isReversing: false };
}

export function stepArcadeCarPhysics(
  state: ArcadeCarState, input: CarInputState, dt: number,
  physics: ArcadeCarPhysicsConstants = MVP_CAR_PHYSICS
): ArcadeCarState {
  const safeDt = Math.max(0, Math.min(dt, 0.05));
  if (safeDt === 0) return state;
  const throttle = clamp01(input.throttle);
  const brake = clamp01(input.brake);
  const steer = clamp(input.steer, -1, 1);
  const handbrake = Boolean(input.handbrake);

  const forwardX = Math.sin(state.yaw), forwardZ = Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw), rightZ = -Math.sin(state.yaw);
  let forwardSpeed = state.vx * forwardX + state.vz * forwardZ;
  let lateralSpeed = state.vx * rightX + state.vz * rightZ;
  const maxForwardMps = physics.maxSpeedKmh * KMH_TO_MPS;
  const maxReverseMps = physics.reverseMaxSpeedKmh * KMH_TO_MPS;

  if (throttle > 0) forwardSpeed += throttle * physics.accelerationForce * safeDt;
  if (brake > 0) {
    if (forwardSpeed > 0.6) {
      forwardSpeed = Math.max(0, forwardSpeed - brake * physics.brakeForce * safeDt);
    } else {
      forwardSpeed -= brake * physics.reverseForce * safeDt;
    }
  }
  if (throttle === 0 && brake === 0) {
    forwardSpeed *= Math.exp(-physics.coastDrag * safeDt);
    if (Math.abs(forwardSpeed) < 0.05) forwardSpeed = 0;
  }

  const wantsDrift = handbrake && Math.abs(forwardSpeed) >= 8;
  if (wantsDrift) forwardSpeed *= Math.pow(physics.handbrakeSpeedRetention, safeDt * 10);
  forwardSpeed = clamp(forwardSpeed, -maxReverseMps, maxForwardMps);

  const currentSpeedMps = Math.hypot(state.vx, state.vz);
  const speedRatio = clamp01(currentSpeedMps / Math.max(1, maxForwardMps));
  const targetAngularVel =
    steer * physics.steerRateRadPerSec *
    (1 - speedRatio * (1 - physics.highSpeedSteerFactor)) *
    (wantsDrift ? physics.handbrakeYawBoost : 1) *
    (forwardSpeed < -0.25 ? -1 : 1) *
    clamp01(currentSpeedMps / 2.0);
  const nextAngularVel =
    state.angularVel + (targetAngularVel - state.angularVel) * (1 - Math.exp(-14 * safeDt));
  const nextYaw = normalizeAngleRad(state.yaw + nextAngularVel * safeDt);

  const nextForwardX = Math.sin(nextYaw), nextForwardZ = Math.cos(nextYaw);
  const nextRightX = Math.cos(nextYaw), nextRightZ = -Math.sin(nextYaw);
  const activeGrip = wantsDrift ? physics.driftLateralGrip : physics.lateralGrip;

  const worldVx = forwardX * forwardSpeed + rightX * lateralSpeed;
  const worldVz = forwardZ * forwardSpeed + rightZ * lateralSpeed;
  const alignedForward = worldVx * nextForwardX + worldVz * nextForwardZ;
  lateralSpeed = (worldVx * nextRightX + worldVz * nextRightZ) * Math.exp(-activeGrip * safeDt);

  const nextVx = nextForwardX * alignedForward + nextRightX * lateralSpeed;
  const nextVz = nextForwardZ * alignedForward + nextRightZ * lateralSpeed;
  const nextSpeedKmh = Math.hypot(nextVx, nextVz) * MPS_TO_KMH;

  return {
    x: state.x + nextVx * safeDt,
    z: state.z + nextVz * safeDt,
    vx: nextVx, vz: nextVz,
    yaw: nextYaw, angularVel: nextAngularVel, speedKmh: nextSpeedKmh,
    isDrifting: wantsDrift || (Math.abs(lateralSpeed) > 3.2 && nextSpeedKmh > 45),
    isReversing: forwardSpeed < -0.25,
  };
}

export function applyCollisionImpact(
  state: ArcadeCarState, physics: ArcadeCarPhysicsConstants = MVP_CAR_PHYSICS
): ArcadeCarState {
  const retention = clamp(1 - physics.collisionSpeedPenalty, 0.1, 1);
  const vx = state.vx * retention, vz = state.vz * retention;
  return {
    ...state, vx, vz,
    angularVel: state.angularVel * 0.4,
    speedKmh: Math.hypot(vx, vz) * MPS_TO_KMH,
    isDrifting: false,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
function clamp01(value: number): number {
  return clamp(value, 0, 1);
}
function normalizeAngleRad(angle: number): number {
  let wrapped = (angle + Math.PI) % (Math.PI * 2);
  if (wrapped < 0) wrapped += Math.PI * 2;
  return wrapped - Math.PI;
}
