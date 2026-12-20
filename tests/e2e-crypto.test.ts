import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptBackupText, encryptBackupText, sha256Hex } from '../src/services/e2eCrypto';

test('E2E AES-GCM-256 backup encryption roundtrip & integrity checksum', async () => {
  const sample = JSON.stringify({ app: 'LTMsav', data: { accounts: [{ id: 'a', balance: 123456 }], note: 'Tiền ăn uống 🍜' } });
  const hash = await sha256Hex(sample);
  assert.equal(hash.length, 64);

  const encrypted = await encryptBackupText(sample, 'MatKhauManh#2026');
  assert.ok(!encrypted.includes('123456'));
  assert.ok(encrypted.includes('AES-GCM-256'));

  const decrypted = await decryptBackupText(encrypted, 'MatKhauManh#2026');
  assert.equal(decrypted, sample);

  await assert.rejects(() => decryptBackupText(encrypted, 'SaiMatKhau'));
});
