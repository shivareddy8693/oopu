import json
import platform
import statistics
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlretrieve

import imageio_ffmpeg
from playwright.sync_api import sync_playwright

work = TemporaryDirectory()
video = Path(work.name) / "fixture.y4m"
image = Path(work.name) / "pose.jpg"
urlretrieve("https://storage.googleapis.com/mediapipe-assets/pose.jpg", image)

subprocess.run(
    [
        imageio_ffmpeg.get_ffmpeg_exe(),
        "-y",
        "-loglevel",
        "error",
        "-loop",
        "1",
        "-i",
        str(image),
        "-vf",
        "scale=960:640",
        "-pix_fmt",
        "yuv420p",
        "-frames:v",
        "3",
        "-f",
        "yuv4mpegpipe",
        str(video),
    ],
    check=True,
)
with sync_playwright() as p:
    browser = p.chromium.launch(
        channel="chrome",
        args=[
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            "--use-file-for-fake-video-capture=" + str(video),
        ],
    )
    page = browser.new_page()
    page.on("pageerror", lambda e: print(str(e)))
    page.goto("http://127.0.0.1:8001")
    page.get_by_text("Start camera").click()
    page.get_by_text("End set").wait_for(timeout=20000)
    page.wait_for_timeout(2400)
    print(page.locator("body").inner_text())
    data = page.evaluate(
        """async()=>{const canvas=document.querySelector('canvas');const frames=[];const start=performance.now();let changed=start;let last=document.querySelector('aside p').innerText;while(performance.now()-start<10000){await new Promise(r=>setTimeout(r,100));const cur=document.querySelector('aside p').innerText;const m=cur.match(/Raw (\\d+)°\\s+(\\d+) FPS · (\\d+) ms/);if(m)frames.push(m.slice(1).map(Number))}return frames}"""
    )
    print("samples", len(data))
    if not data:
        raise RuntimeError("No valid knee angle captured")
    if data:
        result = dict(
            browser="Chrome " + browser.version,
            device=platform.platform(),
            input="Repeated public MediaPipe pose.jpg, 960x640 fake camera, 10s polling at 100ms after warmup",
            samples=len(data),
            median_knee_deg=statistics.median(a for a, b, c in data),
            median_ui_fps=statistics.median(b for a, b, c in data),
            median_processing_ms=statistics.median(c for a, b, c in data),
        )
        print(result)
        Path("evaluation/inference.json").write_text(json.dumps(result, indent=2))
    browser.close()
