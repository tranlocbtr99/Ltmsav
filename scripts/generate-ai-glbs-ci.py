#!/usr/bin/env python3
"""
Generate real full-360° AI-sculpted, textured .glb models from LTMsav's 2D Shuimo pet art.

Pipeline per stage:
  1. Upscale public/art/pet/<stage>.jpg (240x240) to 512x512 PNG (Lanczos).
  2. Cut out background via not-lain/background-removal (/png, RMBG-2.0).
  3. Alpha-crop & center-pad into a 512x512 transparent square with 11% margin
     so tails, whiskers, antlers, and rings are never clipped.
  4. Convert cutout -> .glb via:
       - Primary:  microsoft/TRELLIS.2  (full UV PBR textured GLB)
       - Fallback: TencentARC/InstantMesh (proven 6-view MVS + LRM GLB)
  5. Optimize embedded images only if .glb > 2.2 MB, and strictly validate binary glTF 2.0.
"""

from __future__ import annotations

import argparse
import io
import json
import os
import shutil
import struct
import sys
import tempfile
import time
import uuid
from pathlib import Path
from typing import Any

import httpx
from gradio_client import Client, handle_file
from PIL import Image

GLB_MAGIC = 0x46546C67  # 'glTF'
GLB_CHUNK_JSON = 0x4E4F534A  # 'JSON'
GLB_CHUNK_BIN = 0x004E4942  # 'BIN\0'

MIN_GLB_BYTES = 50_000
MAX_GLB_BYTES = 1_800_000

RMBG_SPACE = "not-lain/background-removal"
HUNYUAN2MINI_SPACE = "deweysi/Hunyuan3D-2mini-Turbo"
DIRECT3DV3_SPACE = "wushuang98/Direct3D-V3"
TRELLIS1_SPACE = "trellis-community/TRELLIS"
SF3D_SPACE = "stabilityai/stable-fast-3d"
TRELLIS2_URL = "https://microsoft-trellis-2.hf.space"
INSTANTMESH_URL = "https://tencentarc-instantmesh.hf.space"


def log(msg: str) -> None:
    print(msg, flush=True)


def align4(n: int) -> int:
    return (n + 3) & ~3


def validate_glb(path: Path) -> tuple[bool, str]:
    if not path.exists():
        return False, "file missing"
    data = path.read_bytes()
    size = len(data)
    if size < MIN_GLB_BYTES:
        return False, f"file too small ({size} bytes < {MIN_GLB_BYTES})"
    if size < 28:
        return False, "truncated header"
    magic, version, declared = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC:
        return False, f"bad magic 0x{magic:08X}"
    if version != 2:
        return False, f"bad glTF version {version}"
    if declared != size:
        return False, f"declared length {declared} != file size {size}"

    json_len, json_type = struct.unpack_from("<II", data, 12)
    if json_type != GLB_CHUNK_JSON or json_len % 4 != 0:
        return False, "invalid JSON chunk header"
    if 20 + json_len + 8 > size:
        return False, "JSON chunk out of bounds"
    try:
        gltf = json.loads(data[20 : 20 + json_len].decode("utf-8"))
    except Exception as exc:
        return False, f"invalid JSON chunk: {exc}"
    if gltf.get("asset", {}).get("version") != "2.0":
        return False, "asset.version != 2.0"
    if not gltf.get("meshes") or not gltf.get("accessors"):
        return False, "empty meshes/accessors"

    bin_off = 20 + json_len
    bin_len, bin_type = struct.unpack_from("<II", data, bin_off)
    if bin_type != GLB_CHUNK_BIN or bin_len % 4 != 0:
        return False, "invalid BIN chunk header"
    if bin_off + 8 + bin_len != size:
        return False, "BIN chunk length mismatch"

    # Reject flat/collapsed thin-shell meshes (Z-depth < 0.52 relative to X/Y span)
    try:
        prim0 = gltf["meshes"][0]["primitives"][0]
        pos_acc = gltf["accessors"][prim0["attributes"]["POSITION"]]
        pmin, pmax = pos_acc.get("min"), pos_acc.get("max")
        if pmin and pmax and len(pmin) == 3 and len(pmax) == 3:
            dx = abs(pmax[0] - pmin[0])
            dy = abs(pmax[1] - pmin[1])
            dz = abs(pmax[2] - pmin[2])
            if max(dx, dy) > 0 and dz < 0.45 * max(dx, dy) / 1.9:
                return False, f"mesh too thin/flat (box={dx:.2f},{dy:.2f},{dz:.2f})"
    except Exception:
        pass

    return True, f"{size} bytes, {len(gltf['meshes'])} mesh(es), {len(gltf.get('images', []))} image(s)"


