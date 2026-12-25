/**
 * Pure Node + Three.js procedural 3D sculptor & binary glTF 2.0 (.glb) writer.
 * Generates 16 distinct, adorable, Shuimo-styled pet models in public/models/pet/:
 *   - fox-lv1.glb .. fox-lv8.glb     (Cửu Vĩ — Nine-Tailed Spirit Fox)
 *   - dragon-lv1.glb .. dragon-lv8.glb (Bạch Long — Celestial White Eastern Dragon)
 *
 * ZERO DOM/browser dependencies. Writes spec-compliant glTF 2.0 binary (.glb) directly
 * with 4-byte aligned bufferViews, exact accessor min/max, PBR metallicRoughness
 * materials, clean PetRoot node hierarchy, and embedded "Idle" & "Happy" animations.
 */

import * as THREE from 'three';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_DIR = path.resolve(__dirname, '..', 'public', 'models', 'pet');

// ============================================================================
// Binary glTF 2.0 (.glb) Encoder (Pure Node, Zero DOM)
// ============================================================================

const GLB_MAGIC = 0x46546c67; // 'glTF'
const GLB_VERSION = 2;
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

const TARGET_ARRAY_BUFFER = 34962;
const TARGET_ELEMENT_ARRAY_BUFFER = 34963;

const COMPONENT_UNSIGNED_SHORT = 5123;
const COMPONENT_UNSIGNED_INT = 5125;
const COMPONENT_FLOAT = 5126;

function align4(n) {
  return (n + 3) & ~3;
}

function finiteOr(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function round4(v) {
  const n = finiteOr(v, 0);
  return Math.round(n * 10000) / 10000;
}

function clamp01(v) {
  const n = finiteOr(v, 0);
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/**
 * Converts a THREE.Color (or hex string/number) into linear RGB [r, g, b].
 * In Three.js r152+, Color stores values in linear-sRGB working space.
 */
function toLinearRgb(colorInput) {
  const c = colorInput instanceof THREE.Color ? colorInput : new THREE.Color(colorInput);
  return [round4(clamp01(c.r)), round4(clamp01(c.g)), round4(clamp01(c.b))];
}

function encodeGlb(rootObject, animations = []) {
  const chunks = [];
  let binOffset = 0;

  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const materialCache = new Map();
  const meshes = [];
  const geometryCache = new Map(); // `${geom.uuid}|${matIdx}` -> meshIdx
  const nodes = [];

  function pushBin(typedArray, target) {
    const raw = Buffer.from(
      typedArray.buffer,
      typedArray.byteOffset,
      typedArray.byteLength
    );
    const padLen = align4(raw.length) - raw.length;
    const viewIndex = bufferViews.length;
    const view = {
      buffer: 0,
      byteOffset: binOffset,
      byteLength: raw.length,
    };
    if (target !== undefined) {
      view.target = target;
    }
    bufferViews.push(view);
    chunks.push(raw);
    if (padLen > 0) {
      chunks.push(Buffer.alloc(padLen, 0));
    }
    binOffset += raw.length + padLen;
    return viewIndex;
  }

  function addMaterial(mat) {
    const color = mat?.color ? toLinearRgb(mat.color) : [1, 1, 1];
    const opacity = mat?.transparent ? clamp01(mat.opacity ?? 1) : 1;
    const metalness = clamp01(mat?.metalness ?? 0);
    const roughness = clamp01(mat?.roughness ?? 0.65);
    const emIntensity = finiteOr(mat?.emissiveIntensity, 0);
    const emissiveRaw = mat?.emissive && emIntensity > 0
      ? toLinearRgb(mat.emissive).map(ch => round4(clamp01(ch * emIntensity)))
      : [0, 0, 0];
    const hasEmissive = emissiveRaw[0] > 0 || emissiveRaw[1] > 0 || emissiveRaw[2] > 0;
    const doubleSided = Boolean(mat?.side === THREE.DoubleSide);
    const isBlend = opacity < 0.999;

    const key = [
      color.join(','),
      round4(opacity),
      round4(metalness),
      round4(roughness),
      emissiveRaw.join(','),
      doubleSided ? 1 : 0,
      isBlend ? 1 : 0,
    ].join('|');

    if (materialCache.has(key)) {
      return materialCache.get(key);
    }

    const gltfMat = {
      pbrMetallicRoughness: {
        baseColorFactor: [color[0], color[1], color[2], round4(opacity)],
        metallicFactor: round4(metalness),
        roughnessFactor: round4(roughness),
      },
    };
    if (hasEmissive) {
      gltfMat.emissiveFactor = emissiveRaw;
    }
    if (isBlend) {
      gltfMat.alphaMode = 'BLEND';
    }
    if (doubleSided) {
      gltfMat.doubleSided = true;
    }

    const idx = materials.length;
    materials.push(gltfMat);
    materialCache.set(key, idx);
    return idx;
  }

  function addMeshGeometry(geometry, matIdx) {
    const cacheKey = `${geometry.uuid}|${matIdx}`;
    if (geometryCache.has(cacheKey)) {
      return geometryCache.get(cacheKey);
    }

    const posAttr = geometry.getAttribute('position');
    if (!posAttr || posAttr.count === 0) {
      throw new Error('Encountered geometry with empty POSITION attribute.');
    }

    if (!geometry.getAttribute('normal')) {
      geometry.computeVertexNormals();
    }
    const normAttr = geometry.getAttribute('normal');
    const colorAttr = geometry.getAttribute('color');

    const count = posAttr.count;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (let i = 0; i < count; i++) {
      const px = finiteOr(posAttr.getX(i), 0);
      const py = finiteOr(posAttr.getY(i), 0);
      const pz = finiteOr(posAttr.getZ(i), 0);
      positions[i * 3] = px;
      positions[i * 3 + 1] = py;
      positions[i * 3 + 2] = pz;
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (pz < minZ) minZ = pz;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
      if (pz > maxZ) maxZ = pz;

      let nx = normAttr ? finiteOr(normAttr.getX(i), 0) : 0;
      let ny = normAttr ? finiteOr(normAttr.getY(i), 1) : 1;
      let nz = normAttr ? finiteOr(normAttr.getZ(i), 0) : 0;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-6 || !Number.isFinite(len)) {
        nx = 0;
        ny = 1;
        nz = 0;
      } else {
        nx /= len;
        ny /= len;
        nz /= len;
      }
      normals[i * 3] = nx;
      normals[i * 3 + 1] = ny;
      normals[i * 3 + 2] = nz;
    }

    const posView = pushBin(positions, TARGET_ARRAY_BUFFER);
    const posAcc = accessors.length;
    accessors.push({
      bufferView: posView,
      componentType: COMPONENT_FLOAT,
      count,
      type: 'VEC3',
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
    });

    const normView = pushBin(normals, TARGET_ARRAY_BUFFER);
    const normAcc = accessors.length;
    accessors.push({
      bufferView: normView,
      componentType: COMPONENT_FLOAT,
      count,
      type: 'VEC3',
    });

    const attributes = {
      POSITION: posAcc,
      NORMAL: normAcc,
    };

    if (colorAttr && colorAttr.count === count) {
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        colors[i * 3] = clamp01(colorAttr.getX(i));
        colors[i * 3 + 1] = clamp01(colorAttr.getY(i));
        colors[i * 3 + 2] = clamp01(colorAttr.getZ(i));
      }
      const colView = pushBin(colors, TARGET_ARRAY_BUFFER);
      const colAcc = accessors.length;
      accessors.push({
        bufferView: colView,
        componentType: COMPONENT_FLOAT,
        count,
        type: 'VEC3',
      });
      attributes.COLOR_0 = colAcc;
    }

    const indexAttr = geometry.getIndex();
    const indexCount = indexAttr ? indexAttr.count : count;
    if (indexCount === 0) {
      throw new Error('Encountered geometry with zero indices.');
    }

    let minIdx = Infinity;
    let maxIdx = 0;
    const tmpIndices = new Uint32Array(indexCount);
    for (let i = 0; i < indexCount; i++) {
      const idx = indexAttr ? Math.max(0, Math.min(count - 1, Math.floor(indexAttr.getX(i)))) : i;
      tmpIndices[i] = idx;
      if (idx < minIdx) minIdx = idx;
      if (idx > maxIdx) maxIdx = idx;
    }

    let idxArray;
    let idxCompType;
    if (maxIdx < 65535) {
      idxArray = new Uint16Array(tmpIndices);
      idxCompType = COMPONENT_UNSIGNED_SHORT;
    } else {
      idxArray = tmpIndices;
      idxCompType = COMPONENT_UNSIGNED_INT;
    }

    const idxView = pushBin(idxArray, TARGET_ELEMENT_ARRAY_BUFFER);
    const idxAcc = accessors.length;
    accessors.push({
      bufferView: idxView,
      componentType: idxCompType,
      count: indexCount,
      type: 'SCALAR',
      min: [minIdx === Infinity ? 0 : minIdx],
      max: [maxIdx],
    });

    const meshIdx = meshes.length;
    meshes.push({
      primitives: [
        {
          attributes,
          indices: idxAcc,
          material: matIdx,
          mode: 4, // TRIANGLES
        },
      ],
    });
    geometryCache.set(cacheKey, meshIdx);
    return meshIdx;
  }

  function visitNode(obj) {
    const nodeIdx = nodes.length;
    const gltfNode = {};
    if (obj.name) {
      gltfNode.name = obj.name;
    }
    nodes.push(gltfNode);

    const px = finiteOr(obj.position.x, 0);
    const py = finiteOr(obj.position.y, 0);
    const pz = finiteOr(obj.position.z, 0);
    if (Math.abs(px) > 1e-6 || Math.abs(py) > 1e-6 || Math.abs(pz) > 1e-6) {
      gltfNode.translation = [round4(px), round4(py), round4(pz)];
    }

    const q = obj.quaternion.clone().normalize();
    if (
      Math.abs(q.x) > 1e-6 ||
      Math.abs(q.y) > 1e-6 ||
      Math.abs(q.z) > 1e-6 ||
      Math.abs(q.w - 1) > 1e-6
    ) {
      gltfNode.rotation = [round4(q.x), round4(q.y), round4(q.z), round4(q.w)];
    }

    const sx = finiteOr(obj.scale.x, 1);
    const sy = finiteOr(obj.scale.y, 1);
    const sz = finiteOr(obj.scale.z, 1);
    if (
      Math.abs(sx - 1) > 1e-6 ||
      Math.abs(sy - 1) > 1e-6 ||
      Math.abs(sz - 1) > 1e-6
    ) {
      gltfNode.scale = [round4(sx), round4(sy), round4(sz)];
    }

    if (obj.isMesh) {
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const matIdx = addMaterial(mat);
      gltfNode.mesh = addMeshGeometry(obj.geometry, matIdx);
    }

    if (obj.children && obj.children.length > 0) {
      const childIndices = [];
      for (const ch of obj.children) {
        if (ch.isMesh || ch.isGroup || ch.isObject3D) {
          childIndices.push(visitNode(ch));
        }
      }
      if (childIndices.length > 0) {
        gltfNode.children = childIndices;
      }
    }

    return nodeIdx;
  }

  const rootNodeIdx = visitNode(rootObject);

  const gltfAnimations = [];
  for (const clip of animations) {
    const samplers = [];
    const channels = [];

    for (const track of clip.tracks) {
      const times = new Float32Array(track.times);
      const tMin = times[0];
      const tMax = times[times.length - 1];
      const timeView = pushBin(times);
      const timeAcc = accessors.length;
      accessors.push({
        bufferView: timeView,
        componentType: COMPONENT_FLOAT,
        count: times.length,
        type: 'SCALAR',
        min: [tMin],
        max: [tMax],
      });

      const vals = new Float32Array(track.values);
      const isQuat = track.path === 'rotation';
      const components = isQuat ? 4 : 3;
      const valView = pushBin(vals);
      const valAcc = accessors.length;
      accessors.push({
        bufferView: valView,
        componentType: COMPONENT_FLOAT,
        count: vals.length / components,
        type: isQuat ? 'VEC4' : 'VEC3',
      });

      const samplerIdx = samplers.length;
      samplers.push({
        input: timeAcc,
        interpolation: 'LINEAR',
        output: valAcc,
      });
      channels.push({
        sampler: samplerIdx,
        target: {
          node: rootNodeIdx,
          path: track.path,
        },
      });
    }

    gltfAnimations.push({
      name: clip.name,
      samplers,
      channels,
    });
  }

  const gltfJson = {
    asset: {
      version: '2.0',
      generator: 'LTMsav Procedural Shuimo Pet Sculptor v1.0',
    },
    scene: 0,
    scenes: [{ name: 'PetScene', nodes: [rootNodeIdx] }],
    nodes,
    materials,
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binOffset }],
  };
  if (gltfAnimations.length > 0) {
    gltfJson.animations = gltfAnimations;
  }

  const jsonRaw = Buffer.from(JSON.stringify(gltfJson), 'utf8');
  const jsonPad = align4(jsonRaw.length) - jsonRaw.length;
  const jsonChunk = jsonPad > 0
    ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)])
    : jsonRaw;

  const binChunk = Buffer.concat(chunks);
  const totalLength = 12 + 8 + jsonChunk.length + 8 + binChunk.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(GLB_VERSION, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(CHUNK_JSON, 4);

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunk.length, 0);
  binHeader.writeUInt32LE(CHUNK_BIN, 4);

  return Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]);
}

