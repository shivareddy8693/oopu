import {
  joints,
  visible,
  type Exercise,
  type Side,
  type Point,
} from "./counter";
export async function detector() {
  const { FilesetResolver, PoseLandmarker } =
    await import("@mediapipe/tasks-vision");
  const vision = await FilesetResolver.forVisionTasks(
    new URL("wasm", document.baseURI).href,
  );
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: new URL("pose.task", document.baseURI).href,
    },
    runningMode: "VIDEO",
    numPoses: 1,
  });
}
export function draw(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  exercise: Exercise,
  side: Side,
) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  const active = joints(exercise, side);
  function link(i: number, j: number, main = false) {
    const a = points[i],
      b = points[j];
    if (!visible(a) || !visible(b)) return;
    ctx.strokeStyle = main ? "#ccff52" : "#ffffffaa";
    ctx.lineWidth = w * (main ? 0.006 : 0.0025);
    ctx.beginPath();
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
    ctx.stroke();
  }
  for (const [i, j] of [
    [11, 12],
    [11, 13],
    [13, 15],
    [12, 14],
    [14, 16],
    [11, 23],
    [12, 24],
    [23, 24],
    [23, 25],
    [25, 27],
    [24, 26],
    [26, 28],
    [27, 31],
    [28, 32],
  ])
    link(i, j);
  link(active[0], active[1], true);
  link(active[1], active[2], true);
  for (const i of active) {
    const p = points[i];
    if (!visible(p)) continue;
    ctx.beginPath();
    ctx.arc(w * p.x, h * p.y, w * 0.009, 0, Math.PI * 2);
    ctx.fillStyle = "#ccff52";
    ctx.fill();
    ctx.strokeStyle = "#122222";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}