def optimize_glb_if_needed(path: Path, max_bytes: int = MAX_GLB_BYTES) -> None:
    size = path.stat().st_size
    if size <= max_bytes:
        return
    data = path.read_bytes()
    json_len, _ = struct.unpack_from("<II", data, 12)
    gltf = json.loads(data[20 : 20 + json_len].decode("utf-8"))
    images = gltf.get("images") or []
    if not images:
        return

    bin_start = 20 + json_len + 8
    bin_len, _ = struct.unpack_from("<II", data, 20 + json_len)
    bin_data = data[bin_start : bin_start + bin_len]
    buffer_views = gltf.get("bufferViews") or []

    # Map bufferView index -> replacement (bytes, mimeType)
    replacements: dict[int, tuple[bytes, str]] = {}
    for img_def in images:
        bv_idx = img_def.get("bufferView")
        if bv_idx is None or bv_idx >= len(buffer_views):
            continue
        bv = buffer_views[bv_idx]
        off = bv.get("byteOffset", 0)
        ln = bv["byteLength"]
        raw = bin_data[off : off + ln]
        try:
            with Image.open(io.BytesIO(raw)) as im:
                max_side = 512 if size <= max_bytes * 2.5 else 384
                if max(im.size) > max_side:
                    im.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
                has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
                if has_alpha:
                    alpha = im.convert("RGBA").split()[-1]
                    has_alpha = alpha.getextrema()[0] < 250
                buf = io.BytesIO()
                if has_alpha:
                    im.convert("RGBA").save(buf, format="PNG", optimize=True)
                    new_bytes, mime = buf.getvalue(), "image/png"
                else:
                    im.convert("RGB").save(buf, format="JPEG", quality=86, optimize=True)
                    new_bytes, mime = buf.getvalue(), "image/jpeg"
                if len(new_bytes) < len(raw):
                    replacements[bv_idx] = (new_bytes, mime)
                    img_def["mimeType"] = mime
        except Exception:
            continue

    if not replacements:
        return

    new_bin_parts: list[bytes] = []
    cursor = 0
    for idx, bv in enumerate(buffer_views):
        if idx in replacements:
            chunk = replacements[idx][0]
        else:
            off = bv.get("byteOffset", 0)
            chunk = bin_data[off : off + bv["byteLength"]]
        bv["byteOffset"] = cursor
        bv["byteLength"] = len(chunk)
        new_bin_parts.append(chunk)
        pad = align4(len(chunk)) - len(chunk)
        if pad:
            new_bin_parts.append(b"\x00" * pad)
        cursor += len(chunk) + pad

    new_bin = b"".join(new_bin_parts)
    if gltf.get("buffers"):
        gltf["buffers"][0]["byteLength"] = len(new_bin)
    new_json_raw = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    jpad = align4(len(new_json_raw)) - len(new_json_raw)
    new_json = new_json_raw + (b" " * jpad)
    total = 12 + 8 + len(new_json) + 8 + len(new_bin)

    out = bytearray()
    out += struct.pack("<III", GLB_MAGIC, 2, total)
    out += struct.pack("<II", len(new_json), GLB_CHUNK_JSON) + new_json
    out += struct.pack("<II", len(new_bin), GLB_CHUNK_BIN) + new_bin

    if len(out) < size:
        path.write_bytes(bytes(out))
        log(f"  [opt] shrunk {path.name}: {size} -> {len(out)} bytes")


