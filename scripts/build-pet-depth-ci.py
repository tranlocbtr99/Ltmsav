#!/usr/bin/env python3
"""
Build ultra-HD 1024px RGBA WebPs, 512px AI Depth-Anything-V2 maps, and crisp 256px
Shuimo thumbnails from raw 1024x1024 pet renders (`public/art/pet/raw/*.png`).

Outputs per stage ({fox|dragon}-lv{1..8}):
  1. public/art/pet/hd/{stage}.webp         (1024x1024 RGBA WebP, quality=92, method=4)
  2. public/art/pet/depth/{stage}-depth.webp (512x512 grayscale WebP, quality=90)
  3. public/art/pet/{stage}.jpg             (256x256 crisp RGB thumb, quality=90)
"""

from __future__ import annotations

import argparse
import json
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

import httpx
import numpy as np
from gradio_client import Client, handle_file
from PIL import Image, ImageFilter

RMBG_SPACE = "not-lain/background-removal"
DEPTH_MODEL = "depth-anything/Depth-Anything-V2-Small-hf"
HD_SIZE = 1024
DEPTH_SIZE = 512
THUMB_SIZE = 256
MARGIN_RATIO = 0.08  # ~8% clean transparent margin on all sides

FLUX_PROVIDERS = [
    ("black-forest-labs/FLUX.1-dev", 28, True),
    ("multimodalart/FLUX.1-merged", 8, True),
    ("black-forest-labs/FLUX.1-schnell", 4, False),
]


def log(msg: str) -> None:
    print(msg, flush=True)


def bleed_rgb_into_alpha_edges(rgba_arr: np.ndarray, passes: int = 4) -> np.ndarray:
    """
    Bleed valid foreground RGB outward into fully transparent border pixels so
    bilinear/mipmap texture sampling never pulls dark background halos around
    individual fur strands or whiskers.
    """
    out = rgba_arr.copy()
    rgb = out[..., :3].astype(np.float32)
    alpha = out[..., 3]
    valid = alpha > 16

    for _ in range(passes):
        if valid.all() or not valid.any():
            break
        acc_rgb = np.zeros_like(rgb)
        acc_cnt = np.zeros(alpha.shape, dtype=np.float32)
        vf = valid.astype(np.float32)

        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            sr_y = slice(max(0, -dy), rgb.shape[0] - max(0, dy))
            sr_x = slice(max(0, -dx), rgb.shape[1] - max(0, dx))
            ds_y = slice(max(0, dy), rgb.shape[0] - max(0, -dy))
            ds_x = slice(max(0, dx), rgb.shape[1] - max(0, -dx))
            m = vf[sr_y, sr_x]
            acc_rgb[ds_y, ds_x] += rgb[sr_y, sr_x] * m[..., None]
            acc_cnt[ds_y, ds_x] += m

        fill_mask = (~valid) & (acc_cnt > 0)
        if not fill_mask.any():
            break
        rgb[fill_mask] = acc_rgb[fill_mask] / acc_cnt[fill_mask, None]
        valid = valid | fill_mask

    out[..., :3] = np.clip(np.round(rgb), 0, 255).astype(np.uint8)
    return out


def load_prompt_spec(stage: str, scripts_dir: Path) -> tuple[str, int]:
    """Read prompt + seed from scripts/pet-prompts-fox.json or scripts/pet-prompts-dragon.json."""
    fname = "pet-prompts-dragon.json" if stage.startswith("dragon-") else "pet-prompts-fox.json"
    pfile = scripts_dir / fname
    if not pfile.exists():
        raise FileNotFoundError(f"Missing prompt file: {pfile}")
    data = json.loads(pfile.read_text(encoding="utf-8"))
    if stage not in data:
        raise KeyError(f"Stage {stage!r} not found in {pfile.name}")
    entry = data[stage]
    if isinstance(entry, str):
        return entry, 42
    prompt = str(entry.get("prompt") or "").strip()
    if not prompt:
        raise ValueError(f"Empty prompt for {stage} in {pfile.name}")
    seed = int(entry.get("seed", 42))
    return prompt, seed


