#!/usr/bin/env python3
"""
Self-contained CPU runner for VAST-AI-Research/TripoSR (ZERO Hugging Face ZeroGPU quota!).
Converts pre-extracted transparent RGBA cutouts (public/art/pet/cutout/<stage>.png)
into solid, watertight, vertex-colored binary glTF 2.0 (.glb) meshes.

Includes a pure-CPU `skimage.measure.marching_cubes` monkeypatch for `torchmcubes`
so it runs cleanly on standard ubuntu-24.04 CPU GitHub Actions runners.
"""

from __future__ import annotations

import argparse
import json
import struct
import sys
import types
from pathlib import Path

import numpy as np
import torch
import trimesh
from PIL import Image
from skimage.measure import marching_cubes as sk_marching_cubes

GLB_MAGIC = 0x46546C67  # 'glTF'
GLB_CHUNK_JSON = 0x4E4F534A  # 'JSON'
GLB_CHUNK_BIN = 0x004E4942  # 'BIN\0'
MIN_GLB_BYTES = 50_000
MAX_GLB_BYTES = 1_800_000


def log(msg: str) -> None:
    print(msg, flush=True)


def install_torchmcubes_shim() -> None:
    """Install a CPU-safe torchmcubes replacement backed by scikit-image."""
    if "torchmcubes" in sys.modules:
        return
    try:
        import torchmcubes  # noqa: F401
        return
    except Exception:
        pass

    mod = types.ModuleType("torchmcubes")

    def marching_cubes(volume: torch.Tensor, thresh: float):
        arr = volume.detach().float().cpu().numpy()
        # Handle slight edge cases where level lies outside min/max
        vmin, vmax = float(arr.min()), float(arr.max())
        level = float(thresh)
        if level <= vmin or level >= vmax:
            level = vmin + (vmax - vmin) * 0.5
        verts, faces, _normals, _vals = sk_marching_cubes(arr, level=level)
        # torchmcubes returns (z, y, x) and TripoSR's isosurface.py immediately swaps [2,1,0];
        # pre-swap skimage's (x, y, z) here so TripoSR samples the exact right vertex colors!
        verts = verts[:, [2, 1, 0]]
        # Copy arrays to drop negative strides from scikit-image
        return (
            torch.from_numpy(np.ascontiguousarray(verts, dtype=np.float32)),
            torch.from_numpy(np.ascontiguousarray(faces, dtype=np.int64)),
        )

    mod.marching_cubes = marching_cubes  # type: ignore[attr-defined]
    sys.modules["torchmcubes"] = mod
    log("[shim] Installed CPU scikit-image marching_cubes fallback for torchmcubes")

    # Stub unused `rembg` dependency since we pass pre-cut RGBA PNGs
    if "rembg" not in sys.modules:
        rembg_mod = types.ModuleType("rembg")
        rembg_mod.remove = lambda *a, **kw: None  # type: ignore[attr-defined]
        rembg_mod.new_session = lambda *a, **kw: None  # type: ignore[attr-defined]
        sys.modules["rembg"] = rembg_mod
        log("[shim] Stubbed unused rembg import")


def prepare_triposr_image(cutout_png: Path, foreground_ratio: float = 0.85, out_size: int = 512) -> Image.Image:
    """Center RGBA cutout on neutral gray (127, 127, 127) matching TripoSR training distribution."""
    with Image.open(cutout_png) as im:
        rgba = im.convert("RGBA")
        alpha = rgba.split()[-1]
        bbox = alpha.getbbox()
        if bbox:
            rgba = rgba.crop(bbox)
        target = int(out_size * foreground_ratio)
        rgba.thumbnail((target, target), Image.Resampling.LANCZOS)

        canvas = Image.new("RGBA", (out_size, out_size), (127, 127, 127, 255))
        ox = (out_size - rgba.width) // 2
        oy = (out_size - rgba.height) // 2
        canvas.paste(rgba, (ox, oy), rgba)
        return canvas.convert("RGB")


def orient_y_up_front_z(mesh: trimesh.Trimesh) -> trimesh.Trimesh:
    """Rotate TripoSR output (Z-up, front along -Y/+X) to glTF Y-up facing +Z."""
    # Rotate -90 deg around X so Z-up -> Y-up, then rotate +90 deg around Y to face +Z
    rx = trimesh.transformations.rotation_matrix(-np.pi / 2.0, [1, 0, 0])
    ry = trimesh.transformations.rotation_matrix(np.pi / 2.0, [0, 1, 0])
    mesh.apply_transform(rx)
    mesh.apply_transform(ry)

    # Center on origin and normalize max span to ~1.8
    bounds = mesh.bounds
    center = (bounds[0] + bounds[1]) * 0.5
    mesh.apply_translation(-center)
    span = float(np.max(mesh.extents))
    if span > 1e-6:
        mesh.apply_scale(1.8 / span)
    return mesh


