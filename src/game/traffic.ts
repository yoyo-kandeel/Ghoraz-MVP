import { HIGHWAY_DEFAULTS } from './constants';
import { physicsFor } from './vehicleProfiles';
import { SPECS, type CarSpec } from './specs';
import { halfExtents } from './collision';

const { laneWidthMeters: LANE, laneCount: LANES } = HIGHWAY_DEFAULTS;
export const ROAD_HALF = (LANE * LANES) / 2;
export const laneX = (i: number) => -ROAD_HALF + LANE * (i + 0.5);

export interface Body { x: number; z: number; yaw: number; spec: CarSpec }
export interface TrafficCar extends Body {
  id: string; lane: number; from: number; speed: number; cruise: number;
  signal: -1 | 0 | 1; change: number; think: number; px: number; pz: number; pyaw: number;
  braking: boolean; crashed: boolean; push: number; spin: number; armed: boolean; minGap: number;
  lateralSpeed: number; travelled: number;
  event?: 'broken' | 'brake' | 'wrong'; left: number; normal: number;
}

let seed = 12345;
export const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

let nextId = 0;
export function spawnCar(lane: number, z: number): TrafficCar {
  const spec = SPECS[Math.floor(rand() * SPECS.length)];
  const cruise = Math.min(physicsFor(spec.id).maxSpeedKmh * .85, 70 + lane * 14 + rand() * 25) / 3.6;
  return {
    id: `t${nextId++}`, lane, from: lane, x: laneX(lane), z, yaw: 0,
    spec, speed: cruise, cruise,
    signal: 0, change: 0, px: laneX(lane), pz: z, pyaw: 0, think: 2 + rand() * 6, braking: false, crashed: false,
    push: 0, spin: 0, lateralSpeed: 0, travelled: 0, armed: false, minGap: Infinity, left: 0, normal: cruise,
  };
}
export const createTraffic = () => Array.from({ length: 14 }, (_, i) => spawnCar(i % LANES, 40 + i * 24));

const SIGNAL_TIME = 1.2, MOVE_TIME = 3;

