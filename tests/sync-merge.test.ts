import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeBackupPayloads } from '../src/services/syncMerge';

test('mergeBackupPayloads keeps non-conflicting transactions from both devices and reconciles exact balance', () => {
  const local = JSON.stringify({
    version: '6.5.0',
    schemaVersion: 8,
    app: 'LTMsav',
    data: {
      accounts: [{ id: 'cash', name: 'Tiền mặt', type: 'cash', balance: 950000, updatedAt: '2026-12-20T10:01:00Z' }],
      transactions: [
        { id: 'tx_a', type: 'expense', amount: 50000, accountId: 'cash', categoryId: 'food', date: '2026-12-20', description: 'Ăn sáng', createdAt: '2026-12-20T10:01:00Z' },
      ],
      categories: [{ id: 'food', name: 'Ăn uống', type: 'expense' }],
      settings: { cloudToken: 'local-token', theme: 'dark' },
    },
  });

  const remote = JSON.stringify({
    version: '6.5.0',
    schemaVersion: 8,
    app: 'LTMsav',
    data: {
      accounts: [{ id: 'cash', name: 'Tiền mặt', type: 'cash', balance: 970000, updatedAt: '2026-12-20T10:00:00Z' }],
      transactions: [
        { id: 'tx_b', type: 'expense', amount: 30000, accountId: 'cash', categoryId: 'food', date: '2026-12-20', description: 'Cafe', createdAt: '2026-12-20T10:00:00Z' },
      ],
      categories: [{ id: 'food', name: 'Ăn uống', type: 'expense' }],
      settings: { cloudToken: 'remote-token', theme: 'light' },
    },
  });

  const res = mergeBackupPayloads(local, remote);
  const parsed = JSON.parse(res.mergedJson);

  assert.equal(res.changedLocal, true);
  assert.equal(res.changedRemote, true);
  assert.equal(res.addedTransactionsCount, 1);
  assert.equal(parsed.data.transactions.length, 2);
  // Local had 950k (after -50k); remote added -30k -> reconciled exact balance = 920k!
  assert.equal(parsed.data.accounts[0].balance, 920000);
  // Device-local settings MUST be preserved!
  assert.equal(parsed.data.settings.cloudToken, 'local-token');
  assert.equal(parsed.data.settings.theme, 'dark');
});

test('mergeBackupPayloads keeps newer version of the same record and preserves deletedAt tombstone', () => {
  const local = JSON.stringify({
    schemaVersion: 8,
    data: {
      accounts: [{ id: 'mb', name: 'MB bank', type: 'bank', balance: 5000000, updatedAt: '2026-12-20T12:00:00Z' }],
      transactions: [
        { id: 'tx1', type: 'expense', amount: 100000, accountId: 'mb', categoryId: 'food', date: '2026-12-20', description: 'Cũ', updatedAt: '2026-12-20T09:00:00Z' },
      ],
      settings: {},
    },
  });
  const remote = JSON.stringify({
    schemaVersion: 8,
    data: {
      accounts: [{ id: 'mb', name: 'MB bank', type: 'bank', balance: 5000000, updatedAt: '2026-12-20T12:00:00Z' }],
      transactions: [
        { id: 'tx1', type: 'expense', amount: 100000, accountId: 'mb', categoryId: 'food', date: '2026-12-20', description: 'Đã xóa', deletedAt: '2026-12-20T11:00:00Z' },
      ],
      settings: {},
    },
  });

  const res = mergeBackupPayloads(local, remote);
  const parsed = JSON.parse(res.mergedJson);
  assert.equal(parsed.data.transactions[0].deletedAt, '2026-12-20T11:00:00Z');
  assert.equal(res.changedLocal, true);
});