// ============================================================================
// Embedded Animation Clips ("Idle" 3.2s loop & "Happy" 0.9s hop+wiggle)
// ============================================================================

function buildPetAnimations() {
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  // Idle: gentle floating hover + breathing scale + subtle yaw sway over 3.2s
  const idleCount = 17;
  const idleDuration = 3.2;
  const idleTimes = [];
  const idlePos = [];
  const idleRot = [];
  const idleScale = [];
  for (let i = 0; i < idleCount; i++) {
    const u = i / (idleCount - 1);
    const t = i === idleCount - 1 ? idleDuration : round4(u * idleDuration);
    const phase = i === idleCount - 1 ? 0 : u * Math.PI * 2;
    const hoverY = Math.sin(phase) * 0.055;
    const breath = Math.sin(phase) * 0.022;
    const yaw = Math.sin(phase) * 0.13;
    const pitch = Math.sin(phase * 2) * 0.02;

    euler.set(pitch, yaw, 0, 'YXZ');
    q.setFromEuler(euler).normalize();

    idleTimes.push(t);
    idlePos.push(0, hoverY, 0);
    idleRot.push(q.x, q.y, q.z, q.w);
    idleScale.push(1 - breath * 0.45, 1 + breath, 1 - breath * 0.45);
  }

  // Happy: joyful hop + playful spin wiggle + squash-and-stretch over 0.9s
  const happyCount = 13;
  const happyDuration = 0.9;
  const happyTimes = [];
  const happyPos = [];
  const happyRot = [];
  const happyScale = [];
  for (let i = 0; i < happyCount; i++) {
    const u = i / (happyCount - 1);
    const t = i === happyCount - 1 ? happyDuration : round4(u * happyDuration);
    const hop = Math.sin(u * Math.PI);
    const y = hop * 0.28 + Math.max(0, Math.sin(u * Math.PI * 2)) * 0.04;
    const yaw = u * Math.PI * 2;
    const tilt = Math.sin(u * Math.PI * 4) * 0.12;
    const stretch = Math.sin(u * Math.PI * 2) * 0.08;

    euler.set(0, yaw, tilt, 'YXZ');
    q.setFromEuler(euler).normalize();

    happyTimes.push(t);
    happyPos.push(0, y, 0);
    happyRot.push(q.x, q.y, q.z, q.w);
    happyScale.push(1 - stretch * 0.55, 1 + stretch, 1 - stretch * 0.55);
  }

  return [
    {
      name: 'Idle',
      tracks: [
        { path: 'translation', times: idleTimes, values: idlePos },
        { path: 'rotation', times: idleTimes, values: idleRot },
        { path: 'scale', times: idleTimes, values: idleScale },
      ],
    },
    {
      name: 'Happy',
      tracks: [
        { path: 'translation', times: happyTimes, values: happyPos },
        { path: 'rotation', times: happyTimes, values: happyRot },
        { path: 'scale', times: happyTimes, values: happyScale },
      ],
    },
  ];
}