export function stepTraffic(cars: TrafficCar[], player: Body & { speed: number }, flash: boolean, dt: number) {
  for (const c of cars) { c.px = c.x; c.pz = c.z; c.pyaw = c.yaw; }
  const playerLane = Math.max(0, Math.min(LANES - 1, Math.floor((player.x + ROAD_HALF) / LANE)));
  const all = [...cars.map(c => ({ c: c as TrafficCar | null, z: c.z, len: c.spec.len, speed: c.speed })),
    { c: null, z: player.z, len: player.spec.len, speed: player.speed }];
  const playerLanes = [-1, 1].map(s => Math.floor((player.x + s * player.spec.wid / 2 + ROAD_HALF) / LANE));
  const uses = (o: (typeof all)[number], lane: number) =>
    o.c ? o.c.lane === lane || o.c.from === lane || Math.abs(o.c.x - laneX(lane)) < LANE * 0.7 : playerLanes.includes(lane);
  const clear = (car: TrafficCar, lane: number) => all.every(o => o.c === car || !uses(o, lane) ||
    Math.abs(o.z - car.z) > (o.len + car.spec.len) / 2 + 10 + Math.max(0, o.speed - car.speed) * 1.5);

  for (const car of cars) {
    car.z += car.speed * dt;
    car.travelled += Math.abs(car.speed) * dt;
    if (car.crashed) {
      car.x = Math.max(-ROAD_HALF + 1, Math.min(ROAD_HALF - 1, car.x + car.push * dt));
      car.yaw += car.spin * dt;
      const k = Math.exp(-2 * dt);
      car.push *= k; car.spin *= k;
      car.speed = Math.sign(car.speed) * Math.max(0, Math.abs(car.speed) - 7 * dt);
      car.braking = true;
      continue;
    }
    if (car.event === 'wrong') {
      car.speed += Math.max(-2 * dt, Math.min(2 * dt, car.cruise - car.speed));
      const error = laneX(car.lane) - car.x;
      const target = Math.max(-1.65, Math.min(1.65, error * 1.4));
      car.lateralSpeed += Math.max(-1.8 * dt, Math.min(1.8 * dt, target - car.lateralSpeed));
      car.x += car.lateralSpeed * dt;
      car.yaw = Math.PI - Math.atan2(car.lateralSpeed, Math.max(2, -car.speed));
      car.braking = false;
      continue;
    }
    let gap = Infinity, leadSpeed = car.cruise;
    for (const o of all) {
      if (o.c === car || o.z <= car.z || !(uses(o, car.lane) || uses(o, car.from))) continue;
      const d = o.z - car.z - (o.len + car.spec.len) / 2;
      if (d < gap) { gap = d; leadSpeed = o.speed; }
    }
    const safe = 6 + car.speed * 0.9;
    const target = gap < safe ? Math.max(0, Math.min(car.cruise, leadSpeed * Math.max(0, gap / safe))) : car.cruise;
    car.braking = target < car.speed - 0.5;
    const need = gap < safe ? Math.max(0, car.speed - leadSpeed) ** 2 / (2 * Math.max(0.5, gap - 2)) : 0;
    car.speed += Math.max(-Math.min(14, 4 + need) * dt, Math.min(3 * dt, target - car.speed));

    car.think -= dt;
    const flashed = flash && playerLane === car.lane && car.z > player.z && car.z - player.z < 45;
    if (car.signal === 0 && (car.think <= 0 || flashed)) {
      car.think = 3 + rand() * 7;
      const options = [car.lane - 1, car.lane + 1].filter(l => l >= 0 && l < LANES && clear(car, l));
      if (options.length) {
        car.from = car.lane;
        car.lane = options[Math.floor(rand() * options.length)];
        car.change = 0;
        car.signal = car.lane > car.from ? 1 : -1;
      }
    }
    if (car.signal === 0) car.yaw *= Math.exp(-6 * dt);
    if (car.signal !== 0) {
      car.change += dt;
      // لو الحارة اتقفلت وهو لسه بيدي إشارة، يلغي
      if (car.change < SIGNAL_TIME && !clear(car, car.lane)) { car.lane = car.from; car.signal = 0; continue; }
      const t = Math.max(0, Math.min(1, (car.change - SIGNAL_TIME) / MOVE_TIME));
      const x = laneX(car.from) + (laneX(car.lane) - laneX(car.from)) * t * t * t * (t * (t * 6 - 15) + 10);
      const slope = (x - car.x) / Math.max(dt * 8, car.speed * dt);
      car.yaw += (Math.atan(slope) - car.yaw) * Math.min(1, 8 * dt);
      car.x = x;
      if (t === 1) { car.signal = 0; car.from = car.lane; }
    }
  }
  // ضمان نهائي: مفيش عربية مرور تدخل جوه التانية
  const order = cars.filter(c => c.event !== 'wrong').sort((a, b) => b.z - a.z);
  order.forEach((rear, i) => {
    for (const front of order.slice(0, i)) {
      if (Math.abs(front.x - rear.x) >= halfExtents(front).x + halfExtents(rear).x + 0.15) continue;
      const min = halfExtents(front).z + halfExtents(rear).z + 0.4;
      if (front.z - rear.z < min) {
        rear.z = front.z - min;
        rear.speed = Math.min(rear.speed, front.speed);
        rear.braking = true;
      }
    }
  });
  cars.forEach((car, i) => {
    const dz = car.z - player.z;
    if (dz > -60 && dz < 420) return;
    const lane = Math.floor(rand() * LANES);
    const z = dz <= -60 ? player.z + 260 + rand() * 150 : player.z - 50;
    if (cars.every(o => o === car || Math.abs(o.z - z) > 25 || (o.lane !== lane && o.from !== lane))) cars[i] = spawnCar(lane, z);
  });
}
