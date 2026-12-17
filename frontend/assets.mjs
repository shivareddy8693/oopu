import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
mkdirSync("public", { recursive: true });
cpSync("node_modules/@mediapipe/tasks-vision/wasm", "public/wasm", {
  recursive: true,
});
const r = await fetch(
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
);
if (!r.ok) throw Error("Could not fetch pose model");
const bytes = new Uint8Array(await r.arrayBuffer());
if (
  createHash("sha256").update(bytes).digest("hex") !==
  "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"
)
  throw Error("Unexpected pose model checksum");
writeFileSync("public/pose.task", bytes);
