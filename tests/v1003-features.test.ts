import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_SAVINGS_PET,
  PET_STAGES,
  applyPetFeed,
  computePetStatus,
  getPetStagesForSpecies,
} from '../src/services/petEngine.ts';
import {
  GLB_CHUNK_JSON_LE,
  GLB_MAGIC_UINT32_LE,
  isValidGlbBytes,
} from '../src/services/petCustomModelStore.ts';
import { APP_CHANGELOG } from '../src/data/changelog.ts';

class MemoryStorage {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, String(v)); }
  removeItem(k: string) { this.data.delete(k); }
  clear() { this.data.clear(); }
}

test('petEngine scales across all 8 distinct evolution stages for both Cửu Vĩ and Bạch Long', () => {
  const now = new Date('2026-12-25T12:00:00Z');
  const checks = [
    { savings: 0, level: 1, fox: 'Ấu Thú', dragon: 'Ấu Thú' },
    { savings: 300_000, level: 2, fox: 'Thú Non', dragon: 'Thú Non' },
    { savings: 1_000_000, level: 3, fox: 'Hồ Ly Con', dragon: 'Tiểu Long' },
    { savings: 3_000_000, level: 4, fox: 'Hồ Ly Linh', dragon: 'Thanh Long' },
    { savings: 7_000_000, level: 5, fox: 'Cửu Vĩ Tinh', dragon: 'Huyền Long' },
    { savings: 15_000_000, level: 6, fox: 'Cửu Vĩ Nguyệt', dragon: 'Thiên Long' },
    { savings: 35_000_000, level: 7, fox: 'Cửu Vĩ Tiên', dragon: 'Hoàng Long' },
    { savings: 80_000_000, level: 8, fox: 'Cửu Vĩ Thần', dragon: 'Thái Hư Long' },
  ];
  assert.equal(PET_STAGES.length, 8);
  assert.equal(getPetStagesForSpecies('cloud-dragon').length, 8);

  for (const c of checks) {
    const sf = computePetStatus({ ...DEFAULT_SAVINGS_PET, species: 'mochi-fox' }, c.savings, now);
    const sd = computePetStatus({ ...DEFAULT_SAVINGS_PET, species: 'cloud-dragon' }, c.savings, now);
    assert.equal(sf.level, c.level);
    assert.equal(sf.stage.title, c.fox);
    assert.equal(sf.stage.imageSrc, `/art/pet/fox-lv${c.level}.jpg`);
    assert.equal(sf.stage.cutoutSrc, `/art/pet/cutout/fox-lv${c.level}.png`);
    assert.equal(sf.stage.modelSrc, `/models/pet/fox-lv${c.level}.glb`);
    assert.equal(sf.stage.hasBuiltInGlb, true);
    assert.equal(sd.level, c.level);
    assert.equal(sd.stage.title, c.dragon);
    assert.equal(sd.stage.imageSrc, `/art/pet/dragon-lv${c.level}.jpg`);
    assert.equal(sd.stage.cutoutSrc, `/art/pet/cutout/dragon-lv${c.level}.png`);
    assert.equal(sd.stage.modelSrc, `/models/pet/dragon-lv${c.level}.glb`);
    assert.equal(sd.stage.hasBuiltInGlb, true);
  }
});

test('petEngine tracks hunger, starving, happy, ecstatic moods and streak correctly', () => {
  const day1 = new Date(2026, 11, 25, 12, 0, 0);
  const hungry = computePetStatus(
    { ...DEFAULT_SAVINGS_PET, dailyMinFeedVnd: 20_000, lastFedDate: '2026-12-24' },
    1_000_000,
    day1
  );
  assert.equal(hungry.mood, 'hungry');
  assert.equal(hungry.metDailyMin, false);

  const starving = computePetStatus(
    { ...DEFAULT_SAVINGS_PET, dailyMinFeedVnd: 20_000, lastFedDate: '2026-12-22' },
    1_000_000,
    day1
  );
  assert.equal(starving.mood, 'starving');

  const partial = applyPetFeed({ ...DEFAULT_SAVINGS_PET, dailyMinFeedVnd: 20_000 }, 10_000, 'g1', day1);
  assert.equal(partial.streakDays, 0);
  assert.equal(computePetStatus(partial, 1_000_000, day1).mood, 'hungry');

  const happyPet = applyPetFeed(partial, 10_000, 'g1', day1);
  assert.equal(happyPet.streakDays, 1);
  assert.equal(computePetStatus(happyPet, 1_000_000, day1).mood, 'happy');

  const ecstaticPet = applyPetFeed(happyPet, 25_000, 'g1', day1);
  assert.equal(ecstaticPet.streakDays, 1);
  assert.equal(computePetStatus(ecstaticPet, 1_000_000, day1).mood, 'ecstatic');
});

