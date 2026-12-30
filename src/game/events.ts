import { rand, type TrafficCar } from './traffic';

/** أحداث عشوائية على عربيات موجودة، ويرجع رسالة التحذير للاعب */
export function createEvents() {
  let timer = 8;
  return (cars: TrafficCar[], playerZ: number, dt: number): string => {
    timer -= dt;
    if (timer <= 0) {
      timer = 9 + rand() * 9;
      const far = cars.filter(c => !c.event && !c.crashed && c.signal === 0 && c.z - playerZ > 130);
      const car = far[Math.floor(rand() * far.length)];
      if (car) {
        const kind = (['broken', 'brake', 'wrong'] as const)[Math.floor(rand() * 3)];
        car.event = kind;
        car.think = Infinity;          // مش هيغير حارة من نفسه
        car.left = 3;
        car.normal = car.cruise;
        car.cruise = kind === 'broken' ? 0 : kind === 'brake' ? 7 : -18;
        if (kind === 'wrong') {
          car.speed = car.cruise;
          car.yaw = car.pyaw = Math.PI;
          car.signal = 0;
          car.from = car.lane;
          car.lateralSpeed = 0;
        }
      }
    }
    let warning = '';
    for (const car of cars) {
      if (car.event === 'brake' && car.speed < 9 && (car.left -= dt) <= 0) {
        car.event = undefined;
        car.cruise = car.normal;
        car.think = 4;
      }
      if (car.event === 'wrong' && !car.crashed) {
        // يهرب من العربيات اللي في وشه
        const blocked = (lane: number) => cars.some(o => o !== car && (o.lane === lane || o.from === lane) && car.z - o.z > -12 && car.z - o.z < 50);
        if (blocked(car.lane)) {
          const free = [0, 1, 2, 3].filter(l => !blocked(l)).sort((a, b) => Math.abs(a - car.lane) - Math.abs(b - car.lane))[0];
          if (free !== undefined) car.lane = car.from = free;
        }
      }
      const ahead = car.z - playerZ;
      if (ahead > 0 && ahead < 140) {
        if (car.event === 'wrong') warning = 'خلي بالك! عربية ماشية عكس الاتجاه';
        else if (car.event === 'broken' && !warning) warning = 'عربية عطلانة قدامك';
      }
    }
    return warning;
  };
}
