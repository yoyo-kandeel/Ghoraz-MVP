import { MVP_CAR_PHYSICS, type ArcadeCarPhysicsConstants } from './constants';

type Tune = readonly [mass: number, power: number, traction: number, brake: number, speed: number, wheelbase: number, lateral: number];
/** Estimated class characteristics, not manufacturer-specific telemetry. Power is at wheels (kW). */
const profiles: Record<string, Tune> = {
  'flagship-luxury-saloon': [1950, 235, 4.8, 8.8, 245, 2.95, 4.0],
  'v12-grand-tourer': [1850, 325, 6.0, 9.5, 265, 2.75, 4.5],
  'mid-engine-supercar': [1550, 390, 7.2, 10, 285, 2.65, 5.0],
  'desert-performance-pickup': [2600, 250, 4.1, 7.8, 190, 3.5, 3.3],
  'luxury-crew-cab-pickup': [2500, 190, 3.7, 7.8, 180, 3.6, 3.2],
  'crew-van': [2300, 120, 2.7, 7.2, 165, 3.2, 2.8],
  'high-roof-van': [3300, 105, 2.1, 6.8, 145, 3.8, 2.5],
  'panel-van': [2900, 110, 2.3, 7.0, 155, 3.5, 2.6],
  'passenger-van': [2900, 125, 2.5, 7.2, 160, 3.5, 2.7],
  'vip-luxury-van': [3000, 155, 3.0, 7.4, 175, 3.5, 2.8],
  'airport-apron-bus': [12000, 160, 1.25, 5.2, 80, 7.0, 1.8],
  'city-bus': [12500, 220, 1.5, 5.8, 100, 5.9, 2.0],
  'double-decker-bus': [15000, 240, 1.35, 5.5, 100, 5.5, 1.7],
  'open-top-tour-bus': [13000, 210, 1.3, 5.5, 100, 5.4, 1.8],
  'box-truck': [6500, 145, 1.8, 6.0, 120, 3.9, 2.3],
  'refrigerated-truck': [10000, 190, 1.5, 5.8, 110, 4.8, 2.0],
  'long-nose-truck': [9500, 290, 1.8, 6.0, 125, 4.5, 2.1],
  'tractor-unit': [8000, 300, 2.0, 6.2, 125, 3.6, 2.2],
};
export function physicsFor(id: string): ArcadeCarPhysicsConstants {
  const p = profiles[id];
  if (!p) return MVP_CAR_PHYSICS;
  const [massKg, wheelPowerKw, tractionAccel, brakeForce, maxSpeedKmh, wheelbase, lateralAccel] = p;
  return { ...MVP_CAR_PHYSICS, massKg, wheelPowerKw, tractionAccel, brakeForce, maxSpeedKmh, wheelbase, lateralAccel,
    aeroDrag: massKg > 5000 ? .00010 : massKg > 2200 ? .00028 : .00024,
    reverseMaxSpeedKmh: massKg > 5000 ? 20 : 35 };
}
