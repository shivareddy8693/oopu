import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  History,
  Camera,
  Play,
  Pause,
  Square,
  ArrowLeft,
  Check,
  ScanLine,
  ShieldCheck,
  Timer,
  ChevronRight,
  Dumbbell,
  PersonStanding,
  RotateCcw,
  Save,
} from "lucide-react";
import { angle, Counter, joints, type Exercise, type Side } from "./counter";
import { detector, draw } from "./pose";
import { Guide, demoAngle } from "./Guide";
import * as api from "./api";
import "./style.css";
const name = { squat: "Squat", bicep_curl: "Bicep curl" };
const timer = (ms: number) =>
  [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
type Page = "setup" | "loading" | "workout" | "summary" | "history";
function App() {
  const [page, setPage] = useState<Page>("setup"),
    [exercise, setExercise] = useState<Exercise>("squat"),
    [side, setSide] = useState<Side>("left");
  const [demo, setDemo] = useState(false),
    [paused, pause] = useState(false),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0),
    [stats, setStats] = useState({ fps: 0, ms: 0, raw: null as number | null });
  const [history, show] = useState<api.Session[]>([]),
    [selected, select] = useState<api.Session>();
  const canvas = useRef<HTMLCanvasElement>(null),
    video = useRef<HTMLVideoElement>(null);
  const model = useRef<Awaited<ReturnType<typeof detector>> | null>(null);
  const clock = useRef({ started: 0, finish: 0, active: 0, from: 0 });
  const counter = useRef(new Counter("squat"));
  const c = counter.current;
  function stop() {
    const stream = video.current?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    if (video.current) video.current.srcObject = null;
    model.current?.close();
    model.current = null;
  }
  useEffect(() => {
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, []);
  async function begin(sample: boolean) {
    setPage("loading");
    setDemo(sample);
    fail("");
    pause(false);
    setElapsed(0);
    setStats({ fps: 0, ms: 0, raw: null });
    counter.current = new Counter(exercise);
    try {
      if (!sample) {
        if (!navigator.mediaDevices)
          throw Error(
            "Open this app on HTTPS or localhost to enable the camera.",
          );
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 960 },
            height: { ideal: 720 },
            facingMode: "user",
          },
          audio: false,
        });
        video.current!.srcObject = stream;
        await video.current!.play();
        model.current = await detector();
      }
      clock.current = {
        started: Date.now(),
        finish: 0,
        active: 0,
        from: performance.now(),
      };
      setPage("workout");
    } catch (e) {
      stop();
      setPage("setup");
      fail(
        "Unable to start tracking. Check camera access and the model download. " +
          (e instanceof Error ? e.message : ""),
      );
    }
  }
  useEffect(() => {
    if (page !== "workout" || paused) return;
    let id = 0,
      last = -1,
      block = performance.now(),
      frames = 0,
      fps = 0,
      recent = 0;
    const v = video.current!,
      pad = canvas.current!,
      ctx = pad.getContext("2d")!;
    function frame(now: number) {
      const ms = clock.current.active + now - clock.current.from;
      if (now - recent >= 1000 / 30) {
        recent = now;
        let raw: number | null = null;
        const before = performance.now();
        if (demo) raw = demoAngle(exercise, ms);
        else if (v.readyState >= 2 && v.currentTime !== last) {
          last = v.currentTime;
          if (pad.width !== v.videoWidth || pad.height !== v.videoHeight) {
            pad.width = v.videoWidth;
            pad.height = v.videoHeight;
          }
          try {
            const result = model.current!.detectForVideo(v, now);
            const points = result.landmarks[0] ?? [];
            draw(ctx, points, exercise, side);
            raw = angle(
              joints(exercise, side).map((i) => points[i]),
              v.videoWidth / v.videoHeight,
            );
          } catch {
            stop();
            fail("Tracking stopped. Restart the camera to try again.");
            setPage("setup");
            return;
          }
        } else if (
          !v.ended &&
          v.readyState >= 2 &&
          c.last !== null &&
          ms - c.last < 500
        ) {
          id = requestAnimationFrame(frame);
          return;
        }
        c.step(raw, ms);
        frames++;
        if (now - block >= 1000) {
          fps = Math.round((frames * 1000) / (now - block));
          block = now;
          frames = 0;
        }
        setStats({ fps, ms: Math.round(performance.now() - before), raw });
        setElapsed(Math.round(ms));
      }
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [page, paused]);
  function toggle() {
    const t = clock.current;
    if (!paused) {
      t.active += performance.now() - t.from;
      c.reset();
      setElapsed(Math.round(t.active));
    } else t.from = performance.now();
    pause(!paused);
  }
  function end() {
    const t = clock.current;
    t.finish = Date.now();
    if (!paused) t.active += performance.now() - t.from;
    setElapsed(Math.min(t.finish - t.started, Math.round(t.active)));
    stop();
    setPage("summary");
  }
  async function logs() {
    fail("");
    select(undefined);
    try {
      show(await api.history());
      setPage("history");
    } catch {
      fail("Could not load history. Check the API or browser storage.");
    }
  }
  async function save() {
    setBusy(true);
    fail("");
    try {
      const t = clock.current;
      await api.save({
        started_at: new Date(t.started).toISOString(),
        finished_at: new Date(t.finish).toISOString(),
        exercise,
        side,
        demo,
        total_reps: c.events.length,
        tracking_warnings: c.losses,
        active_ms: elapsed,
        reps: c.events,
      });
      setPage("setup");
      await logs();
    } catch (e) {
      fail("Save failed. " + String(e));
    } finally {
      setBusy(false);
    }
  }
  const live = page === "workout",
    setup = page === "setup",
    squat = exercise === "squat",
    guide = setup || demo;
  const label = paused
    ? "Paused"
    : c.lost
      ? "Tracking lost"
      : c.phase === "partial"
        ? "Partial rep"
        : c.phase === "ready"
          ? "Ready"
          : "Tracking";
  const help =
    c.warning ||
    (c.lost
      ? "Bring the selected joints into view"
      : c.phase === "ready"
        ? squat
          ? "Stand upright to begin"
          : "Extend your arm to begin"
        : c.phase === "partial"
          ? "Return to the starting position"
          : "Starting position detected");
  return (
    <>
      <header>
        <div className="wrap nav">
          <b className="logo">
            <i>
              <Activity />
            </i>
            PoseTally <small>AI</small>
          </b>
          <nav>
            <button
              disabled={live || page === "loading" || busy}
              onClick={() => {
                setPage("setup");
                fail("");
              }}
              className={page !== "history" ? "tab" : ""}
            >
              <ScanLine /> Studio
            </button>
            <button
              disabled={live || page === "loading" || busy}
              className={page === "history" ? "tab" : ""}
              onClick={logs}
            >
              <History /> History
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div>
            <small>TRAINING STUDIO &nbsp; / &nbsp; {page.toUpperCase()}</small>
            <h1>
              {setup
                ? "Set up your workout"
                : live
                  ? name[exercise]
                  : page === "summary"
                    ? "Session complete"
                    : page === "history"
                      ? "Workout history"
                      : "Starting camera…"}
            </h1>
          </div>
          <span className="privacy">
            <ShieldCheck /> Video stays on your device
          </span>
        </div>
        {error && <p role="alert">{error}</p>}
        <section
          hidden={!setup && !live && page !== "loading"}
          className="split"
        >
          <div className="stage">
            <video hidden={guide} ref={video} muted playsInline />
            <canvas hidden={guide} ref={canvas} />
            {guide && (
              <Guide
                exercise={exercise}
                degrees={
                  setup ? (squat ? 95 : 58) : demoAngle(exercise, elapsed)
                }
              />
            )}
            <div className="pill">
              <em />
              {setup
                ? "Position guide"
                : demo
                  ? "Simulated motion"
                  : "Camera"}{" "}
            </div>
            <div className="foot">
              {setup
                ? "Side view · " +
                  (squat ? "Hip, knee & ankle" : "Shoulder, elbow & wrist")
                : live
                  ? paused
                    ? "Paused"
                    : help
                  : "Allow camera access to continue"}
            </div>
          </div>
          <aside>
            {setup ? (
              <>
                <h2>Choose an exercise</h2>
                {(["squat", "bicep_curl"] as Exercise[]).map((e) => (
                  <button
                    className={"option " + (exercise === e ? "chosen" : "")}
                    key={e}
                    onClick={() => setExercise(e)}
                  >
                    {e === "squat" ? <PersonStanding /> : <Dumbbell />}
                    <div>
                      {name[e]}
                      <span>
                        {e === "squat" ? "Knee angle" : "Elbow angle"}
                      </span>
                    </div>
                    {exercise === e && <Check />}
                  </button>
                ))}
                <h3>Side facing the camera</h3>
                <div className="switch">
                  {(["left", "right"] as Side[]).map((s) => (
                    <button
                      key={s}
                      className={s === side ? "tab" : ""}
                      onClick={() => setSide(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <p>
                  Stand sideways in good light. Keep your{" "}
                  {squat ? "full body" : "upper body and hand"} in the frame.
                </p>
                <button className="primary" onClick={() => begin(false)}>
                  <Camera /> Start camera
                </button>
                <button className="secondary" onClick={() => begin(true)}>
                  <Play /> Try simulated set
                </button>
              </>
            ) : live ? (
              <>
                <div className="between">
                  <small className={c.lost ? "warn" : ""}>{label}</small>
                  <b>
                    <Timer /> {timer(elapsed)}
                  </b>
                </div>
                <div className="total">
                  {String(c.events.length).padStart(2, "0")}{" "}
                  <span>{c.events.length === 1 ? "rep" : "reps"}</span>
                </div>
                <div className="between">
                  <h3>{squat ? "Knee" : "Elbow"} angle</h3>
                  <strong>
                    {c.lost || c.smooth === null
                      ? "—"
                      : Math.round(c.smooth) + "°"}
                  </strong>
                </div>
                <div className="bar">
                  <i
                    style={{
                      width: (c.lost ? 0 : ((c.smooth ?? 0) / 180) * 100) + "%",
                    }}
                  />
                </div>
                <p>
                  {side} side · Raw{" "}
                  {stats.raw === null ? "—" : Math.round(stats.raw) + "°"}
                  <br />
                  {stats.fps} FPS · {stats.ms} ms processing
                </p>
                <p>
                  {demo
                    ? "Simulated angles · camera off"
                    : "MediaPipe · live tracking"}
                </p>
                <button className="primary" onClick={toggle}>
                  {paused ? (
                    <>
                      <Play />
                      Resume
                    </>
                  ) : (
                    <>
                      <Pause />
                      Pause
                    </>
                  )}
                </button>
                <button className="secondary" onClick={end}>
                  <Square /> End set
                </button>
              </>
            ) : (
              <p>
                Waiting for permission and loading the on-device pose model…
              </p>
            )}
          </aside>
        </section>
        {page === "summary" && (
          <aside className="results">
            <small>
              {name[exercise]} · {side} {demo ? " · SIMULATED" : ""}
            </small>
            <div className="total">
              {c.events.length}{" "}
              <span>{c.events.length === 1 ? "rep" : "reps"}</span>
            </div>
            <h2>
              {timer(elapsed)} active · {c.losses} tracking interruptions
            </h2>
            <Reps events={c.events} />
            <div className="actions">
              <button className="primary" disabled={busy} onClick={save}>
                <Save /> Save session
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setPage("setup")}
              >
                <RotateCcw /> Discard
              </button>
            </div>
          </aside>
        )}
        {page === "history" && (
          <aside className="results">
            {selected ? (
              <>
                <button onClick={() => select(undefined)}>
                  <ArrowLeft /> All sessions
                </button>
                <h2>
                  {name[selected.exercise]} · {selected.side} ·{" "}
                  {selected.total_reps}{" "}
                  {selected.total_reps === 1 ? "rep" : "reps"}
                </h2>
                <p>
                  {timer(selected.duration_ms)} active ·{" "}
                  {selected.tracking_warnings} tracking interruptions
                </p>
                <Reps events={selected.reps ?? []} />
              </>
            ) : (
              <>
                <h2>
                  {history.length
                    ? history.length +
                      (history.length === 1
                        ? " saved session"
                        : " saved sessions")
                    : "No sessions yet"}
                </h2>
                {history.map((s) => (
                  <button
                    className="row"
                    key={s.session_id}
                    onClick={async () => {
                      try {
                        select(await api.detail(s.session_id));
                      } catch {
                        fail("Session unavailable");
                      }
                    }}
                  >
                    <div>
                      {name[s.exercise]} {s.demo ? " · Simulated" : ""}
                      <span>
                        {new Date(s.started_at).toLocaleString()} ·{" "}
                        {timer(s.duration_ms)}
                      </span>
                    </div>
                    <div className="bar">
                      <i
                        style={{
                          width:
                            (s.total_reps /
                              Math.max(
                                1,
                                ...history.map((s) => s.total_reps),
                              )) *
                              100 +
                            "%",
                        }}
                      />
                    </div>
                    {s.total_reps} {s.total_reps === 1 ? "rep" : "reps"}
                    <ChevronRight />
                  </button>
                ))}
                <button className="secondary" onClick={() => setPage("setup")}>
                  New workout
                </button>
              </>
            )}
          </aside>
        )}
        <footer>
          {api.browserOnly
            ? "Session storage · this browser"
            : "Session storage · local SQLite"}{" "}
          <a href="https://github.com/shivareddy8693/posetally-ai">
            Source on GitHub ↗
          </a>
        </footer>
      </main>
    </>
  );
}
function Reps({ events }: { events: api.Log["reps"] }) {
  return (
    <div>
      {events.map((e) => (
        <div key={e.rep_index} className="row">
          Rep {e.rep_index}
          <span>
            {e.min_angle_deg}° – {e.max_angle_deg}°
          </span>
          {(e.duration_ms / 1000).toFixed(2)} s return
        </div>
      ))}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