// ============================================================================
// Procedural Geometry & Material Helpers
// ============================================================================

function mat(hex, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness: opts.roughness ?? 0.58,
    metalness: opts.metalness ?? 0.04,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.opacity !== undefined && opts.opacity < 1,
    opacity: opts.opacity ?? 1,
    side: opts.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
}

function addMesh(parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], name = '') {
  const m = new THREE.Mesh(geo, material);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  if (name) m.name = name;
  parent.add(m);
  return m;
}

/**
 * Custom variable-radius ring-lofted BufferGeometry along any CatmullRomCurve3.
 * Supports smooth per-vertex linear RGB color gradient (`colorFn(t)`)!
 * Uses parallel transport frames (rotation-minimizing) so serpentine curves never twist.
 */
function createVariableTube(curve, tubularSegments, radialSegments, radiusFn, options = {}) {
  const points = curve.getSpacedPoints(tubularSegments);
  const tangents = [];
  for (let i = 0; i <= tubularSegments; i++) {
    let t;
    if (i === 0) {
      t = points[1].clone().sub(points[0]);
    } else if (i === tubularSegments) {
      t = points[tubularSegments].clone().sub(points[tubularSegments - 1]);
    } else {
      t = points[i + 1].clone().sub(points[i - 1]);
    }
    if (t.lengthSq() < 1e-8) t.set(0, 1, 0);
    tangents.push(t.normalize());
  }

  // Rotation-minimizing frame (parallel transport)
  const normals = [];
  const binormals = [];
  let up = Math.abs(tangents[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  let n0 = new THREE.Vector3().crossVectors(tangents[0], up).normalize();
  let b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();
  normals.push(n0);
  binormals.push(b0);

  for (let i = 1; i <= tubularSegments; i++) {
    const prevN = normals[i - 1].clone();
    const axis = new THREE.Vector3().crossVectors(tangents[i - 1], tangents[i]);
    if (axis.lengthSq() > 1e-8) {
      axis.normalize();
      const angle = Math.acos(Math.max(-1, Math.min(1, tangents[i - 1].dot(tangents[i]))));
      prevN.applyAxisAngle(axis, angle);
    }
    prevN.normalize();
    const nextB = new THREE.Vector3().crossVectors(tangents[i], prevN).normalize();
    normals.push(prevN);
    binormals.push(nextB);
  }

  const colorFn = options.colorFn || null;
  const squashY = options.squashY ?? 1;
  const capStart = options.capStart ?? true;
  const capEnd = options.capEnd ?? true;

  const verts = [];
  const norms = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    const r = Math.max(0.004, radiusFn(u));
    const p = points[i];
    const n = normals[i];
    const b = binormals[i];
    const c = colorFn ? colorFn(u) : null;

    for (let j = 0; j < radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta) * squashY;
      const ox = n.x * cos + b.x * sin;
      const oy = n.y * cos + b.y * sin;
      const oz = n.z * cos + b.z * sin;
      const oLen = Math.hypot(ox, oy, oz) || 1;
      verts.push(p.x + r * ox, p.y + r * oy, p.z + r * oz);
      norms.push(ox / oLen, oy / oLen, oz / oLen);
      if (c) {
        colors.push(clamp01(c.r), clamp01(c.g), clamp01(c.b));
      }
    }
  }

  // Test winding using first ring triangle so faces point strictly outward
  const testA = new THREE.Vector3(verts[0], verts[1], verts[2]);
  const testB = new THREE.Vector3(verts[radialSegments * 3], verts[radialSegments * 3 + 1], verts[radialSegments * 3 + 2]);
  const testC = new THREE.Vector3(verts[3], verts[4], verts[5]);
  const faceN = new THREE.Vector3().subVectors(testC, testA).cross(new THREE.Vector3().subVectors(testB, testA));
  const outN = new THREE.Vector3().subVectors(testA, points[0]);
  const flipWinding = faceN.dot(outN) < 0;

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const jNext = (j + 1) % radialSegments;
      const a = i * radialSegments + j;
      const b = (i + 1) * radialSegments + j;
      const c = i * radialSegments + jNext;
      const d = (i + 1) * radialSegments + jNext;
      if (flipWinding) {
        indices.push(a, b, c, c, b, d);
      } else {
        indices.push(a, c, b, c, d, b);
      }
    }
  }

  if (capStart) {
    const centerIdx = verts.length / 3;
    const p0 = points[0];
    const t0 = tangents[0];
    const c0 = colorFn ? colorFn(0) : null;
    verts.push(p0.x, p0.y, p0.z);
    norms.push(-t0.x, -t0.y, -t0.z);
    if (c0) colors.push(clamp01(c0.r), clamp01(c0.g), clamp01(c0.b));
    for (let j = 0; j < radialSegments; j++) {
      const jNext = (j + 1) % radialSegments;
      if (flipWinding) {
        indices.push(centerIdx, j, jNext);
      } else {
        indices.push(centerIdx, jNext, j);
      }
    }
  }

  if (capEnd) {
    const centerIdx = verts.length / 3;
    const pe = points[tubularSegments];
    const te = tangents[tubularSegments];
    const ce = colorFn ? colorFn(1) : null;
    const base = tubularSegments * radialSegments;
    verts.push(pe.x, pe.y, pe.z);
    norms.push(te.x, te.y, te.z);
    if (ce) colors.push(clamp01(ce.r), clamp01(ce.g), clamp01(ce.b));
    for (let j = 0; j < radialSegments; j++) {
      const jNext = (j + 1) % radialSegments;
      if (flipWinding) {
        indices.push(centerIdx, base + jNext, base + j);
      } else {
        indices.push(centerIdx, base + j, base + jNext);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  if (colorFn) {
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  geo.setIndex(indices);
  return geo;
}

/**
 * Computes a curve frame (point, tangent, right, up) at parameter u in [0,1].
 */
function sampleFrame(curve, u) {
  const p = curve.getPointAt(u);
  const t = curve.getTangentAt(u).normalize();
  const refUp = Math.abs(t.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3().crossVectors(refUp, t).normalize();
  const up = new THREE.Vector3().crossVectors(t, right).normalize();
  return { p, t, right, up };
}

/**
 * Builds a floating Shuimo stone-and-cloud pedestal.
 */
function buildCloudPedestal(parent, level, isDragon) {
  const baseMat = mat(isDragon ? '#e3eef4' : '#ece6dc', { roughness: 0.72, metalness: 0.04 });
  const trimMat = mat(
    level >= 7 ? '#dfb04f' : isDragon ? '#48aed6' : '#f19cb1',
    { roughness: level >= 7 ? 0.25 : 0.45, metalness: level >= 7 ? 0.8 : 0.1 }
  );
  const cloudMat = mat(isDragon ? '#eff7fc' : '#fbf6ef', { roughness: 0.86, opacity: 0.92 });
  const pedGroup = new THREE.Group();
  pedGroup.name = 'CloudPedestal';
  pedGroup.position.set(0, -0.72, 0);

  const radius = 0.56 + level * 0.045;
  addMesh(
    pedGroup,
    new THREE.CylinderGeometry(radius * 0.92, radius * 0.72, 0.14, 24),
    baseMat,
    [0, 0, 0]
  );
  // Subtle sculpted upper rim ring
  addMesh(
    pedGroup,
    new THREE.TorusGeometry(radius * 0.92, 0.022 + (level >= 7 ? 0.008 : 0), 8, 32),
    trimMat,
    [0, 0.06, 0],
    [Math.PI / 2, 0, 0]
  );

  // Soft swirling cloud puffs around base
  const puffGeo = new THREE.SphereGeometry(0.16, 12, 10);
  const puffCount = Math.min(8, 4 + Math.floor(level / 2));
  for (let i = 0; i < puffCount; i++) {
    const ang = (i / puffCount) * Math.PI * 2 + 0.35;
    const pr = radius * 0.88 + (i % 2) * 0.05;
    const ps = 0.78 + (i % 3) * 0.24;
    addMesh(
      pedGroup,
      puffGeo,
      cloudMat,
      [Math.cos(ang) * pr, -0.02 + (i % 2) * 0.035, Math.sin(ang) * pr],
      [0, 0, 0],
      [ps * 1.15, ps * 0.58, ps * 0.95]
    );
  }

  // Luminous aura ring under high tiers
  if (level >= 5) {
    const auraColor = level >= 7 ? '#f7cf6f' : isDragon ? '#58c9ef' : '#f7a5bd';
    const auraMat = mat(auraColor, {
      roughness: 0.2,
      emissive: auraColor,
      emissiveIntensity: 0.55,
      opacity: 0.58,
      doubleSided: true,
    });
    addMesh(
      pedGroup,
      new THREE.TorusGeometry(radius * 1.14, 0.015, 8, 40),
      auraMat,
      [0, -0.09, 0],
      [Math.PI / 2, 0, 0]
    );
  }

  parent.add(pedGroup);
  return pedGroup;
}

/**
 * Adds a glossy cute eye pair with bright catchlights.
 */
function addCuteEyes(headGroup, opts) {
  const {
    xOffset = 0.14,
    yOffset = 0.04,
    zOffset = 0.26,
    eyeRadius = 0.058,
    irisHex = '#17151f',
    emissiveHex = null,
    emissiveIntensity = 0,
  } = opts;

  const eyeMat = mat(irisHex, {
    roughness: 0.06,
    metalness: 0.14,
    emissive: emissiveHex || undefined,
    emissiveIntensity: emissiveHex ? emissiveIntensity : 0,
  });
  const catchMat = mat('#ffffff', {
    roughness: 0.05,
    emissive: '#ffffff',
    emissiveIntensity: 0.95,
  });
  const eyeGeo = new THREE.SphereGeometry(eyeRadius, 14, 12);
  const catchGeo = new THREE.SphereGeometry(eyeRadius * 0.36, 10, 8);
  const catch2Geo = new THREE.SphereGeometry(eyeRadius * 0.18, 8, 6);

  for (const side of [-1, 1]) {
    addMesh(headGroup, eyeGeo, eyeMat, [side * xOffset, yOffset, zOffset], [0, side * 0.18, 0], [0.95, 1.12, 0.72]);
    addMesh(headGroup, catchGeo, catchMat, [
      side * xOffset + side * eyeRadius * 0.16,
      yOffset + eyeRadius * 0.3,
      zOffset + eyeRadius * 0.62,
    ]);
    addMesh(headGroup, catch2Geo, catchMat, [
      side * xOffset - side * eyeRadius * 0.24,
      yOffset - eyeRadius * 0.22,
      zOffset + eyeRadius * 0.56,
    ]);
  }
}

/**
 * Adds a sacred floating halo ring behind the spirit pet.
 */
function addHaloRing(parent, radius, y, z, colorHex, thickness = 0.022, tiltX = 0) {
  const haloMat = mat(colorHex, {
    roughness: 0.18,
    metalness: 0.82,
    emissive: colorHex,
    emissiveIntensity: 0.45,
    doubleSided: true,
  });
  addMesh(
    parent,
    new THREE.TorusGeometry(radius, thickness, 10, 44),
    haloMat,
    [0, y, z],
    [tiltX, 0, 0]
  );
}

// ============================================================================
// Cửu Vĩ (Nine-Tailed Spirit Fox) — Lv.1 .. Lv.8
// ============================================================================

function buildFoxStage(level) {
  const root = new THREE.Group();
  root.name = 'PetRoot';

  const ivoryHex = '#f8f2e8';
  const creamHex = '#fffaf2';
  const pinkHex = '#f49bb2';
  const crimsonHex = '#d53a3d';
  const goldHex = '#e0ae49';
  const jadeHex = '#48b392';

  const furMat = mat(ivoryHex, { roughness: 0.66, metalness: 0.02 });
  const creamMat = mat(creamHex, { roughness: 0.72 });
  const pinkMat = mat(pinkHex, { roughness: 0.52 });
  const crimsonMat = mat(crimsonHex, { roughness: 0.42, metalness: 0.08 });
  const noseMat = mat('#2a1d22', { roughness: 0.18, metalness: 0.12 });
  const goldMat = mat(goldHex, { roughness: 0.24, metalness: 0.86 });
  const jadeMat = mat(jadeHex, { roughness: 0.28, metalness: 0.15 });
  const cheekMat = mat('#f8a6b5', { roughness: 0.75, opacity: 0.58 });

  // Tail vertex-color material (pure white base so COLOR_0 renders faithfully!)
  const tailVertexMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    roughness: 0.58,
    metalness: 0.04,
  });
  tailVertexMat.vertexColors = true;

  buildCloudPedestal(root, level, false);

  const foxGroup = new THREE.Group();
  foxGroup.name = 'FoxBody';
  foxGroup.position.set(0, -0.58, 0.04);
  root.add(foxGroup);

  const headScale = level === 1 ? 1.26 : level === 2 ? 1.16 : level === 3 ? 1.08 : level >= 7 ? 0.98 : 1.02;
  const bodyHeight = 0.46 + level * 0.025;
  const bodyRadius = 0.25 + (level <= 2 ? 0.03 : 0);

  // Seated rounded torso
  addMesh(
    foxGroup,
    new THREE.SphereGeometry(bodyRadius, 18, 14),
    furMat,
    [0, bodyHeight * 0.54, 0],
    [0.08, 0, 0],
    [1.0, bodyHeight / (bodyRadius * 2) * 1.18, 0.95],
    'Torso'
  );

  // Soft fluffy chest ruff
  addMesh(
    foxGroup,
    new THREE.SphereGeometry(bodyRadius * 0.72, 16, 12),
    creamMat,
    [0, bodyHeight * 0.76, bodyRadius * 0.44],
    [-0.18, 0, 0],
    [1.08, 0.92, 0.72],
    'ChestRuff'
  );
  // Subtle chest fluff side tufts
  for (const s of [-1, 1]) {
    addMesh(
      foxGroup,
      new THREE.ConeGeometry(0.068, 0.14, 10),
      creamMat,
      [s * 0.13, bodyHeight * 0.72, bodyRadius * 0.52],
      [0.45, 0, -s * 0.75]
    );
  }

  // Front seated paws & tucked hind haunches
  const pawGeo = new THREE.SphereGeometry(0.072, 12, 10);
  const haunchGeo = new THREE.SphereGeometry(0.135, 14, 10);
  for (const s of [-1, 1]) {
    addMesh(foxGroup, haunchGeo, furMat, [s * 0.18, 0.12, -0.05], [0, 0, s * 0.12], [0.85, 0.95, 1.12]);
    // Front leg
    addMesh(
      foxGroup,
      new THREE.CylinderGeometry(0.048, 0.056, 0.24, 10),
      furMat,
      [s * 0.105, 0.16, 0.18],
      [0.14, 0, 0]
    );
    // Front paw tip
    addMesh(foxGroup, pawGeo, creamMat, [s * 0.105, 0.045, 0.23], [0, 0, 0], [0.95, 0.62, 1.25]);
    // Hind paw tip
    addMesh(foxGroup, pawGeo, creamMat, [s * 0.22, 0.042, 0.07], [0, -s * 0.35, 0], [0.9, 0.56, 1.25]);
  }

  // Neck accessory per evolution tier
  const neckY = bodyHeight * 1.05;
  if (level === 2) {
    // Small sakura pink ribbon bow
    addMesh(foxGroup, new THREE.TorusGeometry(0.145, 0.022, 8, 22), pinkMat, [0, neckY, 0.05], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      addMesh(foxGroup, new THREE.SphereGeometry(0.055, 10, 8), pinkMat, [s * 0.06, neckY - 0.02, 0.19], [0, 0, s * 0.3], [1.1, 0.65, 0.55]);
    }
  } else if (level >= 3 && level <= 4) {
    // Vermilion scarf collar + golden bell bead
    addMesh(foxGroup, new THREE.TorusGeometry(0.155, 0.028, 8, 24), crimsonMat, [0, neckY, 0.05], [Math.PI / 2 + 0.1, 0, 0]);
    addMesh(foxGroup, new THREE.SphereGeometry(0.046, 12, 10), goldMat, [0, neckY - 0.05, 0.21]);
  } else if (level >= 5) {
    // Crimson-gold necklace + jade pendant bead
    addMesh(foxGroup, new THREE.TorusGeometry(0.165, 0.024, 8, 28), crimsonMat, [0, neckY, 0.05], [Math.PI / 2 + 0.12, 0, 0]);
    addMesh(foxGroup, new THREE.SphereGeometry(0.046, 12, 10), jadeMat, [0, neckY - 0.08, 0.22], [0, 0, 0], [0.95, 1.2, 0.65]);
    for (const a of [-0.55, -0.28, 0.28, 0.55]) {
      addMesh(
        foxGroup,
        new THREE.SphereGeometry(0.025, 8, 6),
        goldMat,
        [Math.sin(a) * 0.17, neckY - 0.02 - Math.cos(a) * 0.035, 0.05 + Math.cos(a) * 0.17]
      );
    }
  }

  // Head group
  const headGroup = new THREE.Group();
  headGroup.name = 'FoxHead';
  headGroup.position.set(0, bodyHeight + 0.22 * headScale, 0.07);
  headGroup.scale.setScalar(headScale);
  foxGroup.add(headGroup);

  // Smooth rounded fox head + fluffy cheek tufts
  addMesh(headGroup, new THREE.SphereGeometry(0.29, 20, 16), furMat, [0, 0, 0], [0, 0, 0], [1.08, 0.96, 1.0]);
  for (const s of [-1, 1]) {
    addMesh(headGroup, new THREE.SphereGeometry(0.115, 12, 10), creamMat, [s * 0.22, -0.055, 0.06], [0, 0, s * 0.3], [1.22, 0.72, 0.85]);
    // Soft rosy cheek blush
    addMesh(headGroup, new THREE.SphereGeometry(0.05, 10, 8), cheekMat, [s * 0.165, -0.055, 0.23], [0, s * 0.3, 0], [1.2, 0.68, 0.4]);
  }

  // Cute tapered fox muzzle
  addMesh(
    headGroup,
    new THREE.ConeGeometry(0.125, 0.21, 14),
    creamMat,
    [0, -0.065, 0.26],
    [Math.PI / 2 + 0.06, 0, 0],
    [1.06, 1.0, 0.74]
  );
  // Button nose
  addMesh(headGroup, new THREE.SphereGeometry(0.034, 10, 8), noseMat, [0, -0.042, 0.362], [0, 0, 0], [1.2, 0.85, 0.9]);

  // Glossy dark eyes with bright catchlights
  addCuteEyes(headGroup, {
    xOffset: 0.125,
    yOffset: 0.045,
    zOffset: 0.242,
    eyeRadius: 0.054,
    irisHex: level >= 8 ? '#3b1525' : '#181421',
  });

  // Tall pointed ears with sakura-pink inner ear
  const outerEarGeo = new THREE.ConeGeometry(0.115, 0.32, 14);
  const innerEarGeo = new THREE.ConeGeometry(0.068, 0.22, 10);
  for (const s of [-1, 1]) {
    const earG = new THREE.Group();
    earG.position.set(s * 0.185, 0.25, -0.01);
    earG.rotation.set(0.08, s * 0.16, -s * 0.32);
    addMesh(earG, outerEarGeo, furMat, [0, 0.08, 0], [0, 0, 0], [0.95, 1.0, 0.66]);
    addMesh(earG, innerEarGeo, pinkMat, [0, 0.065, 0.038], [0.06, 0, 0], [0.9, 1.0, 0.35]);
    // Ear tip blush on higher tiers
    if (level >= 4) {
      addMesh(earG, new THREE.ConeGeometry(0.056, 0.11, 10), level >= 7 ? goldMat : crimsonMat, [0, 0.21, 0], [0, 0, 0], [0.85, 1.0, 0.6]);
    }
    // Gold ear cuff Lv.5+
    if (level >= 5) {
      addMesh(earG, new THREE.TorusGeometry(0.072, 0.013, 6, 16), goldMat, [0, 0.02, 0.0], [Math.PI / 2, 0, 0], [1.0, 0.72, 1.0]);
    }
    headGroup.add(earG);
  }

  // Forehead huadian crimson spirit mark (Lv.4+)
  if (level >= 4) {
    addMesh(
      headGroup,
      new THREE.OctahedronGeometry(0.032, 0),
      level >= 8 ? goldMat : crimsonMat,
      [0, 0.145, 0.268],
      [0, 0, 0],
      [0.72, 1.28, 0.35]
    );
  }

  // Crown crest (Lv.8 Supreme Cửu Vĩ Thần)
  if (level >= 8) {
    const crown = new THREE.Group();
    crown.position.set(0, 0.28, 0.05);
    addMesh(crown, new THREE.TorusGeometry(0.14, 0.016, 8, 24), goldMat, [0, 0, 0], [Math.PI / 2 + 0.15, 0, 0]);
    addMesh(crown, new THREE.ConeGeometry(0.042, 0.19, 8), goldMat, [0, 0.11, 0.1], [-0.15, 0, 0], [0.7, 1, 0.45]);
    for (const s of [-1, 1]) {
      addMesh(crown, new THREE.ConeGeometry(0.03, 0.13, 8), goldMat, [s * 0.085, 0.07, 0.08], [-0.1, 0, -s * 0.42], [0.7, 1, 0.45]);
    }
    addMesh(crown, new THREE.SphereGeometry(0.028, 10, 8), mat('#f43f5e', { emissive: '#fb7185', emissiveIntensity: 0.6 }), [0, 0.06, 0.125]);
    headGroup.add(crown);
  }

  // Signature Multi-Tail Fan (1 -> 2 -> 3 -> 4 -> 5 -> 7 -> 9 -> 9 grand)
  const tailCounts = [1, 2, 3, 4, 5, 7, 9, 9];
  const tailCount = tailCounts[level - 1];
  const baseCol = new THREE.Color(ivoryHex);
  const midCol = new THREE.Color(level >= 3 ? pinkHex : creamHex);
  const tipCol = new THREE.Color(level >= 8 ? goldHex : level >= 4 ? crimsonHex : pinkHex);

  const tailsGroup = new THREE.Group();
  tailsGroup.name = 'FoxTails';
  tailsGroup.position.set(0, 0.14, -0.17);
  foxGroup.add(tailsGroup);

  const maxSpread = tailCount === 1 ? 0.68 : Math.min(1.5, 0.72 + (tailCount - 2) * 0.14);
  const tailLenScale = 0.76 + level * 0.085;

  for (let i = 0; i < tailCount; i++) {
    const frac = tailCount === 1 ? 1 : (i / (tailCount - 1)) * 2 - 1; // -1 .. +1 (Lv.1 peeks gracefully to side)
    const absF = Math.abs(frac);
    const fanAngle = frac * maxSpread;
    const len = tailLenScale * (1.0 - absF * 0.12) * (level === 8 ? 1.12 : 1.0);
    const archBack = -0.32 - (1 - absF) * 0.24 - (i % 2) * 0.05;
    // Lower graceful fan arc so tails flare WIDE around the silhouette instead of sticking straight up
    const rise = 0.38 + (1 - absF) * 0.42;
    const sideDir = Math.sin(fanAngle);
    const lateral = tailCount === 1 ? 0.72 : Math.sign(sideDir) * Math.pow(Math.abs(sideDir), 0.78);

    const p0 = new THREE.Vector3(0, 0.02, 0);
    const p1 = new THREE.Vector3(lateral * 0.36 * len, 0.16 * len, archBack * 0.58 * len);
    const p2 = new THREE.Vector3(lateral * 0.78 * len, rise * 0.78 * len, archBack * 0.92 * len);
    const p3 = new THREE.Vector3(
      lateral * 1.02 * len,
      rise * 0.98 * len + 0.06,
      (archBack * 0.52 - 0.06) * len
    );

    const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    const thickness = (level === 1 ? 0.165 : 0.132 + (level >= 7 ? 0.012 : 0)) - absF * 0.01;

    const tailGeo = createVariableTube(
      curve,
      12,
      8,
      u => {
        // Plump soft brush profile (rounded lush middle, gracefully tapered tip)
        const swell = Math.pow(Math.sin(Math.min(1, u) * Math.PI), 0.78);
        return 0.024 + swell * thickness * (1 - 0.1 * u);
      },
      {
        colorFn: u => {
          const c = new THREE.Color();
          if (u < 0.52) {
            c.copy(baseCol).lerp(midCol, Math.max(0, (u - 0.22) / 0.3));
          } else {
            c.copy(midCol).lerp(tipCol, (u - 0.52) / 0.48);
          }
          return c;
        },
      }
    );

    addMesh(tailsGroup, tailGeo, tailVertexMat, [0, 0, 0], [0, 0, 0], [1, 1, 1], `Tail_${i + 1}`);
  }

  // Orbiting sakura orb (Lv.4+)
  if (level >= 4) {
    const orbMat = mat('#ffc0d2', {
      roughness: 0.15,
      emissive: '#f472b6',
      emissiveIntensity: 0.65,
      opacity: 0.9,
    });
    const orbCount = level >= 8 ? 3 : level >= 6 ? 2 : 1;
    for (let i = 0; i < orbCount; i++) {
      const a = (i / orbCount) * Math.PI * 2 + 0.6;
      addMesh(
        root,
        new THREE.SphereGeometry(0.068, 12, 10),
        orbMat,
        [Math.cos(a) * 0.72, 0.28 + (i % 2) * 0.24, Math.sin(a) * 0.35 + 0.12]
      );
    }
  }

  // Moon Halo Ring (Lv.6+)
  if (level >= 6) {
    addHaloRing(root, level >= 8 ? 0.78 : 0.64, 0.34, -0.44, level >= 7 ? '#f4c85a' : '#fde6a6', level >= 8 ? 0.025 : 0.02);
  }
  // Double sacred halo ring (Lv.8)
  if (level >= 8) {
    addHaloRing(root, 0.94, 0.34, -0.48, '#f6a8be', 0.016, 0.14);
  }

  // Floating golden lotus petals & celestial silk ribbon (Lv.7+)
  if (level >= 7) {
    const petalGeo = new THREE.SphereGeometry(0.09, 10, 8);
    const petalMat = mat(level >= 8 ? '#f4ca64' : '#f9b3c4', {
      roughness: 0.35,
      metalness: level >= 8 ? 0.65 : 0.15,
      emissive: level >= 8 ? '#e2a93b' : '#f472b6',
      emissiveIntensity: 0.22,
    });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      addMesh(
        root,
        petalGeo,
        petalMat,
        [Math.cos(ang) * 0.68, -0.46 + (i % 2) * 0.06, Math.sin(ang) * 0.68],
        [0.4, -ang, 0],
        [0.85, 0.26, 1.45]
      );
    }

    // Flowing celestial silk ribbon arc (Hagormo)
    const ribbonPts = [
      new THREE.Vector3(-0.78, 0.06, -0.22),
      new THREE.Vector3(-0.56, 0.56, -0.35),
      new THREE.Vector3(0.0, 0.72, -0.42),
      new THREE.Vector3(0.56, 0.56, -0.35),
      new THREE.Vector3(0.78, 0.06, -0.22),
    ];
    const ribbonCurve = new THREE.CatmullRomCurve3(ribbonPts);
    const ribbonGeo = createVariableTube(
      ribbonCurve,
      20,
      7,
      u => 0.014 + Math.sin(u * Math.PI) * 0.032,
      { squashY: 0.45 }
    );
    addMesh(root, ribbonGeo, level >= 8 ? goldMat : crimsonMat);
  }

  // Orbiting jade pearls (Lv.8)
  if (level >= 8) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      addMesh(
        root,
        new THREE.SphereGeometry(0.048, 12, 10),
        jadeMat,
        [Math.cos(a) * 0.86, 0.02 + Math.sin(a * 2) * 0.14, Math.sin(a) * 0.52]
      );
    }
  }

  return root;
}

