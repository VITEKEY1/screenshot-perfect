import { describe, expect, it } from "vitest";
import {
  AD_SECONDS,
  CHEST_GOLD,
  REVIVE_SECONDS,
  addedProjectile,
  bossWave,
  reviveHealth,
  initialSave,
  buyMeta,
  collectedGold,
  upgradedFireRate,
} from "./rules";
describe("requested game rules", () => {
  it("increases fire rate by 20 percent", () => {
    expect(upgradedFireRate(2)).toBe(2.4);
  });
  it("adds one projectile per upgrade", () => {
    expect(addedProjectile(3)).toBe(4);
  });
  it("doubles collected run gold only after the reward", () => {
    expect(collectedGold(37, true)).toBe(74);
    expect(collectedGold(37, false)).toBe(37);
  });
  it("spawns a boss every 3 waves", () => {
    expect([1, 2, 3, 4, 5, 6].filter(bossWave)).toEqual([3, 6]);
  });
  it("revives with 50 percent health", () => {
    expect(reviveHealth(140)).toBe(70);
  });
  it("offers 250 gold in the free chest", () => {
    expect(CHEST_GOLD).toBe(250);
  });
  it("offers a 5 second second chance", () => {
    expect(REVIVE_SECONDS).toBe(5);
  });
  it("simulates a 2 second rewarded ad", () => {
    expect(AD_SECONDS).toBe(2);
  });
  it("cannot buy upgrades without gold", () => {
    expect(buyMeta(initialSave, "attack")).toBe(initialSave);
  });
  it("deducts a purchase and increases just the chosen upgrade", () => {
    const s = buyMeta({ ...initialSave, gold: 250 }, "attack");
    expect(s.gold).toBe(150);
    expect(s.meta).toEqual({ attack: 1, health: 0, magnet: 0, gold: 0 });
  });
});
