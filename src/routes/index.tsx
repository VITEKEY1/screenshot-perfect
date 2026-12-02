import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  Crosshair,
  Shield,
  Magnet,
  Coins,
  Volume2,
  VolumeX,
  Play,
  Pause,
  ChevronRight,
  Gift,
  Trophy,
  Zap,
  Heart,
  ChevronsRight,
  Plus,
  Flame,
  Radio,
  Skull,
  RotateCcw,
  Target,
  Video,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import heroAsset from "@/assets/void-knight.asset.json";
import { copy } from "@/game/copy";
import { GameAudio } from "@/game/audio";
import {
  AD_SECONDS,
  CHEST_COOLDOWN,
  CHEST_GOLD,
  REVIVE_SECONDS,
  buyMeta,
  choices,
  collectedGold,
  initialSave,
  loadSave,
  metaCost,
  type MetaKey,
  type Save,
  type Upgrade,
} from "@/game/rules";
import type { Arena, Stats } from "@/game/engine";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Void Knight — Roguelike Survival" },
      {
        name: "description",
        content:
          "Deploy your cyber-knight into a relentless sci-fi arena. Survive enemy waves, defeat behemoths, and build your own arsenal in this touch-first roguelike.",
      },
      { property: "og:title", content: "Void Knight — Roguelike Survival" },
      {
        property: "og:description",
        content:
          "One knight. Endless enemies. A touch-first sci-fi survival game with evolving weapons and permanent upgrades.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});
type View = "lobby" | "battle" | "upgrade" | "pause" | "revive" | "over";
const icons = { attack: Crosshair, health: Shield, magnet: Magnet, gold: Coins };
const upgradeIcons = {
  projectile: Plus,
  rate: ChevronsRight,
  aura: Zap,
  pierce: Target,
  speed: Flame,
  heal: Heart,
};
const formatTime = (seconds: number) =>
  `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
const emptyStats: Stats = {
  hp: 100,
  maxHp: 100,
  xp: 0,
  xpMax: 7,
  level: 1,
  wave: 1,
  kills: 0,
  gold: 0,
  time: 0,
  bossHp: 0,
  bossMax: 0,
  warning: false,
};
function Meter({ value, max, className = "" }: { value: number; max: number; className?: string }) {
  return (
    <div
      className={`meter ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      style={{ "--fill": `${Math.min(100, Math.max(0, (value / max) * 100))}%` } as CSSProperties}
    >
      <i />
    </div>
  );
}
function Index() {
  const [save, setSave] = useState<Save>(initialSave);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>("lobby");
  const [session, setSession] = useState(0);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [cards, setCards] = useState<Upgrade[]>([]);
  const [countdown, setCountdown] = useState(REVIVE_SECONDS);
  const [ad, setAd] = useState(false);
  const [adProgress, setAdProgress] = useState(0);
  const [doubled, setDoubled] = useState(false);
  const [now, setNow] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const arena = useRef<Arena | null>(null);
  const audio = useRef<GameAudio | null>(null);
  const adReward = useRef<(() => void) | null>(null);
  const revived = useRef(false);
  const startSave = useRef(save);
  const t = copy[save.language];
  const remaining = Math.max(0, Math.ceil((save.chestAt + CHEST_COOLDOWN - now) / 1000));
  useEffect(() => {
    setSave(loadSave());
    setLoaded(true);
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (loaded)
      try {
        localStorage.setItem("void-knight-save", JSON.stringify(save));
      } catch {
        /* Offline storage may be restricted by the host. */
      }
    if (audio.current) audio.current.muted = save.muted;
  }, [save, loaded]);
  useEffect(() => {
    if (!session || !canvas.current) return;
    let cancelled = false;
    let current: Arena | null = null;
    const element = canvas.current;
    if (!audio.current) audio.current = new GameAudio();
    const sound = audio.current;
    sound.muted = startSave.current.muted;
    void import("@/game/engine").then(({ Arena }) => {
      if (cancelled) return;
      current = new Arena(
        element,
        startSave.current,
        sound,
        setStats,
        () => {
          setCards(choices());
          setView("upgrade");
        },
        () => {
          setCountdown(REVIVE_SECONDS);
          setView(revived.current ? "over" : "revive");
        },
      );
      arena.current = current;
    });
    return () => {
      cancelled = true;
      current?.dispose();
      arena.current = null;
    };
  }, [session]);
  useEffect(
    () => () => {
      audio.current?.dispose();
    },
    [],
  );
  useEffect(() => {
    if (view !== "revive" || ad) return;
    const id = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [view, ad]);
  useEffect(() => {
    if (view === "revive" && countdown === 0 && !ad) setView("over");
  }, [countdown, view, ad]);
  useEffect(() => {
    if (!ad) return;
    const began = performance.now();
    const id = setInterval(() => {
      const progress = Math.min(1, (performance.now() - began) / (AD_SECONDS * 1000));
      setAdProgress(progress);
      if (progress >= 1) {
        clearInterval(id);
        const reward = adReward.current;
        adReward.current = null;
        setAd(false);
        reward?.();
      }
    }, 40);
    return () => clearInterval(id);
  }, [ad]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden && view === "battle") {
        arena.current?.setPaused(true);
        setView("pause");
      }
    };
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, [view]);
  function soundOn() {
    if (!audio.current) audio.current = new GameAudio();
    audio.current.muted = save.muted;
    audio.current.unlock();
  }
  function start() {
    soundOn();
    startSave.current = save;
    revived.current = false;
    setDoubled(false);
    setStats({ ...emptyStats });
    setView("battle");
    setSession((s) => s + 1);
  }
  function reward(action: () => void) {
    soundOn();
    adReward.current = action;
    setAdProgress(0);
    setAd(true);
  }
  function collect() {
    setSave((s) => ({
      ...s,
      gold: s.gold + collectedGold(stats.gold, doubled),
      best: Math.max(s.best, stats.kills),
    }));
    setSession(0);
    setView("lobby");
  }
  function pause() {
    arena.current?.setPaused(true);
    setView("pause");
  }
  function resume() {
    arena.current?.setPaused(false);
    setView("battle");
  }
  const toggleLanguage = () =>
    setSave((s) => ({ ...s, language: s.language === "en" ? "tr" : "en" }));
  const toggleSound = () => {
    soundOn();
    setSave((s) => ({ ...s, muted: !s.muted }));
  };
  function Settings() {
    return (
      <>
        <Button
          variant="ghost"
          className="icon-control"
          onClick={toggleSound}
          aria-label={t.sound}
          title={t.sound}
        >
          {save.muted ? <VolumeX /> : <Volume2 />}
        </Button>
        <Button
          variant="ghost"
          className="lang-control"
          onClick={toggleLanguage}
          aria-label={t.language}
        >
          <b>{save.language.toUpperCase()}</b>
          <span>/ {save.language === "en" ? "TR" : "EN"}</span>
        </Button>
      </>
    );
  }
  return (
    <main className="game-stage">
      <div className="game-shell">
        {view === "lobby" ? (
          <div className="lobby">
            <div className="hero-art">
              <img
                src={heroAsset.url}
                alt="An emerald-visored cyber-knight with a dual-barrel plasma rifle in an industrial space station"
              />
            </div>
            <header className="lobby-top">
              <div className="brand-mark">
                <Crosshair />
                <span>
                  VOID<span className="text-muted-foreground"> / </span>KNIGHT
                </span>
              </div>
              <div className="top-actions">
                <Settings />
              </div>
            </header>
            <section className="hero-copy">
              <div className="eyebrow">
                <span className="signal" />
                {t.ready}
              </div>
              <h1 className="game-title">
                VOID
                <br />
                <span>KNIGHT</span>
              </h1>
              <p className="tagline">{t.subtitle}</p>
              <div className="hero-spec">
                <strong>MK. IV / SENTINEL</strong>
                <span>PLASMA CLASS</span>
              </div>
            </section>
            <div className="lobby-content">
              <div className="mission-strip">
                <div className="mission-name">
                  <span className="mission-icon">
                    <Radio />
                  </span>
                  <div>
                    <span className="small-label">{t.zone}</span>
                    <strong>{t.arena}</strong>
                  </div>
                </div>
                <div className="threat">
                  <span className="small-label">{t.difficulty}</span>
                  <strong>{t.normal}</strong>
                  <div className="threat-bars">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              </div>
              <Button className="deploy-button" onClick={start} disabled={!loaded}>
                <Play />
                {t.deploy}
                <ChevronRight className="ml-auto absolute right-4" />
              </Button>
              <section>
                <div className="section-head">
                  <h2>{t.armory}</h2>
                  <div className="balance">
                    <Coins />
                    <span>{save.gold.toLocaleString(save.language)}</span>
                  </div>
                </div>
                <div className="upgrade-grid">
                  {(["attack", "health", "magnet", "gold"] as MetaKey[]).map((key) => {
                    const Icon = icons[key];
                    return (
                      <Button
                        variant="ghost"
                        key={key}
                        className="meta-upgrade"
                        disabled={save.gold < metaCost(save.meta[key])}
                        onClick={() => {
                          soundOn();
                          audio.current?.play("level");
                          setSave((s) => buyMeta(s, key));
                        }}
                        aria-label={`${t[key]} ${t.levelLabel} ${save.meta[key]} — ${metaCost(save.meta[key])} ${t.coin}`}
                      >
                        <span className="upgrade-symbol">
                          <Icon />
                        </span>
                        <div className="meta-detail">
                          <strong>{t[key]}</strong>
                          <div className="meta-bottom">
                            <span>
                              {t.levelLabel} {String(save.meta[key]).padStart(2, "0")}
                            </span>
                            <b className="purchase-cost">
                              <Coins />
                              {metaCost(save.meta[key])}
                              <Plus className="ml-1" />
                            </b>
                          </div>
                        </div>
                      </Button>
                    );
                  })}
                </div>
              </section>
              <div className="chest-strip">
                <div className="chest-detail">
                  <Gift />
                  <div>
                    <strong>{t.chest}</strong>
                    <span>+{t.chestReward}</span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  className="reward-button"
                  disabled={remaining > 0 || !loaded}
                  onClick={() =>
                    reward(() =>
                      setSave((s) => ({ ...s, gold: s.gold + CHEST_GOLD, chestAt: Date.now() })),
                    )
                  }
                >
                  <Video />
                  {remaining > 0 ? formatTime(remaining) : t.watch}
                </Button>
              </div>
              <footer className="lobby-footer">
                <span className="small-label">{t.credits}</span>
                <span className="best-run">
                  <Trophy />
                  {t.best} <strong>{String(save.best).padStart(3, "0")}</strong>
                </span>
              </footer>
            </div>
          </div>
        ) : (
          <div className="combat">
            <canvas
              ref={canvas}
              className="arena-canvas"
              aria-label={
                save.language === "en"
                  ? "Survival arena. Drag to move or use WASD and arrow keys."
                  : "Hayatta kalma arenası. Hareket etmek için sürükle veya yön tuşlarını kullan."
              }
            />
            <div className="hud">
              <div className="hud-top">
                <div className="wave-label">
                  {t.wave} {String(stats.wave).padStart(2, "0")}
                </div>
                <div className="hud-controls">
                  <span className="timer">{formatTime(stats.time)}</span>
                  <Button
                    variant="ghost"
                    className="icon-control"
                    onClick={pause}
                    aria-label={t.pause}
                    title={t.pause}
                  >
                    <Pause />
                  </Button>
                </div>
              </div>
              <div className="hp-group">
                <div className="hp-label">
                  <Heart />
                  {Math.ceil(stats.hp)} / {stats.maxHp}
                </div>
                <Meter value={stats.hp} max={stats.maxHp} />
              </div>
              <div className="hud-resources">
                <span>
                  <Crosshair />
                  {stats.kills}
                </span>
                <span className="text-gold">
                  <Coins />
                  {stats.gold}
                </span>
              </div>
              {stats.bossHp > 0 && (
                <div className="boss-health">
                  {t.elite}
                  <Meter value={stats.bossHp} max={stats.bossMax} />
                </div>
              )}
              {stats.warning && <div className="boss-warning">{t.boss}</div>}
              <div className="hud-bottom">
                <div className="xp-label">
                  <span className="text-primary">
                    {t.levelLabel} {stats.level}
                  </span>
                  <span>
                    {stats.xp} / {stats.xpMax} XP
                  </span>
                </div>
                <Meter value={stats.xp} max={stats.xpMax} />
                <p className="touch-hint">{t.hint}</p>
              </div>
            </div>
          </div>
        )}
        {view === "upgrade" && !ad && (
          <div className="modal-backdrop">
            <section className="game-modal" role="dialog" aria-modal="true" aria-label={t.level}>
              <div className="eyebrow justify-center">
                <Zap />
                {t.levelLabel} {stats.level}
              </div>
              <h2 className="mt-3">{t.level}</h2>
              <p>{t.levelSub}</p>
              <div className="upgrade-choices">
                {cards.map((card) => {
                  const Icon = upgradeIcons[card];
                  return (
                    <Button
                      variant="ghost"
                      className="upgrade-choice"
                      key={card}
                      onClick={() => {
                        arena.current?.apply(card);
                        setView("battle");
                      }}
                    >
                      <span className="choice-icon">
                        <Icon />
                      </span>
                      <div className="choice-copy">
                        <strong>{t[card]}</strong>
                        <span>{t[`${card}Desc`]}</span>
                      </div>
                      <ArrowUpRight />
                    </Button>
                  );
                })}
              </div>
            </section>
          </div>
        )}
        {view === "pause" && !ad && (
          <div className="modal-backdrop">
            <section className="game-modal" role="dialog" aria-modal="true" aria-label={t.pause}>
              <div className="modal-emblem">
                <Pause />
              </div>
              <h2>{t.pause}</h2>
              <p>
                {t.zone} / {t.wave} {stats.wave}
              </p>
              <div className="flex justify-center gap-2 mb-5">
                <Settings />
              </div>
              <Button className="modal-primary" onClick={resume}>
                <Play />
                {t.resume}
              </Button>
              <Button variant="ghost" className="modal-secondary" onClick={() => setView("over")}>
                {t.abandon}
              </Button>
            </section>
          </div>
        )}
        {view === "revive" && !ad && (
          <div className="modal-backdrop">
            <section className="game-modal" role="dialog" aria-modal="true" aria-label={t.chance}>
              <div className="modal-emblem">
                <RotateCcw />
              </div>
              <h2>{t.chance}</h2>
              <p>{t.reviveSub}</p>
              <div className="countdown">0{countdown}</div>
              <Button
                className="modal-primary"
                onClick={() =>
                  reward(() => {
                    revived.current = true;
                    arena.current?.revive();
                    setView("battle");
                  })
                }
              >
                <Video />
                {t.revive}
              </Button>
              <Button variant="ghost" className="modal-secondary" onClick={() => setView("over")}>
                {t.no}
              </Button>
            </section>
          </div>
        )}
        {view === "over" && !ad && (
          <div className="modal-backdrop">
            <section className="game-modal" role="dialog" aria-modal="true" aria-label={t.over}>
              <div className="modal-emblem">
                <Skull />
              </div>
              <div className="eyebrow justify-center mb-3">{t.zone}</div>
              <h2>{t.over}</h2>
              <div className="run-results">
                <div>
                  <span className="small-label">{t.survived}</span>
                  <strong className="result-number">{formatTime(stats.time)}</strong>
                </div>
                <div>
                  <span className="small-label">{t.kills}</span>
                  <strong className="result-number">{stats.kills}</strong>
                </div>
                <div>
                  <span className="small-label">{t.wave}</span>
                  <strong className="result-number">{stats.wave}</strong>
                </div>
                <div>
                  <span className="small-label">{t.earned}</span>
                  <strong className="result-number gold">{stats.gold * (doubled ? 2 : 1)}</strong>
                </div>
              </div>
              <Button
                className="modal-primary"
                disabled={doubled}
                onClick={() => reward(() => setDoubled(true))}
              >
                <Video />
                {t.double}
                {doubled ? " ✓" : ` / ${t.watch}`}
              </Button>
              <Button variant="ghost" className="modal-secondary" onClick={collect}>
                <Coins />
                {t.collect}
              </Button>
            </section>
          </div>
        )}
        {ad && (
          <div className="modal-backdrop">
            <section
              className="game-modal"
              role="dialog"
              aria-modal="true"
              aria-label={t.simulation}
            >
              <div className="ad-emblem">
                <Gift />
              </div>
              <h2>{t.simulation}</h2>
              <Meter value={adProgress} max={1} className="ad-progress" />
              <span className="ad-caption">
                {Math.round(adProgress * 100)}% / {AD_SECONDS}s
              </span>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
