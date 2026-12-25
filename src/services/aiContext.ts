import { Account, Budget, Category, DebtOrLoan, InvestmentHolding, RecurringRule, Transaction } from '../types';
import { summarizePortfolio } from './portfolioCalc';
import { computeCreditCardUtilization } from './debtOptimizer';
import { evaluateSmartBudget } from './smartBudget';

export interface FinancialContextSnapshot {
  asOfDate: string;
  netWorthVnd: number;
  liquidCashVnd: number;
  savingsVnd: number;
  investmentsVnd: number;
  investmentsUnrealizedPnlVnd: number;
  totalDebtVnd: number;
  totalLoansReceivableVnd: number;
  thisMonthIncomeVnd: number;
  thisMonthExpenseVnd: number;
  lastMonthExpenseVnd: number;
  topExpenseCategories: { name: string; spentVnd: number }[];
  accounts: { name: string; type: string; balanceVnd: number }[];
  budgets: { category: string; limitVnd: number; spentVnd: number; usagePercent: number; paceRatio: number; status: string }[];
  creditCards: { name: string; usedVnd: number; limitVnd: number; utilizationPercent: number; daysUntilDue?: number }[];
  activeDebtsCount: number;
  activeRecurringCount: number;
}

export function buildFinancialContextSnapshot(input: {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  debts: DebtOrLoan[];
  investments?: InvestmentHolding[];
  recurringRules?: RecurringRule[];
  redactPii?: boolean;
  refDate?: Date;
}): FinancialContextSnapshot {
  const ref = input.refDate || new Date();
  const ym = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}`;
  const prev = new Date(ref.getFullYear(), ref.getMonth() - 1, 1);
  const prevYm = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;

  const activeAccounts = input.accounts.filter(a => !a.deletedAt);
  let liquidCashVnd = 0;
  let savingsVnd = 0;
  let creditDebtVnd = 0;

  for (const a of activeAccounts) {
    if (a.type === 'savings') savingsVnd += a.balance;
    else if (a.type === 'credit') {
      if (a.balance < 0) creditDebtVnd += Math.abs(a.balance);
      else liquidCashVnd += a.balance;
    } else liquidCashVnd += a.balance;
  }

  const portfolio = summarizePortfolio(input.investments || []);
  const activeDebts = input.debts.filter(d => !d.deletedAt && d.status === 'active' && d.remainingAmount > 0);
  const debtOnly = activeDebts.filter(d => d.type === 'debt' && !d.linkedAccountId);
  const loanOnly = activeDebts.filter(d => d.type === 'loan');
  const totalDebtVnd = creditDebtVnd + debtOnly.reduce((s, d) => s + d.remainingAmount, 0);
  const totalLoansReceivableVnd = loanOnly.reduce((s, d) => s + d.remainingAmount, 0);

  const netWorthVnd = liquidCashVnd + savingsVnd + portfolio.totalMarketValueVnd + totalLoansReceivableVnd - totalDebtVnd;

  let thisMonthIncomeVnd = 0;
  let thisMonthExpenseVnd = 0;
  let lastMonthExpenseVnd = 0;
  const catSpend = new Map<string, number>();

  for (const tx of input.transactions) {
    if (tx.deletedAt) continue;
    if (tx.date.startsWith(ym)) {
      if (tx.type === 'income') thisMonthIncomeVnd += tx.amount;
      else if (tx.type === 'expense') {
        thisMonthExpenseVnd += tx.amount;
        catSpend.set(tx.categoryId, (catSpend.get(tx.categoryId) || 0) + tx.amount);
      }
    } else if (tx.date.startsWith(prevYm) && tx.type === 'expense') {
      lastMonthExpenseVnd += tx.amount;
    }
  }

  const catName = (id: string) => input.categories.find(c => c.id === id)?.name || 'Khác';
  const topExpenseCategories = [...catSpend.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, spentVnd]) => ({ name: catName(id), spentVnd }));

  const budgets = input.budgets.map(b => {
    const m = evaluateSmartBudget(b, input.transactions, ref);
    return {
      category: catName(b.categoryId),
      limitVnd: m.effectiveLimitVnd,
      spentVnd: m.spentVnd,
      usagePercent: m.usagePercent,
      paceRatio: m.paceRatio,
      status: m.status,
    };
  });

  const creditCards = computeCreditCardUtilization(activeAccounts, ref).map((c, i) => ({
    name: input.redactPii ? `Thẻ #${i + 1}` : c.name,
    usedVnd: c.usedAmount,
    limitVnd: c.creditLimit,
    utilizationPercent: c.utilizationPercent,
    daysUntilDue: c.daysUntilDue,
  }));

  const accounts = activeAccounts.map((a, i) => ({
    name: input.redactPii ? `Tài khoản #${i + 1}` : a.name,
    type: a.type,
    balanceVnd: a.balance,
  }));

  return {
    asOfDate: `${ym}-${String(ref.getDate()).padStart(2, '0')}`,
    netWorthVnd: Math.round(netWorthVnd),
    liquidCashVnd: Math.round(liquidCashVnd),
    savingsVnd: Math.round(savingsVnd),
    investmentsVnd: portfolio.totalMarketValueVnd,
    investmentsUnrealizedPnlVnd: portfolio.totalUnrealizedPnlVnd,
    totalDebtVnd: Math.round(totalDebtVnd),
    totalLoansReceivableVnd: Math.round(totalLoansReceivableVnd),
    thisMonthIncomeVnd: Math.round(thisMonthIncomeVnd),
    thisMonthExpenseVnd: Math.round(thisMonthExpenseVnd),
    lastMonthExpenseVnd: Math.round(lastMonthExpenseVnd),
    topExpenseCategories,
    accounts,
    budgets,
    creditCards,
    activeDebtsCount: debtOnly.length + creditCards.length,
    activeRecurringCount: (input.recurringRules || []).length,
  };
}
