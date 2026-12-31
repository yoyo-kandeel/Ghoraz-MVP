import {
  NEAR_MISS_ECONOMY, calculateComboMultiplier, calculateNearMissReward, evaluateNearMissTier,
  type NearMissAndEconomyConstants, type NearMissTier,
} from './constants';

export interface TrafficVehicleSample {
  readonly id: string;
  readonly lateralGapMeters: number;
  readonly isPassComplete: boolean;
  readonly collided: boolean;
}
export interface NearMissEvent {
  readonly vehicleId: string;
  readonly tier: NearMissTier;
  readonly coinsEarned: number;
  readonly multiplier: number;
  readonly comboStreak: number;
  readonly comboTimeRemainingSeconds: number;
}
export interface NearMissTrackerSnapshot {
  readonly totalRunCoins: number;
  readonly nearMissCoins: number;
  readonly speedCoins: number;
  readonly driftCoins: number;
  readonly nearMissCount: number;
  readonly comboStreak: number;
  readonly multiplier: number;
  readonly comboTimeRemainingSeconds: number;
  readonly comboProgressRatio: number;
  readonly lastEvent: NearMissEvent | null;
}

export class NearMissTracker {
  private readonly economy: NearMissAndEconomyConstants;
  private nearMissCoins = 0;
  private speedCoins = 0;
  private driftCoins = 0;
  private driftTime = 0;
  private driftRemainder = 0;
  private speedCoinRemainder = 0;
  private nearMissCount = 0;
  private comboStreak = 0;
  private comboTimeRemainingSeconds = 0;
  private lastEvent: NearMissEvent | null = null;
  private readonly vehicleCooldownsMs = new Map<string, number>();
  private elapsedClockMs = 0;

  constructor(economy: NearMissAndEconomyConstants = NEAR_MISS_ECONOMY) {
    this.economy = economy;
  }

  public resetRun(): void {
    this.nearMissCoins = 0;
    this.speedCoins = 0;
    this.driftCoins = this.driftTime = this.driftRemainder = 0;
    this.speedCoinRemainder = 0;
    this.nearMissCount = 0;
    this.resetCombo();
    this.lastEvent = null;
    this.vehicleCooldownsMs.clear();
    this.elapsedClockMs = 0;
  }

  public update(dtSeconds: number, speedKmh: number): void {
    const dt = Math.max(0, Math.min(dtSeconds, 0.05));
    if (dt === 0) return;
    this.elapsedClockMs += dt * 1000;
    for (const [id, expireAt] of this.vehicleCooldownsMs.entries()) {
      if (expireAt <= this.elapsedClockMs) this.vehicleCooldownsMs.delete(id);
    }
    if (this.comboTimeRemainingSeconds > 0) {
      this.comboTimeRemainingSeconds = Math.max(0, this.comboTimeRemainingSeconds - dt);
      if (this.comboTimeRemainingSeconds === 0) this.resetCombo();
    }
    if (speedKmh >= this.economy.highSpeedThresholdKmh) {
      this.speedCoinRemainder += this.economy.highSpeedCoinsPerSecond * dt;
      const whole = Math.floor(this.speedCoinRemainder);
      this.speedCoins += whole;
      this.speedCoinRemainder -= whole;
    }
  }

  /** Reward a sustained, measured slide, not merely holding the handbrake. */
  public updateDrift(dtSeconds:number, speedKmh:number, slip:number, collided:boolean):void {
    const dt=Math.max(0,Math.min(.05,dtSeconds));
    if(collided||speedKmh<45||slip<.20||slip>1.15){this.driftTime=0;this.driftRemainder=0;return;}
    this.driftTime+=dt;
    if(this.driftTime<.7)return;
    this.driftRemainder+=dt*2;
    const whole=Math.floor(this.driftRemainder);
    this.driftCoins+=whole;this.driftRemainder-=whole;
  }

  public evaluateTrafficSamples(
    samples: readonly TrafficVehicleSample[], playerSpeedKmh: number
  ): NearMissEvent[] {
    const events: NearMissEvent[] = [];
    for (const sample of samples) {
      if (sample.collided) { this.onCollision(); continue; }
      if (!sample.isPassComplete) continue;
      if ((this.vehicleCooldownsMs.get(sample.id) ?? 0) > this.elapsedClockMs) continue;
      const tier = evaluateNearMissTier(sample.lateralGapMeters, playerSpeedKmh);
      if (!tier) continue;
      this.vehicleCooldownsMs.set(sample.id, this.elapsedClockMs + this.economy.sameVehicleCooldownMs);

      const reward = calculateNearMissReward(tier, this.comboStreak);
      this.nearMissCoins += reward.coinsEarned;
      this.nearMissCount += 1;
      this.comboStreak += tier.comboIncrement;
      this.comboTimeRemainingSeconds = this.economy.comboWindowSeconds;

      const event: NearMissEvent = {
        vehicleId: sample.id, tier,
        coinsEarned: reward.coinsEarned, multiplier: reward.multiplier,
        comboStreak: this.comboStreak,
        comboTimeRemainingSeconds: this.comboTimeRemainingSeconds,
      };
      this.lastEvent = event;
      events.push(event);
    }
    return events;
  }

  public onCollision(): void {
    this.resetCombo();
  }

  public getSnapshot(): NearMissTrackerSnapshot {
    const window = Math.max(0.001, this.economy.comboWindowSeconds);
    return {
      totalRunCoins: this.nearMissCoins + this.speedCoins + this.driftCoins,
      driftCoins: this.driftCoins,
      nearMissCoins: this.nearMissCoins,
      speedCoins: this.speedCoins,
      nearMissCount: this.nearMissCount,
      comboStreak: this.comboStreak,
      multiplier: calculateComboMultiplier(this.comboStreak),
      comboTimeRemainingSeconds: Number(this.comboTimeRemainingSeconds.toFixed(1)),
      comboProgressRatio: Math.min(1, this.comboTimeRemainingSeconds / window),
      lastEvent: this.lastEvent,
    };
  }

  private resetCombo(): void {
    this.comboStreak = 0;
    this.comboTimeRemainingSeconds = 0;
  }
}
