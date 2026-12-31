/** Road-relative simulation coordinates: x is lateral offset, z is distance along the
 * generated highway. Rendering uses exactly this centerline; no Three.js dependency. */
export type RoadId = 'main' | 'return' | 'service';
export const ROAD_HALF = 7.2;
export const ROADS = {
  main: { center: 0, lanes: 4, direction: 1, half: ROAD_HALF, limit: 285 },
  return: { center: 24, lanes: 4, direction: -1, half: ROAD_HALF, limit: 285 },
  service: { center: -22, lanes: 2, direction: 1, half: 3.6, limit: 65 },
} as const;
export const ROAD_IDS: RoadId[] = ['main', 'return', 'service'];
const mod = (x: number, n: number) => ((x % n) + n) % n;
export const centerline = (z: number) => 19 * Math.sin(z / 145) + 6 * Math.sin(z / 57);
export const tangent = (z: number) => Math.atan(19 / 145 * Math.cos(z / 145) + 6 / 57 * Math.cos(z / 57));
export const projectX = (x: number, z: number, origin: number) => x + centerline(z) - centerline(origin);
export const laneCenter = (route: RoadId, lane: number) => ROADS[route].center - ROADS[route].half + 3.6 * (lane + .5);
export const routeAt = (x: number): RoadId => ROAD_IDS.reduce((a,b) => Math.abs(x-ROADS[a].center)<Math.abs(x-ROADS[b].center)?a:b);
export const junctionDistance = (z: number, offset: number) => mod(z - offset + 400, 800) - 400;
export const junctionAt = (z: number): 'uturn' | 'service' | null =>
  Math.abs(junctionDistance(z, 240)) < 28 ? 'uturn' : Math.abs(junctionDistance(z, 620)) < 32 ? 'service' : null;
export type Band = { min: number; max: number };
export function driveBands(z: number): Band[] {
  const main = {min:-8,max:8}, back = {min:16,max:32}, service={min:-26.4,max:-17.6};
  const j = junctionAt(z);
  return j === 'uturn' ? [service,{min:main.min,max:back.max}]
    : j === 'service' ? [{min:service.min,max:main.max},back] : [service,main,back];
}
/** Prevent driving through median barriers anywhere except signed connector openings. */
export function constrainRoad(x: number, previousX: number, z: number, halfWidth: number, previousZ = z): number {
  const bands = driveBands(z).map(b=>({min:b.min+halfWidth,max:b.max-halfWidth}));
  const continuous = bands.find(b=>previousX>=b.min && previousX<=b.max);
  if (continuous) return Math.max(continuous.min, Math.min(continuous.max,x));
  const previous = driveBands(previousZ).find(b=>previousX>=b.min&&previousX<=b.max);
  const eligible = previous ? bands.filter(b=>b.max>=previous.min && b.min<=previous.max) : bands;
  const nearest = (eligible.length?eligible:bands).reduce((a,b)=>Math.abs(Math.max(a.min,Math.min(a.max,previousX))-previousX)<Math.abs(Math.max(b.min,Math.min(b.max,previousX))-previousX)?a:b);
  return Math.max(nearest.min, Math.min(nearest.max,x));
}
