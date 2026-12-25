import assert from 'node:assert/strict';
import test from 'node:test';
import { computeDedupHash, parseBankNotification } from '../src/services/bankNotificationParser.ts';
import type { Account, Category } from '../src/types.ts';

const accounts: Account[] = [
  { id: 'acc_vcb', name: 'Vietcombank', bankName: 'Vietcombank', accountNumber: '0123456789', type: 'bank', balance: 5_000_000, currency: 'VND', iconName: 'Landmark', color: '#0ea5e9' },
  { id: 'acc_mb', name: 'MB Bank', bankName: 'MB Bank', accountNumber: '9876543210', type: 'bank', balance: 2_000_000, currency: 'VND', iconName: 'Landmark', color: '#1d4ed8' },
  { id: 'acc_momo', name: 'MoMo', bankName: 'MoMo', type: 'wallet', balance: 500_000, currency: 'VND', iconName: 'Wallet', color: '#be185d' },
];

const categories: Category[] = [
  { id: 'cat_food', name: 'Ăn uống', type: 'expense', iconName: 'Utensils', color: '#f59e0b' },
  { id: 'cat_shopping', name: 'Mua sắm', type: 'expense', iconName: 'ShoppingBag', color: '#ec4899' },
  { id: 'cat_salary', name: 'Lương', type: 'income', iconName: 'Briefcase', color: '#10b981' },
  { id: 'cat_other_income', name: 'Thu nhập khác', type: 'income', iconName: 'Coins', color: '#8b5cf6' },
];

const nowIso = '2026-12-25T10:00:00.000Z';

test('parses signed Vietcombank notification with balanceAfter and last-4 account match', () => {
  const res = parseBankNotification({
    packageName: 'com.VCB',
    title: 'Vietcombank',
    text: 'SD TK 0123456789 -55,000 VND luc 17:00. SD: 4,945,000 VND. ND: Cafe Highlands',
    receivedAt: nowIso,
  }, accounts, categories);

  assert.ok(res);
  assert.equal(res.type, 'expense');
  assert.equal(res.amount, 55_000);
  assert.equal(res.balanceAfter, 4_945_000);
  assert.equal(res.matchedAccountId, 'acc_vcb');
  assert.equal(res.suggestedCategoryId, 'cat_food');
});

test('parses unsigned Vietnamese MoMo income notification', () => {
  const res = parseBankNotification({
    packageName: 'com.mservice.momotransfer',
    title: 'MoMo',
    text: 'Bạn vừa nhận được 150.000đ từ NGUYEN VAN A. Số dư khả dụng: 650.000đ',
    receivedAt: nowIso,
  }, accounts, categories);

  assert.ok(res);
  assert.equal(res.type, 'income');
  assert.equal(res.amount, 150_000);
  assert.equal(res.balanceAfter, 650_000);
  assert.equal(res.matchedAccountId, 'acc_momo');
});

test('parses unsigned Vietnamese ZaloPay expense notification', () => {
  const res = parseBankNotification({
    packageName: 'vn.com.vng.zalopay',
    title: 'ZaloPay',
    text: 'Thanh toán thành công 45.000đ tại Highlands Coffee. Số dư còn lại: 300.000đ',
    receivedAt: nowIso,
  }, accounts, categories);

  assert.ok(res);
  assert.equal(res.type, 'expense');
  assert.equal(res.amount, 45_000);
  assert.equal(res.balanceAfter, 300_000);
  assert.equal(res.suggestedCategoryId, 'cat_food');
});

test('parses bank SMS via Messaging app and resolves bank label', () => {
  const res = parseBankNotification({
    packageName: 'com.google.android.apps.messaging',
    title: 'MBBank',
    text: 'TK 3210|GD: -250,000 VND 25/12/26|SD: 1,750,000 VND|ND: Mua hang Shopee',
    receivedAt: nowIso,
  }, accounts, categories);

  assert.ok(res);
  assert.equal(res.bankLabel, 'MB Bank');
  assert.equal(res.type, 'expense');
  assert.equal(res.amount, 250_000);
  assert.equal(res.balanceAfter, 1_750_000);
  assert.equal(res.matchedAccountId, 'acc_mb');
  assert.equal(res.suggestedCategoryId, 'cat_shopping');
});

