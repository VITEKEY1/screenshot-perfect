export class GameAudio {
  private context: AudioContext | null = null;
  muted = false;
  unlock() {
    if (!this.context) this.context = new AudioContext();
    void this.context.resume();
  }
  play(kind: "shot" | "hit" | "boom" | "level" | "coin") {
    if (this.muted || !this.context) return;
    const c = this.context;
    const o = c.createOscillator();
    const g = c.createGain();
    const tones = {
      shot: [700, 150, 0.06, 0.015],
      hit: [160, 50, 0.08, 0.03],
      boom: [90, 20, 0.25, 0.08],
      level: [400, 1200, 0.4, 0.08],
      coin: [1000, 1600, 0.08, 0.025],
    };
    const t = tones[kind];
    const [start = 400, end = 100, length = 0.1, volume = 0.03] = t;
    o.type = kind === "boom" ? "sawtooth" : "sine";
    o.frequency.setValueAtTime(start, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(end, c.currentTime + length);
    g.gain.setValueAtTime(volume, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + length);
    o.connect(g);
    g.connect(c.destination);
    o.start();
    o.stop(c.currentTime + length);
  }
  dispose() {
    void this.context?.close();
  }
}
