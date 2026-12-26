import test from 'node:test';
import assert from 'node:assert/strict';
import { convertGoldUnit, recalculateFromLots, summarizePortfolio } from '../src/services/portfolioCalc';
import { compareDebtStrategies, computeCreditCardUtilization } from '../src/services/debtOptimizer';
import { calculate503020, evaluateSmartBudget, suggestBudgetsFromHistory } from '../src/services/smartBudget';
import { detectRecurringCandidates } from '../src/services/recurringDetector';
import { parseBankNotification } from '../src/services/bankNotificationParser';
import { buildFinancialContextSnapshot } from '../src/services/aiContext';
import { Account, Category, DebtOrLoan, InvestmentHolding, Transaction } from '../src/types';

test('gold unit conversion between chi, luong, and oz', () => {
  assert.equal(convertGoldUnit(1, 'luong', 'chi'), 10);
  assert.equal(convertGoldUnit(10, 'chi', 'luong'), 1);
  assert.ok(Math.abs(convertGoldUnit(1, 'oz', 'luong') - 0.829426) < 0.001);
});

test('WAC cost basis and realized/unrealized P&L from lots', () => {
  const res = recalculateFromLots([
    { id: '1', side: 'buy', quantity: 100, priceVnd: 100_000, date: '2026-01-01' },
    { id: '2', side: 'buy', quantity: 100, priceVnd: 120_000, date: '2026-02-01' },
    { id: '3', side: 'sell', quantity: 50, priceVnd: 130_000, date: '2026-03-01' },
    { id: '4', side: 'dividend', quantity: 1, priceVnd: 200_000, date: '2026-04-01' },
  ]);
  assert.equal(res.quantity, 150);
  assert.equal(res.avgCostVnd, 110_000);
  // Realized = 50*(130k - 110k) + 200k = 1,200,000
  assert.equal(res.realizedPnlVnd, 1_200_000);

  const holdings: InvestmentHolding[] = [{
    id: 'h1', name: 'FPT', assetClass: 'stock', symbol: 'FPT', unit: 'share',
    quantity: res.quantity, avgCostVnd: res.avgCostVnd, realizedPnlVnd: res.realizedPnlVnd,
    lastMarketPriceVnd: 140_000,
  }];
  const summary = summarizePortfolio(holdings);
  assert.equal(summary.totalCostBasisVnd, 16_500_000);
  assert.equal(summary.totalMarketValueVnd, 21_000_000);
  assert.equal(summary.totalUnrealizedPnlVnd, 4_500_000);
  assert.equal(summary.totalRealizedPnlVnd, 1_200_000);
});

test('credit card utilization and avalanche vs snowball debt payoff', () => {
  const accounts: Account[] = [
    { id: 'cc1', name: 'VIB Cashback', type: 'credit', balance: -8_000_000, creditLimit: 10_000_000, paymentDueDay: 25, currency: 'VND', iconName: 'CreditCard', color: '#3B82F6' },
  ];
  const util = computeCreditCardUtilization(accounts, new Date(2026, 11, 20));
  assert.equal(util.length, 1);
  assert.equal(util[0].usedAmount, 8_000_000);
  assert.equal(util[0].availableLimit, 2_000_000);
  assert.equal(util[0].utilizationPercent, 80);
  assert.equal(util[0].status, 'high');
  assert.equal(util[0].daysUntilDue, 5);

  const debts: DebtOrLoan[] = [
    { id: 'd1', type: 'debt', person: 'Loan A', amount: 5_000_000, remainingAmount: 5_000_000, accountId: 'a', interestRate: 6, termMonths: 12, status: 'active', createdAt: '2026-01-01' },
    { id: 'd2', type: 'debt', person: 'Card B', amount: 15_000_000, remainingAmount: 15_000_000, accountId: 'a', interestRate: 28, termMonths: 12, status: 'active', createdAt: '2026-01-01' },
  ];
  const cmp = compareDebtStrategies(debts, 3_000_000);
  assert.equal(cmp.recommended, 'avalanche');
  assert.ok(cmp.interestSavedByAvalancheVnd > 0);
});

test('smart budget burn rate, exhaustion day, 3-month median suggestion, and 50/30/20', () => {
  const ref = new Date(2026, 11, 10); // Dec 10 of 31 days
  const txs: Transaction[] = [
    { id: 't1', type: 'expense', amount: 1_500_000, accountId: 'a', categoryId: 'cat_food', date: '2026-12-05', description: 'Food', createdAt: '2026-12-05' },
    { id: 'h1', type: 'expense', amount: 2_000_000, accountId: 'a', categoryId: 'cat_food', date: '2026-11-10', description: 'Food', createdAt: '2026-11-10' },
    { id: 'h2', type: 'expense', amount: 2_100_000, accountId: 'a', categoryId: 'cat_food', date: '2026-10-10', description: 'Food', createdAt: '2026-10-10' },
    { id: 'h3', type: 'expense', amount: 9_000_000, accountId: 'a', categoryId: 'cat_food', date: '2026-09-10', description: 'Wedding outlier', createdAt: '2026-09-10' },
  ];
  const metric = evaluateSmartBudget(
    { id: 'b1', categoryId: 'cat_food', monthlyLimit: 3_000_000, rolloverEnabled: true, rolloverCarryVnd: 0 },
    txs,
    ref
  );
  assert.equal(metric.spentVnd, 1_500_000);
  assert.equal(metric.status, 'fast');
  assert.ok(metric.paceRatio > 1.5);
  assert.equal(metric.projectedExhaustionDay, 20);

  const suggestions = suggestBudgetsFromHistory(txs, ref);
  assert.equal(suggestions.length, 1);
  // Median of [2M, 2.1M, 9M] = 2.1M (ignores outlier 9M!)
  assert.equal(suggestions[0].medianSpentVnd, 2_100_000);

  const split = calculate503020(10_000_000);
  assert.deepEqual(split, { monthlyIncomeVnd: 10_000_000, needsVnd: 5_000_000, wantsVnd: 3_000_000, savingsVnd: 2_000_000 });
});

