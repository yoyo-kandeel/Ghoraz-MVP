export type DrivingMode = 'single_player' | 'multiplayer';
export type TimeOfDay = 'night' | 'sunset' | 'day';

export interface NearMissTier {
  readonly id: 'close' | 'tight' | 'razor';
  readonly maxLateralGapMeters: number;
  readonly minSpeedKmh: number;
  readonly baseCoins: number;
  readonly comboIncrement: number;
}
export interface ArcadeCarPhysicsConstants {
  readonly maxSpeedKmh: number;
  readonly reverseMaxSpeedKmh: number;
  readonly accelerationForce: number;
  readonly brakeForce: number;
  readonly reverseForce: number;
  readonly coastDrag: number;
  readonly lateralGrip: number;
  readonly driftLateralGrip: number;
  readonly steerRateRadPerSec: number;
  readonly highSpeedSteerFactor: number;
  readonly handbrakeYawBoost: number;
  readonly handbrakeSpeedRetention: number;
  readonly collisionSpeedPenalty: number;
}
export interface NearMissAndEconomyConstants {
  readonly comboWindowSeconds: number;
  readonly maxComboMultiplier: number;
  readonly comboStepValue: number;
  readonly sameVehicleCooldownMs: number;
  readonly highSpeedThresholdKmh: number;
  readonly highSpeedCoinsPerSecond: number;
  readonly rewardedAdDoubleMultiplier: 2;
  readonly tiers: readonly NearMissTier[];
}
export interface HighwayAndSessionConstants {
  readonly laneWidthMeters: number;
  readonly laneCount: number;
  readonly defaultTrafficDensity: 'low' | 'medium' | 'high';
  readonly defaultTimeOfDay: TimeOfDay;
  readonly fixedTimestepSeconds: number;
  readonly maxFrameDeltaSeconds: number;
}

export const MVP_CAR_PHYSICS: ArcadeCarPhysicsConstants = {
  maxSpeedKmh: 245, reverseMaxSpeedKmh: 55, accelerationForce: 12, brakeForce: 48,
  reverseForce: 22, coastDrag: 0.45, lateralGrip: 9.5, driftLateralGrip: 2.6,
  steerRateRadPerSec: 2.35, highSpeedSteerFactor: 0.52, handbrakeYawBoost: 1.45,
  handbrakeSpeedRetention: 0.94, collisionSpeedPenalty: 0.45,
};

export const NEAR_MISS_ECONOMY: NearMissAndEconomyConstants = {
  comboWindowSeconds: 4.5, maxComboMultiplier: 4.0, comboStepValue: 0.25,
  sameVehicleCooldownMs: 2500, highSpeedThresholdKmh: 165,
  highSpeedCoinsPerSecond: 3, rewardedAdDoubleMultiplier: 2,
  tiers: [
    { id: 'razor', maxLateralGapMeters: 0.35, minSpeedKmh: 120, baseCoins: 35, comboIncrement: 1 },
    { id: 'tight', maxLateralGapMeters: 0.7, minSpeedKmh: 100, baseCoins: 20, comboIncrement: 1 },
    { id: 'close', maxLateralGapMeters: 1.2, minSpeedKmh: 85, baseCoins: 10, comboIncrement: 1 },
  ],
};

export const HIGHWAY_DEFAULTS: HighwayAndSessionConstants = {
  laneWidthMeters: 3.6, laneCount: 4, defaultTrafficDensity: 'medium',
  defaultTimeOfDay: 'night', fixedTimestepSeconds: 1 / 60, maxFrameDeltaSeconds: 0.05,
};

export function calculateComboMultiplier(comboStreak: number): number {
  const safe = Math.max(0, Math.floor(comboStreak));
  const raw = 1 + safe * NEAR_MISS_ECONOMY.comboStepValue;
  return Number(Math.min(NEAR_MISS_ECONOMY.maxComboMultiplier, raw).toFixed(2));
}

export function evaluateNearMissTier(lateralGapMeters: number, speedKmh: number): NearMissTier | null {
  if (lateralGapMeters < 0 || speedKmh <= 0) return null;
  for (const tier of NEAR_MISS_ECONOMY.tiers) {
    if (lateralGapMeters <= tier.maxLateralGapMeters && speedKmh >= tier.minSpeedKmh) return tier;
  }
  return null;
}

export function calculateNearMissReward(tier: NearMissTier, comboStreak: number) {
  const multiplier = calculateComboMultiplier(comboStreak);
  return { coinsEarned: Math.max(1, Math.round(tier.baseCoins * multiplier)), multiplier };
}
