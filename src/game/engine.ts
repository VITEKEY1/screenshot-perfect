import { GameLoop, init } from "kontra";
import { GameAudio } from "./audio";
import {
  addedProjectile,
  bossWave,
  reviveHealth,
  startingHealth,
  upgradedFireRate,
  type Save,
  type Upgrade,
} from "./rules";
export interface Stats {
  hp: number;
  maxHp: number;
  xp: number;
  xpMax: number;
  level: number;
  wave: number;
  kills: number;
  gold: number;
  time: number;
  bossHp: number;
  bossMax: number;
  warning: boolean;
}
type EnemyKind = "swarm" | "brute" | "drone" | "boss";
interface Enemy {
  id: number;
  x: number;
  y: number;
  hp: number;
  max: number;
  kind: EnemyKind;
  r: number;
  timer: number;
  angle: number;
  flash: number;
}
interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hostile: boolean;
  hit: Set<number>;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}
interface Loot {
  x: number;
  y: number;
  gold: boolean;
  amount: number;
}
interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  crit: boolean;
}
export class Arena {
  stats: Stats;
  paused = false;
  private dead = false;
  private loop: ReturnType<typeof GameLoop>;
  private ctx: CanvasRenderingContext2D;
  private width = 420;
  private height = 746;
  private scale = 1;
  private player = { x: 360, y: 560, aim: -Math.PI / 2, step: 0, hurt: 0 };
  private enemies: Enemy[] = [];
  private bullets: Bullet[] = [];
  private particles: Particle[] = [];
  private loot: Loot[] = [];
  private texts: FloatText[] = [];
  private keys = new Set<string>();
  private joy: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private observer: ResizeObserver;
  private palette: Record<string, string> = {};
  private time = 0;
  private fire = 0;
  private spawn = 0;
  private report = 0;
  private nextWave = 26;
  private nextId = 0;
  private projectiles = 1;
  private rate = 1;
  private speed = 1;
  private aura = 0;
  private piercing = false;
  private shake = 0;
  private killXp = 0;
  private camera = { x: 0, y: 0 };
  private floor: HTMLCanvasElement;
  constructor(
    private canvas: HTMLCanvasElement,
    private save: Save,
    private audio: GameAudio,
    private onStats: (s: Stats) => void,
    private onLevel: () => void,
    private onDeath: () => void,
  ) {
    const { context } = init(canvas);
    this.ctx = context;
    this.stats = {
      hp: startingHealth(save.meta.health),
      maxHp: startingHealth(save.meta.health),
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
    const style = getComputedStyle(canvas);
    for (const name of [
      "deck",
      "deck-line",
      "metal",
      "metal-light",
      "metal-dark",
      "energy",
      "energy-soft",
      "danger",
      "gold",
      "ice",
      "ink",
      "text",
      "magma",
    ])
      this.palette[name] = style.getPropertyValue("--game-" + name).trim();
    this.floor = document.createElement("canvas");
    this.floor.width = 720;
    this.floor.height = 1100;
    this.paintFloor();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
    window.addEventListener("keydown", this.keyDown);
    window.addEventListener("keyup", this.keyUp);
    window.addEventListener("blur", this.blur);
    this.loop = GameLoop({
      update: (dt) => this.update(dt),
      render: () => this.render(),
      clearCanvas: false,
      blur: true,
    });
    this.loop.start();
    this.onStats({ ...this.stats });
  }
  private c(name: string) {
    return this.palette[name] ?? this.palette["energy"] ?? "transparent";
  }
  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = 420;
    this.height = (this.width * rect.height) / Math.max(1, rect.width);
    this.scale = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.scale);
    this.canvas.height = Math.round(this.height * this.scale);
  }
  private coords(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * this.width) / r.width,
      y: ((e.clientY - r.top) * this.height) / r.height,
    };
  }
  private down = (e: PointerEvent) => {
    if (this.joy || this.paused) return;
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.coords(e);
    this.joy = { id: e.pointerId, ...p, dx: 0, dy: 0 };
  };
  private move = (e: PointerEvent) => {
    if (this.joy?.id !== e.pointerId) return;
    const p = this.coords(e);
    const dx = p.x - this.joy.x;
    const dy = p.y - this.joy.y;
    const d = Math.hypot(dx, dy);
    const limit = Math.max(1, d / 42);
    this.joy.dx = dx / limit;
    this.joy.dy = dy / limit;
  };
  private up = (e: PointerEvent) => {
    if (this.joy?.id === e.pointerId) this.joy = null;
  };
  private keyDown = (e: KeyboardEvent) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key))
      e.preventDefault();
    this.keys.add(e.key.toLowerCase());
  };
  private keyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };
  private blur = () => {
    this.keys.clear();
    this.joy = null;
  };
  setPaused(value: boolean) {
    this.paused = value;
    this.joy = null;
    this.keys.clear();
  }
  apply(upgrade: Upgrade) {
    if (upgrade === "projectile") this.projectiles = addedProjectile(this.projectiles);
    if (upgrade === "rate") this.rate = upgradedFireRate(this.rate);
    if (upgrade === "speed") this.speed *= 1.15;
    if (upgrade === "aura") this.aura++;
    if (upgrade === "pierce") this.piercing = true;
    if (upgrade === "heal") {
      this.stats.maxHp += 25;
      this.stats.hp = this.stats.maxHp;
    }
    this.setPaused(false);
    this.audio.play("level");
    this.onStats({ ...this.stats });
  }
  revive() {
    this.dead = false;
    this.enemies = [];
    this.bullets = [];
    this.stats.bossHp = 0;
    this.stats.bossMax = 0;
    this.stats.hp = reviveHealth(this.stats.maxHp);
    this.player.hurt = 3;
    this.setPaused(false);
    this.burst(this.player.x, this.player.y, this.c("energy"), 40);
    this.onStats({ ...this.stats });
  }
  dispose() {
    this.loop.stop();
    this.observer.disconnect();
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointermove", this.move);
    this.canvas.removeEventListener("pointerup", this.up);
    this.canvas.removeEventListener("pointercancel", this.up);
    window.removeEventListener("keydown", this.keyDown);
    window.removeEventListener("keyup", this.keyUp);
    window.removeEventListener("blur", this.blur);
  }
  private addEnemy(kind?: EnemyKind) {
    const angle = Math.random() * Math.PI * 2;
    const p = this.player;
    const type =
      kind ??
      (this.stats.wave > 1 && Math.random() < 0.22
        ? "drone"
        : Math.random() < 0.18
          ? "brute"
          : "swarm");
    const r = type === "boss" ? 48 : type === "brute" ? 23 : type === "drone" ? 17 : 14;
    const hp =
      (type === "boss" ? 900 : type === "brute" ? 100 : type === "drone" ? 45 : 25) *
      (1 + this.stats.wave * 0.16);
    this.enemies.push({
      id: this.nextId++,
      x: Math.max(r + 14, Math.min(706 - r, p.x + Math.cos(angle) * 300)),
      y: Math.max(r + 14, Math.min(1086 - r, p.y + Math.sin(angle) * 400)),
      hp,
      max: hp,
      kind: type,
      r,
      timer: Math.random() * 2,
      angle,
      flash: 0,
    });
  }
  private burst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 30 + Math.random() * 120;
      const life = 0.2 + Math.random() * 0.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        max: life,
        color,
        size: 1 + Math.random() * 4,
      });
    }
    if (this.particles.length > 360) this.particles.splice(0, this.particles.length - 360);
  }
  private damageEnemy(e: Enemy, damage: number) {
    const crit = Math.random() < 0.12;
    const value = Math.round(damage * (crit ? 2 : 1));
    e.hp -= value;
    e.flash = 0.08;
    if (this.texts.length < 35)
      this.texts.push({
        x: e.x,
        y: e.y - 20,
        text: crit ? "CRIT " + value : "" + value,
        life: 0.65,
        crit,
      });
    this.burst(e.x, e.y, this.c(e.kind === "brute" ? "magma" : "energy"), 3);
    if (e.hp <= 0) {
      this.stats.kills++;
      this.shake = Math.max(this.shake, e.kind === "boss" ? 12 : 2);
      this.audio.play(e.kind === "swarm" ? "hit" : "boom");
      this.burst(
        e.x,
        e.y,
        this.c(e.kind === "brute" ? "magma" : "danger"),
        e.kind === "boss" ? 55 : 14,
      );
      this.loot.push({
        x: e.x,
        y: e.y,
        gold: false,
        amount: e.kind === "boss" ? 12 : e.kind === "brute" ? 3 : 1,
      });
      this.loot.push({
        x: e.x + 8,
        y: e.y + 8,
        gold: true,
        amount: Math.round(
          (e.kind === "boss" ? 60 : e.kind === "brute" ? 5 : 2) * (1 + this.save.meta.gold * 0.1),
        ),
      });
    }
  }
  private hurt(amount: number) {
    if (this.player.hurt > 0 || this.dead) return;
    this.stats.hp = Math.max(0, this.stats.hp - amount);
    this.player.hurt = 0.7;
    this.shake = 7;
    this.audio.play("hit");
    this.burst(this.player.x, this.player.y, this.c("danger"), 10);
    if (this.stats.hp <= 0) {
      this.dead = true;
      this.paused = true;
      this.onStats({ ...this.stats });
      this.onDeath();
    }
  }
  private update(dt: number) {
    if (this.paused || this.dead) return;
    this.time += dt;
    this.stats.time = this.time;
    this.player.hurt = Math.max(0, this.player.hurt - dt);
    this.shake = Math.max(0, this.shake - dt * 20);
    const p = this.player;
    let dx =
      (this.keys.has("d") || this.keys.has("arrowright") ? 1 : 0) -
      (this.keys.has("a") || this.keys.has("arrowleft") ? 1 : 0);
    let dy =
      (this.keys.has("s") || this.keys.has("arrowdown") ? 1 : 0) -
      (this.keys.has("w") || this.keys.has("arrowup") ? 1 : 0);
    if (this.joy) {
      dx = this.joy.dx / 42;
      dy = this.joy.dy / 42;
    }
    const length = Math.max(1, Math.hypot(dx, dy));
    dx /= length;
    dy /= length;
    p.x = Math.max(32, Math.min(688, p.x + dx * 125 * this.speed * dt));
    p.y = Math.max(42, Math.min(1058, p.y + dy * 125 * this.speed * dt));
    if (dx || dy) {
      p.step += dt * 12;
      if (Math.random() < 0.45)
        this.particles.push({
          x: p.x - dx * 16 + (Math.random() - 0.5) * 8,
          y: p.y - dy * 16,
          vx: -dx * 35,
          vy: -dy * 35,
          life: 0.25,
          max: 0.25,
          color: this.c("energy"),
          size: 3,
        });
    }
    if (this.time >= this.nextWave) {
      this.stats.wave++;
      this.nextWave += 26;
      if (bossWave(this.stats.wave)) {
        this.addEnemy("boss");
        this.stats.warning = true;
      }
    }
    if (this.stats.warning && this.time > this.nextWave - 23) this.stats.warning = false;
    this.spawn -= dt;
    if (this.spawn <= 0 && this.enemies.length < 65) {
      this.addEnemy();
      this.spawn = Math.max(0.24, 1.05 - this.stats.wave * 0.08);
    }
    let nearest: Enemy | undefined;
    let distance = Infinity;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < distance) {
        distance = d;
        nearest = e;
      }
    }
    this.fire -= dt;
    if (nearest && distance < 440) {
      const target = Math.atan2(nearest.y - p.y, nearest.x - p.x);
      const diff = Math.atan2(Math.sin(target - p.aim), Math.cos(target - p.aim));
      p.aim += diff * Math.min(1, dt * 15);
      if (this.fire <= 0) {
        this.fire = 0.42 / this.rate;
        this.audio.play("shot");
        for (let i = 0; i < Math.min(8, this.projectiles); i++) {
          const a = p.aim + (i - (Math.min(8, this.projectiles) - 1) / 2) * 0.12;
          this.bullets.push({
            x: p.x + Math.cos(a) * 27,
            y: p.y + Math.sin(a) * 27,
            vx: Math.cos(a) * 560,
            vy: Math.sin(a) * 560,
            life: 0.95,
            hostile: false,
            hit: new Set(),
          });
        }
        this.burst(p.x + Math.cos(p.aim) * 30, p.y + Math.sin(p.aim) * 30, this.c("energy"), 4);
      }
    }
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const ex = p.x - e.x,
        ey = p.y - e.y,
        d = Math.max(1, Math.hypot(ex, ey));
      e.angle = Math.atan2(ey, ex);
      e.timer += dt;
      e.flash = Math.max(0, e.flash - dt);
      const speed =
        e.kind === "swarm"
          ? 48 + this.stats.wave * 2
          : e.kind === "brute"
            ? 26
            : e.kind === "boss"
              ? 20
              : 34;
      if (e.kind !== "drone" || d > 200) {
        e.x += (ex / d) * speed * dt;
        e.y += (ey / d) * speed * dt;
      }
      if (d < e.r + 16) this.hurt(e.kind === "boss" ? 30 : e.kind === "brute" ? 20 : 12);
      if ((e.kind === "drone" || e.kind === "boss") && e.timer > 3.2) {
        e.timer = 0;
        const count = e.kind === "boss" ? 8 : 1;
        for (let j = 0; j < count; j++) {
          const a = e.kind === "boss" ? e.angle + (j * Math.PI) / 4 : e.angle;
          this.bullets.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 130,
            vy: Math.sin(a) * 130,
            life: 5,
            hostile: true,
            hit: new Set(),
          });
        }
      }
      if (this.aura && d < 78 + this.aura * 10) this.damageEnemy(e, dt * 28 * this.aura);
    }
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.hostile) {
        if (Math.hypot(b.x - p.x, b.y - p.y) < 18) {
          this.hurt(15);
          b.life = 0;
        }
      } else
        for (const e of this.enemies) {
          if (e.hp <= 0 || b.hit.has(e.id) || b.life <= 0) continue;
          if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + 5) {
            b.hit.add(e.id);
            this.damageEnemy(e, 19 * (1 + this.save.meta.attack * 0.12));
            if (!this.piercing) b.life = 0;
          }
        }
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.bullets = this.bullets.filter((b) => b.life > 0);
    const boss = this.enemies.find((e) => e.kind === "boss");
    this.stats.bossHp = boss?.hp ?? 0;
    this.stats.bossMax = boss?.max ?? 0;
    const magnet = 80 + this.save.meta.magnet * 22;
    this.loot = this.loot.filter((l) => {
      const lx = p.x - l.x,
        ly = p.y - l.y,
        d = Math.hypot(lx, ly);
      if (d < magnet) {
        l.x += (lx / Math.max(1, d)) * 260 * dt;
        l.y += (ly / Math.max(1, d)) * 260 * dt;
      }
      if (d < 22) {
        if (l.gold) {
          this.stats.gold += l.amount;
          this.audio.play("coin");
        } else {
          this.stats.xp += l.amount;
          this.killXp += l.amount;
        }
        return false;
      }
      return true;
    });
    if (this.loot.length > 200) this.loot.splice(0, this.loot.length - 200);
    if (this.stats.xp >= this.stats.xpMax && !this.dead) {
      this.stats.xp -= this.stats.xpMax;
      this.stats.level++;
      this.stats.xpMax = Math.round(this.stats.xpMax * 1.35);
      this.paused = true;
      this.joy = null;
      this.audio.play("level");
      this.onStats({ ...this.stats });
      this.onLevel();
    }
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((q) => q.life > 0);
    for (const t of this.texts) {
      t.y -= dt * 26;
      t.life -= dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
    this.report -= dt;
    if (this.report <= 0) {
      this.onStats({ ...this.stats });
      this.report = 0.1;
    }
  }
  private path(points: number[][], fill: string, stroke?: string) {
    const c = this.ctx;
    c.beginPath();
    points.forEach(([x = 0, y = 0], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 1;
      c.stroke();
    }
  }
  private paintFloor() {
    const c = this.floor.getContext("2d");
    if (!c) return;
    c.fillStyle = this.c("deck");
    c.fillRect(0, 0, 720, 1100);
    for (let y = 0; y < 1100; y += 70)
      for (let x = 0; x < 720; x += 72) {
        c.strokeStyle = this.c("deck-line");
        c.lineWidth = 2;
        c.strokeRect(x + 2, y + 2, 68, 66);
        c.fillStyle = this.c("metal-dark");
        c.fillRect(x + 7, y + 7, 2, 2);
        c.fillRect(x + 63, y + 60, 2, 2);
        if ((x / 72 + y / 70) % 5 === 0) {
          c.fillStyle = this.c("deck-line");
          for (let v = 0; v < 4; v++) c.fillRect(x + 22, y + 27 + v * 4, 28, 2);
        }
      }
    c.strokeStyle = this.c("metal");
    c.lineWidth = 14;
    c.strokeRect(10, 10, 700, 1080);
    c.strokeStyle = this.c("gold");
    c.lineWidth = 2;
    for (let x = 30; x < 690; x += 36) {
      c.beginPath();
      c.moveTo(x, 18);
      c.lineTo(x + 12, 30);
      c.stroke();
      c.beginPath();
      c.moveTo(x, 1082);
      c.lineTo(x + 12, 1070);
      c.stroke();
    }
    for (let y = 90; y < 1050; y += 180) {
      c.shadowBlur = 12;
      c.shadowColor = this.c("energy");
      c.fillStyle = this.c("energy");
      c.fillRect(15, y, 4, 38);
      c.fillRect(701, y, 4, 38);
      c.shadowBlur = 0;
    }
    c.strokeStyle = this.c("deck-line");
    c.lineWidth = 2;
    c.beginPath();
    c.arc(360, 550, 120, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(360, 550, 105, 0, Math.PI * 2);
    c.stroke();
    c.font = "bold 28px monospace";
    c.fillStyle = this.c("deck-line");
    c.textAlign = "center";
    c.fillText("SECTOR 07", 360, 550);
    c.font = "12px monospace";
    c.fillText("CONTAINMENT ZONE", 360, 574);
  }
  private hero() {
    const c = this.ctx,
      p = this.player;
    c.save();
    c.translate(p.x, p.y);
    c.shadowColor = this.c("ink");
    c.shadowBlur = 8;
    c.fillStyle = this.c("ink");
    c.beginPath();
    c.ellipse(0, 7, 21, 13, 0, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;
    if (p.hurt > 0 && Math.floor(p.hurt * 16) % 2 === 0) c.globalAlpha = 0.55;
    const leg = Math.sin(p.step) * 4;
    this.path(
      [
        [-11, 8],
        [-3, 8],
        [-2, 22 + leg],
        [-12, 22 + leg],
        [-14, 18 + leg],
      ],
      this.c("metal-dark"),
      this.c("metal"),
    );
    this.path(
      [
        [3, 8],
        [11, 8],
        [14, 18 - leg],
        [12, 22 - leg],
        [2, 22 - leg],
      ],
      this.c("metal-dark"),
      this.c("metal"),
    );
    this.path(
      [
        [-14, -12],
        [-20, -7],
        [-18, 6],
        [-11, 9],
        [11, 9],
        [18, 6],
        [20, -7],
        [14, -12],
      ],
      this.c("metal"),
      this.c("metal-light"),
    );
    this.path(
      [
        [-9, -14],
        [9, -14],
        [12, -4],
        [8, 11],
        [-8, 11],
        [-12, -4],
      ],
      this.c("metal-dark"),
      this.c("metal-light"),
    );
    this.path(
      [
        [-6, -10],
        [6, -10],
        [8, 1],
        [0, 7],
        [-8, 1],
      ],
      this.c("metal"),
      this.c("metal-light"),
    );
    this.path(
      [
        [-18, -9],
        [-12, -13],
        [-9, -4],
        [-17, 0],
      ],
      this.c("metal-light"),
    );
    this.path(
      [
        [18, -9],
        [12, -13],
        [9, -4],
        [17, 0],
      ],
      this.c("metal-light"),
    );
    this.path(
      [
        [-8, -16],
        [-4, -21],
        [4, -21],
        [8, -16],
        [7, -5],
        [0, -1],
        [-7, -5],
      ],
      this.c("metal-dark"),
      this.c("metal-light"),
    );
    c.shadowColor = this.c("energy");
    c.shadowBlur = 10;
    this.path(
      [
        [-6, -13],
        [0, -10],
        [6, -13],
        [5, -8],
        [0, -6],
        [-5, -8],
      ],
      this.c("energy"),
    );
    c.shadowBlur = 0;
    c.save();
    c.rotate(p.aim);
    this.path(
      [
        [3, -5],
        [17, -7],
        [23, -5],
        [23, 5],
        [17, 7],
        [3, 5],
      ],
      this.c("metal-dark"),
      this.c("metal-light"),
    );
    c.fillStyle = this.c("metal-light");
    c.fillRect(18, -6, 17, 3);
    c.fillRect(18, 3, 17, 3);
    c.fillStyle = this.c("energy");
    c.fillRect(25, -5, 11, 1);
    c.fillRect(25, 4, 11, 1);
    c.restore();
    c.restore();
  }
  private monster(e: Enemy) {
    const c = this.ctx;
    c.save();
    c.translate(e.x, e.y);
    c.rotate(e.angle + Math.PI / 2);
    c.shadowColor = this.c("ink");
    c.shadowBlur = 6;
    c.fillStyle = this.c("ink");
    c.beginPath();
    c.ellipse(0, 4, e.r, e.r * 0.7, 0, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;
    if (e.flash > 0) c.globalAlpha = 0.6;
    if (e.kind === "swarm") {
      c.strokeStyle = this.c("metal-light");
      c.lineWidth = 2;
      for (let j = 0; j < 3; j++)
        for (const side of [-1, 1]) {
          const s = Math.sin(this.time * 15 + j * 2) * 4;
          c.beginPath();
          c.moveTo(side * 6, j * 7 - 8);
          c.lineTo(side * (16 + s), j * 7 - 13);
          c.lineTo(side * (19 + s), j * 7 - 4);
          c.stroke();
        }
      this.path(
        [
          [0, -19],
          [-5, -12],
          [-9, -7],
          [-8, 7],
          [-4, 14],
          [0, 10],
          [4, 14],
          [8, 7],
          [9, -7],
          [5, -12],
        ],
        this.c("metal-dark"),
        this.c("metal-light"),
      );
      this.path(
        [
          [0, -10],
          [-4, -3],
          [0, 8],
          [4, -3],
        ],
        this.c("danger"),
      );
      c.shadowBlur = 8;
      c.shadowColor = this.c("danger");
      c.fillStyle = this.c("danger");
      c.fillRect(-6, -10, 3, 3);
      c.fillRect(3, -10, 3, 3);
    } else if (e.kind === "drone") {
      c.rotate(this.time);
      c.strokeStyle = this.c("ice");
      c.lineWidth = 2;
      c.shadowColor = this.c("ice");
      c.shadowBlur = 10;
      c.beginPath();
      c.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
      c.stroke();
      c.rotate(-this.time);
      this.path(
        [
          [-15, -3],
          [-7, -12],
          [7, -12],
          [15, -3],
          [8, 10],
          [-8, 10],
        ],
        this.c("metal"),
        this.c("metal-light"),
      );
      c.fillStyle = this.c(e.timer > 2.5 ? "danger" : "ice");
      c.beginPath();
      c.arc(0, -2, e.timer > 2.5 ? 7 : 4, 0, Math.PI * 2);
      c.fill();
    } else {
      const boss = e.kind === "boss";
      const f = boss ? 2.2 : 1;
      c.scale(f, f);
      for (const side of [-1, 1]) {
        this.path(
          [
            [side * 8, 9],
            [side * 19, 8],
            [side * 19, 21],
            [side * 7, 21],
          ],
          this.c("metal-dark"),
          this.c("metal"),
        );
        this.path(
          [
            [side * 10, -14],
            [side * 23, -9],
            [side * 25, 8],
            [side * 12, 11],
          ],
          this.c("metal"),
          this.c("metal-light"),
        );
      }
      this.path(
        [
          [-12, -17],
          [12, -17],
          [16, -8],
          [12, 15],
          [-12, 15],
          [-16, -8],
        ],
        this.c("metal-dark"),
        this.c("metal-light"),
      );
      this.path(
        [
          [-9, -10],
          [-2, -3],
          [-5, 3],
          [2, 8],
          [5, 15],
          [8, 0],
          [2, -5],
          [4, -13],
        ],
        this.c("magma"),
      );
      this.path(
        [
          [-8, -20],
          [8, -20],
          [10, -12],
          [5, -6],
          [-5, -6],
          [-10, -12],
        ],
        this.c("metal"),
        this.c("metal-light"),
      );
      c.fillStyle = this.c("danger");
      c.shadowBlur = 8;
      c.shadowColor = this.c("danger");
      c.fillRect(-6, -14, 12, 3);
      c.shadowBlur = 0;
      if (boss) {
        for (const side of [-1, 1]) {
          c.fillStyle = this.c("metal-light");
          c.fillRect(side * 18 - 3, -26, 6, 21);
          c.fillStyle = this.c("danger");
          c.fillRect(side * 18 - 2, -27, 4, 4);
        }
        c.strokeStyle = this.c("magma");
        c.strokeRect(-22, -8, 9, 16);
        c.strokeRect(13, -8, 9, 16);
      }
    }
    c.restore();
    if (e.hp < e.max && e.kind !== "boss") {
      c.fillStyle = this.c("ink");
      c.fillRect(e.x - e.r, e.y - e.r - 9, e.r * 2, 3);
      c.fillStyle = this.c("danger");
      c.fillRect(e.x - e.r, e.y - e.r - 9, e.r * 2 * Math.max(0, e.hp / e.max), 3);
    }
  }
  private render() {
    const c = this.ctx;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    c.fillStyle = this.c("deck");
    c.fillRect(0, 0, this.width, this.height);
    this.camera.x = Math.max(0, Math.min(720 - this.width, this.player.x - this.width / 2));
    this.camera.y = Math.max(
      0,
      Math.min(Math.max(0, 1100 - this.height), this.player.y - this.height / 2),
    );
    c.save();
    c.translate(
      -this.camera.x + (Math.random() - 0.5) * this.shake,
      -this.camera.y + (Math.random() - 0.5) * this.shake,
    );
    c.drawImage(this.floor, 0, 0);
    for (const l of this.loot) {
      c.save();
      c.translate(l.x, l.y);
      c.shadowBlur = 9;
      c.shadowColor = this.c(l.gold ? "gold" : "ice");
      if (l.gold) {
        c.scale(0.65 + 0.35 * Math.abs(Math.cos(this.time * 4 + l.x)), 1);
        c.fillStyle = this.c("gold");
        c.beginPath();
        c.arc(0, 0, 5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = this.c("magma");
        c.lineWidth = 1;
        c.stroke();
        c.fillStyle = this.c("ink");
        c.fillRect(-1, -3, 2, 6);
      } else {
        this.path(
          [
            [0, -6],
            [4, 0],
            [0, 7],
            [-4, 0],
          ],
          this.c("ice"),
        );
      }
      c.restore();
    }
    if (this.aura) {
      c.save();
      c.translate(this.player.x, this.player.y);
      c.strokeStyle = this.c("ice");
      c.shadowColor = this.c("ice");
      c.shadowBlur = 10;
      c.globalAlpha = 0.65;
      c.beginPath();
      const r = 78 + this.aura * 10;
      for (let j = 0; j <= 40; j++) {
        const a = (j / 40) * Math.PI * 2;
        const radius = r + Math.sin(j * 3 + this.time * 18) * 5;
        j
          ? c.lineTo(Math.cos(a) * radius, Math.sin(a) * radius)
          : c.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
      }
      c.stroke();
      c.restore();
    }
    for (const e of this.enemies) this.monster(e);
    this.hero();
    for (const b of this.bullets) {
      c.save();
      c.strokeStyle = this.c(b.hostile ? "danger" : "energy");
      c.fillStyle = c.strokeStyle;
      c.shadowColor = c.strokeStyle;
      c.shadowBlur = 10;
      c.lineWidth = b.hostile ? 4 : 3;
      c.beginPath();
      c.moveTo(b.x, b.y);
      c.lineTo(b.x - b.vx * 0.025, b.y - b.vy * 0.025);
      c.stroke();
      if (b.hostile) {
        c.beginPath();
        c.arc(b.x, b.y, 5, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    for (const q of this.particles) {
      c.globalAlpha = Math.max(0, q.life / q.max);
      c.fillStyle = q.color;
      c.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    c.globalAlpha = 1;
    c.textAlign = "center";
    for (const t of this.texts) {
      c.globalAlpha = Math.min(1, t.life * 3);
      c.fillStyle = this.c(t.crit ? "gold" : "text");
      c.font = (t.crit ? "bold 14" : "11") + "px monospace";
      c.fillText(t.text, t.x, t.y);
    }
    c.globalAlpha = 1;
    c.restore();
    const v = c.createRadialGradient(
      this.width / 2,
      this.height / 2,
      this.width * 0.15,
      this.width / 2,
      this.height / 2,
      this.height * 0.65,
    );
    v.addColorStop(0, "transparent");
    v.addColorStop(1, this.c("ink"));
    c.globalAlpha = 0.48;
    c.fillStyle = v;
    c.fillRect(0, 0, this.width, this.height);
    c.globalAlpha = 1;
    if (this.joy) {
      const j = this.joy;
      c.save();
      c.globalAlpha = 0.3;
      c.strokeStyle = this.c("text");
      c.fillStyle = this.c("metal");
      c.lineWidth = 1;
      c.beginPath();
      c.arc(j.x, j.y, 44, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.globalAlpha = 0.65;
      c.fillStyle = this.c("energy");
      c.beginPath();
      c.arc(j.x + j.dx, j.y + j.dy, 16, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }
}
