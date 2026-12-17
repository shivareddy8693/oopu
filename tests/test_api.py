import pytest
from fastapi.testclient import TestClient

from backend.main import app

start = dict(exercise="squat", side="left", started_at="2026-12-10T06:00:00Z")
rep = dict(
    completed_at="2026-12-10T06:00:03Z",
    rep_index=1,
    min_angle_deg=90,
    max_angle_deg=166,
    duration_ms=1250,
)
end = dict(finished_at="2026-12-10T06:00:07Z", tracking_warnings=0, total_reps=1)
base = "/api/sessions"


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE", str(tmp_path / "test.db"))
    return TestClient(app)


def test_events(api):
    key = base + "/" + api.post(base, json=start).json()["session_id"]
    assert api.post(key + "/reps", json=rep).is_success
    assert api.post(key + "/reps", json=rep).status_code == 409
    assert api.post(key + "/finish", json=end | dict(total_reps=2)).status_code == 409
    assert api.post(key + "/finish", json=end).json()["duration_ms"] == 7000
    assert api.post(key + "/reps", json=rep | dict(rep_index=2)).status_code == 409
    assert len(api.get(key).json()["reps"]) == 1
    assert api.get(base + "?exercise=bicep_curl").json() == []


@pytest.mark.parametrize(
    "payload,code",
    [
        (dict(side="near"), 422),
        (dict(video="x"), 422),
        (dict(started_at="oops"), 400),
        (dict(total_reps=2), 409),
        (dict(active_ms=500), 400),
        (dict(finished_at=start["started_at"]), 400),
        (dict(reps=[rep | dict(duration_ms=300)]), 400),
    ],
)
def test_reject(api, payload, code):
    assert (
        api.post(
            base + "/save", json=start | end | dict(reps=[rep]) | payload
        ).status_code
        == code
    )
    assert api.get(base).json() == []


def test_atomic(api):
    assert api.post(
        base + "/save", json=start | end | dict(reps=[rep], active_ms=5000)
    ).is_success
    assert api.get(base).json()[0]["duration_ms"] == 5000
    assert api.get(base + "/bad").status_code == 404
