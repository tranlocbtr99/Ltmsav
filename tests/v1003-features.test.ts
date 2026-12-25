import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SAVINGS_PET,
  PET_STAGES,
  applyPetFeed,
  computePetStatus,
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

test('petEngine scales across all 5 evolution stages by total savings', () => {
  const now = new Date('2026-12-25T12:00:00Z');
  const checks = [
    { savings: 0, expected: 'egg' },
    { savings: 500_000, expected: 'baby' },
    { savings: 2_000_000, expected: 'teen' },
    { savings: 10_000_000, expected: 'adult' },
    { savings: 50_000_000, expected: 'legend' },
  ];
  for (const c of checks) {
    const st = computePetStatus(DEFAULT_SAVINGS_PET, c.savings, now);
    assert.equal(st.stage.id, c.expected, `Expected ${c.expected} at ${c.savings}`);
  }
  assert.equal(PET_STAGES.length, 5);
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

  // Partial feed stays hungry
  const partial = applyPetFeed({ ...DEFAULT_SAVINGS_PET, dailyMinFeedVnd: 20_000 }, 10_000, 'g1', day1);
  assert.equal(partial.streakDays, 0);
  assert.equal(computePetStatus(partial, 1_000_000, day1).mood, 'hungry');

  // Completing daily minimum transitions to happy & increments streak once
  const happyPet = applyPetFeed(partial, 10_000, 'g1', day1);
  assert.equal(happyPet.streakDays, 1);
  assert.equal(computePetStatus(happyPet, 1_000_000, day1).mood, 'happy');

  // Double daily min transitions to ecstatic without double-counting streak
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

test('OTA compareSemver handles 4-segment versions and APP_CHANGELOG includes 1.0.0.3', async () => {
  const memory = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: memory, configurable: true });
  const { compareSemver } = await import('../src/services/updateManager.ts?ota=' + crypto.randomUUID());
  assert.equal(compareSemver('1.0.0.3', '1.0.0.2'), 1);
  assert.equal(compareSemver('v1.0.0.2', '1.0.0.2'), 0);
  assert.equal(compareSemver('1.0.0.1', '1.0.0.2'), -1);
  assert.ok(APP_CHANGELOG.some(c => c.version === '1.0.0.3'));
});
