import { Account, DebtOrLoan } from '../types';

export interface CreditUtilization {
  accountId: string;
  name: string;
  creditLimit: number;
  usedAmount: number;
  availableLimit: number;
  utilizationPercent: number;
  status: 'healthy' | 'caution' | 'high';
  daysUntilDue?: number;
}

export interface DebtStrategyResult {
  strategy: 'snowball' | 'avalanche';
  monthsToDebtFree: number;
  totalInterestPaidVnd: number;
  payoffOrder: { id: string; label: string; monthPaidOff: number }[];
}

export interface DebtOptimizationComparison {
  snowball: DebtStrategyResult;
  avalanche: DebtStrategyResult;
  recommended: 'snowball' | 'avalanche';
  interestSavedByAvalancheVnd: number;
}

function daysUntilDayOfMonth(targetDay: number, refDate: Date): number {
  const day = Math.min(31, Math.max(1, Math.round(targetDay)));
  const y = refDate.getFullYear();
  const m = refDate.getMonth();
  const curDay = refDate.getDate();
  const daysInThisMonth = new Date(y, m + 1, 0).getDate();
  const clampedThis = Math.min(day, daysInThisMonth);
  if (clampedThis >= curDay) return clampedThis - curDay;
  const daysInNextMonth = new Date(y, m + 2, 0).getDate();
  const clampedNext = Math.min(day, daysInNextMonth);
  return (daysInThisMonth - curDay) + clampedNext;
}

/**
 * Single source of truth for credit cards stored as Account(type: 'credit').
 * Negative balance on a credit account represents debt owed.
 */
export function computeCreditCardUtilization(accounts: Account[], refDate: Date = new Date()): CreditUtilization[] {
  return accounts
    .filter(a => !a.deletedAt && a.type === 'credit' && (a.creditLimit || 0) > 0)
    .map(a => {
      const creditLimit = a.creditLimit || 0;
      const usedAmount = a.balance < 0 ? Math.abs(a.balance) : 0;
      const availableLimit = Math.max(0, creditLimit - usedAmount);
      const utilizationPercent = Math.round((usedAmount / creditLimit) * 1000) / 10;
      const status: CreditUtilization['status'] =
        utilizationPercent >= 70 ? 'high' : utilizationPercent >= 30 ? 'caution' : 'healthy';
      return {
        accountId: a.id,
        name: a.name,
        creditLimit,
        usedAmount,
        availableLimit,
        utilizationPercent,
        status,
        daysUntilDue: a.paymentDueDay ? daysUntilDayOfMonth(a.paymentDueDay, refDate) : undefined,
      };
    });
}

function simulateStrategy(
  debts: DebtOrLoan[],
  monthlyBudgetVnd: number,
  strategy: 'snowball' | 'avalanche',
  maxMonths = 240
): DebtStrategyResult {
  const active = debts
    .filter(d => !d.deletedAt && d.type === 'debt' && d.status === 'active' && d.remainingAmount > 0)
    .map(d => ({
      id: d.id,
      label: d.itemName || d.lenderName || d.person,
      balance: d.remainingAmount,
      monthlyRate: Math.max(0, (d.interestRate || 0) / 100 / 12),
      minPayment: Math.max(
        1,
        Math.round(d.monthlyInstallmentAmount || d.remainingAmount / Math.max(1, d.termMonths || 12))
      ),
      paidOffMonth: 0,
    }));

  if (active.length === 0) {
    return { strategy, monthsToDebtFree: 0, totalInterestPaidVnd: 0, payoffOrder: [] };
  }

  let totalInterest = 0;
  let month = 0;
  const minBudget = Math.max(monthlyBudgetVnd, active.reduce((s, d) => s + d.minPayment, 0));

  while (month < maxMonths && active.some(d => d.balance > 0.5)) {
    month += 1;
    let remainingPool = minBudget;

    // 1. Accrue monthly interest
    for (const d of active) {
      if (d.balance <= 0.5) continue;
      const interest = d.balance * d.monthlyRate;
      d.balance += interest;
      totalInterest += interest;
    }

    // 2. Pay minimum on every active debt
    for (const d of active) {
      if (d.balance <= 0.5) continue;
      const pay = Math.min(d.balance, d.minPayment, remainingPool);
      d.balance -= pay;
      remainingPool -= pay;
      if (d.balance <= 0.5 && d.paidOffMonth === 0) {
        d.balance = 0;
        d.paidOffMonth = month;
      }
    }

    // 3. Allocate extra cash according to chosen strategy
    const targets = active
      .filter(d => d.balance > 0.5)
      .sort((a, b) =>
        strategy === 'snowball'
          ? a.balance - b.balance
          : b.monthlyRate - a.monthlyRate || a.balance - b.balance
      );

    for (const d of targets) {
      if (remainingPool <= 0.5) break;
      const extra = Math.min(d.balance, remainingPool);
      d.balance -= extra;
      remainingPool -= extra;
      if (d.balance <= 0.5 && d.paidOffMonth === 0) {
        d.balance = 0;
        d.paidOffMonth = month;
      }
    }
  }

  const payoffOrder = active
    .filter(d => d.paidOffMonth > 0)
    .sort((a, b) => a.paidOffMonth - b.paidOffMonth)
    .map(d => ({ id: d.id, label: d.label, monthPaidOff: d.paidOffMonth }));

  return {
    strategy,
    monthsToDebtFree: month,
    totalInterestPaidVnd: Math.round(totalInterest),
    payoffOrder,
  };
}

export function compareDebtStrategies(debts: DebtOrLoan[], monthlyBudgetVnd: number): DebtOptimizationComparison {
  const snowball = simulateStrategy(debts, monthlyBudgetVnd, 'snowball');
  const avalanche = simulateStrategy(debts, monthlyBudgetVnd, 'avalanche');
  const interestSavedByAvalancheVnd = Math.max(0, snowball.totalInterestPaidVnd - avalanche.totalInterestPaidVnd);

  return {
    snowball,
    avalanche,
    recommended: interestSavedByAvalancheVnd > 0 ? 'avalanche' : 'snowball',
    interestSavedByAvalancheVnd,
  };
}