test('ignores OTP codes but keeps real transactions containing voucher', () => {
  const otp = parseBankNotification({
    packageName: 'com.VCB',
    title: 'Vietcombank',
    text: 'Ma xac thuc OTP cua Quy khach la 482910. GD -100,000 VND',
    receivedAt: nowIso,
  }, accounts, categories);
  assert.equal(otp, null);

  const voucherTx = parseBankNotification({
    packageName: 'com.mbmobile',
    title: 'MB Bank',
    text: 'TK 3210 -200.000 VND. SD: 1.800.000 VND. ND: mua voucher 200k Shopee',
    receivedAt: nowIso,
  }, accounts, categories);
  assert.ok(voucherTx);
  assert.equal(voucherTx.type, 'expense');
  assert.equal(voucherTx.amount, 200_000);
  assert.equal(voucherTx.balanceAfter, 1_800_000);
});

test('ignores pure promotional notifications without transaction amount', () => {
  const promo = parseBankNotification({
    packageName: 'com.mservice.momotransfer',
    title: 'MoMo',
    text: 'Ưu đãi voucher giảm giá 50% khi mua sắm cuối tuần!',
    receivedAt: nowIso,
  }, accounts, categories);
  assert.equal(promo, null);
});

test('computes deterministic dedup hash within 120s window', () => {
  const h1 = computeDedupHash('com.VCB', 50_000, '2026-12-25T10:00:10.000Z', 'SD -50,000 VND');
  const h2 = computeDedupHash('com.VCB', 50_000, '2026-12-25T10:00:50.000Z', 'SD -50,000 VND');
  assert.equal(h1, h2);
});

test('classifies income correctly even with spaced dash separator or expense words in memo', () => {
  const spacedDash = parseBankNotification({
    packageName: 'com.mbmobile',
    title: 'Thông báo biến động',
    text: 'Thông báo biến động - 500,000 VND. Số dư tăng 500,000 VND. SD: 2,500,000 VND',
    receivedAt: nowIso,
  }, accounts, categories);
  assert.ok(spacedDash);
  assert.equal(spacedDash.type, 'income');
  assert.equal(spacedDash.amount, 500_000);

  const memoTrap1 = parseBankNotification({
    packageName: 'vn.com.techcombank.bb.app',
    title: 'Chuyển khoản',
    text: 'Bạn vừa nhận được 200.000đ từ TRAN VAN B. ND: thanh toán tiền cơm',
    receivedAt: nowIso,
  }, accounts, categories);
  assert.ok(memoTrap1);
  assert.equal(memoTrap1.type, 'income');
  assert.equal(memoTrap1.amount, 200_000);

  const memoTrap2 = parseBankNotification({
    packageName: 'com.vnpay.bidv',
    title: 'BIDV',
    text: 'TK 1234 được ghi có 1,200,000 VND. ND: chuyển tiền mua hàng',
    receivedAt: nowIso,
  }, accounts, categories);
  assert.ok(memoTrap2);
  assert.equal(memoTrap2.type, 'income');
  assert.equal(memoTrap2.amount, 1_200_000);

  const memoTrap3 = parseBankNotification({
    packageName: 'com.VCB',
    title: 'Vietcombank',
    text: 'Số dư tăng 80.000đ. Nội dung: trả tiền cà phê',
    receivedAt: nowIso,
  }, accounts, categories);
  assert.ok(memoTrap3);
  assert.equal(memoTrap3.type, 'income');
  assert.equal(memoTrap3.amount, 80_000);
});
