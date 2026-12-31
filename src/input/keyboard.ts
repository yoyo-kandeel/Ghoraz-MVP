const DRIVE = ['KeyX', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
const deadzone = (n: number, d = .12) => Math.sign(n) * Math.max(0, (Math.abs(n) - d) / (1 - d));
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function createKeyboard() {
  const down = new Set<string>();
  const touches = new Map<number, string>();
  let signal = 0, hazard = false, enabled=true; // +1 = شمال الشاشة
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-drive]'));
  const wheel = document.getElementById?.('touch-wheel');
  let wheelPointer:number|null=null, wheelSteer=0;
  const resetWheel=()=>{wheelPointer=null;wheelSteer=0;wheel?.style.setProperty('--wheel-angle','0deg');};
  const toggle = (code:string) => {
    if(code==='KeyQ')signal=signal===1?0:1;
    else if(code==='KeyE')signal=signal===-1?0:-1;
    else if(code==='KeyZ')hazard=!hazard;
    else return false;
    for(const b of buttons) {
      const active=b.dataset.drive==='KeyQ'?signal===1:b.dataset.drive==='KeyE'?signal===-1:b.dataset.drive==='KeyZ'?hazard:null;
      if(active!==null){b.classList.toggle('active',active);b.setAttribute?.('aria-pressed',String(active));}
    }
    return true;
  };
  const clear = () => {
    down.clear(); touches.clear(); resetWheel();
    for (const b of buttons) b.classList.remove('pressed');
  };
  addEventListener('keydown', e => {
    if(!enabled)return;
    if (DRIVE.includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      toggle(e.code);
    }
    if (e.code === 'KeyR' && !e.repeat) location.reload();
    down.add(e.code);
  });
  addEventListener('keyup', e => down.delete(e.code));
  addEventListener('blur', clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  for (const button of buttons) {
    const code = button.dataset.drive!;
    button.addEventListener('pointerdown', e => {
      if(!enabled)return;
      e.preventDefault();
      if(toggle(code))return;
      button.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, code);
      button.classList.add('pressed');
    });
    const release = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      button.classList.toggle('pressed', [...touches.values()].includes(code));
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }
  if(wheel){
    const position=(e:PointerEvent)=>{
      const r=wheel.getBoundingClientRect();
      wheelSteer=Math.max(-1,Math.min(1,(r.left+r.width/2-e.clientX)/(r.width*.36)));
      wheel.style.setProperty('--wheel-angle',(-wheelSteer*110)+'deg');
    };
    wheel.addEventListener('pointerdown',e=>{if(!enabled||wheelPointer!==null)return;e.preventDefault();wheelPointer=e.pointerId;wheel.setPointerCapture(e.pointerId);position(e);});
    wheel.addEventListener('pointermove',e=>{if(e.pointerId===wheelPointer)position(e);});
    for(const type of ['pointerup','pointercancel','lostpointercapture'] as const)wheel.addEventListener(type,e=>{if(e.pointerId===wheelPointer)resetWheel();});
  }
  const held = (code: string) => down.has(code) || [...touches.values()].includes(code);
  const on = (a: string, b: string) => Number(held(a) || held(b));
  return {
    clear,
    setEnabled:(v:boolean)=>{enabled=v;if(!v)clear();},
    read: () => {
      const pad = enabled && document.hasFocus() && !document.hidden
        ? Array.from(navigator.getGamepads?.() ?? []).find(p => p?.connected && p.mapping === 'standard')
        : undefined;
      const keySteer = on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight');
      return {
        throttle: Math.max(on('KeyW', 'ArrowUp'), clamp01(pad?.buttons[7]?.value ?? 0)),
        brake: Math.max(on('KeyS', 'ArrowDown'), clamp01(pad?.buttons[6]?.value ?? 0)),
        reverse: Math.max(Number(held('KeyX')),clamp01(pad?.buttons[1]?.value ?? 0)),
        legacyBrakeReverse: down.has('KeyS') || down.has('ArrowDown') || Boolean(pad?.buttons[6]?.value),
        steer: keySteer || wheelSteer || -deadzone(pad?.axes[0] ?? 0) || 0,
        handbrake: held('Space') || Boolean(pad?.buttons[0]?.pressed),
        flash: held('KeyF'), horn: held('KeyH'), rearLook:held('KeyB'), signal, hazard,
      };
    },
  };
}