// ============================================================================
// Bạch Long (Celestial White Eastern Dragon) — Lv.1 .. Lv.8
// ============================================================================

function buildDragonStage(level) {
  const root = new THREE.Group();
  root.name = 'PetRoot';

  const scaleWhite = '#f3f7fb';
  const bellyAzure = '#cbe7f5';
  const maneCyan = '#48b1dc';
  const deepAzure = '#1d7ea8';
  const goldHex = '#e2b44f';
  const eyeHex = level >= 7 ? '#f59e0b' : '#0ea5e9';
  const eyeEmissive = level >= 7 ? '#fbbf24' : '#38bdf8';

  const bodyVertexMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    roughness: 0.38,
    metalness: 0.1,
  });
  bodyVertexMat.vertexColors = true;

  const whiteMat = mat(scaleWhite, { roughness: 0.42, metalness: 0.08 });
  const bellyMat = mat(bellyAzure, { roughness: 0.48, metalness: 0.05 });
  const maneMat = mat(level >= 7 ? '#e8bd5a' : maneCyan, {
    roughness: level >= 7 ? 0.28 : 0.44,
    metalness: level >= 7 ? 0.72 : 0.12,
  });
  const finMat = mat(level >= 7 ? goldHex : deepAzure, {
    roughness: level >= 7 ? 0.25 : 0.36,
    metalness: level >= 7 ? 0.82 : 0.14,
  });
  const goldMat = mat(goldHex, { roughness: 0.22, metalness: 0.86 });
  const cloudMat = mat('#eef6fb', { roughness: 0.82, opacity: 0.88 });

  buildCloudPedestal(root, level, true);

  // Serpentine curve evolving from adorable low hatchling coil (Lv.1) -> soaring sovereign loop (Lv.8)
  const curvePts =
    level === 1
      ? [
          new THREE.Vector3(-0.28, -0.52, -0.22),
          new THREE.Vector3(-0.34, -0.44, 0.14),
          new THREE.Vector3(0.06, -0.34, -0.24),
          new THREE.Vector3(0.24, -0.08, -0.02),
          new THREE.Vector3(0.04, 0.18, 0.14),
        ]
      : level === 2
        ? [
            new THREE.Vector3(-0.42, -0.52, -0.24),
            new THREE.Vector3(-0.32, -0.36, 0.22),
            new THREE.Vector3(0.24, -0.28, -0.18),
            new THREE.Vector3(0.32, 0.04, -0.06),
            new THREE.Vector3(0.04, 0.28, 0.14),
          ]
        : level <= 4
          ? [
              new THREE.Vector3(-0.48, -0.5, -0.28),
              new THREE.Vector3(-0.32, -0.22, 0.22),
              new THREE.Vector3(0.34, -0.12, -0.22),
              new THREE.Vector3(0.38, 0.2, -0.04),
              new THREE.Vector3(-0.02, 0.42, 0.16),
            ]
          : level <= 6
            ? [
                new THREE.Vector3(-0.56, -0.48, -0.36),
                new THREE.Vector3(-0.28, -0.26, 0.28),
                new THREE.Vector3(0.46, -0.06, -0.18),
                new THREE.Vector3(-0.34, 0.2, -0.24),
                new THREE.Vector3(0.28, 0.36, -0.12),
                new THREE.Vector3(0.0, 0.54, 0.14),
              ]
            : [
                new THREE.Vector3(-0.62, -0.48, -0.42),
                new THREE.Vector3(-0.26, -0.28, 0.32),
                new THREE.Vector3(0.56, -0.08, -0.12),
                new THREE.Vector3(-0.42, 0.16, -0.26),
                new THREE.Vector3(0.38, 0.34, -0.16),
                new THREE.Vector3(0.0, 0.58, 0.14),
              ];

  const bodyCurve = new THREE.CatmullRomCurve3(curvePts);
  const bodyWhite = new THREE.Color(scaleWhite);
  const bodyTint = new THREE.Color(level >= 7 ? '#f7dfa0' : bellyAzure);
  const tailTint = new THREE.Color(level >= 7 ? goldHex : maneCyan);

  const baseThickness = level === 1 ? 0.155 : level === 2 ? 0.145 : 0.132 + level * 0.004;
  const tubularSegs = level <= 2 ? 26 : level <= 5 ? 34 : 40;
  const radialSegs = 11;

  const bodyGeo = createVariableTube(
    bodyCurve,
    tubularSegs,
    radialSegs,
    u => {
      // Taper gently toward tail (u=0) and plump smooth chest toward neck (u=0.82)
      const tailTaper = Math.pow(Math.max(0.04, u), 0.52);
      const neckEase = u > 0.85 ? 1 - (u - 0.85) * 1.1 : 1;
      return Math.max(0.024, baseThickness * tailTaper * neckEase);
    },
    {
      colorFn: u => {
        const c = new THREE.Color();
        if (u < 0.25) {
          c.copy(tailTint).lerp(bodyTint, u / 0.25);
        } else {
          c.copy(bodyTint).lerp(bodyWhite, Math.min(1, (u - 0.25) / 0.45));
        }
        return c;
      },
    }
  );
  addMesh(root, bodyGeo, bodyVertexMat, [0, 0, 0], [0, 0, 0], [1, 1, 1], 'DragonBody');

  // Dorsal spine fins along curve
  const finCount = 6 + level * 2;
  const finGeo = new THREE.ConeGeometry(0.045, 0.16, 6);
  for (let i = 1; i < finCount; i++) {
    const u = 0.1 + (i / finCount) * 0.78;
    const { p, t, up } = sampleFrame(bodyCurve, u);
    const r = baseThickness * Math.pow(u, 0.52) * 0.85;
    const finPos = p.clone().addScaledVector(up, r + 0.04);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up.clone().addScaledVector(t, -0.35).normalize());
    const finMesh = new THREE.Mesh(finGeo, finMat);
    finMesh.position.copy(finPos);
    finMesh.quaternion.copy(q);
    const fs = (0.55 + Math.sin(u * Math.PI) * 0.65) * (0.72 + level * 0.07);
    finMesh.scale.set(0.62 * fs, 1.05 * fs, 1.0 * fs);
    root.add(finMesh);
  }

  // Belly scale ridges along mid-body (Lv.3+)
  if (level >= 3) {
    const bellyCount = 7 + level;
    const scaleGeo = new THREE.SphereGeometry(0.058, 8, 6);
    for (let i = 0; i < bellyCount; i++) {
      const u = 0.22 + (i / bellyCount) * 0.6;
      const { p, up } = sampleFrame(bodyCurve, u);
      const r = baseThickness * Math.pow(u, 0.52) * 0.68;
      const bp = p.clone().addScaledVector(up, -r);
      addMesh(root, scaleGeo, bellyMat, [bp.x, bp.y, bp.z], [0, 0, 0], [1.1, 0.45, 0.9]);
    }
  }

  // Fluffy flame-shaped tail tuft at u=0
  const tailStart = sampleFrame(bodyCurve, 0);
  const tuftG = new THREE.Group();
  tuftG.position.copy(tailStart.p);
  tuftG.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tailStart.t.clone().negate());
  addMesh(tuftG, new THREE.ConeGeometry(0.088, 0.26 + level * 0.02, 8), maneMat, [0, 0.08, 0], [0, 0, 0], [0.85, 1.0, 0.62]);
  if (level >= 4) {
    for (const s of [-1, 1]) {
      addMesh(tuftG, new THREE.ConeGeometry(0.048, 0.17, 6), finMat, [s * 0.055, 0.04, 0], [0, 0, -s * 0.52]);
    }
  }
  root.add(tuftG);

  // Expressive sculpted Eastern Dragon Head at curve end (u=1)
  const headPos = curvePts[curvePts.length - 1];
  const headScale = level === 1 ? 1.24 : level === 2 ? 1.12 : level >= 7 ? 0.98 : 1.04;
  const headGroup = new THREE.Group();
  headGroup.name = 'DragonHead';
  headGroup.position.set(headPos.x, headPos.y + 0.02, headPos.z + 0.05);
  headGroup.scale.setScalar(headScale);
  root.add(headGroup);

  // Rounded cranium
  addMesh(headGroup, new THREE.SphereGeometry(0.24, 18, 14), whiteMat, [0, 0, 0], [0, 0, 0], [1.05, 0.92, 1.08]);

  // Elongated cute snout (short chibi Lv.1 -> noble Eastern Lv.5-8)
  const snoutLen = level === 1 ? 0.16 : level <= 3 ? 0.22 : 0.28;
  addMesh(
    headGroup,
    new THREE.SphereGeometry(0.145, 14, 12),
    whiteMat,
    [0, -0.045, 0.16 + snoutLen * 0.36],
    [0.08, 0, 0],
    [0.98, 0.68, snoutLen / 0.18]
  );
  // Subtle lower jaw / chin
  addMesh(
    headGroup,
    new THREE.SphereGeometry(0.105, 12, 10),
    bellyMat,
    [0, -0.115, 0.15 + snoutLen * 0.22],
    [0, 0, 0],
    [0.9, 0.5, snoutLen / 0.2]
  );
  // Nostril bumps
  for (const s of [-1, 1]) {
    addMesh(headGroup, new THREE.SphereGeometry(0.032, 8, 6), whiteMat, [s * 0.068, -0.006, 0.24 + snoutLen * 0.55]);
    addMesh(headGroup, new THREE.SphereGeometry(0.016, 8, 6), mat('#1e293b', { roughness: 0.3 }), [s * 0.068, -0.002, 0.268 + snoutLen * 0.55]);
  }

  // Expressive brow ridges
  for (const s of [-1, 1]) {
    addMesh(headGroup, new THREE.BoxGeometry(0.12, 0.036, 0.055), maneMat, [s * 0.13, 0.11, 0.17], [0.15, s * 0.28, -s * 0.16]);
  }

  // Glowing cyan/gold eyes with catchlights
  addCuteEyes(headGroup, {
    xOffset: 0.135,
    yOffset: 0.038,
    zOffset: 0.195,
    eyeRadius: 0.05,
    irisHex: eyeHex,
    emissiveHex: eyeEmissive,
    emissiveIntensity: 0.55,
  });

  // Flaring Eastern dragon mane tufts framing head
  const maneSpikeGeo = new THREE.ConeGeometry(0.065, 0.24 + level * 0.016, 8);
  const maneCount = level === 1 ? 4 : level <= 3 ? 6 : 8;
  for (let i = 0; i < maneCount; i++) {
    const a = (i / (maneCount - 1) - 0.5) * Math.PI * 1.35;
    addMesh(
      headGroup,
      maneSpikeGeo,
      maneMat,
      [Math.sin(a) * 0.22, Math.cos(a) * 0.16 + 0.02, -0.08],
      [-0.65, a * 0.45, -a * 0.9]
    );
  }

  // Antlers / Horns evolving from tiny buds (Lv.1) -> grand golden branched antlers (Lv.8)
  for (const s of [-1, 1]) {
    if (level === 1) {
      addMesh(headGroup, new THREE.ConeGeometry(0.035, 0.1, 8), goldMat, [s * 0.11, 0.22, -0.02], [-0.25, 0, -s * 0.3]);
    } else {
      const hornLen = 0.24 + level * 0.048;
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.1, 0.18, -0.04),
        new THREE.Vector3(s * (0.17 + level * 0.012), 0.18 + hornLen * 0.55, -0.16),
        new THREE.Vector3(s * (0.23 + level * 0.018), 0.18 + hornLen * 0.98, -0.26 - level * 0.012),
      ]);
      const hornGeo = createVariableTube(hornCurve, 10, 7, u => 0.032 * (1 - u * 0.62));
      addMesh(headGroup, hornGeo, goldMat);

      // Forked antler branch (Lv.3+)
      if (level >= 3) {
        addMesh(
          headGroup,
          new THREE.ConeGeometry(0.02, 0.11 + level * 0.012, 7),
          goldMat,
          [s * (0.21 + level * 0.01), 0.31 + level * 0.022, -0.18],
          [-0.4, s * 0.3, -s * 0.72]
        );
      }
      // Second royal antler prong (Lv.6+)
      if (level >= 6) {
        addMesh(
          headGroup,
          new THREE.ConeGeometry(0.018, 0.12, 7),
          goldMat,
          [s * 0.24, 0.44 + level * 0.018, -0.26],
          [0.15, s * 0.2, -s * 0.9]
        );
      }
    }
  }

  // Flowing curved whiskers (Lv.2+)
  if (level >= 2) {
    const wLen = 0.26 + level * 0.055;
    for (const s of [-1, 1]) {
      const wCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.11, -0.04, 0.24 + snoutLen * 0.45),
        new THREE.Vector3(s * (0.24 + wLen * 0.32), -0.02, 0.28 + snoutLen * 0.2),
        new THREE.Vector3(s * (0.36 + wLen * 0.56), -0.12, 0.12),
        new THREE.Vector3(s * (0.32 + wLen * 0.68), -0.24, -0.06),
      ]);
      const wGeo = createVariableTube(wCurve, 12, 6, u => 0.016 * (1 - u * 0.55));
      addMesh(headGroup, wGeo, level >= 7 ? goldMat : maneMat);
    }
  }

  // Clawed limbs tucked gracefully along serpentine body (Lv.3+)
  if (level >= 3) {
    const limbUs = level >= 5 ? [0.76, 0.36] : [0.72];
    for (const u of limbUs) {
      const { p, right, up } = sampleFrame(bodyCurve, u);
      for (const s of [-1, 1]) {
        const limbPos = p.clone().addScaledVector(right, s * 0.16).addScaledVector(up, -0.08);
        const limbG = new THREE.Group();
        limbG.position.copy(limbPos);
        addMesh(limbG, new THREE.CylinderGeometry(0.036, 0.028, 0.18, 8), whiteMat, [s * 0.04, -0.06, 0.04], [0.45, 0, s * 0.42]);
        // Golden claw tips (Lv.5+)
        if (level >= 5) {
          for (const cOff of [-0.025, 0, 0.025]) {
            addMesh(limbG, new THREE.ConeGeometry(0.012, 0.055, 6), goldMat, [s * 0.075 + cOff, -0.13, 0.1], [0.95, 0, 0]);
          }
        }
        root.add(limbG);
      }
    }
  }

  // Glowing Long Châu Spirit Pearl (Lv.4+)
  if (level >= 4) {
    const pearlColor = level >= 8 ? '#fde68a' : '#7ae7ff';
    const pearlEmissive = level >= 8 ? '#f59e0b' : '#22c1e8';
    const pearlMat = mat(pearlColor, {
      roughness: 0.08,
      metalness: 0.2,
      emissive: pearlEmissive,
      emissiveIntensity: 0.88,
      opacity: 0.94,
    });
    const pearlPos = [headPos.x - 0.18, headPos.y - 0.3, headPos.z + 0.34];
    addMesh(root, new THREE.SphereGeometry(level >= 8 ? 0.115 : 0.092, 16, 14), pearlMat, pearlPos, [0, 0, 0], [1, 1, 1], 'LongChauPearl');

    // Orbiting wind/star ring around Long Châu (Lv.6+)
    if (level >= 6) {
      addMesh(
        root,
        new THREE.TorusGeometry(0.165, 0.014, 8, 28),
        level >= 7 ? goldMat : maneMat,
        pearlPos,
        [Math.PI / 3, 0.4, 0]
      );
    }
  }

  // Floating spirit cloud wisps (Lv.5+)
  if (level >= 5) {
    const wispGeo = new THREE.SphereGeometry(0.12, 10, 8);
    const wispCount = level >= 8 ? 5 : 3;
    for (let i = 0; i < wispCount; i++) {
      const a = (i / wispCount) * Math.PI * 2 + 0.8;
      addMesh(
        root,
        wispGeo,
        cloudMat,
        [Math.cos(a) * 0.72, -0.05 + (i % 3) * 0.22, Math.sin(a) * 0.56 - 0.1],
        [0, -a, 0],
        [1.45, 0.48, 0.88]
      );
    }
  }

  // Sacred aura / wind halo rings (Lv.6+)
  if (level >= 6) {
    addHaloRing(root, level >= 8 ? 0.84 : 0.72, 0.22, -0.32, level >= 7 ? '#f4c85a' : '#7ad6f5', 0.02, 0.16);
  }
  if (level >= 8) {
    addHaloRing(root, 1.0, 0.22, -0.34, '#e5f6ff', 0.016, -0.22);
    // Star-core energy beads orbiting Thái Hư Long
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      addMesh(
        root,
        new THREE.OctahedronGeometry(0.05, 0),
        goldMat,
        [Math.cos(a) * 0.9, 0.15 + Math.sin(a * 2) * 0.18, Math.sin(a) * 0.42]
      );
    }
  }

  return root;
}

