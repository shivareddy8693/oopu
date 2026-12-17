"""Single-profile workout log. Accept only numeric events and session metadata."""

import os
import sqlite3
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

load_dotenv()
app = FastAPI(title="Oopu", description="Real-Time Computer Vision Fitness Coach")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
Exercise = Literal["squat", "bicep_curl"]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Start(Input):
    exercise: Exercise
    side: Literal["left", "right"]
    started_at: str
    demo: bool = False


class Rep(Input):
    rep_index: int = Field(gt=0)
    completed_at: str
    min_angle_deg: float = Field(ge=0, le=180)
    max_angle_deg: float = Field(ge=0, le=180)
    duration_ms: int = Field(gt=0)


class Finish(Input):
    finished_at: str
    tracking_warnings: int = Field(ge=0)
    total_reps: int = Field(ge=0)
    active_ms: int | None = Field(default=None, ge=0)


class Complete(Start, Finish):
    reps: list[Rep] = Field(max_length=5000)


def timestamp(value):
    try:
        dt = datetime.fromisoformat(value)
        if dt.tzinfo is None or "T" not in value:
            raise ValueError()
        return dt.astimezone(timezone.utc)
    except (ValueError, OverflowError):
        raise HTTPException(400, "Use ISO timestamps with a timezone.")


@contextmanager
def storage():
    with closing(
        sqlite3.connect(os.getenv("DATABASE", "workouts.db"), timeout=10)
    ) as db:
        db.row_factory = sqlite3.Row
        db.executescript("""
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS sessions(session_id TEXT PRIMARY KEY,exercise TEXT,side TEXT,started_at TEXT,finished_at TEXT,duration_ms INTEGER,total_reps INTEGER,tracking_warnings INTEGER,state TEXT,demo INTEGER);
    CREATE TABLE IF NOT EXISTS rep_events(rep_event_id TEXT PRIMARY KEY,session_id TEXT REFERENCES sessions,rep_index INTEGER,completed_at TEXT,min_angle_deg REAL,max_angle_deg REAL,duration_ms INTEGER,UNIQUE(session_id,rep_index));
    BEGIN IMMEDIATE;
    """)
        with db:
            yield db


def get(db, key, active=False):
    row = db.execute("SELECT * FROM sessions WHERE session_id=?", (key,)).fetchone()
    if not row:
        raise HTTPException(404, "Unknown session")
    if active and row["state"] != "active":
        raise HTTPException(409, "Session already finished")
    return dict(row)


def create(db, body):
    key = str(uuid4())
    db.execute(
        "INSERT INTO sessions VALUES (?,?,?,?,NULL,0,0,0,'active',?)",
        (
            key,
            body.exercise,
            body.side,
            timestamp(body.started_at).isoformat(),
            body.demo,
        ),
    )
    return key


def add(db, key, r):
    s = get(db, key, True)
    prev = db.execute(
        "SELECT * FROM rep_events WHERE session_id=? ORDER BY rep_index DESC LIMIT 1",
        (key,),
    ).fetchone()
    if r.rep_index != (prev["rep_index"] + 1 if prev else 1):
        raise HTTPException(409, "Expected next sequential rep index")
    low, high = (600, 12000) if s["exercise"] == "squat" else (400, 8000)
    end = timestamp(r.completed_at)
    start = timestamp(prev["completed_at"] if prev else s["started_at"])
    if (
        not low <= r.duration_ms <= high
        or r.min_angle_deg > r.max_angle_deg
        or (end - start).total_seconds() * 1000 + 1 < r.duration_ms
    ):
        raise HTTPException(400, "Invalid rep times or angle range")
    rid = str(uuid4())
    db.execute(
        "INSERT INTO rep_events VALUES(?,?,?,?,?,?,?)",
        (
            rid,
            key,
            r.rep_index,
            end.isoformat(),
            r.min_angle_deg,
            r.max_angle_deg,
            r.duration_ms,
        ),
    )
    return dict(stored=True, rep_event_id=rid)


def finish(db, key, body):
    s = get(db, key, True)
    end = timestamp(body.finished_at)
    wall = round((end - timestamp(s["started_at"])).total_seconds() * 1000)
    duration = body.active_ms if body.active_ms is not None else wall
    count, last, total = db.execute(
        "SELECT count(*),max(completed_at),coalesce(sum(duration_ms),0) FROM rep_events WHERE session_id=?",
        (key,),
    ).fetchone()
    if body.total_reps != count:
        raise HTTPException(409, "Count differs from stored rep events")
    if duration < total or duration > wall or (last and end < timestamp(last)):
        raise HTTPException(400, "Inconsistent session times")
    db.execute(
        "UPDATE sessions SET state='finished',finished_at=?,total_reps=?,tracking_warnings=?,duration_ms=? WHERE session_id=?",
        (end.isoformat(), count, body.tracking_warnings, duration, key),
    )
    return get(db, key)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/sessions")
def begin(body: Start):
    with storage() as db:
        return dict(session_id=create(db, body), state="active")


@app.post("/api/sessions/save")
def save(body: Complete):
    with storage() as db:
        key = create(db, body)
        for r in body.reps:
            add(db, key, r)
        return finish(db, key, body)


@app.post("/api/sessions/{key}/reps")
def rep(key: str, body: Rep):
    with storage() as db:
        return add(db, key, body)


@app.post("/api/sessions/{key}/finish")
def done(key: str, body: Finish):
    with storage() as db:
        return finish(db, key, body)


@app.get("/api/sessions")
def history(exercise: Exercise | None = None):
    with storage() as db:
        return [
            dict(r)
            for r in db.execute(
                "SELECT * FROM sessions WHERE state='finished' AND (? IS NULL OR exercise=?) ORDER BY started_at DESC",
                (exercise, exercise),
            )
        ]


@app.get("/api/sessions/{key}")
def details(key: str):
    with storage() as db:
        return get(db, key) | dict(
            reps=[
                dict(r)
                for r in db.execute(
                    "SELECT * FROM rep_events WHERE session_id=? ORDER BY rep_index",
                    (key,),
                )
            ]
        )


dist = Path(__file__).resolve().parents[1] / "frontend/dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True))
