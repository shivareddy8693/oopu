import type { Exercise, Side, Event } from "./counter";
export type Log = {
  exercise: Exercise;
  side: Side;
  started_at: string;
  finished_at: string;
  tracking_warnings: number;
  total_reps: number;
  active_ms: number;
  reps: Event[];
  demo: boolean;
};
export type Session = Omit<Log, "active_ms" | "reps"> & {
  session_id: string;
  duration_ms: number;
  reps?: Event[];
};
export const browserOnly = import.meta.env.VITE_STORAGE === "browser";
const key = "posetally.v1";
const read = (): Session[] => JSON.parse(localStorage.getItem(key) ?? "[]");
async function api(path: string, options?: RequestInit) {
  const response = await fetch("/api/sessions" + path, options);
  if (!response.ok)
    throw Error("Could not access workout log (" + response.status + ").");
  return response.json();
}
export const history = async (): Promise<Session[]> =>
  browserOnly ? read() : api("");
export const detail = async (id: string): Promise<Session> =>
  browserOnly ? read().find((s) => s.session_id === id)! : api("/" + id);
export async function save(record: Log) {
  if (browserOnly) {
    const entry = {
      ...record,
      duration_ms: record.active_ms,
      session_id: crypto.randomUUID(),
    };
    localStorage.setItem(key, JSON.stringify([entry, ...read()]));
  } else
    await api("/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    });
}