// ============================================================================
// Main CLI Entrypoint
// ============================================================================

function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const animations = buildPetAnimations();
  let totalBytes = 0;
  const report = [];

  for (let lv = 1; lv <= 8; lv++) {
    const foxFile = path.join(OUTPUT_DIR, `fox-lv${lv}.glb`);
    if (fs.existsSync(foxFile) && fs.statSync(foxFile).size > 0) {
      report.push(`fox-lv${lv}.glb: skipped (already exists)`);
    } else {
      const foxRoot = buildFoxStage(lv);
      const foxGlb = encodeGlb(foxRoot, animations);
      fs.writeFileSync(foxFile, foxGlb);
      totalBytes += foxGlb.length;
      report.push(`fox-lv${lv}.glb: ${(foxGlb.length / 1024).toFixed(1)} KB`);
    }

    const dragonFile = path.join(OUTPUT_DIR, `dragon-lv${lv}.glb`);
    if (fs.existsSync(dragonFile) && fs.statSync(dragonFile).size > 0) {
      report.push(`dragon-lv${lv}.glb: skipped (already exists)`);
    } else {
      const dragonRoot = buildDragonStage(lv);
      const dragonGlb = encodeGlb(dragonRoot, animations);
      fs.writeFileSync(dragonFile, dragonGlb);
      totalBytes += dragonGlb.length;
      report.push(`dragon-lv${lv}.glb: ${(dragonGlb.length / 1024).toFixed(1)} KB`);
    }
  }

  console.log(`[generate-pet-glbs] Generated 16 models (${(totalBytes / 1024 / 1024).toFixed(2)} MB total):`);
  for (const line of report) {
    console.log(`  - ${line}`);
  }
}

main();
