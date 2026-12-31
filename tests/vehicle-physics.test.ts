import './lamps.test';
import './road-render.test';
import './road-garage.test';
import { testDriveInputs } from './input.test';
import assert from 'node:assert/strict';
import { createInitialCarState, stepArcadeCarPhysics } from '../src/game/arcadeCarController';
import { physicsFor } from '../src/game/vehicleProfiles';
import { spawnCar, stepTraffic, laneX } from '../src/game/traffic';
import { specOf } from '../src/game/specs';
const dt = 1 / 60;
const drive = { throttle: 1, brake: 0, steer: 0, handbrake: false };
const stop = { ...drive, throttle: 0, brake: 1 };
const coast = { ...drive, throttle: 0 };
for (const [id, min, max] of [
  ['flagship-luxury-saloon', 5, 9], ['v12-grand-tourer', 4, 7],
  ['mid-engine-supercar', 3.5, 5.5], ['luxury-crew-cab-pickup', 7, 13],
  ['panel-van', 11, 28], ['city-bus', 20, 75],
] as const) {
  const p = physicsFor(id);
  let s = createInitialCarState(), t = 0;
  const target = id === 'city-bus' ? 80 : 100;
  while (s.speedKmh < target && t < 120) { s = stepArcadeCarPhysics(s, drive, dt, p); t += dt; }
  console.log(id, '0–'+target, t.toFixed(2), 's');
  assert.ok(t >= min && t <= max, id + ' acceleration');
  const start = s.z;
  let brakeTime = 0;
  while (s.speedKmh > .1 && brakeTime < 20) { s = stepArcadeCarPhysics(s, stop, dt, p); brakeTime += dt; }
  const distance = s.z - start;
  console.log('  stop:', brakeTime.toFixed(2), 's,', distance.toFixed(2), 'm');
  assert.ok(brakeTime > 2 && brakeTime < 8);
  if (target === 100 && p.massKg < 3000) assert.ok(distance > 35 && distance < 65, 'stop distance');
  for (let i=0;i<20;i++) s = stepArcadeCarPhysics(s, stop, dt, p);
  assert.ok(!s.isReversing, 'must not reverse immediately');
  for (let i=0;i<90;i++) s = stepArcadeCarPhysics(s, stop, dt, p);
  assert.ok(s.isReversing, 'hold brake engages reverse');
}
for (const kph of [100, 200]) {
  const p = physicsFor('flagship-luxury-saloon');
  let s = {...createInitialCarState(), vz:kph/3.6, speedKmh:kph};
  let time = 0, peak = 0, x = 0;
  while (s.x < 3.6 && time < 10) {
    const prev = s;
    s = stepArcadeCarPhysics(s, {...coast, steer: 1}, dt, p);
    peak = Math.max(peak, Math.abs(s.vx - prev.vx)/dt);
    time += dt; x = s.x;
  }
  console.log(kph, 'km/h lane:',time.toFixed(2),'s, peak lateral accel:',peak.toFixed(2),'m/s²');
  assert.ok(time > .9 && time < 1.35 && x >= 3.6 && peak < 6.5, 'improved lane-change time with bounded arcade grip');
}
const p = physicsFor('flagship-luxury-saloon');
let s = {...createInitialCarState(), vz:100/3.6, speedKmh:100};
for(let i=0;i<60;i++) s = stepArcadeCarPhysics(s,coast,dt,p);
assert.ok(s.speedKmh>97 && s.speedKmh<100);
for(let i=0;i<60;i++) s = stepArcadeCarPhysics(s,drive,dt,p);
assert.ok(s.speedKmh<120);
const wrong = spawnCar(1, 100);
wrong.event='wrong';wrong.speed=wrong.cruise=-18;wrong.yaw=wrong.pyaw=Math.PI;
wrong.lane=2; wrong.from=2;
for(let i=0;i<240;i++) stepTraffic([wrong], {x:laneX(0), z:0,yaw:0,spec:specOf('basic'),speed:0},false,dt);
assert.ok(wrong.z<40 && wrong.z>0 && Math.cos(wrong.yaw)<-.98 && wrong.speed<0);
assert.ok(Math.abs(wrong.x-laneX(2))<.8);
wrong.crashed=true;
stepTraffic([wrong], {x:laneX(0), z:0,yaw:0,spec:specOf('basic'),speed:0},false,dt);
assert.ok(wrong.speed<0 && wrong.speed>-18);
console.log('Vehicle physics tests passed');

// Steering latency regression: rapid response, reversal and settling at rest,
// with the new bounded, class-dependent arcade grip.
for (const kph of [0, 25, 100, 200]) {
  const p = physicsFor('flagship-luxury-saloon');
  let s = {...createInitialCarState(), vz:kph/3.6, speedKmh:kph};
  const limit = Math.min(.90, Math.atan(p.wheelbase * p.lateralAccel * 1.52 / Math.max(5, (kph/3.6)**2)));
  s = stepArcadeCarPhysics(s, {...coast, steer:1}, dt, p);
  assert.ok(s.wheelAngle > limit * .30, 'first step steering response');
  for(let i=0;i<5;i++) s = stepArcadeCarPhysics(s, {...coast, steer:1},dt,p);
  assert.ok(s.wheelAngle > limit*.88, '90% in about 100ms');
  for(let i=0;i<3;i++) s = stepArcadeCarPhysics(s, {...coast, steer:-1},dt,p);
  assert.ok(s.wheelAngle < 0, 'direction reversal inside 50ms');
  if(kph === 0) {
    for(let i=0;i<6;i++) s = stepArcadeCarPhysics(s,coast,dt,p);
    assert.ok(Math.abs(s.wheelAngle)<.02, 'quick wheel return at rest');
  }
}
console.log('Steering response tests passed');

testDriveInputs();
