import { startFixedLoop } from './game/fixedLoop';
import { registerSpec } from './game/specs';
import { physicsFor } from './game/vehicleProfiles';
import { Simulation } from './game/simulation';
import { createTraffic,reseedTraffic } from './game/traffic';
import { Drivetrain } from './game/drivetrain';
import { createGarage,readTuning,writeTuning } from './ui/garage';
import { isMobileDevice } from './ui/device';
import { createMobileSettings } from './ui/mobile';
import { createKeyboard } from './input/keyboard';
import { createSoundEngine } from './game/soundEngine';
import { createScene } from './render/scene';
import { CARS } from './render/library';
import { measureCars } from './render/models';
import {loadTrafficLite} from './render/trafficLite';
import { createFeedback } from './ui/feedback';
import { StartupProgress, INITIAL_ENVIRONMENT_FILES } from './ui/loading';

const el = (id: string) => document.getElementById(id)!;
const picker = el('car-picker') as HTMLSelectElement;

// اللعبة تبدأ بعربيتك و3 عربيات مرور خفيفة، والباقي يتحمّل في الخلفية
const STARTERS = ['panel-van', 'crew-van', 'passenger-van'];
const DEFAULT_CAR = 'v12-grand-tourer';
type Car = (typeof CARS)[number];

const ready = new Map<string, Promise<boolean>>();
/** يحمّل الموديل ويسجّل مقاسه مرة واحدة بس */
function prepare(car: Car, startup?: StartupProgress): Promise<boolean> {
  let p = ready.get(car.id);
  if (!p) {
    p = measureCars([car], () => {}, startup).then(usable => usable.length > 0);
    ready.set(car.id, p);
  }
  return p;
}

