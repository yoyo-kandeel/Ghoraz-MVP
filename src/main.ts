import { startFixedLoop } from './game/fixedLoop';
import { Simulation } from './game/simulation';
import { createTraffic } from './game/traffic';
import { createKeyboard } from './input/keyboard';
import { createSoundEngine } from './game/soundEngine';
import { createScene } from './render/scene';
import { CARS } from './render/library';
import { measureCars } from './render/models';
import { createFeedback } from './ui/feedback';

const el = (id: string) => document.getElementById(id)!;
const picker = el('car-picker') as HTMLSelectElement;

// اللعبة تبدأ بعربيتك و3 عربيات مرور خفيفة، والباقي يتحمّل في الخلفية
const STARTERS = ['panel-van', 'crew-van', 'passenger-van'];
const DEFAULT_CAR = 'v12-grand-tourer';
type Car = (typeof CARS)[number];

const ready = new Map<string, Promise<boolean>>();
/** يحمّل الموديل ويسجّل مقاسه مرة واحدة بس */
function prepare(car: Car): Promise<boolean> {
  let p = ready.get(car.id);
  if (!p) {
    p = measureCars([car], () => {}).then(usable => usable.length > 0);
    ready.set(car.id, p);
  }
  return p;
}

async function start() {
  let saved = '';
  try { saved = localStorage.getItem('car') ?? ''; } catch { /* التخزين مقفول */ }
  const byId = (id: string) => CARS.find(c => c.id === id);
  const first = byId(saved) ?? byId(DEFAULT_CAR) ?? CARS[0];
  const starters = [...new Set([first, ...STARTERS.map(byId)])].filter((c): c is Car => Boolean(c));

  const loading = document.createElement('div');
  loading.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;font-size:26px;background:#0b0e1c;z-index:5';
  document.body.appendChild(loading);
  let done = 0;
  const show = () => { loading.textContent = `جاري التحميل ${done} / ${starters.length}`; };
  show();
  await Promise.all(starters.map(c => prepare(c).then(() => { done++; show(); })));
  loading.remove();

  const sim = new Simulation();
  sim.traffic = createTraffic(); // المرور بيختار من اللي اتحمّل بس
  const keys = createKeyboard(), sound = createSoundEngine(), feedback = createFeedback(sound), render = createScene();

  for (const c of CARS) picker.add(new Option(c.name, c.id));
  picker.hidden = CARS.length === 0;
  let wanted = '';
  const choose = async (car: Car | undefined) => {
    if (!car) return;
    wanted = car.id;
    picker.value = car.id;
    picker.blur();
    const ok = await prepare(car);
    if (!ok || wanted !== car.id) return; // اختار عربية تانية وهي بتتحمّل
    sim.setPlayerSpec(car.id);
    render.setCar(car.url, sim.spec.len, sim.spec.wid);
    try { localStorage.setItem('car', car.id); } catch { /* التخزين مقفول */ }
  };
  picker.addEventListener('change', () => void choose(byId(picker.value)));
  void choose(first);

  // الباقي واحد واحد علشان ما يزحمش الشبكة، وكل ما واحد يجهز يظهر في المرور
  void (async () => {
    for (const car of CARS) await prepare(car);
  })();

  const muteButton = el('mute');
  const toggleMute = () => { muteButton.textContent = sound.toggleMute() ? '🔇' : '🔊'; muteButton.blur(); };
  muteButton.onclick = toggleMute;
  addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat) toggleMute(); });
  el('restart').onclick = () => location.reload();

  startFixedLoop(
    dt => { if (!feedback.over) sim.step(keys.read(), dt); },
    alpha => {
      const input = keys.read();
      render(sim, alpha, input);
      const live = !feedback.over;
      sound.update({ speedKmh: sim.player.speedKmh, throttle: live ? input.throttle : 0, drifting: live && sim.drifting, horn: live && input.horn });
      el('status').textContent = [input.hazard ? '⚠ HAZARD' : '', input.handbrake ? '(P) HANDBRAKE' : ''].join(' ');
      feedback.update(sim);
      const state = input.handbrake ? 'HANDBRAKE' : sim.drifting ? 'DRIFT' : sim.player.isReversing ? 'R' : 'D';
      el('gear').textContent = state;
      el('gear').dataset.state = state;
      el('rpm').style.width = `${20 + ((sim.player.speedKmh % 55) / 55) * 80}%`;
      const blink = Math.floor(performance.now() / 350) % 2 === 0;
      el('sig-left').classList.toggle('on', blink && (input.hazard || input.signal === 1));
      el('sig-right').classList.toggle('on', blink && (input.hazard || input.signal === -1));
      const s = sim.tracker.getSnapshot();
      el('speed').textContent = String(Math.round(sim.player.speedKmh));
      el('coins').textContent = String(s.totalRunCoins);
      el('near').textContent = String(s.nearMissCoins);
      el('fast').textContent = String(s.speedCoins);
      el('combo').textContent = s.comboStreak ? `×${s.multiplier.toFixed(2)}` : '';
      el('bar').style.width = `${s.comboProgressRatio * 100}%`;
    },
  );
}
void start();