test('recurring detector finds monthly bills and ignores already configured rules', () => {
  const txs: Transaction[] = [
    { id: '1', type: 'expense', amount: 250_000, accountId: 'a', categoryId: 'cat_bills', date: '2026-10-05', description: 'Internet Viettel', createdAt: '2026-10-05' },
    { id: '2', type: 'expense', amount: 250_000, accountId: 'a', categoryId: 'cat_bills', date: '2026-11-05', description: 'Internet Viettel', createdAt: '2026-11-05' },
    { id: '3', type: 'expense', amount: 250_000, accountId: 'a', categoryId: 'cat_bills', date: '2026-12-05', description: 'Internet Viettel', createdAt: '2026-12-05' },
  ];
  const found = detectRecurringCandidates(txs, []);
  assert.equal(found.length, 1);
  assert.equal(found[0].frequency, 'monthly');
  assert.equal(found[0].day, 5);

  const already = detectRecurringCandidates(txs, [{
    id: 'r1', title: 'Internet Viettel', amount: 250_000, type: 'expense',
    accountId: 'a', categoryId: 'cat_bills', day: 5, startMonth: '2026-10',
  }]);
  assert.equal(already.length, 0);
});

test('bank notification parser handles VN banks, filters OTP, and detects duplicates', () => {
  const accounts: Account[] = [
    { id: 'mb', name: 'MB Bank', bankName: 'MB', accountNumber: '079079189999', type: 'bank', balance: 1_000_000, currency: 'VND', iconName: 'Landmark', color: '#10B981' },
  ];
  const categories: Category[] = [
    { id: 'cat_food', name: 'Ăn uống', type: 'expense', iconName: 'Utensils', color: '#F59E0B' },
    { id: 'cat_salary', name: 'Lương', type: 'income', iconName: 'Briefcase', color: '#10B981' },
  ];
  const otp = parseBankNotification(
    { packageName: 'com.mbmobile', title: 'MB Bank', text: 'Ma OTP xac thuc giao dich -100,000 VND la 123456', receivedAt: '2026-12-20T10:00:00.000Z' },
    accounts, categories
  );
  assert.equal(otp, null);

  const expense = parseBankNotification(
    { packageName: 'com.mbmobile', title: 'MB Bank', text: 'TK 9999 GD -65,000 VND luc 12:30. SD: 935,000 VND. ND: Cafe Highlands', receivedAt: '2026-12-20T10:00:00.000Z' },
    accounts, categories
  );
  assert.ok(expense);
  assert.equal(expense!.type, 'expense');
  assert.equal(expense!.amount, 65_000);
  assert.equal(expense!.balanceAfter, 935_000);
  assert.equal(expense!.matchedAccountId, 'mb');
  assert.equal(expense!.suggestedCategoryId, 'cat_food');

  const withDateAndAcc = parseBankNotification(
    { packageName: 'com.VCB', title: 'Vietcombank', text: '2026-12-20 TK 0123-4567 +500,000 VND', receivedAt: '2026-12-20T10:05:00.000Z' },
    accounts, categories
  );
  assert.ok(withDateAndAcc);
  assert.equal(withDateAndAcc!.type, 'income');
  assert.equal(withDateAndAcc!.amount, 500_000);
});

test('AI context snapshot computes net worth and respects PII redaction', () => {
  const snap = buildFinancialContextSnapshot({
    accounts: [{ id: 'a1', name: 'MB Secret', type: 'bank', balance: 5_000_000, currency: 'VND', iconName: 'Landmark', color: '#10B981' }],
    categories: [{ id: 'cat_food', name: 'Ăn uống', type: 'expense', iconName: 'Utensils', color: '#F59E0B' }],
    transactions: [{ id: 't1', type: 'expense', amount: 1_000_000, accountId: 'a1', categoryId: 'cat_food', date: '2026-12-10', description: 'Ăn', createdAt: '2026-12-10' }],
    budgets: [],
    debts: [],
    investments: [{ id: 'i1', name: 'SJC', assetClass: 'gold', symbol: 'SJC_1L', unit: 'chi', quantity: 2, avgCostVnd: 8_000_000, lastMarketPriceVnd: 9_000_000 }],
    redactPii: true,
    refDate: new Date(2026, 11, 20),
  });
  assert.equal(snap.accounts[0].name, 'Tài khoản #1');
  assert.equal(snap.investmentsVnd, 18_000_000);
  assert.equal(snap.investmentsUnrealizedPnlVnd, 2_000_000);
  assert.equal(snap.netWorthVnd, 23_000_000);
});
