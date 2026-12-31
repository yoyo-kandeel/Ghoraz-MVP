import assert from 'node:assert/strict';
import { NearMissTracker } from '../src/game/nearMissTracker';
import { centerline, tangent, projectX, junctionAt, constrainRoad, laneCenter, ROADS, routeAt } from '../src/game/roadNetwork';
import { createTraffic, spawnCar, stepTraffic, reseedTraffic, SPECIAL_SPECS } from '../src/game/traffic';
import { Simulation } from '../src/game/simulation';
import { createInitialCarState,stepArcadeCarPhysics } from '../src/game/arcadeCarController';
import { physicsFor } from '../src/game/vehicleProfiles';
import { DEFAULT_CAR_TUNING,sanitizeTuning,tunedPhysics } from '../src/game/config/garageTuningSpec';
import { sampleMix,engineProfile } from '../src/game/engineAudioProfile';
import { Drivetrain } from '../src/game/drivetrain';
import { specOf } from '../src/game/specs';
const dt=1/60,coast={throttle:0,brake:0,steer:0,handbrake:false};
assert.equal(junctionAt(240),'uturn');assert.equal(junctionAt(620),'service');assert.equal(junctionAt(-560),'uturn');assert.equal(junctionAt(0),null);
assert.equal(routeAt(24),'return');assert.equal(routeAt(-22),'service');
assert.equal(projectX(4,100,100),4);
for(const z of [-800,0,120,400,1000])assert.ok(Math.abs(Math.atan((centerline(z+.01)-centerline(z-.01))/.02)-tangent(z))<1e-6);
assert.equal(constrainRoad(24,4,100,.95),7.05,'closed median blocks transfer');
assert.equal(constrainRoad(24,4,240,.95),24,'open median permits transfer');
assert.equal(constrainRoad(-22,-3,620,.95),-22,'service ramp permits transfer');
assert.ok(constrainRoad(-22,-3,500,.95)>-10,'closed service barrier');
let s={...createInitialCarState(4,240),vz:5,speedKmh:18};
const sim=new Simulation();sim.traffic=[];sim.player=s;sim.previous=s;
let turned=false;
for(let i=0;i<1500;i++){
  const yaw=sim.player.yaw,x=sim.player.x;
  const target=x<20?Math.PI/2:Math.PI;
  const error=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw));
  const speed=sim.player.speedKmh;
  const throttle=speed<19?.32:0;
  sim.step({...coast,throttle,steer:Math.max(-1,Math.min(1,error*4))},dt);
  if(sim.road==='return'&&Math.cos(sim.player.yaw)<-.97){turned=true;break;}
}
console.log('U-turn simulation',sim.player.x.toFixed(2),sim.player.z.toFixed(2),sim.player.yaw.toFixed(2));
assert.ok(turned,'actual steering and transfer to reverse carriageway');
const before=sim.player.z;
for(let i=0;i<120;i++)sim.step({...coast,throttle:.3},dt);
assert.ok(sim.player.z<before,'throttle moves forward on return road, not reverse gear');
assert.ok(!sim.player.isReversing);
const garage=sanitizeTuning({turboLevel:99,performanceLevel:5,brakesLevel:5,handlingLevel:5,paintHex:'garbage',rimStyleId:'invalid'});
assert.equal(garage.turboLevel,3);assert.equal(garage.paintHex,null);assert.equal(garage.rimStyleId,'stock_5spoke');
const p=physicsFor('flagship-luxury-saloon'),t=tunedPhysics(p,garage);
assert.ok(t.wheelPowerKw>p.wheelPowerKw);assert.ok(t.brakeForce>p.brakeForce);assert.ok(t.lateralGrip>p.lateralGrip);
assert.deepEqual(tunedPhysics(p,DEFAULT_CAR_TUNING),p);
assert.equal(t.wheelbase,p.wheelbase);assert.equal(t.massKg,p.massKg);
const gearbox=new Drivetrain();let f=gearbox.update(0,0,0,false,dt);assert.equal(f.gear,1);
for(let i=0;i<600;i++)f=gearbox.update(i/4,1,3,false,dt);
assert.ok(f.gear>=4&&f.rpm>1000&&f.boost>0);
assert.ok(gearbox.update(150,0,3,false,dt).lifted);
assert.equal(gearbox.update(5,.4,3,true,dt).gear,-1);
reseedTraffic(777);
const traffic=createTraffic();assert.ok(traffic.some(c=>c.route==='return'&&c.speed<0));assert.ok(traffic.some(c=>c.route==='service'&&c.speed<=65/3.6));
for(let i=0;i<3600;i++)stepTraffic(traffic,{x:laneCenter('main',0),z:i*.3,yaw:0,spec:specOf('basic'),speed:18},false,dt);
assert.ok(traffic.every(c=>[c.x,c.z,c.speed,c.yaw].every(Number.isFinite)));
assert.ok(traffic.some(c=>c.route==='return'));
for(const special of SPECIAL_SPECS)assert.equal(spawnCar(0,100,'main',special).spec.id,special.id);
console.log('Road network, bidirectional traffic, garage and drivetrain tests passed');

for(const rpm of [850,1700,2750,4650,6900]){
  const mix=sampleMix(rpm,1);assert.equal(mix.length,3);assert.ok(mix.every(v=>Number.isFinite(v)&&v>=0&&v<=1));assert.ok(Math.abs(mix.reduce((a,v)=>a+v*v,0)-1)<1e-9);
}
assert.ok(sampleMix(850,1)[0]>.99);
assert.ok(sampleMix(4650,1)[2]>.99);
assert.ok(sampleMix(2750,0)[1]<sampleMix(2750,1)[1]);
assert.ok(engineProfile('v12-grand-tourer').cylinders>engineProfile('panel-van').cylinders);
assert.ok(engineProfile('city-bus').pitch<engineProfile('mid-engine-supercar').pitch);
console.log('Engine sample gain and vehicle-specific voice tests passed');

const driftTracker=new NearMissTracker();
for(let i=0;i<180;i++)driftTracker.updateDrift(dt,75,.4,false);
assert.ok(driftTracker.getSnapshot().driftCoins>=4);
const earned=driftTracker.getSnapshot().driftCoins;
for(let i=0;i<180;i++)driftTracker.updateDrift(dt,75,.05,false);
assert.equal(driftTracker.getSnapshot().driftCoins,earned,'straight driving does not award drift');
for(let i=0;i<180;i++)driftTracker.updateDrift(dt,75,.4,true);
assert.equal(driftTracker.getSnapshot().driftCoins,earned,'collision frames do not award drift');
driftTracker.resetRun();assert.equal(driftTracker.getSnapshot().driftCoins,0);
console.log('Sustained drift reward tests passed');