test('storage.feedSavingsPet deposits into savings goal and round-trips through backup JSON', async () => {
  const memory = new MemoryStorage();
  memory.setItem('ltmsav_schema_version', '9');
  memory.setItem('ltmsav_accounts_v1', JSON.stringify([{ id: 'a1', name: 'VCB', type: 'bank', balance: 1_000_000, currency: 'VND', iconName: 'Landmark', color: '#0ea5e9' }]));
  memory.setItem('ltmsav_transactions_v1', '[]');
  Object.defineProperty(globalThis, 'localStorage', { value: memory, configurable: true });
  const { storage } = await import('../src/services/storage.ts?pet=' + crypto.randomUUID());

  const res = storage.feedSavingsPet(30_000);
  assert.equal(res.pet.totalFedVnd, 30_000);
  assert.equal(res.goal.currentAmount, 30_000);
  assert.equal(res.pet.streakDays, 1);

  const backup = storage.exportBackup();
  assert.ok(backup.includes('"savingsPet"'));
  const imported = storage.importBackup(backup);
  assert.equal(imported.success, true);
  assert.equal(storage.getSavingsPet().totalFedVnd, 30_000);
});

test('OTA compareSemver handles 4-segment versions and APP_CHANGELOG includes 1.0.0.5', async () => {
  const memory = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: memory, configurable: true });
  const { compareSemver } = await import('../src/services/updateManager.ts?ota=' + crypto.randomUUID());
  assert.equal(compareSemver('1.0.0.5', '1.0.0.4'), 1);
  assert.equal(compareSemver('v1.0.0.4', '1.0.0.4'), 0);
  assert.equal(compareSemver('1.0.0.3', '1.0.0.4'), -1);
  assert.ok(APP_CHANGELOG.some(c => c.version === '1.0.0.5'));
});

test('isValidGlbBytes validates glTF 2.0 binary magic, version, and chunk bounds', () => {
  // Minimal valid 12-byte header
  const minValid = new Uint8Array(12);
  const minView = new DataView(minValid.buffer);
  minView.setUint32(0, GLB_MAGIC_UINT32_LE, true);
  minView.setUint32(4, 2, true);
  minView.setUint32(8, 12, true);
  assert.equal(isValidGlbBytes(minValid), true);

  // Full header + valid JSON chunk
  const jsonBytes = new TextEncoder().encode('{}  ');
  const full = new Uint8Array(20 + jsonBytes.byteLength);
  const fullView = new DataView(full.buffer);
  fullView.setUint32(0, GLB_MAGIC_UINT32_LE, true);
  fullView.setUint32(4, 2, true);
  fullView.setUint32(8, full.byteLength, true);
  fullView.setUint32(12, jsonBytes.byteLength, true);
  fullView.setUint32(16, GLB_CHUNK_JSON_LE, true);
  full.set(jsonBytes, 20);
  assert.equal(isValidGlbBytes(full), true);

  // Reject empty / truncated / wrong magic / wrong version / wrong chunk0 type / oversized chunk0
  assert.equal(isValidGlbBytes(new Uint8Array(0)), false);
  assert.equal(isValidGlbBytes(new Uint8Array(8)), false);

  const badMagic = full.slice();
  new DataView(badMagic.buffer).setUint32(0, 0xdeadbeef, true);
  assert.equal(isValidGlbBytes(badMagic), false);

  const badVersion = full.slice();
  new DataView(badVersion.buffer).setUint32(4, 1, true);
  assert.equal(isValidGlbBytes(badVersion), false);

  const truncated = full.slice();
  new DataView(truncated.buffer).setUint32(8, full.byteLength + 16, true);
  assert.equal(isValidGlbBytes(truncated), false);

  const badChunkType = full.slice();
  new DataView(badChunkType.buffer).setUint32(16, 0x004e4942, true);
  assert.equal(isValidGlbBytes(badChunkType), false);

  const badChunkLen = full.slice();
  new DataView(badChunkLen.buffer).setUint32(12, 999, true);
  assert.equal(isValidGlbBytes(badChunkLen), false);
});

