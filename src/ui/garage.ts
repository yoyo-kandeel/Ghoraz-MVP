import { DEFAULT_CAR_TUNING,sanitizeTuning,type CarTuningConfig } from '../game/config/garageTuningSpec';
import type { ChaosLevel } from '../game/events';
import type { ArcadeCarPhysicsConstants } from '../game/constants';
export type Quality='auto'|'low'|'high';
const STORAGE='ghoraz-tuning-v2:';
export function readTuning(id:string):CarTuningConfig{try{return sanitizeTuning(JSON.parse(localStorage.getItem(STORAGE+id)??'null'));}catch{return {...DEFAULT_CAR_TUNING};}}
export function writeTuning(id:string,value:CarTuningConfig){try{localStorage.setItem(STORAGE+id,JSON.stringify(value));}catch{/* private session */}}
export function createGarage(opts:{
  cars:readonly {id:string;name:string}[];getCar:()=>string;choose:(id:string)=>Promise<void>;getTuning:()=>CarTuningConfig;
  change:(t:CarTuningConfig)=>void;physics:()=>ArcadeCarPhysicsConstants;pause:(v:boolean)=>void;orbit:(angle:number|null)=>void;
  horn:()=>void;engine:()=>void;quality:(q:Quality)=>void;shake:(q:'normal'|'reduced'|'off')=>void;chaos:(c:ChaosLevel)=>void;
}){
  const panel=document.getElementById('garage-panel')!,form=document.getElementById('garage-form')!;
  const picker=document.getElementById('garage-car') as HTMLSelectElement,orbit=document.getElementById('garage-orbit') as HTMLInputElement;
  const fields=[...form.querySelectorAll<HTMLInputElement|HTMLSelectElement>('[data-tune]')];
  const stat=document.getElementById('garage-stats')!;
  for(const c of opts.cars)picker.add(new Option(c.name,c.id));
  let opened=false;
  function update(){
    const t=opts.getTuning();picker.value=opts.getCar();
    for(const f of fields){const key=f.dataset.tune as keyof CarTuningConfig,val=t[key];if(f.type==='color')f.value=String(val??(key==='paintHex'?'#d9381e':'#36b8ff'));else f.value=String(val??'');}
    (form.querySelector('[data-enable=paintHex]') as HTMLInputElement).checked=Boolean(t.paintHex);
    (form.querySelector('[data-enable=underglowHex]') as HTMLInputElement).checked=Boolean(t.underglowHex);
    const p=opts.physics();stat.textContent=`${Math.round(p.maxSpeedKmh)} كم/س · ${Math.round(p.wheelPowerKw)} kW · فرامل ${p.brakeForce.toFixed(1)} · ثبات ${p.lateralAccel.toFixed(1)}`;
  }
  function setOpen(v:boolean){
    opened=v;panel.hidden=!v;document.body.classList.toggle('garage-open',v);opts.pause(v);
    opts.orbit(v?Number(orbit.value)*Math.PI/180:null);
    if(v){update();picker.focus();}else (document.getElementById('open-garage') as HTMLButtonElement).blur();
  }
  picker.onchange=async()=>{picker.disabled=true;try{await opts.choose(picker.value);update();}finally{picker.disabled=false;}};
  for(const f of fields)f.addEventListener('input',()=>{
    const key=f.dataset.tune!,value=f.type==='range'?Number(f.value):f.value;
    const t={...opts.getTuning(),[key]:value};opts.change(sanitizeTuning(t));update();
  });
  for(const f of form.querySelectorAll<HTMLInputElement>('[data-enable]'))f.onchange=()=>{
    const k=f.dataset.enable!,color=form.querySelector<HTMLInputElement>(`[data-tune=${k}]`)!;
    opts.change(sanitizeTuning({...opts.getTuning(),[k]:f.checked?color.value:null}));update();
  };
  orbit.oninput=()=>opts.orbit(Number(orbit.value)*Math.PI/180);
  document.getElementById('open-garage')!.onclick=()=>setOpen(!opened);
  document.getElementById('close-garage')!.onclick=()=>setOpen(false);
  document.getElementById('reset-tuning')!.onclick=()=>{opts.change({...DEFAULT_CAR_TUNING});update();};
  document.getElementById('test-horn')!.onclick=opts.horn;
  document.getElementById('test-engine')!.onclick=opts.engine;
  const shake=document.getElementById('shake-setting') as HTMLSelectElement;
  try{shake.value=localStorage.getItem('ghoraz-shake')??'normal';}catch{}
  if(!shake.value)shake.value='normal';
  const applyShake=()=>{opts.shake(shake.value as 'normal'|'reduced'|'off');try{localStorage.setItem('ghoraz-shake',shake.value);}catch{}};shake.onchange=applyShake;applyShake();
  const quality=document.getElementById('quality-setting') as HTMLSelectElement,chaos=document.getElementById('chaos-setting') as HTMLSelectElement;
  try{quality.value=localStorage.getItem('ghoraz-quality')??'auto';chaos.value=localStorage.getItem('ghoraz-chaos')??'normal';}catch{}
  if(!quality.value)quality.value='auto';if(!chaos.value)chaos.value='normal';
  const apply=()=>{opts.quality(quality.value as Quality);opts.chaos(chaos.value as ChaosLevel);try{localStorage.setItem('ghoraz-quality',quality.value);localStorage.setItem('ghoraz-chaos',chaos.value);}catch{}};
  quality.onchange=chaos.onchange=apply;apply();
  addEventListener('keydown',e=>{if(e.code==='Escape'&&opened)setOpen(false);});
  return {get opened(){return opened;},update};
}