def simplify_mesh_preserve_colors(mesh: trimesh.Trimesh, target_faces: int = 35_000) -> trimesh.Trimesh:
    if len(mesh.faces) <= target_faces:
        return mesh
    try:
        import fast_simplification
    except Exception:
        log("  [warn] fast_simplification not installed; exporting unsimplified mesh")
        return mesh

    orig_verts = np.asarray(mesh.vertices, dtype=np.float32)
    orig_faces = np.asarray(mesh.faces, dtype=np.int32)
    orig_colors = None
    if hasattr(mesh.visual, "vertex_colors") and mesh.visual.vertex_colors is not None:
        orig_colors = np.asarray(mesh.visual.vertex_colors, dtype=np.uint8)

    ratio = 1.0 - (target_faces / max(1, len(orig_faces)))
    ratio = float(np.clip(ratio, 0.05, 0.96))
    new_verts, new_faces = fast_simplification.simplify(orig_verts, orig_faces, target_reduction=ratio)

    new_mesh = trimesh.Trimesh(vertices=new_verts, faces=new_faces, process=False)
    if orig_colors is not None and len(orig_colors) == len(orig_verts):
        try:
            from scipy.spatial import cKDTree
            tree = cKDTree(orig_verts)
            _, idx = tree.query(new_verts, k=1)
            new_mesh.visual.vertex_colors = orig_colors[idx]
        except Exception:
            # Nearest-neighbor chunked NumPy fallback if scipy missing
            step = 2048
            nn_idx = np.empty(len(new_verts), dtype=np.int64)
            for s in range(0, len(new_verts), step):
                chunk = new_verts[s : s + step]
                dists = np.sum((chunk[:, None, :] - orig_verts[None, :, :]) ** 2, axis=2)
                nn_idx[s : s + step] = np.argmin(dists, axis=1)
            new_mesh.visual.vertex_colors = orig_colors[nn_idx]

    log(f"  [opt] simplified {len(orig_faces)} -> {len(new_mesh.faces)} faces")
    return new_mesh


def validate_glb(path: Path) -> tuple[bool, str]:
    if not path.exists():
        return False, "file missing"
    data = path.read_bytes()
    size = len(data)
    if size < MIN_GLB_BYTES:
        return False, f"file too small ({size} bytes)"
    magic, version, declared = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC or version != 2 or declared != size:
        return False, f"bad glb header magic=0x{magic:08X} ver={version} len={declared}/{size}"
    jlen, jtype = struct.unpack_from("<II", data, 12)
    if jtype != GLB_CHUNK_JSON or jlen % 4 != 0:
        return False, "bad JSON chunk"
    gltf = json.loads(data[20 : 20 + jlen].decode("utf-8"))
    if gltf.get("asset", {}).get("version") != "2.0" or not gltf.get("meshes"):
        return False, "invalid glTF 2.0 JSON"
    boff = 20 + jlen
    blen, btype = struct.unpack_from("<II", data, boff)
    if btype != GLB_CHUNK_BIN or blen % 4 != 0 or boff + 8 + blen != size:
        return False, "bad BIN chunk"

    pos_acc = gltf["accessors"][gltf["meshes"][0]["primitives"][0]["attributes"]["POSITION"]]
    pmin, pmax = pos_acc["min"], pos_acc["max"]
    dx, dy, dz = abs(pmax[0] - pmin[0]), abs(pmax[1] - pmin[1]), abs(pmax[2] - pmin[2])
    return True, f"{size} bytes, verts={pos_acc['count']}, box=({dx:.2f},{dy:.2f},{dz:.2f})"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--stages", required=True, help="Comma-separated stages, e.g. fox-lv5,dragon-lv5")
    parser.add_argument("--cutout-dir", default="public/art/pet/cutout")
    parser.add_argument("--out-dir", default="out-glbs")
    parser.add_argument("--triposr-repo", default="TripoSR", help="Path to cloned VAST-AI-Research/TripoSR")
    parser.add_argument("--resolution", type=int, default=256)
    parser.add_argument("--chunk-size", type=int, default=8192)
    parser.add_argument("--target-faces", type=int, default=35000)
    args = parser.parse_args()

    repo_path = Path(args.triposr_repo).resolve()
    if repo_path.exists():
        sys.path.insert(0, str(repo_path))

    install_torchmcubes_shim()
    from tsr.system import TSR

    cutout_dir = Path(args.cutout_dir)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    stages = [s.strip() for s in args.stages.split(",") if s.strip()]

    log("[TripoSR-CPU] Loading stabilityai/TripoSR weights on CPU...")
    model = TSR.from_pretrained(
        "stabilityai/TripoSR",
        config_name="config.yaml",
        weight_name="model.ckpt",
    )
    model.renderer.set_chunk_size(args.chunk_size)
    model.to("cpu")
    model.eval()
    log("[TripoSR-CPU] Model ready!")

    failed: list[str] = []
    for stage in stages:
        try:
            src_png = cutout_dir / f"{stage}.png"
            if not src_png.exists():
                raise FileNotFoundError(f"Missing cutout PNG: {src_png}")
            log(f"=== [TripoSR-CPU] Generating {stage} (res={args.resolution}) ===")
            img = prepare_triposr_image(src_png, foreground_ratio=0.85, out_size=512)
            with torch.no_grad():
                scene_codes = model([img], device="cpu")
                meshes = model.extract_mesh(scene_codes, has_vertex_color=True, resolution=args.resolution, threshold=25.0)
            mesh = meshes[0]
            if not isinstance(mesh, trimesh.Trimesh):
                raise RuntimeError(f"Unexpected mesh type: {type(mesh)}")

            mesh = orient_y_up_front_z(mesh)
            # Recompute smooth vertex normals so PBR/IBL renders silky
            _ = mesh.vertex_normals
            log(f"  [raw] verts={len(mesh.vertices)} faces={len(mesh.faces)} extents={np.round(mesh.extents, 2).tolist()}")

            out_glb = out_dir / f"{stage}.glb"
            mesh.export(str(out_glb), file_type="glb")
            if out_glb.stat().st_size > MAX_GLB_BYTES:
                mesh = simplify_mesh_preserve_colors(mesh, target_faces=args.target_faces)
                _ = mesh.vertex_normals
                mesh.export(str(out_glb), file_type="glb")

            ok, info = validate_glb(out_glb)
            if not ok:
                raise RuntimeError(f"Invalid GLB output: {info}")
            log(f"[OK] {stage}.glb {info}")
        except Exception as exc:
            log(f"[FAIL] {stage}: {exc}")
            failed.append(stage)

    if failed:
        log(f"Failed stages: {', '.join(failed)}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
