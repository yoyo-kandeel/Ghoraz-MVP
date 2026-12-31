import { HIGHWAY_DEFAULTS } from './constants';

export function startFixedLoop(step: (dt: number) => void, render: (alpha: number) => void) {
  const { fixedTimestepSeconds: DT } = HIGHWAY_DEFAULTS;
  const MAX=.25; // bounded catch-up preserves real-time driving even at 5–8 fps
  let last: number | null = null;
  let acc = 0;
  const frame = (now: number) => {
    // سقف فرق الفريمات يمنع "دوامة الموت" بعد تعليق التبويب
    acc += last === null ? 0 : Math.min((now - last) / 1000, MAX);
    last = now;
    if(document.hidden){acc=0;requestAnimationFrame(frame);return;}
    while (acc >= DT) { step(DT); acc -= DT; }
    render(acc / DT);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
