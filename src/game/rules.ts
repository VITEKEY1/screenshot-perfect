export type Language = "en" | "tr";
export type MetaKey = "attack" | "health" | "magnet" | "gold";
export type Upgrade = "projectile" | "rate" | "aura" | "pierce" | "speed" | "heal";
export interface Save {
  gold: number;
  best: number;
  language: Language;
  muted: boolean;
  chestAt: number;
  meta: Record<MetaKey, number>;
}
export const initialSave: Save = {
  gold: 0,
  best: 0,
  language: "en",
  muted: false,
  chestAt: 0,
  meta: { attack: 0, health: 0, magnet: 0, gold: 0 },
};
export const CHEST_GOLD = 250;
export const CHEST_COOLDOWN = 300_000;
export const REVIVE_SECONDS = 5;
export const AD_SECONDS = 2;
export const metaCost = (level: number) => 100 + level * 75;
export const bossWave = (wave: number) => wave > 0 && wave % 3 === 0;
export const reviveHealth = (max: number) => max * 0.5;
export const startingHealth = (level: number) => 100 + level * 20;
export const upgradedFireRate = (rate: number) => rate * 1.2;
export const addedProjectile = (count: number) => count + 1;
export const collectedGold = (gold: number, doubled: boolean) => gold * (doubled ? 2 : 1);
export function buyMeta(save: Save, key: MetaKey): Save {
  const cost = metaCost(save.meta[key]);
  if (save.gold < cost) return save;
  return { ...save, gold: save.gold - cost, meta: { ...save.meta, [key]: save.meta[key] + 1 } };
}
export function loadSave(): Save {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem("void-knight-save") ?? "null");
    if (!raw || typeof raw !== "object") return { ...initialSave, meta: { ...initialSave.meta } };
    const s = raw as Partial<Save>;
    const clean = (v: unknown) =>
      typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
    return {
      gold: clean(s.gold),
      best: clean(s.best),
      language: s.language === "tr" ? "tr" : "en",
      muted: s.muted === true,
      chestAt: clean(s.chestAt),
      meta: {
        attack: clean(s.meta?.attack),
        health: clean(s.meta?.health),
        magnet: clean(s.meta?.magnet),
        gold: clean(s.meta?.gold),
      },
    };
  } catch {
    return { ...initialSave, meta: { ...initialSave.meta } };
  }
}
export const upgrades: Upgrade[] = ["projectile", "rate", "aura", "pierce", "speed", "heal"];
export function choices(): Upgrade[] {
  return [...upgrades].sort(() => Math.random() - 0.5).slice(0, 3);
}
