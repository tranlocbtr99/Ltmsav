import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SAVINGS_PET,
  PET_STAGES,
  applyPetFeed,
  computePetStatus,
  getPetStagesForSpecies,
} from '../src/services/petEngine.ts';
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
    assert.equal(sd.level, c.level);
    assert.equal(sd.stage.title, c.dragon);
    assert.equal(sd.stage.imageSrc, `/art/pet/dragon-lv${c.level}.jpg`);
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
