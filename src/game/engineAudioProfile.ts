/** Class-dependent engine voice and sample crossfade; deliberately not manufacturer telemetry. */
export function engineProfile(id:string){
  if(id.includes('v12'))return {cylinders:12,pitch:.93,weight:.92};
  if(id.includes('supercar'))return {cylinders:8,pitch:1.13,weight:.85};
  if(/bus|truck|tractor/.test(id))return {cylinders:6,pitch:.66,weight:1.35};
  if(/van/.test(id))return {cylinders:4,pitch:.79,weight:.85};
  return {cylinders:6,pitch:.97,weight:1};
}
export function sampleMix(rpm:number,throttle:number){
  const v=Math.max(0,Math.min(2,(rpm-850)/1900));
  const a=Math.floor(v),t=v-a;
  const w=[0,0,0];w[a]=Math.cos(t*Math.PI/2);if(a<2)w[a+1]=Math.sin(t*Math.PI/2);
  return w.map(x=>x*(.30+.70*Math.max(0,Math.min(1,throttle))));
}
