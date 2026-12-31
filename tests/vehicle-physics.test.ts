import './lamps.test';
import './road-render.test';
import './road-garage.test';
import {mobilePixelRatio} from '../src/ui/device';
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
  assert.ok(time > .68 && time < 1.05 && x >= 3.6 && peak < 12, 'improved lane-change time with bounded arcade grip');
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
  const limit = Math.min(.90, Math.atan(p.wheelbase * p.lateralAccel * 2.65 / Math.max(5, (kph/3.6)**2)));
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

// Steering responds in the screen direction immediately; release settles instead of
// continuing across several lanes. The same sign works when facing the return road.
for(const yaw of [0,Math.PI])for(const direction of [-1,1]){
  const p=physicsFor('v12-grand-tourer'),v=100/3.6;
  let s={...createInitialCarState(0,0,yaw),vx:Math.sin(yaw)*v,vz:Math.cos(yaw)*v,speedKmh:100};
  for(let i=0;i<18;i++)s=stepArcadeCarPhysics(s,{...drive,steer:direction},dt,p,null);
  const signedHeading=Math.atan2(Math.sin(s.yaw-yaw),Math.cos(s.yaw-yaw));
  assert.ok(signedHeading*direction>.035,'immediate yaw in selected screen direction');
  assert.ok((s.x*Math.cos(yaw)-s.z*Math.sin(yaw))*direction>.2,'immediate lateral movement even under throttle');
  for(let i=0;i<60;i++)s=stepArcadeCarPhysics(s,coast,dt,p,yaw);
  assert.ok(Math.abs(Math.atan2(Math.sin(s.yaw-yaw),Math.cos(s.yaw-yaw)))<.06,'release recenters highway heading');
}
console.log('Loaded-throttle, reverse-road direction and release-settle tests passed');

// Mobile buffer budget protects high-DPR screens without changing the CSS aspect.
for(const [w,h] of [[320,568],[390,844],[568,320],[844,390]]){
  const ratio=mobilePixelRatio(w,h,3);
  assert.ok(ratio>=.8&&ratio<=1.5);
  assert.ok(w*h*ratio*ratio<=600001,'mobile pixel budget');
  assert.equal(ratio,mobilePixelRatio(h,w,3),'orientation preserves pixel budget');
}
console.log('Mobile pixel budget tests passed');

// Dedicated reverse, service brake and switching directions in both carriageways.
for(const yaw of [0,Math.PI]){
 const p=physicsFor('v12-grand-tourer');
 const neutral={...coast,legacyBrakeReverse:false};
 const back={...neutral,reverse:1};
 let s=createInitialCarState(0,0,yaw);
 for(let i=0;i<120;i++)s=stepArcadeCarPhysics(s,{...neutral,brake:1},dt,p,null);
 assert.ok(!s.reverseEngaged&&s.speedKmh===0,'mobile brake cannot engage reverse');
 for(let i=0;i<90;i++)s=stepArcadeCarPhysics(s,back,dt,p,null);
 assert.ok(s.reverseEngaged&&s.isReversing&&s.brakePedal===0,'reverse has independent engine throttle');
 assert.ok(s.z*Math.cos(yaw)<-1);
 const before=s.yaw;
 for(let i=0;i<30;i++)s=stepArcadeCarPhysics(s,{...back,steer:1},dt,p,null);
 assert.ok(Math.atan2(Math.sin(s.yaw-before),Math.cos(s.yaw-before))<-.1,'reverse steering follows bicycle direction');
 for(let i=0;i<120;i++)s=stepArcadeCarPhysics(s,{...neutral,brake:1},dt,p,null);
 assert.ok(s.speedKmh<.1&&s.reverseEngaged&&!s.isReversing&&s.brakePedal>.9,'brake stops reverse without moving forward');
 for(let i=0;i<180;i++)s=stepArcadeCarPhysics(s,{...neutral,throttle:1},dt,p,null);
 assert.ok(!s.reverseEngaged&&!s.isReversing&&s.speedKmh>10);
 const oldZ=s.z;
 s=stepArcadeCarPhysics(s,back,dt,p,null);
 assert.ok(!s.reverseEngaged&&!s.isReversing,'reverse request brakes before changing direction');
 for(let i=0;i<360;i++)s=stepArcadeCarPhysics(s,back,dt,p,null);
 assert.ok(s.reverseEngaged&&s.isReversing,'reverses after stopping');
}
console.log('Dedicated reverse, brake-only touch, signed steering and safe direction switching passed');