test('all 16 watertight 360 AI .glb models pass strict glTF 2.0 checks (>= 50 KB each)', () => {
  const modelDir = path.resolve(process.cwd(), 'public', 'models', 'pet');
  let totalBytes = 0;

  for (const prefix of ['fox', 'dragon']) {
    for (let lv = 1; lv <= 8; lv++) {
      const name = `${prefix}-lv${lv}.glb`;
      const filePath = path.join(modelDir, name);
      assert.ok(fs.existsSync(filePath), `Missing model ${name}`);
      const buf = fs.readFileSync(filePath);
      assert.ok(buf.byteLength >= 50_000, `${name} too small: ${buf.byteLength} bytes`);

      const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
      assert.equal(isValidGlbBytes(bytes), true, `Invalid GLB header in ${name}`);

      const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      assert.equal(dv.getUint32(0, true), 0x46546c67);
      assert.equal(dv.getUint32(4, true), 2);
      assert.equal(dv.getUint32(8, true), buf.byteLength);

      const jsonChunkLen = dv.getUint32(12, true);
      assert.equal(dv.getUint32(16, true), 0x4e4f534a);
      assert.equal(jsonChunkLen % 4, 0, 'JSON chunk length must be 4-byte aligned');

      const gltf = JSON.parse(buf.subarray(20, 20 + jsonChunkLen).toString('utf8'));
      assert.equal(gltf.asset?.version, '2.0');
      assert.ok((gltf.meshes || []).length > 0, `Missing meshes in ${name}`);
      assert.ok((gltf.accessors || []).length > 0, `Missing accessors in ${name}`);

      for (const bv of gltf.bufferViews || []) {
        assert.equal((bv.byteOffset || 0) % 4, 0, `Unaligned bufferView in ${name}`);
      }

      const binOffset = 20 + jsonChunkLen;
      const binChunkLen = dv.getUint32(binOffset, true);
      assert.equal(dv.getUint32(binOffset + 4, true), 0x004e4942);
      assert.equal(binChunkLen % 4, 0, 'BIN chunk length must be 4-byte aligned');
      assert.equal(binOffset + 8 + binChunkLen, buf.byteLength);

      totalBytes += buf.byteLength;
    }
  }
  assert.ok(totalBytes >= 1_000_000, 'Verified 16-GLB pack looks unexpectedly tiny');
});

test('all 16 pet RGBA cutout PNGs exist with valid PNG signature', () => {
  const cutoutDir = path.resolve(process.cwd(), 'public', 'art', 'pet', 'cutout');
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (const prefix of ['fox', 'dragon']) {
    for (let lv = 1; lv <= 8; lv++) {
      const fp = path.join(cutoutDir, `${prefix}-lv${lv}.png`);
      assert.ok(fs.existsSync(fp), `Missing cutout PNG ${prefix}-lv${lv}.png`);
      const buf = fs.readFileSync(fp);
      assert.ok(buf.byteLength >= 8_000, `Cutout PNG too small: ${prefix}-lv${lv}.png`);
      for (let i = 0; i < pngSig.length; i++) {
        assert.equal(buf[i], pngSig[i], `Invalid PNG signature in ${prefix}-lv${lv}.png`);
      }
    }
  }
});
