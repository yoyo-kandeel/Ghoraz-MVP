import type { ArcadeCarPhysicsConstants } from '../constants';
export type ExhaustProfileId = 'stock'|'sport'|'race_burble';
export type HornPresetId = 'standard'|'sport_twin'|'classic'|'air_horn';
export type RimStyleId = 'stock_5spoke'|'mesh_pro'|'drift_dish'|'aero_dark';
export type NeonMode = 'steady'|'breathing'|'reactive';
export interface CarTuningConfig {
  turboLevel:0|1|2|3; performanceLevel:1|2|3|4|5; brakesLevel:1|2|3|4|5; handlingLevel:1|2|3|4|5;
  paintHex:string|null; paintFinish:'metallic'|'gloss'|'matte'; rimStyleId:RimStyleId; rimHex:string;
  underglowHex:string|null; neonMode:NeonMode; exhaustProfile:ExhaustProfileId; hornPreset:HornPresetId;
}
export const DEFAULT_CAR_TUNING:CarTuningConfig={turboLevel:0,performanceLevel:1,brakesLevel:1,handlingLevel:1,paintHex:null,paintFinish:'metallic',rimStyleId:'stock_5spoke',rimHex:'#b9c1c8',underglowHex:null,neonMode:'steady',exhaustProfile:'stock',hornPreset:'standard'};
const int=(v:unknown,min:number,max:number,def:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v))):def;
const color=(v:unknown,def:string|null)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:def;
const choice=<T extends string>(v:unknown,values:readonly T[],def:T):T=>values.includes(v as T)?v as T:def;
export function sanitizeTuning(raw:unknown):CarTuningConfig{
  const v=raw&&typeof raw==='object'?raw as Record<string,unknown>:{};
  return {turboLevel:int(v.turboLevel,0,3,0) as CarTuningConfig['turboLevel'],performanceLevel:int(v.performanceLevel,1,5,1) as CarTuningConfig['performanceLevel'],brakesLevel:int(v.brakesLevel,1,5,1) as CarTuningConfig['brakesLevel'],handlingLevel:int(v.handlingLevel,1,5,1) as CarTuningConfig['handlingLevel'],paintHex:color(v.paintHex,null),paintFinish:choice(v.paintFinish,['metallic','gloss','matte'],'metallic'),rimStyleId:choice(v.rimStyleId,['stock_5spoke','mesh_pro','drift_dish','aero_dark'],'stock_5spoke'),rimHex:color(v.rimHex,'#b9c1c8')!,underglowHex:color(v.underglowHex,null),neonMode:choice(v.neonMode,['steady','breathing','reactive'],'steady'),exhaustProfile:choice(v.exhaustProfile,['stock','sport','race_burble'],'stock'),hornPreset:choice(v.hornPreset,['standard','sport_twin','classic','air_horn'],'standard')};
}
export function tunedPhysics(p:ArcadeCarPhysicsConstants,t:CarTuningConfig):ArcadeCarPhysicsConstants{
  const power=1+(t.performanceLevel-1)*.085+t.turboLevel*.085, brakes=1+(t.brakesLevel-1)*.065, handling=1+(t.handlingLevel-1)*.055;
  return {...p,wheelPowerKw:p.wheelPowerKw*power,tractionAccel:p.tractionAccel*(1+(power-1)*.55),maxSpeedKmh:p.maxSpeedKmh*(1+(power-1)*.27),brakeForce:p.brakeForce*brakes,lateralAccel:p.lateralAccel*handling,lateralGrip:p.lateralGrip*handling,driftLateralGrip:p.driftLateralGrip*(1+(handling-1)*.5)};
}