def generate_raw_art(stage: str, out_png: Path, scripts_dir: Path, work_dir: Path) -> str:
    """Generate 1024x1024 raw pet render via FLUX.1-dev -> FLUX.1-merged -> FLUX.1-schnell."""
    prompt, seed = load_prompt_spec(stage, scripts_dir)
    errors: list[str] = []

    for space_id, steps, has_guidance in FLUX_PROVIDERS:
        for attempt in range(1, 3):
            try:
                log(f"  [art] {stage} -> {space_id} (steps={steps}, seed={seed}, attempt={attempt}/2)")
                client = Client(space_id, verbose=False)
                kwargs: dict[str, Any] = {
                    "prompt": prompt,
                    "seed": seed,
                    "randomize_seed": False,
                    "width": 1024,
                    "height": 1024,
                    "num_inference_steps": steps,
                    "api_name": "/infer",
                }
                if has_guidance:
                    kwargs["guidance_scale"] = 3.5
                result = client.predict(**kwargs)
                first = result[0] if isinstance(result, (list, tuple)) else result
                if isinstance(first, dict):
                    src = first.get("path") or first.get("url")
                else:
                    src = str(first)
                if not src:
                    raise RuntimeError(f"Empty image response from {space_id}: {result!r}")

                tmp_img = work_dir / f"{stage}-gen.tmp"
                if str(src).startswith("http"):
                    with httpx.Client(timeout=120.0, follow_redirects=True) as hc:
                        r = hc.get(str(src))
                        r.raise_for_status()
                        tmp_img.write_bytes(r.content)
                else:
                    tmp_img.write_bytes(Path(str(src)).read_bytes())

                out_png.parent.mkdir(parents=True, exist_ok=True)
                with Image.open(tmp_img) as im:
                    im.convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS).save(out_png, format="PNG")
                log(f"  [art-ok] {stage} generated via {space_id} ({out_png.stat().st_size // 1024}KB)")
                return space_id
            except Exception as exc:
                err_s = str(exc)
                errors.append(f"{space_id}#{attempt}: {err_s}")
                log(f"  [warn] {space_id} failed for {stage}: {err_s}")
                if "ZeroGPU quota" in err_s or "exceeded your ZeroGPU" in err_s:
                    break
                time.sleep(3 * attempt)

    raise RuntimeError(f"All FLUX spaces failed for {stage}: " + " | ".join(errors))


def extract_hd_cutout(src_png: Path, work_dir: Path, stage: str) -> Image.Image:
    """Run RMBG-2.0 via not-lain/background-removal and frame at 1024x1024 RGBA."""
    rmbg_path: Path | None = None
    last_err: Exception | None = None
    for attempt in range(1, 4):
        try:
            client = Client(RMBG_SPACE, verbose=False)
            result = client.predict(f=handle_file(str(src_png)), api_name="/png")
            out_file = result[0] if isinstance(result, (list, tuple)) else result
            if isinstance(out_file, dict):
                out_file = out_file.get("path") or out_file.get("url")
            if not out_file:
                raise RuntimeError(f"Empty RMBG output: {result!r}")
            s = str(out_file)
            if s.startswith("http"):
                raw_dst = work_dir / f"{stage}-rmbg.png"
                with httpx.Client(timeout=120.0, follow_redirects=True) as hc:
                    r = hc.get(s)
                    r.raise_for_status()
                    raw_dst.write_bytes(r.content)
                rmbg_path = raw_dst
            else:
                rmbg_path = Path(s)
            break
        except Exception as exc:
            last_err = exc
            log(f"  [warn] RMBG attempt {attempt}/3 failed for {stage}: {exc}")
            time.sleep(3 * attempt)

    if rmbg_path is None:
        raise RuntimeError(f"RMBG failed for {stage}: {last_err}")

    with Image.open(rmbg_path) as im:
        rgba = im.convert("RGBA")
        alpha = rgba.split()[-1]
        bbox = alpha.getbbox()
        if not bbox:
            raise RuntimeError(f"RMBG produced empty cutout for {stage}")
        min_a, max_a = alpha.getextrema()
        if min_a >= 240 or max_a <= 20:
            raise RuntimeError(f"Invalid alpha extrema for {stage}: min={min_a}, max={max_a}")

        # Crop tight to silhouette, pad into centered square with ~8% transparent margin
        cropped = rgba.crop(bbox)
        target = int(HD_SIZE * (1.0 - 2.0 * MARGIN_RATIO))
        cropped.thumbnail((target, target), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (HD_SIZE, HD_SIZE), (0, 0, 0, 0))
        ox = (HD_SIZE - cropped.width) // 2
        oy = (HD_SIZE - cropped.height) // 2
        canvas.paste(cropped, (ox, oy), cropped)

    # Zero-halo RGB bleed into transparent border
    arr = np.asarray(canvas, dtype=np.uint8)
    arr = bleed_rgb_into_alpha_edges(arr, passes=4)
    return Image.fromarray(arr, mode="RGBA")


