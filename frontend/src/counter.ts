export type Exercise = "squat" | "bicep_curl";
export type Side = "left" | "right";
export type Point = {
  x: number;
  y: number;
  visibility?: number;
  presence?: number;
};
export type Event = {
  rep_index: number;
  completed_at: string;
  duration_ms: number;
  min_angle_deg: number;
  max_angle_deg: number;
};
export const thresholds = {
  squat: { top: 155, bottom: 105, min: 600, max: 12000 },
  bicep_curl: { top: 145, bottom: 70, min: 400, max: 8000 },
};
export const joints = (exercise: Exercise, side: Side) =>
  (exercise === "squat" ? [23, 25, 27] : [11, 13, 15]).map(
    (i) => i + Number(side === "right"),
  );
export const visible = (p?: Point) =>
  p &&
  p.x >= 0 &&
  p.x <= 1 &&
  p.y >= 0 &&
  p.y <= 1 &&
  (p.visibility ?? 1) >= 0.65 &&
  (p.presence ?? 1) >= 0.65;

export function angle([a, b, c]: Point[], aspect = 1) {
  if (!visible(a) || !visible(b) || !visible(c)) return null;
  const ux = (a.x - b.x) * aspect,
    uy = a.y - b.y,
    vx = (c.x - b.x) * aspect,
    vy = c.y - b.y;
  const norm = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (norm < 1e-7) return null;
  return (
    (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / norm))) * 180) /
    Math.PI
  );
}
export class Counter {
  events: Event[] = [];
  phase: "ready" | "tracking" | "partial" = "ready";
  smooth: number | null = null;
  last: number | null = null;
  lost = false;
  losses = 0;
  high = 0;
  low = 0;
  began = 0;
  peak = 0;
  trough = 180;
  warning = "";
  until = 0;
  config;
  constructor(exercise: Exercise) {
    this.config = thresholds[exercise];
  }
  reset() {
    this.phase = "ready";
    this.high = this.low = 0;
    this.last = this.smooth = null;
    this.lost = false;
    this.peak = 0;
    this.trough = 180;
  }
  warn(message: string, t: number) {
    this.warning = message;
    this.until = t + 1500;
  }
  step(raw: number | null, t: number, wall = Date.now()) {
    const cfg = this.config;
    if (t >= this.until) this.warning = "";
    if (this.last !== null && t - this.last > 500) {
      const lost = this.lost;
      this.reset();
      this.lost = lost;
      this.warn("Tracking interrupted · reset to start", t);
    }
    if (raw === null || !Number.isFinite(raw) || raw < 0 || raw > 180) {
      if (!this.lost) this.losses++;
      this.lost = true;
      this.low = this.high = 0;
      return;
    }
    this.last = t;
    this.lost = false;
    const a: number = (this.smooth =
      this.smooth === null ? raw : 0.35 * raw + 0.65 * this.smooth);
    this.high = a >= cfg.top ? this.high + 1 : 0;
    this.low = a <= cfg.bottom ? this.low + 1 : 0;
    if (this.phase === "ready") {
      if (this.high >= 4) {
        this.phase = "tracking";
        this.peak = a;
        this.trough = a;
      }
      return;
    }
    this.peak = Math.max(a, this.peak);
    this.trough = Math.min(a, this.trough);
    if (this.phase === "tracking") {
      if (this.low >= 4) {
        this.phase = "partial";
        this.began = t;
      } else if (this.high >= 4) {
        this.peak = a;
        this.trough = a;
      }
      return;
    }
    const duration = t - this.began;
    if (duration > cfg.max) {
      this.reset();
      this.warn("Rep timed out · reset to start", t);
      return;
    }
    if (this.high < 4) return;
    if (duration >= cfg.min) {
      this.events.push({
        rep_index: this.events.length + 1,
        duration_ms: Math.round(duration),
        completed_at: new Date(wall).toISOString(),
        min_angle_deg: Math.round(this.trough),
        max_angle_deg: Math.round(this.peak),
      });
    } else this.warn("Return too fast · rep skipped", t);
    this.phase = "tracking";
    this.peak = a;
    this.trough = a;
  }
}
