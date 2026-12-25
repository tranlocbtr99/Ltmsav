#!/usr/bin/env python3
"""
Extract razor-sharp transparent RGBA cutouts for all 16 Shuimo pet artworks
using Hugging Face Space `not-lain/background-removal` (/png, RMBG-2.0).

Outputs optimized 360x360 RGBA PNGs to public/art/pet/cutout/{fox|dragon}-lv{1..8}.png
for the true-to-2D Three.js WebGL 3D relief stage.
"""

from __future__ import annotations

import argparse
import sys
import tempfile
import time
from pathlib import Path

import httpx
from gradio_client import Client, handle_file
from PIL import Image

RMBG_SPACE = "not-lain/background-removal"
OUT_SIZE = 360
MARGIN_RATIO = 0.06  # 6% transparent padding so ears/tails/antlers/rings never clip


def log(msg: str) -> None:
    print(msg, flush=True)


def extract_one(src_jpg: Path, dst_png: Path, work_dir: Path) -> None:
    stage = src_jpg.stem
    up_png = work_dir / f"{stage}-512.png"
    with Image.open(src_jpg) as im:
        im.convert("RGB").resize((512, 512), Image.Resampling.LANCZOS).save(up_png, format="PNG")

    rmbg_path: Path | None = None
    last_err: Exception | None = None
    for attempt in range(1, 4):
        try:
            client = Client(RMBG_SPACE, verbose=False)
            result = client.predict(f=handle_file(str(up_png)), api_name="/png")
            out_file = result[0] if isinstance(result, (list, tuple)) else result
            if isinstance(out_file, dict):
                out_file = out_file.get("path") or out_file.get("url")
            if not out_file:
                raise RuntimeError(f"Empty RMBG response: {result!r}")
            s = str(out_file)
            if s.startswith("http"):
                raw_dst = work_dir / f"{stage}-rmbg.png"
                with httpx.Client(timeout=90.0, follow_redirects=True) as hc:
                    r = hc.get(s)
                    r.raise_for_status()
                    raw_dst.write_bytes(r.content)
                rmbg_path = raw_dst
            else:
                rmbg_path = Path(s)
            break
        except Exception as exc:
            last_err = exc
            log(f"  [warn] {stage} attempt {attempt}/3 failed: {exc}")
            time.sleep(2 * attempt)

    if rmbg_path is None:
        raise RuntimeError(f"RMBG failed for {stage}: {last_err}")

    with Image.open(rmbg_path) as im:
        rgba = im.convert("RGBA")
        alpha = rgba.split()[-1]
        bbox = alpha.getbbox()
        if not bbox:
            raise RuntimeError(f"Cutout fully transparent for {stage}")
        min_a, max_a = alpha.getextrema()
        if min_a >= 240 or max_a <= 20:
            raise RuntimeError(f"Invalid alpha range for {stage}: min={min_a}, max={max_a}")

        cropped = rgba.crop(bbox)
        target = int(OUT_SIZE * (1.0 - 2.0 * MARGIN_RATIO))
        cropped.thumbnail((target, target), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
        ox = (OUT_SIZE - cropped.width) // 2
        oy = (OUT_SIZE - cropped.height) // 2
        canvas.paste(cropped, (ox, oy), cropped)

        # Quantize lightly? Keep full crisp RGBA colors + clean PNG zlib compression
        # (360x360 RGBA PNGs are ~60-110 KB each, ~1.2 MB total for all 16!)
        dst_png.parent.mkdir(parents=True, exist_ok=True)
        canvas.save(dst_png, format="PNG", optimize=True, compress_level=9)

    log(f"[OK] {dst_png.name} {dst_png.stat().st_size} bytes")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--in-dir", default="public/art/pet")
    parser.add_argument("--out-dir", default="public/art/pet/cutout")
    parser.add_argument("--stages", default="", help="Optional comma-separated subset")
    args = parser.parse_args()

    in_dir = Path(args.in_dir)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.stages.strip():
        stages = [s.strip() for s in args.stages.split(",") if s.strip()]
    else:
        stages = [f"{p}-lv{lv}" for p in ("fox", "dragon") for lv in range(1, 9)]

    failed: list[str] = []
    with tempfile.TemporaryDirectory(prefix="ltmsav-cutouts-") as tmp:
        work_dir = Path(tmp)
        for st in stages:
            try:
                extract_one(in_dir / f"{st}.jpg", out_dir / f"{st}.png", work_dir)
            except Exception as exc:
                log(f"[FAIL] {st}: {exc}")
                failed.append(st)

    if failed:
        log(f"Failed cutouts: {', '.join(failed)}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
