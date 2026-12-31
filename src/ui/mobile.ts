/** Explicit settings always win over automatic touch detection. */
export function createMobileSettings(clearInputs:()=>void,setSensitivity:(v:number)=>void) {
  const mode = document.getElementById('touch-mode-setting') as HTMLSelectElement;
  const steering = document.getElementById('steering-mode-setting') as HTMLSelectElement;
  const sensitivity=document.getElementById('steering-sensitivity') as HTMLSelectElement;
  const fullscreen = document.getElementById('mobile-fullscreen') as HTMLButtonElement;
  const coarse = matchMedia('(any-pointer: coarse)');
  const load = (id:string, allowed:string[], fallback:string) => {
    try { const value=localStorage.getItem(id); return value&&allowed.includes(value)?value:fallback; }
    catch {return fallback;}
  };
  mode.value=load('touch-mode',['auto','touch','keyboard'],'auto');
  steering.value=load('touch-steering',['arrows','wheel'],'arrows');
  sensitivity.value=load('steering-sensitivity',['normal','soft','sharp'],'normal');
  const apply=()=>{
    const touch=mode.value==='touch'||(mode.value==='auto'&&(coarse.matches||navigator.maxTouchPoints>0));
    const changed=document.body.classList.toggle('touch-mode',touch);
    document.body.classList.toggle('wheel-mode',steering.value==='wheel');
    fullscreen.hidden=!document.fullscreenEnabled;
    setSensitivity(sensitivity.value==='sharp'?1.25:sensitivity.value==='soft'?.75:1);
    return changed;
  };
  const save=()=>{try{localStorage.setItem('touch-mode',mode.value);localStorage.setItem('touch-steering',steering.value);localStorage.setItem('steering-sensitivity',sensitivity.value);}catch{}clearInputs();apply();};
  mode.addEventListener('change',save);steering.addEventListener('change',save);sensitivity.addEventListener('change',save);
  coarse.addEventListener?.('change',()=>{clearInputs();apply();});
  addEventListener('orientationchange',clearInputs);
  fullscreen.addEventListener('click',async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{/* browser can refuse fullscreen */}
  });
  apply();
}
