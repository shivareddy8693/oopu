import { Counter, angle, type Exercise } from "../frontend/src/counter";
import { writeFileSync } from "node:fs";
type Frame = [number | null, number];
const top: Frame = [171, 20],
  low: Frame = [86, 22],
  curl: Frame = [47, 22],
  lost: Frame = [null, 20];
const repeat = (n: number, f: Frame) =>
  Array.from({ length: n }, () => [top, f, top]).flat();
const labels: [Exercise, string, number, Frame[], number?][] = [
  ["squat", "five complete", 5, repeat(5, low)],
  ["squat", "idle", 0, [[170, 120]]],
  ["squat", "partial depth", 0, [top, [118, 30], top]],
  ["squat", "long occlusion", 0, [top, low, lost, top]],
  [
    "squat",
    "two shallow then full",
    1,
    [top, [123, 25], top, [115, 22], top, low, top],
  ],
  ["squat", "short dropout", 1, [top, low, [null, 4], top]],
  ["bicep_curl", "five complete", 5, repeat(5, curl)],
  ["bicep_curl", "too fast", 0, [top, curl, top], 7],
  ["bicep_curl", "tracking lost", 0, [top, curl, lost, top]],
  [
    "bicep_curl",
    "idle jitter",
    0,
    Array.from({ length: 40 }, (_, i) => [i % 2 ? 142 : 149, 3]),
  ],
  ["bicep_curl", "timeout", 0, [top, [48, 250], top]],
  ["bicep_curl", "bounce", 1, [top, curl, [110, 10], curl, top]],
];
const results = labels.map(
  ([exercise, scenario, expected, blocks, dt = 40]) => {
    let t = 0,
      invalid = 0;
    const counter = new Counter(exercise);
    for (const [deg, n] of blocks) {
      for (let i = 0; i < n; i++) {
        const r = ((deg ?? 0) * Math.PI) / 180;
        const raw =
          deg === null
            ? null
            : angle([
                { x: 0.8, y: 0.5 },
                { x: 0.5, y: 0.5 },
                { x: 0.5 + 0.3 * Math.cos(r), y: 0.5 + 0.3 * Math.sin(r) },
              ]);
        if (raw === null) invalid += dt;
        counter.step(raw, t, t);
        t += dt;
      }
    }
    return {
      exercise,
      scenario,
      expected,
      actual: counter.events.length,
      invalid_ms: invalid,
      warnings: counter.losses,
    };
  },
);
console.table(results);
writeFileSync("../evaluation/results.json", JSON.stringify(results, null, 2));
if (results.some((r) => r.actual !== r.expected)) process.exitCode = 1;
