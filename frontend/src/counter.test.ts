import { test, expect } from "vitest";
import { Counter, angle, joints } from "./counter";
import { demoAngle } from "./Guide";
test("pixel aspect ratio and clamping", () => {
  expect(
    angle(
      [
        { x: 0.5, y: 0 },
        { x: 0, y: 0 },
        { x: 0.5, y: 1 },
      ],
      2,
    ),
  ).toBeCloseTo(45);
  expect(
    angle([
      { x: 0, y: 0 },
      { x: 0.5, y: 0 },
      { x: 1, y: 0 },
    ]),
  ).toBe(180);
  expect(joints("bicep_curl", "right")).toEqual([12, 14, 16]);
});
test("reject invisible, missing and degenerate points", () => {
  const p = { x: 0.1, y: 0.2 },
    q = { x: 0.4, y: 0.8 };
  for (const a of [
    p,
    { x: 2, y: 0 },
    { x: 0, y: 0, visibility: 0.64 },
    { x: 0.4, y: 0.1, presence: 0 },
  ])
    expect(angle([a, p, q])).toBeNull();
  expect(angle([])).toBeNull();
});
for (const e of ["squat", "bicep_curl"] as const) {
  test(e + " counts five complete simulated cycles", () => {
    const c = new Counter(e);
    for (let t = 0; t < 18000; t += 40) c.step(demoAngle(e, t), t);
    expect(c.events).toHaveLength(5);
  });
  test(e + " tracking gap interrupts rep", () => {
    const c = new Counter(e);
    for (let i = 0; i < 80; i++)
      c.step(i < 10 ? 170 : i < 30 ? 50 : i < 60 ? null : 170, i * 40);
    expect(c.losses).toBe(1);
    expect(c.events).toHaveLength(0);
  });
  test(e + " rejects overspeed, timeout and single-frame spikes", () => {
    for (const [frames, step] of [
      [16, 5],
      [800, 40],
      [1, 40],
    ]) {
      const c = new Counter(e);
      for (let i = 0; i < 40 + frames; i++)
        c.step(i >= 15 && i < 15 + frames ? 40 : 170, i * step);
      expect(c.events).toHaveLength(0);
    }
  });
}
test("never counts from an unobserved start", () => {
  const c = new Counter("squat");
  for (let i = 0; i < 100; i++) c.step(i < 50 ? 80 : 170, i * 40);
  expect(c.events.length).toBe(0);
});