def build_depth_map(hd_rgba: Image.Image, depth_pipe: Any) -> Image.Image:
    """
    Estimate anatomical depth via Depth-Anything-V2-Small-hf on a clean neutral-gray
    composite, normalize foreground depth smoothly into [0.15, 1.0], mask by softly
    eroded alpha so silhouette edges taper cleanly with zero cliff artifacts, and
    Gaussian-smooth into a 512x512 grayscale image.
    """
    small_rgba = hd_rgba.resize((DEPTH_SIZE, DEPTH_SIZE), Image.Resampling.LANCZOS)
    gray_bg = Image.new("RGBA", (DEPTH_SIZE, DEPTH_SIZE), (124, 128, 134, 255))
    gray_bg.alpha_composite(small_rgba)
    rgb_in = gray_bg.convert("RGB")

    pred = depth_pipe(rgb_in)
    depth_img = pred["depth"]
    if depth_img.size != (DEPTH_SIZE, DEPTH_SIZE):
        depth_img = depth_img.resize((DEPTH_SIZE, DEPTH_SIZE), Image.Resampling.BICUBIC)
    raw = np.asarray(depth_img.convert("F"), dtype=np.float32)

    alpha_img = small_rgba.split()[-1]
    alpha_raw = np.asarray(alpha_img, dtype=np.float32) / 255.0
    fg_mask = alpha_raw > 0.14
    if not fg_mask.any():
        raise RuntimeError("Empty foreground mask during depth normalization")

    # Ensure robust foreground percentile normalization (avoid outlier spikes)
    fg_vals = raw[fg_mask]
    p2 = float(np.percentile(fg_vals, 2.0))
    p98 = float(np.percentile(fg_vals, 98.0))
    span = max(1e-4, p98 - p2)
    norm = np.clip((raw - p2) / span, 0.0, 1.0)

    # Check if model outputs near-is-bright (standard for Depth-Anything-V2)
    # Remap foreground into [0.15, 1.0] so even thin outer paws/tails stand proud of background
    fg_depth = 0.15 + 0.85 * norm

    # Softly erode + feather alpha mask to eliminate jagged cliff edges on thin whiskers/fur
    eroded = alpha_img.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(radius=1.6))
    soft_mask = np.asarray(eroded, dtype=np.float32) / 255.0
    # Preserve thin whiskers & outer fur strands while tapering fringe cleanly to 0
    soft_mask = np.clip(np.maximum(soft_mask * 1.12, alpha_raw * 0.35), 0.0, 1.0)
    blended = fg_depth * soft_mask
    blended = np.where(alpha_raw < 0.03, 0.0, blended)

    depth_u8 = np.clip(np.round(blended * 255.0), 0, 255).astype(np.uint8)
    out = Image.fromarray(depth_u8, mode="L").filter(ImageFilter.GaussianBlur(radius=1.2))
    return out


def build_shuimo_thumb(hd_rgba: Image.Image, is_dragon: bool) -> Image.Image:
    """Composite crisp HD cutout onto subtle species-matched Shuimo gradient backdrop (256x256)."""
    y_idx, x_idx = np.mgrid[0:THUMB_SIZE, 0:THUMB_SIZE].astype(np.float32)
    nx = (x_idx / (THUMB_SIZE - 1)) * 2.0 - 1.0
    ny = (y_idx / (THUMB_SIZE - 1)) * 2.0 - 1.0
    r = np.clip(np.sqrt(nx * nx + ny * ny), 0.0, 1.35) / 1.35

    if is_dragon:
        # Soft luminous icy-azure glow over deep obsidian-indigo (#0e1b2d)
        c_center = np.array([34.0, 62.0, 96.0], dtype=np.float32)
        c_edge = np.array([14.0, 27.0, 45.0], dtype=np.float32)
    else:
        # Soft warm sakura-plum glow over deep ink-plum (#1b1424)
        c_center = np.array([62.0, 36.0, 64.0], dtype=np.float32)
        c_edge = np.array([27.0, 20.0, 36.0], dtype=np.float32)

    bg_arr = (c_center[None, None, :] * (1.0 - r[..., None]) + c_edge[None, None, :] * r[..., None])
    bg = Image.fromarray(np.clip(np.round(bg_arr), 0, 255).astype(np.uint8), mode="RGB").convert("RGBA")

    fg = hd_rgba.resize((THUMB_SIZE, THUMB_SIZE), Image.Resampling.LANCZOS)
    bg.alpha_composite(fg)
    return bg.convert("RGB")


