import assert from 'node:assert/strict';
import test from 'node:test';
import { generateCashflowForecast } from '../src/services/forecastEngine.ts';
import { mergeBackupPayloads } from '../src/services/syncMerge.ts';
import type { DebtOrLoan } from '../src/types.ts';

test('forecastEngine projects active installment & credit card outflows and raises shortage alert', () => {
  const today = new Date();
  const payDay = today.getDate();
  const debts: DebtOrLoan[] = [
    {
      id: 'inst_1',
      type: 'debt',
      person: 'iPhone 16',
      itemName: 'iPhone 16',
      amount: 12_000_000,
      remainingAmount: 6_000_000,
      accountId: 'acc_1',
      status: 'active',
      createdAt: today.toISOString(),
      debtCategory: 'other',
      isInstallment: true,
      monthlyInstallmentAmount: 2_000_000,
      monthlyPaymentDay: payDay,
      totalInstallments: 6,
      paidInstallments: 3,
    },
    {
      id: 'inst_done',
      type: 'debt',
      person: 'Laptop',
      amount: 10_000_000,
      remainingAmount: 1_000_000,
      accountId: 'acc_1',
      status: 'active',
      createdAt: today.toISOString(),
      debtCategory: 'installment',
      isInstallment: true,
      monthlyInstallmentAmount: 1_000_000,
      monthlyPaymentDay: payDay,
      totalInstallments: 6,
      paidInstallments: 6,
    },
  ];

  const fc = generateCashflowForecast(1_500_000, {}, [], debts, 30);
  assert.equal(fc.totalOutflow >= 2_000_000, true);
  assert.equal(fc.minBalance < 0, true);
  assert.ok(fc.alerts.length > 0);
  // Completed installment (paid 6/6) must not be charged again
  const firstDayNotes = fc.dailyForecasts[0].notes.join(' | ');
  assert.ok(firstDayNotes.includes('iPhone 16'));
  assert.ok(!firstDayNotes.includes('Laptop'));
});

test('syncMerge merges savingsGoals across devices without losing either side', () => {
  const local = JSON.stringify({
    data: {
      accounts: [],
      transactions: [],
      savingsGoals: [
        { id: 'g1', name: 'Quỹ dự phòng', targetAmount: 20_000_000, currentAmount: 5_000_000, color: '#007aff', iconName: 'PiggyBank', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-20T00:00:00Z' },
      ],
      settings: { theme: 'dark' },
    },
  });
  const remote = JSON.stringify({
    data: {
      accounts: [],
      transactions: [],
      savingsGoals: [
        { id: 'g1', name: 'Quỹ dự phòng', targetAmount: 20_000_000, currentAmount: 7_000_000, color: '#007aff', iconName: 'PiggyBank', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-24T00:00:00Z' },
        { id: 'g2', name: 'Du lịch Đà Lạt', targetAmount: 5_000_000, currentAmount: 1_000_000, color: '#059669', iconName: 'PiggyBank', createdAt: '2026-12-22T00:00:00Z', updatedAt: '2026-12-22T00:00:00Z' },
      ],
      settings: { theme: 'light' },
    },
  });

  const merged = mergeBackupPayloads(local, remote);
  const parsed = JSON.parse(merged.mergedJson);
  assert.equal(parsed.data.savingsGoals.length, 2);
  assert.equal(parsed.data.savingsGoals.find((g: any) => g.id === 'g1').currentAmount, 7_000_000);
  assert.equal(parsed.data.settings.theme, 'dark');
  assert.equal(merged.changedLocal, true);
});

class MemoryStorage {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, String(v)); }
  removeItem(k: string) { this.data.delete(k); }
  clear() { this.data.clear(); }
}

test('softDeleteTransaction, restoreTransaction, and SavingsGoal CRUD preserve exact balances', async () => {
  const memory = new MemoryStorage();
  memory.setItem('ltmsav_schema_version', '9');
  memory.setItem('ltmsav_accounts_v1', JSON.stringify([{ id: 'a', name: 'VCB', type: 'bank', balance: 1_000_000, currency: 'VND', iconName: 'Landmark', color: '#0ea5e9' }]));
  memory.setItem('ltmsav_transactions_v1', '[]');
  Object.defineProperty(globalThis, 'localStorage', { value: memory, configurable: true });
  const { storage } = await import('../src/services/storage.ts?case=' + crypto.randomUUID());

  const tx = storage.addTransaction({ type: 'expense', amount: 200_000, accountId: 'a', categoryId: 'cat_food', date: '2026-12-25', description: 'Ăn tối' });
  assert.equal(storage.getAccounts()[0].balance, 800_000);

  assert.equal(storage.softDeleteTransaction(tx.id), true);
  assert.equal(storage.getAccounts()[0].balance, 1_000_000);
  assert.equal(storage.getDeletedTransactions().length, 1);

  assert.equal(storage.restoreTransaction(tx.id), true);
  assert.equal(storage.getAccounts()[0].balance, 800_000);
  assert.equal(storage.getDeletedTransactions().length, 0);

  storage.softDeleteTransaction(tx.id);
  assert.equal(storage.permanentlyDeleteTransaction(tx.id), true);
  assert.equal(storage.getTransactions().length, 0);
  assert.equal(storage.getAccounts()[0].balance, 1_000_000);

  const g = storage.upsertSavingsGoal({ name: 'Quỹ dự phòng', targetAmount: 10_000_000, currentAmount: 1_000_000, color: '#007aff', iconName: 'PiggyBank' });
  assert.equal(storage.depositSavingsGoal(g.id, 500_000)?.currentAmount, 1_500_000);
  storage.deleteSavingsGoal(g.id);
  assert.equal(storage.getSavingsGoals().length, 0);
});
