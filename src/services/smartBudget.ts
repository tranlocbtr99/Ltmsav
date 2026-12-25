import { Budget, Transaction } from '../types';

export interface SmartBudgetMetric {
  budgetId: string;
  categoryId: string;
  baseLimitVnd: number;
  rolloverCarryVnd: number;
  effectiveLimitVnd: number;
  spentVnd: number;
  remainingVnd: number;
  usagePercent: number;
  paceRatio: number;
  status: 'safe' | 'on_track' | 'fast' | 'exceeded';
  projectedMonthEndSpentVnd: number;
  projectedExhaustionDay: number | null;
}

export interface BudgetSuggestion {
  categoryId: string;
  suggestedLimitVnd: number;
  basisMonths: number;
  medianSpentVnd: number;
}

export interface Allocation503020 {
  monthlyIncomeVnd: number;
  needsVnd: number;   // 50%
  wantsVnd: number;   // 30%
  savingsVnd: number; // 20%
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function evaluateSmartBudget(
  budget: Budget,
  transactions: Transaction[],
  refDate: Date = new Date()
): SmartBudgetMetric {
  const ym = monthKey(refDate);
  const totalDays = daysInMonth(refDate.getFullYear(), refDate.getMonth());
  const curDay = Math.max(1, refDate.getDate());

  const spentVnd = transactions
    .filter(tx => !tx.deletedAt && tx.type === 'expense' && tx.categoryId === budget.categoryId && tx.date.startsWith(ym))
    .reduce((sum, tx) => sum + tx.amount, 0);

  const rolloverCarryVnd = budget.rolloverEnabled ? (budget.rolloverCarryVnd || 0) : 0;
  const effectiveLimitVnd = Math.max(0, budget.monthlyLimit + rolloverCarryVnd);
  const remainingVnd = effectiveLimitVnd - spentVnd;
  const usagePercent = effectiveLimitVnd > 0 ? Math.round((spentVnd / effectiveLimitVnd) * 100) : 0;

  const expectedRatio = curDay / totalDays;
  const actualRatio = effectiveLimitVnd > 0 ? spentVnd / effectiveLimitVnd : 0;
  const paceRatio = expectedRatio > 0 ? Math.round((actualRatio / expectedRatio) * 100) / 100 : 0;

  const dailyBurn = spentVnd / curDay;
  const projectedMonthEndSpentVnd = Math.round(dailyBurn * totalDays);
  let projectedExhaustionDay: number | null = null;
  if (dailyBurn > 0 && remainingVnd > 0 && projectedMonthEndSpentVnd > effectiveLimitVnd) {
    projectedExhaustionDay = Math.min(totalDays, Math.ceil(effectiveLimitVnd / dailyBurn));
  } else if (remainingVnd <= 0) {
    projectedExhaustionDay = curDay;
  }

  let status: SmartBudgetMetric['status'] = 'safe';
  if (effectiveLimitVnd > 0 && spentVnd >= effectiveLimitVnd) status = 'exceeded';
  else if (paceRatio > 1.15 || usagePercent >= 80) status = 'fast';
  else if (paceRatio >= 0.85) status = 'on_track';

  return {
    budgetId: budget.id,
    categoryId: budget.categoryId,
    baseLimitVnd: budget.monthlyLimit,
    rolloverCarryVnd,
    effectiveLimitVnd,
    spentVnd,
    remainingVnd,
    usagePercent,
    paceRatio,
    status,
    projectedMonthEndSpentVnd,
    projectedExhaustionDay,
  };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Suggests resilient monthly budgets using median spending over the previous 3 full months
 * (rounded up to the nearest 50,000 VND so suggestions are clean and outlier-resistant).
 */
export function suggestBudgetsFromHistory(
  transactions: Transaction[],
  refDate: Date = new Date()
): BudgetSuggestion[] {
  const prevMonths: string[] = [];
  for (let i = 1; i <= 3; i++) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1);
    prevMonths.push(monthKey(d));
  }

  const byCat = new Map<string, Map<string, number>>();
  for (const tx of transactions) {
    if (tx.deletedAt || tx.type !== 'expense') continue;
    const ym = tx.date.slice(0, 7);
    if (!prevMonths.includes(ym)) continue;
    if (!byCat.has(tx.categoryId)) byCat.set(tx.categoryId, new Map());
    const m = byCat.get(tx.categoryId)!;
    m.set(ym, (m.get(ym) || 0) + tx.amount);
  }

  const suggestions: BudgetSuggestion[] = [];
  for (const [categoryId, monthTotals] of byCat.entries()) {
    const vals = [...monthTotals.values()].filter(v => v > 0);
    if (vals.length === 0) continue;
    const med = median(vals);
    const rounded = Math.max(50_000, Math.ceil((med * 1.05) / 50_000) * 50_000);
    suggestions.push({
      categoryId,
      suggestedLimitVnd: rounded,
      basisMonths: vals.length,
      medianSpentVnd: Math.round(med),
    });
  }

  return suggestions.sort((a, b) => b.suggestedLimitVnd - a.suggestedLimitVnd);
}

export function calculate503020(monthlyIncomeVnd: number): Allocation503020 {
  const income = Math.max(0, Math.round(monthlyIncomeVnd));
  const needsVnd = Math.round(income * 0.5);
  const wantsVnd = Math.round(income * 0.3);
  const savingsVnd = Math.max(0, income - needsVnd - wantsVnd);
  return { monthlyIncomeVnd: income, needsVnd, wantsVnd, savingsVnd };
}
