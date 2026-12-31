/** المقاسات بالمتر والوزن بالطن، وبتتقاس من الموديلات نفسها وقت التحميل */
export interface CarSpec { id: string; len: number; wid: number; mass: number }
export const SPECS: CarSpec[] = [{ id: 'basic', len: 4.4, wid: 1.9, mass: 1.5 }];

export function registerSpec(spec: CarSpec): void {
  if (SPECS[0]?.id === 'basic') SPECS.length = 0;
  const i=SPECS.findIndex(c=>c.id===spec.id);if(i>=0)SPECS[i]=spec;else SPECS.push(spec);
}
export const specOf = (id: string): CarSpec => SPECS.find(c => c.id === id) ?? { id, len: 4.4, wid: 1.9, mass: 1.5 };