async function start() {
  let saved = '';
  try { saved = localStorage.getItem('car') ?? ''; } catch { /* التخزين مقفول */ }
  const byId = (id: string) => CARS.find(c => c.id === id);
  const first = byId(saved) ?? byId(DEFAULT_CAR) ?? CARS[0];
  const mobile=isMobileDevice();
  document.body.classList.toggle('mobile-device',mobile);
  if(mobile)for(const car of CARS){
    const p=physicsFor(car.id),heavy=p.massKg>5000;
    // NPC dimensions are class estimates until the selected car's GLB is measured.
    const len=heavy?Math.min(13,p.wheelbase+4):4.4,wid=heavy?2.5:1.9;
    registerSpec({id:car.id,len,wid,mass:p.massKg/1000});
  }
  const starters = [...new Set([first, ...(mobile?[]:STARTERS.map(byId))])].filter((c): c is Car => Boolean(c));

  const loading = new StartupProgress([...starters.map(c => c.id + '.glb'), ...INITIAL_ENVIRONMENT_FILES.filter(f=>!mobile||f.endsWith('_diff.jpg'))]);
  try {
    // Let the static loading screen paint before allocating the WebGL scene.
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const preparingCars = Promise.all(starters.map(c => prepare(c, loading)));
    const render = createScene(loading,mobile);
    await Promise.all([preparingCars, render.ready, loadTrafficLite(mobile)]);
    loading.preparing();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    reseedTraffic(Date.now());
    const sim = new Simulation();
    sim.traffic = createTraffic(); // المرور بيختار من اللي اتحمّل بس
    const keys = createKeyboard(), sound = createSoundEngine(), feedback = createFeedback(sound), drivetrain=new Drivetrain();
    createMobileSettings(keys.clear,v=>sim.steeringScale=v);
    let nextHud=0;
    let paused=false;let drive=drivetrain.update(0,0,0,false,1/60);let warning='',roadStatus='';let shifted=false,lifted=false;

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
      sim.setPlayerSpec(car.id);sim.tuning=readTuning(car.id);
      await render.setCar(car.url, sim.spec.len, sim.spec.wid);
      if (wanted !== car.id) return;
      try { localStorage.setItem('car', car.id); } catch { /* التخزين مقفول */ }
    };
    picker.addEventListener('change', () => void choose(byId(picker.value)));
    await choose(first);
    const garage=createGarage({cars:CARS,getCar:()=>sim.spec.id,choose:async(id)=>choose(byId(id)),getTuning:()=>sim.tuning,
      change:t=>{sim.tuning=t;writeTuning(sim.spec.id,t);},physics:()=>sim.physics,
      pause:v=>{paused=v;keys.setEnabled(!v);},orbit:render.setGarageAngle,
      horn:()=>sound.previewHorn(sim.tuning),engine:()=>sound.previewEngine(sim.tuning),quality:render.setQuality,shake:render.setShake,chaos:c=>{sim.chaos=c;}});
    el('camera-btn').onclick=render.cycleView;el('time-btn').onclick=render.cycleTime;
    // The loader stays visible until the first frame has actually rendered.
    render(sim, 0, keys.read());
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    loading.complete();

    // الباقي واحد واحد علشان ما يزحمش الشبكة، وكل ما واحد يجهز يظهر في المرور
    void (async () => {
      if(!mobile)for (const car of CARS) await prepare(car);
    })();

    const muteButton = el('mute');
    const toggleMute = () => { muteButton.textContent = sound.toggleMute() ? '🔇' : '🔊'; muteButton.blur(); };
    muteButton.onclick = toggleMute;
    addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !paused) toggleMute(); });
    el('restart').onclick = () => location.reload();

    startFixedLoop(
      dt => { if (!feedback.over&&!paused) {sim.step(keys.read(), dt);drive=drivetrain.update(sim.player.speedKmh,sim.player.throttlePedal,sim.tuning.turboLevel,sim.player.reverseEngaged,dt);shifted ||= drive.shifted;lifted ||= drive.lifted;} },
      alpha => {
        const input = keys.read();
        render(sim,paused?1:alpha,input,drive);
        const now=performance.now();if(mobile&&now<nextHud)return;nextHud=now+66;
        const live=!feedback.over&&!paused,p=sim.player;
        const audioTraffic=live?sim.traffic.map(c=>({distance:Math.hypot(c.x-p.x,c.z-p.z),pan:Math.max(-1,Math.min(1,(c.x-p.x)/12)),speed:Math.abs(c.speed)*3.6})).filter(c=>c.distance<70).sort((a,b)=>a.distance-b.distance).slice(0,3):[];
        sound.update({carId:sim.spec.id,speedKmh:live?p.speedKmh:0,throttle:live?p.throttlePedal:0,drifting:live&&sim.drifting,horn:live&&input.horn,drive:live?{...drive,shifted,lifted}:{...drive,rpm:850,boost:0,shifted:false,lifted:false},tuning:sim.tuning,inside:render.isInside(),shoulder:live&&sim.shoulder,brake:p.brakePedal,reverse:p.reverseEngaged,traffic:audioTraffic});
        shifted=lifted=false;
        if(live&&sim.warning&&sim.warning!==warning)sound.warning();warning=sim.warning;
        const nextRoadStatus=({main:'الطريق الرئيسي',return:'الاتجاه الراجع',service:'طريق الخدمات'})[sim.road]+(sim.junction==='uturn'?' · منطقة دوران':sim.junction==='service'?' · مدخل / مخرج الخدمات':'');
        if(nextRoadStatus!==roadStatus){roadStatus=nextRoadStatus;el('road-status').textContent=roadStatus;}

        el('status').textContent = [input.hazard ? 'إشارات التحذير' : '', input.handbrake ? 'فرامل اليد' : '', input.flash?'نور عالي':'', input.horn?'كلاكس':''].join(' ');
        feedback.update(sim);
        const state = input.handbrake ? 'HANDBRAKE' : sim.drifting ? 'DRIFT' : sim.player.reverseEngaged ? 'R' : 'D';
        el('gear').textContent = ({ HANDBRAKE: 'فرامل اليد', DRIFT: 'انزلاق', R: 'R', D: 'D' })[state];
        el('gear').dataset.state = state;
        el('rpm').style.width=`${Math.min(100,drive.rpm/6900*100)}%`;
        el('rpm-label').textContent=`${Math.round(drive.rpm)} RPM · ${drive.gear<0?'R':'D'+drive.gear}`;
        const blink = Math.floor(performance.now() / 350) % 2 === 0;
        el('sig-left').classList.toggle('on', blink && (input.hazard || input.signal === 1));
        el('sig-right').classList.toggle('on', blink && (input.hazard || input.signal === -1));
        const s = sim.tracker.getSnapshot();
        el('speed').textContent = String(Math.round(sim.player.speedKmh));
        el('coins').textContent = String(s.totalRunCoins);
        el('near').textContent = String(s.nearMissCoins);
        el('fast').textContent = String(s.speedCoins);
        el('drift-coins').textContent=String(s.driftCoins);
        el('combo').textContent = s.comboStreak ? `×${s.multiplier.toFixed(2)}` : '';
        el('bar').style.width = `${s.comboProgressRatio * 100}%`;
        el('combo-clock').textContent=s.comboStreak?`${s.comboTimeRemainingSeconds.toFixed(1)} ث · `:'';
      },
    );
  } catch (error) { loading.fail(error); }
}
void start();
