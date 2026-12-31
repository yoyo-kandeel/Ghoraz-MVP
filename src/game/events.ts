import { rand, spawnCar, SPECIAL_SPECS, type TrafficCar, type TrafficEvent } from './traffic';
import { ROADS, routeAt } from './roadNetwork';
export type ChaosLevel='calm'|'normal'|'chaos';
const messages:Partial<Record<TrafficEvent,string>>={wrong:'خلي بالك! مركبة عكس الاتجاه',broken:'سيارة عطلانة أمامك',parked:'سيارة متوقفة أمامك',accident:'حادث وتكدس أمامك',stop:'منطقة توقف أمامك',camel:'انتبه: جمل يعبر الطريق',brake:'مرور متباطئ أمامك'};
export function createEvents(){
  let timer=8,elapsed=0,last:TrafficEvent|undefined;
  return (cars:TrafficCar[],playerZ:number,dt:number,playerX=0,dir=1,level:ChaosLevel='normal'):string=>{
    elapsed+=dt;timer-=dt;
    const route=routeAt(playerX);
    if(timer<=0){
      timer=(level==='calm'?22:level==='chaos'?7:13)*(1+rand()*.5)/Math.min(1.6,1+elapsed/480);
      const far=cars.filter(c=>c.route===route&&!c.event&&!c.crashed&&!c.signal&&!c.turn&&(c.z-playerZ)*dir>150&&(c.z-playerZ)*dir<370);

      const kinds:TrafficEvent[]=['broken','brake','parked','accident','stop','camel',...(route==='main'?['wrong' as const]:[])];
      const options=kinds.filter(k=>k!==last&&(level!=='calm'||k==='brake'||k==='parked'||k==='broken'));
      const kind=options[Math.floor(rand()*options.length)];
      const candidates=kind==='parked'?far.filter(c=>c.lane===0||c.lane===ROADS[route].lanes-1):far;
      const car=candidates[Math.floor(rand()*candidates.length)];
      if(car&&kind&&!cars.some(c=>c.event&&Math.abs(c.z-car.z)<85&&c.route===route)){
        last=kind;
        if(kind==='camel'&&route==='main'){
          const animal=spawnCar(car.lane,car.z,route,SPECIAL_SPECS[2]);
          animal.x=animal.px=-8;animal.speed=animal.cruise=0;animal.event='camel';animal.lateralSpeed=1.5;animal.left=1;animal.yaw=animal.pyaw=Math.PI/2;
          cars[cars.indexOf(car)]=animal;
        }else{
          car.event=kind==='camel'?'brake':kind;car.think=Infinity;car.left=kind==='stop'?5:3;car.normal=car.cruise;
          car.cruise=kind==='wrong'?-18:kind==='brake'||kind==='camel'?ROADS[route].direction*7:0;
          if(kind==='wrong'){car.speed=car.cruise;car.yaw=car.pyaw=Math.PI;car.signal=0;car.from=car.lane;car.lateralSpeed=0;}
          if(kind==='accident'){
            const other=far.find(c=>c!==car&&c.lane===car.lane&&Math.abs(c.z-car.z)<55);
            if(other){other.event='accident';other.cruise=0;other.think=Infinity;}
          }
        }
      }
    }
    let warning='',nearest=Infinity;
    for(const c of cars){
      if((c.event==='brake'||c.event==='stop')&&Math.abs(c.speed)<9&&(c.left-=dt)<=0){c.event=undefined;c.cruise=c.normal;c.think=4;}
      const ahead=(c.z-playerZ)*dir;
      if(c.route===route&&c.event&&ahead>0&&ahead<170&&ahead<nearest){nearest=ahead;warning=messages[c.event]??'';}
    }
    return warning;
  };
}
