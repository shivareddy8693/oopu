import type { Exercise } from "./counter";
// Parametric side view. Fixed segment lengths, with the foot planted.
export function demoAngle(e: Exercise, ms: number) {
  const u = (ms % 3600) / 3600;
  const phase = Math.max(0, Math.min(1, (Math.min(u, 1 - u) - 0.12) / 0.28));
  return (
    170 - (e === "squat" ? 86 : 124) * (0.5 - 0.5 * Math.cos(phase * Math.PI))
  );
}
export function Guide({
  exercise,
  degrees,
}: {
  exercise: Exercise;
  degrees: number;
}) {
  const squat = exercise === "squat";
  type Pair = [number, number];
  const shift = ([x, y]: Pair, length: number, deg: number): Pair => [
    x + length * Math.sin((deg * Math.PI) / 180),
    y - length * Math.cos((deg * Math.PI) / 180),
  ];
  const bend = squat ? 180 - degrees : 5;
  const foot: Pair = [287, 403],
    knee = shift(foot, 91, bend * 0.31),
    hip = shift(knee, 96, -bend * 0.69);
  const neck = shift(hip, 129, bend * 0.4),
    head = shift(neck, 42, bend * 0.4);
  const elbow = shift(neck, 72, squat ? 104 : 172),
    hand = shift(elbow, 68, squat ? 84 : degrees - 8);
  const joints = squat ? [hip, knee, foot] : [neck, elbow, hand];
  const far = ([x, y]: Pair): Pair => [x + 28, y - 6];
  const path = (...p: Pair[]) => p.map((x) => x.join(",")).join(" ");
  return (
    <svg
      viewBox="0 0 600 480"
      className="figure"
      role="img"
      aria-label="Side view showing the tracked joint"
    >
      <defs>
        <radialGradient id="spot">
          <stop stopColor="#617572" stopOpacity=".35" />
          <stop offset="1" stopColor="#253032" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="300" cy="228" r="230" fill="url(#spot)" />
      <g stroke="#728080" opacity=".35" fill="none">
        <circle cx="300" cy="233" r="188" strokeDasharray="3 8" />
        <path d="M82 421H518 M300 25V455 M75 233H525" strokeDasharray="6 9" />
      </g>
      <ellipse cx="298" cy="424" rx="120" ry="9" fill="#0c1316" opacity=".7" />
      <g strokeLinejoin="round" strokeLinecap="round" fill="none">
        <polyline
          points={path(hip, far(knee), far(foot))}
          stroke="#647279"
          strokeWidth="32"
        />
        <polyline
          points={path(neck, far(elbow), far(hand))}
          stroke="#647279"
          strokeWidth="21"
        />
        <path d="M310 401l33 6" stroke="#839197" strokeWidth="18" />
        <polyline
          points={path(foot, knee, hip)}
          stroke="#b5c0bf"
          strokeWidth="33"
        />
        <polyline
          points={path(hip, shift(hip, 65, 180 - bend * 0.69))}
          stroke="#58686d"
          strokeWidth="54"
        />
        <polyline
          points={path(hip, neck, head)}
          stroke="#899697"
          strokeWidth="31"
        />
        <polyline
          points={path(shift(hip, 20, bend * 0.4), neck)}
          stroke="#e5eae5"
          strokeWidth="61"
        />
        <circle cx={head[0] + 4} cy={head[1] - 9} r="26" fill="#bcc8c4" />
        <path
          d={"M" + (head[0] - 17) + " " + (head[1] - 5) + "q-9 -38 38 -22"}
          stroke="#46565b"
          strokeWidth="17"
        />
        <polyline
          points={path(neck, elbow, hand)}
          stroke="#a6b2b3"
          strokeWidth="26"
        />
        <circle cx={hand[0]} cy={hand[1]} r="15" fill="#c2ccc9" />
        <path d="M282 410l35 2" stroke="#caff54" strokeWidth="19" />
        <path d="M274 419h54" stroke="white" strokeWidth="5" />
        <polyline points={path(...joints)} stroke="#23302b" strokeWidth="9" />
        <polyline points={path(...joints)} stroke="#caff54" strokeWidth="4" />
        <circle
          cx={joints[1][0]}
          cy={joints[1][1]}
          r="28"
          stroke="#caff54"
          strokeDasharray="2 5"
          fill="#caff5422"
        />
        {joints.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={i === 1 ? 10 : 7}
            fill="#caff54"
            stroke="#142022"
            strokeWidth="3"
          />
        ))}
        <path
          d={"M" + (joints[1][0] + 30) + " " + joints[1][1] + "h67"}
          stroke="#caff54"
          strokeDasharray="4 4"
        />
      </g>
      <text
        x={joints[1][0] + 105}
        y={joints[1][1] + 6}
        fill="#caff54"
        fontSize="21"
        fontWeight="600"
      >
        {Math.round(degrees)}°
      </text>
    </svg>
  );
}
