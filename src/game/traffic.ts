import { physicsFor } from './vehicleProfiles';
import { SPECS, type CarSpec } from './specs';
import { halfExtents } from './collision';
import { ROAD_HALF, ROADS, ROAD_IDS, laneCenter, routeAt, junctionAt, type RoadId } from './roadNetwork';
export { ROAD_HALF };
export const laneX = (i: number) => laneCenter('main', i);
export interface Body { x: number; z: number; yaw: number; spec: CarSpec }
export type TrafficEvent = 'broken'|'brake'|'wrong'|'parked'|'accident'|'stop'|'camel';
export interface TrafficCar extends Body {
  id: string; route: RoadId; lane: number; from: number; speed: number; cruise: number;
  signal: -1 | 0 | 1; change: number; think: number; px: number; pz: number; pyaw: number;
  braking: boolean; crashed: boolean; push: number; spin: number; armed: boolean; minGap: number;
  lateralSpeed: number; travelled: number; event?: TrafficEvent; left: number; normal: number;
  personality: number; turn?: {from:RoadId;to:RoadId;x:number;z:number;t:number};
}
let seed = 12345;
export const reseedTraffic = (value:number) => {seed = Math.max(1, Math.floor(Math.abs(value)) % 2147483646);};
export const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let nextId = 0;
export const SPECIAL_SPECS: CarSpec[] = [
  {id:'tuk-tuk',len:2.65,wid:1.25,mass:.45},
  {id:'motorcycle',len:2.05,wid:.75,mass:.23},
  {id:'camel',len:2.45,wid:.85,mass:.65},
];
export function spawnCar(lane: number,z: number,route:RoadId='main',special?: CarSpec): TrafficCar {
  const road=ROADS[route], spec=special??(rand()<.15?SPECIAL_SPECS[rand()<.55?0:1]:SPECS[Math.floor(rand()*SPECS.length)]);
  const cap=spec.id==='tuk-tuk'?65:spec.id==='motorcycle'?160:physicsFor(spec.id).maxSpeedKmh*.85;
  const cruise=road.direction*Math.min(road.limit,cap,70+lane*14+rand()*25)/3.6;
  const x=laneCenter(route,lane), yaw=road.direction===1?0:Math.PI;
  return {id:`t${nextId++}`,route,lane,from:lane,x,z,yaw,spec,speed:cruise,cruise,signal:0,change:0,px:x,pz:z,pyaw:yaw,think:2+rand()*6,braking:false,crashed:false,push:0,spin:0,lateralSpeed:0,travelled:0,armed:false,minGap:Infinity,left:0,normal:cruise,personality:rand()};
}
export const createTraffic = () => ROAD_IDS.flatMap(route=>Array.from({length:route==='main'?14:route==='return'?8:4},(_,i)=>spawnCar(i%ROADS[route].lanes,40+i*28,route)));
const SIGNAL_TIME=1.2, MOVE_TIME=2.8;
const stopped = new Set<TrafficEvent>(['broken','parked','accident','stop']);
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function stepTraffic(cars:TrafficCar[],player:Body&{speed:number},flash:boolean,dt:number) {
  for(const c of cars){c.px=c.x;c.pz=c.z;c.pyaw=c.yaw;}
  for(const route of ROAD_IDS){
    const road=ROADS[route], dir=road.direction;
    const group=cars.filter(c=>c.route===route&&!c.turn);
    const playerOn=routeAt(player.x)===route || junctionAt(player.z)!==null;
    const all=[...group.map(c=>({c:c as TrafficCar|null,x:c.x,z:c.z,len:c.spec.len,wid:c.spec.wid,speed:c.speed})),...(playerOn?[{c:null,x:player.x,z:player.z,len:player.spec.len,wid:player.spec.wid,speed:player.speed}]:[])];
    const uses=(o:typeof all[number],lane:number)=>Math.abs(o.x-laneCenter(route,lane))<(o.wid+3.6)/2 || Boolean(o.c&&(o.c.lane===lane||o.c.from===lane));
    const clear=(c:TrafficCar,lane:number)=>all.every(o=>o.c===c||!uses(o,lane)||Math.abs(o.z-c.z)>(o.len+c.spec.len)/2+10+Math.abs(o.speed-c.speed)*1.2);
    for(const c of group){
      c.z+=c.speed*dt;c.travelled+=Math.abs(c.speed)*dt;
      if(c.crashed){c.x=clamp(c.x+c.push*dt,road.center-road.half+1,road.center+road.half-1);c.yaw+=c.spin*dt;c.push*=Math.exp(-2*dt);c.spin*=Math.exp(-2*dt);c.speed=Math.sign(c.speed)*Math.max(0,Math.abs(c.speed)-7*dt);c.braking=true;continue;}
      if(c.event==='camel'){c.x+=c.lateralSpeed*dt;c.yaw=Math.sign(c.lateralSpeed)*Math.PI/2;c.speed=0;c.travelled+=Math.abs(c.lateralSpeed)*dt;if(Math.abs(c.x)>8)c.left=0;continue;}
      if(c.event==='wrong'){
        c.speed+=clamp(c.cruise-c.speed,-2*dt,2*dt);
        const target=clamp((laneCenter(route,c.lane)-c.x)*1.4,-1.65,1.65);
        c.lateralSpeed+=clamp(target-c.lateralSpeed,-1.8*dt,1.8*dt);c.x+=c.lateralSpeed*dt;
        c.yaw=Math.PI-Math.atan2(c.lateralSpeed,Math.max(2,-c.speed));c.braking=false;continue;
      }
      let gap=Infinity,lead=Math.abs(c.cruise);
      for(const o of all){if(o.c===c||(o.z-c.z)*dir<=0||!(uses(o,c.lane)||uses(o,c.from)))continue;
        const d=(o.z-c.z)*dir-(o.len+c.spec.len)/2;if(d<gap){gap=d;lead=Math.max(0,o.speed*dir);}}
      const speed=Math.abs(c.speed),safe=6+speed*.9;
      const target=gap<safe?Math.min(Math.abs(c.cruise),lead*Math.max(0,gap/safe)):Math.abs(c.cruise);
      const need=gap<safe?Math.max(0,speed-lead)**2/(2*Math.max(.5,gap-2)):0;
      c.braking=target<speed-.5 || Boolean(c.event&&stopped.has(c.event));
      c.speed=dir*Math.max(0,speed+clamp(target-speed,-Math.min(14,4+need)*dt,3*dt));
      if(c.event&&stopped.has(c.event))continue;
      c.think-=dt;
      const flashed=flash&&playerOn&&Math.abs(c.x-player.x)<3.6&&(c.z-player.z)*dir>0&&Math.abs(c.z-player.z)<70;
      if(c.signal===0&&(c.think<=0||flashed)){
        c.think=3+rand()*7;
        if(flashed&&c.personality<.25){c.speed*=.98;continue;}
        const options=[c.lane-1,c.lane+1].filter(l=>l>=0&&l<road.lanes&&clear(c,l));
        if(options.length){c.from=c.lane;c.lane=options[Math.floor(rand()*options.length)];c.change=0;c.signal=(Math.sign(c.lane-c.from)*dir) as -1|1;}
      }
      if(c.signal===0){const base=dir===1?0:Math.PI;c.yaw=base+Math.atan2(Math.sin(c.yaw-base),Math.cos(c.yaw-base))*Math.exp(-6*dt);}
      if(c.signal!==0){
        c.change+=dt;if(c.change<SIGNAL_TIME&&!clear(c,c.lane)){c.lane=c.from;c.signal=0;continue;}
        const t=clamp((c.change-SIGNAL_TIME)/MOVE_TIME,0,1),x=laneCenter(route,c.from)+(laneCenter(route,c.lane)-laneCenter(route,c.from))*t*t*t*(t*(t*6-15)+10);
        const slope=(x-c.x)/Math.max(dt*8,Math.abs(c.speed)*dt);
        const yaw=(dir===1?0:Math.PI)+dir*Math.atan(slope);
        c.yaw+=(yaw-c.yaw)*Math.min(1,8*dt);c.x=x;if(t===1){c.signal=0;c.from=c.lane;}
      }
    }
    const order=group.filter(c=>c.event!=='wrong'&&c.event!=='camel').sort((a,b)=>(b.z-a.z)*dir);
    order.forEach((rear,i)=>{for(const front of order.slice(0,i)){if(Math.abs(front.x-rear.x)>=halfExtents(front).x+halfExtents(rear).x+.15)continue;
      const min=halfExtents(front).z+halfExtents(rear).z+.4;if((front.z-rear.z)*dir<min){rear.z=front.z-min*dir;rear.speed=dir*Math.min(Math.abs(rear.speed),Math.abs(front.speed));rear.braking=true;}}});
  }
  // NPC transfer at an open, signed junction, only if the entire crossing area is clear.
  for(const c of cars){
    if(c.turn){const tr=c.turn;tr.t=Math.min(1,tr.t+dt/5);const e=tr.t*tr.t*(3-2*tr.t);
      const dst=ROADS[tr.to],tx=laneCenter(tr.to,c.lane),nx=tr.x+(tx-tr.x)*e,nz=tr.z+Math.sin(Math.PI*tr.t)*12*ROADS[tr.from].direction;
      const dx=nx-c.x,dz=nz-c.z;c.x=nx;c.z=nz;c.travelled+=Math.hypot(dx,dz);c.speed=Math.hypot(dx,dz)/dt*dst.direction;c.yaw=Math.atan2(dx,dz);
      if(tr.t===1){c.route=tr.to;c.from=c.lane;c.turn=undefined;c.signal=0;c.cruise=dst.direction*Math.min(dst.limit,95)/3.6;c.yaw=dst.direction===1?0:Math.PI;c.think=6;}continue;}
    if(c.event||c.crashed||c.signal||c.personality>.12||Math.abs(c.speed)>14||Math.abs(c.z-player.z)>180)continue;
    const j=junctionAt(c.z);
    const to=j==='uturn'&&c.route!=='service'?(c.route==='main'?'return':'main'):j==='service'&&c.route!=='return'?(c.route==='main'?'service':'main'):null;
    if(!to||cars.some(o=>o!==c&&Math.abs(o.z-c.z)<32)||Math.abs(player.z-c.z)<32)continue;
    c.lane=to==='return'?0:to==='main'?(j==='uturn'?3:0):1;c.signal=to==='return'?1:-1;c.turn={from:c.route,to,x:c.x,z:c.z,t:0};c.braking=true;
  }
  const travelDir=Math.abs(player.speed)>.5?Math.sign(player.speed):Math.cos(player.yaw)>=0?1:-1;
  cars.forEach((c,i)=>{
    const dz=(c.z-player.z)*travelDir;
    if((dz>-100&&dz<480)&&!(c.event==='camel'&&c.left<=0))return;
    const route=c.route,lane=Math.floor(rand()*ROADS[route].lanes);
    const z=player.z+travelDir*(dz<=-100?280+rand()*150:-80);
    if(cars.every(o=>o===c||o.route!==route||Math.abs(o.z-z)>30||o.lane!==lane))cars[i]=spawnCar(lane,z,route);
  });
}
