export type ExhaustProfileId = "stock" | "sport" | "race_burble";
export type HornPresetId = "standard" | "sport_twin" | "classic" | "air_horn";

export interface CarTuningConfig {
  turboLevel: 0 | 1 | 2 | 3;
  performanceLevel: 1 | 2 | 3 | 4 | 5;
  brakesLevel: 1 | 2 | 3 | 4 | 5;
  handlingLevel: 1 | 2 | 3 | 4 | 5;
  paintHex: string;
  rimStyleId: "stock_5spoke" | "mesh_pro" | "drift_dish" | "aero_dark";
  underglowHex: string | null;
  exhaustProfile: ExhaustProfileId;
  hornPreset: HornPresetId;
}

export const DEFAULT_CAR_TUNING: CarTuningConfig = {
  turboLevel: 1,
  performanceLevel: 1,
  brakesLevel: 1,
  handlingLevel: 1,
  paintHex: "#d9381e",
  rimStyleId: "stock_5spoke",
  underglowHex: null,
  exhaustProfile: "stock",
  hornPreset: "standard",
};