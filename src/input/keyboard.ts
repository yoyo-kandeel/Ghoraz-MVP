const DRIVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

export function createKeyboard() {
  const down = new Set<string>();
  let signal = 0, hazard = false; // +1 = شمال الشاشة
  addEventListener('keydown', e => {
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
  addEventListener('blur', () => down.clear());
  const on = (a: string, b: string) => Number(down.has(a) || down.has(b));
  return {
    read: () => ({
      throttle: on('KeyW', 'ArrowUp'), brake: on('KeyS', 'ArrowDown'),
      steer: on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight'),
      handbrake: down.has('Space'), flash: down.has('KeyF'), horn: down.has('KeyH'), signal, hazard,
    }),
  };
}