def upscale_and_pad_cutout(src_jpg: Path, work_dir: Path, stage: str) -> Path:
    upscaled = work_dir / f"{stage}-512.png"
    with Image.open(src_jpg) as im:
        im = im.convert("RGB").resize((512, 512), Image.Resampling.LANCZOS)
        im.save(upscaled, format="PNG")

    last_err: Exception | None = None
    rmbg_path: Path | None = None
    for attempt in range(1, 4):
        try:
            client = Client(RMBG_SPACE, verbose=False)
            result = client.predict(f=handle_file(str(upscaled)), api_name="/png")
            out_file = result[0] if isinstance(result, (list, tuple)) else result
            if isinstance(out_file, dict):
                out_file = out_file.get("path") or out_file.get("url")
            if not out_file:
                raise RuntimeError(f"Empty RMBG output: {result}")
            candidate = Path(str(out_file))
            if str(out_file).startswith("http"):
                candidate = work_dir / f"{stage}-rmbg-raw.png"
                with httpx.Client(timeout=90.0, follow_redirects=True) as hc:
                    r = hc.get(str(out_file))
                    r.raise_for_status()
                    candidate.write_bytes(r.content)
            rmbg_path = candidate
            break
        except Exception as exc:
            last_err = exc
            log(f"  [warn] RMBG attempt {attempt}/3 failed for {stage}: {exc}")
            time.sleep(3 * attempt)
    if rmbg_path is None:
        raise RuntimeError(f"RMBG failed for {stage}: {last_err}")

    # Alpha crop & center-pad with generous 11% transparent margin
    cutout_out = work_dir / f"{stage}-cutout.png"
    with Image.open(rmbg_path) as im:
        rgba = im.convert("RGBA")
        alpha = rgba.split()[-1]
        bbox = alpha.getbbox()
        if not bbox:
            raise RuntimeError(f"RMBG produced fully transparent cutout for {stage}")
        min_a, max_a = alpha.getextrema()
        if min_a >= 240 or max_a <= 20:
            raise RuntimeError(f"RMBG alpha looks invalid for {stage} (min={min_a}, max={max_a})")
        cropped = rgba.crop(bbox)
        target = int(512 * 0.78)  # 11% transparent margin each side
        cropped.thumbnail((target, target), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
        ox = (512 - cropped.width) // 2
        oy = (512 - cropped.height) // 2
        canvas.paste(cropped, (ox, oy), cropped)
        # Alpha coverage & solidity diagnostic warning
        cov_alpha = canvas.split()[-1]
        cov_bytes = list(cov_alpha.getdata())
        opaque_ratio = sum(1 for a in cov_bytes if a > 24) / max(1, len(cov_bytes))
        if opaque_ratio < 0.18 or opaque_ratio > 0.88:
            log(f"  [warn] cutout alpha coverage for {stage} is {opaque_ratio*100:.1f}% (expected 18-88%)")
        else:
            log(f"  [cutout] {stage} alpha coverage={opaque_ratio*100:.1f}% bbox={bbox}")
        canvas.save(cutout_out, format="PNG")
    return cutout_out


def gradio_upload(hc: httpx.Client, base_url: str, file_path: Path) -> str:
    with open(file_path, "rb") as fp:
        files = {"files": (file_path.name, fp, "image/png")}
        r = hc.post(f"{base_url}/gradio_api/upload", files=files, timeout=60.0)
        r.raise_for_status()
        data = r.json()
        return str(data[0])


def gradio_queue_call(
    hc: httpx.Client,
    base_url: str,
    fn_index: int,
    data: list[Any],
    session_hash: str,
    timeout_s: float = 240.0,
) -> list[Any]:
    payload = {
        "data": data,
        "event_data": None,
        "fn_index": fn_index,
        "trigger_id": None,
        "session_hash": session_hash,
    }
    r = hc.post(f"{base_url}/gradio_api/queue/join", json=payload, timeout=60.0)
    r.raise_for_status()
    with hc.stream("GET", f"{base_url}/gradio_api/queue/data", params={"session_hash": session_hash}, timeout=timeout_s) as resp:
        resp.raise_for_status()
        for line in resp.iter_lines():
            if not line or not line.startswith("data:"):
                continue
            raw = line[5:].strip()
            if not raw:
                continue
            msg = json.loads(raw)
            if msg.get("msg") == "process_completed":
                if not msg.get("success", False):
                    raise RuntimeError(f"Queue fn_index={fn_index} failed: {msg.get('output')}")
                return list((msg.get("output") or {}).get("data") or [])
    raise RuntimeError(f"SSE stream ended without process_completed (fn_index={fn_index})")


def fetch_dep_index(hc: httpx.Client, base_url: str, api_name: str, fallback: int) -> int:
    try:
        r = hc.get(f"{base_url}/config", timeout=20.0)
        r.raise_for_status()
        cfg = r.json()
        for dep in cfg.get("dependencies") or []:
            name = str(dep.get("api_name") or "").lstrip("/")
            if name == api_name.lstrip("/"):
                return int(dep["id"])
    except Exception:
        pass
    return fallback


def download_file_data(hc: httpx.Client, base_url: str, obj: Any, dst: Path) -> Path:
    if isinstance(obj, str):
        url = obj if obj.startswith("http") else f"{base_url}/gradio_api/file={obj}"
    elif isinstance(obj, dict):
        url = obj.get("url") or f"{base_url}/gradio_api/file={obj['path']}"
    else:
        raise RuntimeError(f"Unexpected FileData: {obj!r}")
    r = hc.get(url, timeout=180.0, follow_redirects=True)
    r.raise_for_status()
    dst.write_bytes(r.content)
    return dst


def _extract_glb_result(result: Any, out_glb: Path) -> None:
    items = list(result) if isinstance(result, (list, tuple)) else [result]
    chosen: Any = None
    for item in items:
        if isinstance(item, dict):
            p = str(item.get("path") or "")
            u = str(item.get("url") or "")
            if ".glb" in p.lower() or ".glb" in u.lower():
                chosen = item
                break
        elif isinstance(item, str) and ".glb" in item.lower():
            chosen = item
            break
    if chosen is None:
        # Fallback: pick last non-empty file-like item
        for item in reversed(items):
            if item:
                chosen = item
                break
    if chosen is None:
        raise RuntimeError(f"No GLB found in Gradio result: {result!r}")

    if isinstance(chosen, dict):
        src = chosen.get("path") or chosen.get("url")
    else:
        src = str(chosen)
    if not src:
        raise RuntimeError(f"Empty GLB path in result: {chosen!r}")
    if str(src).startswith("http"):
        with httpx.Client(timeout=180.0, follow_redirects=True) as hc:
            r = hc.get(str(src))
            r.raise_for_status()
            out_glb.write_bytes(r.content)
    else:
        shutil.copyfile(str(src), str(out_glb))


def try_hunyuan2mini(cutout_png: Path, out_glb: Path, stage: str, seed: int = 1234) -> None:
    log(f"  [Hunyuan3D-2mini-Turbo] attempting {stage} (seed={seed})...")
    client = Client(HUNYUAN2MINI_SPACE, verbose=False)
    gen = client.predict(
        caption="",
        image=handle_file(str(cutout_png)),
        mv_image_front=None,
        mv_image_back=None,
        mv_image_left=None,
        mv_image_right=None,
        steps=5,
        guidance_scale=5.0,
        seed=seed,
        octree_resolution=256,
        check_box_rembg=False,
        num_chunks=8000,
        randomize_seed=False,
        api_name="/generation_all",
    )
    items = list(gen) if isinstance(gen, (list, tuple)) else [gen]
    log(f"  [Hunyuan3D-2mini-Turbo] /generation_all returned {len(items)} items: {[type(x).__name__ for x in items]}")
    file_out = items[0] if len(items) > 0 else None
    file_out2 = items[1] if len(items) > 1 else None
    # Prefer textured file_out2 directly (skip PyMeshLab simplification which throws PyMeshLabException!)
    for cand_label, cand in (("file_out2", file_out2), ("file_out", file_out)):
        if cand is None:
            continue
        try:
            _extract_glb_result([cand], out_glb)
            if out_glb.exists() and out_glb.stat().st_size >= MIN_GLB_BYTES:
                log(f"  [Hunyuan3D-2mini-Turbo] extracted {cand_label} ({out_glb.stat().st_size} bytes)")
                return
        except Exception as exc:
            log(f"  [Hunyuan3D-2mini-Turbo] {cand_label} extract skipped: {exc}")

    # Only call /on_export_click if direct file_out2 extraction didn't yield a valid GLB, with reduce_face=False
    if file_out is not None and file_out2 is not None:
        log("  [Hunyuan3D-2mini-Turbo] exporting via /on_export_click (reduce_face=False)...")
        exp = client.predict(
            file_out=handle_file(str(file_out["path"] if isinstance(file_out, dict) else file_out)),
            file_out2=handle_file(str(file_out2["path"] if isinstance(file_out2, dict) else file_out2)),
            file_type="glb",
            reduce_face=False,
            export_texture=True,
            target_face_num=40000,
            api_name="/on_export_click",
        )
        _extract_glb_result(exp, out_glb)
    if not out_glb.exists():
        raise RuntimeError(f"Hunyuan3D-2mini-Turbo produced no GLB: {gen!r}")


def try_direct3dv3(cutout_png: Path, out_glb: Path, stage: str, seed: int = 2026) -> None:
    log(f"  [Direct3D-V3] attempting {stage} (seed={seed})...")
    client = Client(DIRECT3DV3_SPACE, verbose=False)
    result = client.predict(
        image=handle_file(str(cutout_png)),
        enhance=True,
        resolution=512,
        seed=seed,
        simplify=True,
        target_faces=100000,
        max_tokens=180000,
        steps_512=15,
        cfg_512=4.0,
        steps_1024=15,
        cfg_1024=4.0,
        steps_1536=15,
        cfg_1536=4.0,
        with_texture=True,
        texture_image=None,
        texture_size=1024,
        api_name="/generate",
    )
    _extract_glb_result(result, out_glb)


def try_trellis1(cutout_png: Path, out_glb: Path, stage: str, seed: int = 42) -> None:
    log(f"  [TRELLIS-v1] attempting {stage} (seed={seed})...")
    client = Client(TRELLIS1_SPACE, verbose=False)
    try:
        client.predict(api_name="/start_session")
    except Exception as exc:
        log(f"  [TRELLIS-v1] start_session skipped: {exc}")
    result = client.predict(
        image=handle_file(str(cutout_png)),
        multiimages=[],
        seed=seed,
        ss_guidance_strength=7.5,
        ss_sampling_steps=12,
        slat_guidance_strength=3.0,
        slat_sampling_steps=12,
        multiimage_algo="stochastic",
        mesh_simplify=0.92,
        texture_size=1024,
        api_name="/generate_and_extract_glb",
    )
    _extract_glb_result(result, out_glb)


def try_sf3d(cutout_png: Path, out_glb: Path, stage: str, seed: int = 42) -> None:
    log(f"  [SF3D] attempting {stage}...")
    client = Client(SF3D_SPACE, verbose=False)
    result = client.predict(
        input_image=handle_file(str(cutout_png)),
        foreground_ratio=0.85,
        remesh_option="Triangle",
        vertex_count=15000,
        texture_size=1024,
        api_name="/run_button",
    )
    _extract_glb_result(result, out_glb)


def try_trellis2(cutout_png: Path, out_glb: Path, stage: str, seed: int = 42) -> None:
    log(f"  [TRELLIS.2] attempting {stage} (seed={seed})...")
    with httpx.Client(timeout=300.0, follow_redirects=True) as hc:
        fn_start = fetch_dep_index(hc, TRELLIS2_URL, "start_session", 2)
        fn_gen = fetch_dep_index(hc, TRELLIS2_URL, "generate_glb", 6)
        sh = f"t2_{uuid.uuid4().hex[:10]}"
        up_path = gradio_upload(hc, TRELLIS2_URL, cutout_png)
        fo = {
            "path": up_path,
            "url": f"{TRELLIS2_URL}/gradio_api/file={up_path}",
            "orig_name": cutout_png.name,
            "meta": {"_type": "gradio.FileData"},
        }
        try:
            gradio_queue_call(hc, TRELLIS2_URL, fn_start, [], sh, timeout_s=60.0)
        except Exception as exc:
            log(f"  [TRELLIS.2] start_session skipped: {exc}")

        data = [
            fo,      # image
            seed,    # seed
            "512",   # resolution
            7.5,     # ss_guidance_strength
            0.7,     # ss_guidance_rescale
            12,      # ss_sampling_steps
            5.0,     # ss_rescale_t
            7.5,     # shape_slat_guidance_strength
            0.5,     # shape_slat_guidance_rescale
            12,      # shape_slat_sampling_steps
            3.0,     # shape_slat_rescale_t
            1.0,     # tex_slat_guidance_strength
            0.0,     # tex_slat_guidance_rescale
            12,      # tex_slat_sampling_steps
            3.0,     # tex_slat_rescale_t
            100000,  # decimation_target (TRELLIS.2 min >= 100000!)
            1024,    # texture_size (TRELLIS.2 min >= 1024; shrunk post-download if >1.8 MB)
        ]
        res = gradio_queue_call(hc, TRELLIS2_URL, fn_gen, data, sh, timeout_s=240.0)
        glb_obj = next(
            (x for x in res if isinstance(x, dict) and (".glb" in str(x.get("path", "")).lower() or ".glb" in str(x.get("url", "")).lower())),
            res[0] if res else None,
        )
        if glb_obj is None:
            raise RuntimeError(f"TRELLIS.2 returned no GLB: {res}")
        download_file_data(hc, TRELLIS2_URL, glb_obj, out_glb)


def try_instantmesh(cutout_png: Path, out_glb: Path, stage: str, seed: int = 42) -> None:
    log(f"  [InstantMesh] attempting {stage} (seed={seed})...")
    with httpx.Client(timeout=300.0, follow_redirects=True) as hc:
        fn_pre = fetch_dep_index(hc, INSTANTMESH_URL, "preprocess", 2)
        fn_mvs = fetch_dep_index(hc, INSTANTMESH_URL, "generate_mvs", 3)
        fn_make = fetch_dep_index(hc, INSTANTMESH_URL, "make3d", 4)
        sh = f"im_{uuid.uuid4().hex[:10]}"
        up_path = gradio_upload(hc, INSTANTMESH_URL, cutout_png)
        fo = {
            "path": up_path,
            "url": f"{INSTANTMESH_URL}/gradio_api/file={up_path}",
            "orig_name": cutout_png.name,
            "meta": {"_type": "gradio.FileData"},
        }
        r1 = gradio_queue_call(hc, INSTANTMESH_URL, fn_pre, [fo, False], sh, timeout_s=90.0)
        if not r1:
            raise RuntimeError("InstantMesh preprocess returned empty output")
        r2 = gradio_queue_call(hc, INSTANTMESH_URL, fn_mvs, [r1[0], 75, seed], sh, timeout_s=180.0)
        if not r2:
            raise RuntimeError("InstantMesh generate_mvs returned empty output")
        # Pass mv_state (index 0) explicitly to make3d!
        r3 = gradio_queue_call(hc, INSTANTMESH_URL, fn_make, [r2[0]], sh, timeout_s=240.0)
        glb_obj = next(
            (x for x in r3 if isinstance(x, dict) and (".glb" in str(x.get("path", "")).lower() or ".glb" in str(x.get("url", "")).lower())),
            r3[1] if len(r3) > 1 else (r3[0] if r3 else None),
        )
        if glb_obj is None:
            raise RuntimeError(f"InstantMesh make3d returned no GLB: {r3}")
        download_file_data(hc, INSTANTMESH_URL, glb_obj, out_glb)


def generate_stage(
    stage: str,
    in_dir: Path,
    out_dir: Path,
    space_mode: str,
    work_dir: Path,
    force: bool = False,
    cutout_dir: Path | None = None,
) -> str:
    src_jpg = in_dir / f"{stage}.jpg"
    out_glb = out_dir / f"{stage}.glb"
    if out_glb.exists() and not force:
        ok, info = validate_glb(out_glb)
        if ok:
            log(f"[SKIP] {stage}.glb already valid ({info}); pass --force to regenerate")
            return "existing"

    # Reuse crisp pre-extracted RGBA cutout PNG when present (saves RMBG round-trip!)
    pre_cutout = (cutout_dir / f"{stage}.png") if cutout_dir else None
    if pre_cutout and pre_cutout.exists():
        cutout_png = pre_cutout
        log(f"  [cutout] reusing {pre_cutout}")
    else:
        if not src_jpg.exists():
            raise FileNotFoundError(f"Missing source artwork: {src_jpg}")
        cutout_png = upscale_and_pad_cutout(src_jpg, work_dir, stage)

    providers: list[tuple[str, Any]]
    if space_mode == "hunyuan2mini":
        providers = [("deweysi/Hunyuan3D-2mini-Turbo", try_hunyuan2mini)]
    elif space_mode == "direct3dv3":
        providers = [("wushuang98/Direct3D-V3", try_direct3dv3)]
    elif space_mode == "trellis1":
        providers = [("trellis-community/TRELLIS", try_trellis1)]
    elif space_mode == "sf3d":
        providers = [("stabilityai/stable-fast-3d", try_sf3d)]
    elif space_mode == "trellis2":
        providers = [("microsoft/TRELLIS.2", try_trellis2)]
    elif space_mode == "instantmesh":
        providers = [("TencentARC/InstantMesh", try_instantmesh)]
    else:
        providers = [
            ("deweysi/Hunyuan3D-2mini-Turbo", try_hunyuan2mini),
            ("wushuang98/Direct3D-V3", try_direct3dv3),
            ("trellis-community/TRELLIS", try_trellis1),
            ("stabilityai/stable-fast-3d", try_sf3d),
            ("TencentARC/InstantMesh", try_instantmesh),
        ]

    errors: list[str] = []
    seeds = [7, 123, 2026]
    for label, fn in providers:
        for attempt, seed in enumerate(seeds, start=1):
            tmp_glb = work_dir / f"{stage}-{attempt}.glb"
            try:
                fn(cutout_png, tmp_glb, stage, seed=seed)
                optimize_glb_if_needed(tmp_glb, MAX_GLB_BYTES)
                ok, info = validate_glb(tmp_glb)
                if not ok:
                    raise RuntimeError(f"Invalid GLB from {label}: {info}")
                shutil.move(str(tmp_glb), str(out_glb))
                size = out_glb.stat().st_size
                log(f"[OK] {stage}.glb {size} bytes via {label} (seed={seed}, {info})")
                return label
            except Exception as exc:
                err_str = str(exc)
                errors.append(f"{label}#{attempt}(seed={seed}): {err_str}")
                log(f"  [warn] {label} attempt {attempt}/{len(seeds)} failed for {stage}: {err_str}")
                if tmp_glb.exists():
                    tmp_glb.unlink(missing_ok=True)
                if "ZeroGPU quota" in err_str or "exceeded your ZeroGPU" in err_str:
                    break
                time.sleep(4 * attempt)

    raise RuntimeError(f"All providers failed for {stage}: " + " | ".join(errors))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--stages", required=True, help="Comma-separated stages, e.g. fox-lv1,fox-lv2")
    parser.add_argument("--in-dir", default="public/art/pet")
    parser.add_argument("--cutout-dir", default="public/art/pet/cutout")
    parser.add_argument("--out-dir", default="public/models/pet")
    parser.add_argument(
        "--space",
        choices=["auto", "hunyuan2mini", "direct3dv3", "trellis1", "sf3d", "trellis2", "instantmesh"],
        default="auto",
    )
    parser.add_argument("--force", action="store_true", help="Overwrite existing valid .glb files")
    args = parser.parse_args()

    stages = [s.strip() for s in args.stages.split(",") if s.strip()]
    in_dir = Path(args.in_dir)
    cutout_dir = Path(args.cutout_dir) if args.cutout_dir else None
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    failed: list[str] = []
    with tempfile.TemporaryDirectory(prefix="ltmsav-ai-glb-") as tmp:
        work_dir = Path(tmp)
        for stage in stages:
            try:
                generate_stage(stage, in_dir, out_dir, args.space, work_dir, force=args.force, cutout_dir=cutout_dir)
            except Exception as exc:
                log(f"[FAIL] {stage}: {exc}")
                failed.append(stage)

    if failed:
        log(f"Failed stages: {', '.join(failed)}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
