const DRIVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
const deadzone = (n: number, d = .12) => Math.sign(n) * Math.max(0, (Math.abs(n) - d) / (1 - d));
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function createKeyboard() {
  const down = new Set<string>();
  const touches = new Map<number, string>();
  let signal = 0, hazard = false, enabled=true; // +1 = شمال الشاشة
  const clear = () => {
    down.clear(); touches.clear();
    for (const b of document.querySelectorAll('[data-drive]')) b.classList.remove('pressed');
  };
  addEventListener('keydown', e => {
    if(!enabled)return;
    if (DRIVE.includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'KeyQ') signal = signal === 1 ? 0 : 1;
      if (e.code === 'KeyE') signal = signal === -1 ? 0 : -1;
      if (e.code === 'KeyZ') hazard = !hazard;
    }
    if (e.code === 'KeyR' && !e.repeat) location.reload();
    down.add(e.code);
  });
  addEventListener('keyup', e => down.delete(e.code));
  addEventListener('blur', clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-drive]')) {
    const code = button.dataset.drive!;
    button.addEventListener('pointerdown', e => {
      if(!enabled)return;
      e.preventDefault();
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
  const held = (code: string) => down.has(code) || [...touches.values()].includes(code);
  const on = (a: string, b: string) => Number(held(a) || held(b));
  return {
    setEnabled:(v:boolean)=>{enabled=v;if(!v)clear();},
    read: () => {
      const pad = enabled && document.hasFocus() && !document.hidden
        ? Array.from(navigator.getGamepads?.() ?? []).find(p => p?.connected && p.mapping === 'standard')
        : undefined;
      const keySteer = on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight');
      return {
        throttle: Math.max(on('KeyW', 'ArrowUp'), clamp01(pad?.buttons[7]?.value ?? 0)),
        brake: Math.max(on('KeyS', 'ArrowDown'), clamp01(pad?.buttons[6]?.value ?? 0)),
        steer: keySteer || -deadzone(pad?.axes[0] ?? 0) || 0,
        handbrake: held('Space') || Boolean(pad?.buttons[0]?.pressed),
        flash: held('KeyF'), horn: held('KeyH'), signal, hazard,
      };
    },
  };
}
