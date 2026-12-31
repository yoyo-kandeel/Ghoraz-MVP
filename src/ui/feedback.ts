import type { Simulation } from '../game/simulation';
import type { createSoundEngine } from '../game/soundEngine';

const TIERS = { razor: 'غرزة خطيرة!', tight: 'غرزة حلوة!', close: 'تعدية قريبة' };

function el(css: string) {
  const d = document.createElement('div');
  d.style.cssText = `position:fixed;pointer-events:none;text-shadow:0 2px 8px #000;${css}`;
  document.body.appendChild(d);
  return d;
}

export function createFeedback(sound: ReturnType<typeof createSoundEngine>) {
  const popup = el('top:22%;width:100%;text-align:center;font-size:34px;font-weight:800;color:#FFB800;opacity:0;transition:opacity .25s');
  const warn = el('top:13%;width:100%;text-align:center;font-size:24px;font-weight:800;color:#FF4D00');
  const hearts = el('top:66px;right:16px;font-size:24px');
  hearts.id = 'lives'; popup.id='drive-popup'; warn.id='drive-warning';
  let lives = 3, over = false, lastEvent: unknown = null, lastImpact = 0, safeUntil = 0, hideAt = 0;
  addEventListener('keydown', e => { if (e.code === 'Enter' && over) location.reload(); });

  function end(coins: number, passes: number) {
    over = true;
    let best = 0;
    try {
      best = Number(localStorage.getItem('best') ?? 0);
      localStorage.setItem('best', String(Math.max(best, coins)));
    } catch { /* التخزين مقفول */ }
    const panel = el('inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(9,11,16,.88);font-size:24px;pointer-events:auto;z-index:9');
    panel.innerHTML = `<b style="font-size:40px">انتهت الجولة</b>
      <div>النقاط: <bdi>${coins}</bdi></div><div>عدد الغرز: <bdi>${passes}</bdi></div>
      <div>${coins > best ? 'رقم قياسي جديد! 🏆' : `أعلى رقم: <bdi>${best}</bdi>`}</div>
      <button style="font:inherit;padding:10px 28px;border-radius:10px;cursor:pointer">العب مرة أخرى (Enter)</button>`;
    panel.querySelector('button')!.onclick = () => location.reload();
  }

  return {
    get over() { return over; },
    update(sim: Simulation) {
      const now = performance.now(), s = sim.tracker.getSnapshot();
      if (s.lastEvent && s.lastEvent !== lastEvent) {
        lastEvent = s.lastEvent;
        popup.textContent = `${TIERS[s.lastEvent.tier.id]} +${s.lastEvent.coinsEarned} (×${s.lastEvent.multiplier})`;
        popup.style.opacity = '1';
        hideAt = now + 900;
        sound.nearMiss(s.comboStreak);
      }
      if (now > hideAt) popup.style.opacity = '0';
      warn.textContent = sim.warning;
      if (sim.impact > lastImpact + 0.05 && now > safeUntil && !over) {
        lives--;
        safeUntil = now + 1500;
        sound.crash();
        if (lives === 0) end(s.totalRunCoins, s.nearMissCount);
      }
      lastImpact = sim.impact;
      hearts.textContent = '❤️'.repeat(lives);
    },
  };
}
