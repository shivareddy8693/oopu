# Oopu

**Real-Time Computer Vision Fitness Coach**

Computer Vision · Pose Estimation · Real-Time AI

[Start a workout](https://shivareddy8693.github.io/oopu/) · [Watch the simulated walkthrough](https://shivareddy8693.github.io/oopu/demo.mp4) · [Read the session results](evaluation/results.json)

Count squat and bicep curl repetitions from a side view. Oopu estimates landmarks on the device, shows the measured joint angle and records a repetition only after a complete cycle. Users decide whether to save their session.

![Oopu exercise setup and knee position guide](docs/studio.png)

## Try it

1. Select **Squat** or **Bicep curl** and the side closest to the camera.
2. Select **Start camera** and allow video access. Use good light, keep the tracked joints visible and begin in the upright or extended position. The mirrored preview shows the selected limb.
3. Move through the full cycle, then choose **End set → Save session → History**. A saved row opens a breakdown of angle range and return time per repetition.

**Try simulated set** runs an illustrated motion sequence through the same counter without opening a camera. The demo is labeled in the interface and saved history. [See a simulated set](docs/live.png).

## Run the full stack

Requires Python 3.12, Node 22 or newer, npm, a POSIX shell and a recent browser with WebAssembly and camera support. Tested in Chrome on macOS.

```bash
git clone https://github.com/shivareddy8693/oopu.git
cd oopu
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
./run.sh
```

Open [Oopu](http://127.0.0.1:8001/) or the [FastAPI explorer](http://127.0.0.1:8001/docs). The script runs npm ci, copies WASM from the pinned MediaPipe package, checks the SHA-256 of the [Pose Landmarker Lite float16 v1 model](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task), bundles React and serves it from FastAPI. The SQLite file defaults to `workouts.db`. Set DATABASE in .env to change its path.

For development, run `python -m uvicorn backend.main:app --port 8001` and in another terminal `cd frontend && npm ci && node assets.mjs && npm run dev`. Open the Vite address at localhost port 5173. Camera access requires HTTPS or localhost.

## How counting works

```mermaid
flowchart LR
 A[Camera] --> B[MediaPipe VIDEO mode]
 B --> C[Visible landmarks]
 C --> D[Aspect-corrected 2D angle]
 D --> E[EMA and stable frames]
 F[Simulated angles] --> E
 E --> G[Exercise state machine]
 G --> H[Canvas and live statistics]
 G --> I[Explicit save]
 I --> J[FastAPI and SQLite locally]
 I --> K[Browser storage on Pages]
```

The pretrained model estimates pose. [TypeScript logic](frontend/src/counter.ts) selects the near-side hip, knee and ankle for squats or shoulder, elbow and wrist for curls. It converts normalized coordinates to the image aspect ratio before taking the clamped dot product. Visibility and presence must each be at least 0.65 when supplied. Invalid or degenerate joints interrupt stability checks.

An exponential moving average weights the new angle by 0.35. Each threshold needs four consecutive valid frames. The counter starts at the extended position, requires flexion, then counts the return. Timing measures the interval from confirmed flexion to confirmed extension. Pausing resets partial progress. A tracking gap over 500 ms also requires a fresh starting position.

| Exercise | Extended | Flexed | Accepted return interval |
| --- | --- | --- | --- |
| Squat | ≥155° | ≤105° | 600–12,000 ms |
| Bicep curl | ≥145° | ≤70° | 400–8,000 ms |

These configurable defaults depend on camera position, frame rate and range of motion. This is a movement counter with no medical or injury assessment.

## Session API and privacy

The browser requests video only. No frames, audio or landmark coordinates enter the API. The local app keeps a single SQLite profile and writes active duration, timestamps, exercise, side, demo flag, warning count and per-rep metrics only on **Save**.

| Method and route | Behavior |
| --- | --- |
| GET /health | Service status |
| POST /api/sessions/save | Atomic save of a complete session and its events, used by React |
| POST /api/sessions | Begin an active session for incremental clients |
| POST /api/sessions/{id}/reps | Enforce sequential indexes, duration and angle bounds |
| POST /api/sessions/{id}/finish | Verify server event count and timestamps |
| GET /api/sessions | Finished history with optional exercise filter |
| GET /api/sessions/{id} | Summary and ordered rep events |

The [GitHub Pages workflow](.github/workflows/pages.yml) tests the code and publishes the same frontend built with `VITE_STORAGE=browser`. In this build each visitor's log stays in localStorage. It persists across refreshes on that browser and is cleared with site data. No cloud sync is provided. Keep the single-user API on localhost.

## Evaluation

```bash
python -m pytest -q
cd frontend
npm ci
npm test
npm run evaluate
```

| Test | Result |
| --- | --- |
| [12 synthetic landmark sessions](evaluation/run.ts), six per movement | 12/12 exact counts, mean absolute count error 0.00 reps |
| Zero-count cases including idle, timeout, occlusion and partial movement | 0 false counts across seven sessions |
| Synthetic tracking interruptions | Three sessions with missing landmarks, 1,760 ms combined |
| [Separate inference smoke test](evaluation/inference.json), Apple M4 Pro, headless Chrome 159 | Median displayed 22 FPS and 15 ms processing time |

The fixtures specify the expected count before converting angles to landmark triplets. MAE averages the absolute count difference over sessions. The browser walkthrough also runs two five-rep simulations through the save and history flow.

The inference test repeatedly feeds a single [MediaPipe test image](https://storage.googleapis.com/mediapipe-assets/pose.jpg) to a 960 × 640 simulated camera. It samples the UI 97 times over ten seconds after warmup. Processing time covers detection, overlay and counter updates before rendering. Timing varies with hardware and browser. To repeat it, start the app on port 8001 and run `python -m pip install playwright==1.66.0 imageio-ffmpeg==0.8.2` and `python evaluation/benchmark.py` from the repo root with Chrome installed. The script uses a temporary fixture and writes aggregate statistics.

**Limitations.** These tests establish behavior on controlled inputs. Accuracy on people performing exercises is still unmeasured. Lighting, occlusion, an oblique camera angle or a limited range of motion can cause missed counts. Inference runs on the main thread. Next steps include a consented video evaluation across speeds and viewpoints, calibration and a Web Worker benchmark.

**Interview prompts** — Why correct aspect ratio? How do stable frames and hysteresis affect latency? Why reset an incomplete rep after a gap?

**Attribution and licensing** — Built with React, Vite, TypeScript, Lucide, [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js), FastAPI and SQLite. The model, runtime and third-party components retain their respective terms. No separate reuse license is granted for the project code.
