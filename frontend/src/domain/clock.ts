// src/domain/clock.ts
// Injected clock so expiry/TTL logic is deterministic in tests.

export interface Clock {
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };
export const fixedClock = (time: number): Clock => ({ now: () => time });