def verify_outputs(hd_path: Path, depth_path: Path, thumb_path: Path) -> None:
    for wp in (hd_path, depth_path):
        b = wp.read_bytes()
        if len(b) < 12 or b[:4] != b"RIFF" or b[8:12] != b"WEBP":
            raise RuntimeError(f"Invalid WebP signature: {wp}")
    tb = thumb_path.read_bytes()
    if len(tb) < 4 or tb[:2] != b"\xff\xd8":
        raise RuntimeError(f"Invalid JPEG signature: {thumb_path}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", default="public/art/pet/raw")
    parser.add_argument("--out-hd", default="public/art/pet/hd")
    parser.add_argument("--out-depth", default="public/art/pet/depth")
    parser.add_argument("--out-thumb", default="public/art/pet")
    parser.add_argument("--scripts-dir", default="scripts")
    parser.add_argument("--stage", default="", help="Single stage, e.g. fox-lv5")
    parser.add_argument("--stages", default="", help="Optional comma-separated subset")
    parser.add_argument("--gen-art", action="store_true", help="Generate raw 1024x1024 PNG via FLUX.1 if missing or --force")
    parser.add_argument("--force", action="store_true", help="Overwrite existing outputs")
    args = parser.parse_args()

    raw_dir = Path(args.raw_dir)
    out_hd = Path(args.out_hd)
    out_depth = Path(args.out_depth)
    out_thumb = Path(args.out_thumb)
    scripts_dir = Path(args.scripts_dir)
    raw_dir.mkdir(parents=True, exist_ok=True)
    out_hd.mkdir(parents=True, exist_ok=True)
    out_depth.mkdir(parents=True, exist_ok=True)
    out_thumb.mkdir(parents=True, exist_ok=True)

    if args.stage.strip():
        stages = [args.stage.strip()]
    elif args.stages.strip():
        stages = [s.strip() for s in args.stages.split(",") if s.strip()]
    else:
        stages = [f"{p}-lv{lv}" for p in ("fox", "dragon") for lv in range(1, 9)]

    todo: list[str] = []
    for st in stages:
        hd_p = out_hd / f"{st}.webp"
        dp_p = out_depth / f"{st}-depth.webp"
        th_p = out_thumb / f"{st}.jpg"
        if not args.force and hd_p.exists() and dp_p.exists() and th_p.exists():
            log(f"[SKIP] {st} outputs already exist")
        else:
            todo.append(st)

    if not todo:
        log("Nothing to process.")
        return 0

    log(f"[init] Loading {DEPTH_MODEL} on CPU...")
    from transformers import pipeline
    depth_pipe = pipeline("depth-estimation", model=DEPTH_MODEL, device=-1)
    log("[init] Depth model ready!")

    failed: list[str] = []
    with tempfile.TemporaryDirectory(prefix="ltmsav-pet-depth-") as tmp:
        work_dir = Path(tmp)
        for st in todo:
            try:
                src_png = raw_dir / f"{st}.png"
                gen_via = "existing-raw"
                if args.gen_art and (args.force or not src_png.exists()):
                    gen_via = generate_raw_art(st, src_png, scripts_dir, work_dir)
                if not src_png.exists():
                    raise FileNotFoundError(f"Missing raw render: {src_png}")
                hd_path = out_hd / f"{st}.webp"
                depth_path = out_depth / f"{st}-depth.webp"
                thumb_path = out_thumb / f"{st}.jpg"

                log(f"=== Processing {st} (raw={gen_via}) ===")
                hd_rgba = extract_hd_cutout(src_png, work_dir, st)
                depth_img = build_depth_map(hd_rgba, depth_pipe)
                thumb_img = build_shuimo_thumb(hd_rgba, is_dragon=st.startswith("dragon-"))

                hd_rgba.save(hd_path, format="WEBP", quality=92, method=4)
                depth_img.save(depth_path, format="WEBP", quality=90, method=4)
                thumb_img.save(thumb_path, format="JPEG", quality=90, optimize=True)
                verify_outputs(hd_path, depth_path, thumb_path)

                log(
                    f"[OK] {st} | gen={gen_via} "
                    f"hd={hd_path.stat().st_size // 1024}KB "
                    f"depth={depth_path.stat().st_size // 1024}KB "
                    f"thumb={thumb_path.stat().st_size // 1024}KB"
                )
            except Exception as exc:
                log(f"[FAIL] {st}: {exc}")
                failed.append(st)

    if failed:
        log(f"Failed stages: {', '.join(failed)}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
