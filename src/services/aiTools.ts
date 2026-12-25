import type {
  Account,
  AiParsedCommand,
  Budget,
  Category,
  DebtOrLoan,
  InvestmentHolding,
  RecurringRule,
  SavingsGoal,
  Transaction,
} from '../types';
import { buildFinancialContextSnapshot } from './aiContext';
import { fold, localDay, mentionedAccounts, validDay } from './aiFinancial';
import { evaluateSmartBudget } from './smartBudget';
import { computeCreditCardUtilization } from './debtOptimizer';
import { summarizePortfolio } from './portfolioCalc';
import { generateCashflowForecast, UserFinancialProfile } from './forecastEngine';

export interface LiveFinanceStore {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  debts: DebtOrLoan[];
  investments?: InvestmentHolding[];
  recurringRules?: RecurringRule[];
  savingsGoals?: SavingsGoal[];
  userProfile?: UserFinancialProfile;
  redactPii?: boolean;
}

/**
 * Gemini Function Declarations for on-demand live financial data extraction
 * and safe draft transaction proposals.
 *
 * Privacy-by-default: ZERO financial data is sent on normal questions.
 * Gemini calls these tools ONLY when the user's question requires live app data.
 */
export const LTMSAV_GEMINI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'get_financial_overview',
        description:
          'Lấy bức tranh tài chính thực tế hiện tại trong app LTMsav: tổng tài sản ròng, số dư chi tiết từng ví/tài khoản, tiền tiết kiệm, tổng nợ, tổng cho vay, tổng thu chi tháng này và tháng trước. Gọi hàm này khi người dùng hỏi số dư, tổng tiền, tình hình tài chính, hoặc nhắc "số liệu trong app".',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'query_transactions',
        description:
          'Truy vấn danh sách giao dịch thu/chi/chuyển khoản thực tế trong app theo khoảng ngày, loại giao dịch, tên ví, danh mục hoặc từ khóa. Dùng khi người dùng hỏi chi tiết giao dịch, chi tiêu hôm qua/tuần trước/tháng trước, lịch sử ví cụ thể, hoặc tìm kiếm khoản chi.',
        parameters: {
          type: 'OBJECT',
          properties: {
            startDate: { type: 'STRING', description: 'Ngày bắt đầu YYYY-MM-DD (tùy chọn)' },
            endDate: { type: 'STRING', description: 'Ngày kết thúc YYYY-MM-DD (tùy chọn)' },
            type: {
              type: 'STRING',
              description: 'Loại giao dịch: expense | income | transfer | lend | debt_repay (tùy chọn)',
            },
            accountName: { type: 'STRING', description: 'Lọc theo tên ví/tài khoản (tùy chọn)' },
            categoryName: { type: 'STRING', description: 'Lọc theo tên danh mục (tùy chọn)' },
            search: { type: 'STRING', description: 'Từ khóa tìm trong mô tả hoặc ghi chú (tùy chọn)' },
            limit: { type: 'INTEGER', description: 'Số giao dịch tối đa trả về (mặc định 20, tối đa 30)' },
          },
        },
      },
      {
        name: 'get_budgets_and_alerts',
        description:
          'Lấy danh sách ngân sách tháng hiện tại, số tiền đã chi, % sử dụng, tốc độ tiêu tiền (paceRatio) và cảnh báo vượt/sắp vượt ngân sách.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'get_debts_and_cards',
        description:
          'Lấy danh sách các khoản nợ, khoản cho vay đang hoạt động (tên người/đơn vị, số tiền còn lại, ngày đáo hạn) và tình trạng sử dụng hạn mức thẻ tín dụng.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'get_investments',
        description:
          'Lấy danh mục đầu tư hiện tại (cổ phiếu, vàng, trái phiếu, crypto...), giá vốn, giá trị thị trường hiện tại và lãi/lỗ tạm tính.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'get_savings_goals',
        description:
          'Lấy danh sách các hũ tiết kiệm / mục tiêu tài chính (tên mục tiêu, đã góp, số tiền đích, % hoàn thành, hạn chót).',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'get_cashflow_forecast',
        description:
          'Chạy dự báo dòng tiền 30 ngày tới dựa trên số dư khả dụng, lịch định kỳ và kỳ trả góp/thẻ tín dụng. Trả về số dư thấp nhất và cảnh báo thiếu hụt.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
      },
      {
        name: 'propose_transaction',
        description:
          'Tạo thẻ bản nháp giao dịch (thu/chi/chuyển khoản/cho vay) để hiển thị nút "Đồng ý ghi" cho người dùng xác nhận. CHỈ gọi khi người dùng thực sự yêu cầu ghi nhận một giao dịch có số tiền cụ thể; không bao giờ tự ý ghi nếu là câu hỏi giả định.',
        parameters: {
          type: 'OBJECT',
          properties: {
            kind: {
              type: 'STRING',
              description: 'expense | income | transfer | lend | debt_repay',
            },
            amount: { type: 'NUMBER', description: 'Số tiền VND nguyên dương' },
            account: { type: 'STRING', description: 'Tên ví nguồn (hoặc ví nhận nếu là income)' },
            account_to: { type: 'STRING', description: 'Tên ví đích (chỉ dùng khi kind=transfer)' },
            category: { type: 'STRING', description: 'Tên danh mục phù hợp (tùy chọn)' },
            date: { type: 'STRING', description: 'Ngày YYYY-MM-DD (mặc định hôm nay)' },
            description: { type: 'STRING', description: 'Mô tả ngắn gọn giao dịch' },
            person: { type: 'STRING', description: 'Tên người vay/nợ nếu có' },
          },
          required: ['kind', 'amount', 'description'],
        },
      },
    ],
  },
];

export interface ToolExecutionResult {
  response: Record<string, unknown>;
  usedFinancialData: boolean;
  proposedCommand?: AiParsedCommand;
}

export function executeFinanceTool(
  name: string,
  args: Record<string, unknown> = {},
  store: LiveFinanceStore,
  now = new Date()
): ToolExecutionResult {
  const activeAccounts = store.accounts.filter(a => !a.deletedAt);
  const accNameById = new Map(
    activeAccounts.map((a, i) => [a.id, store.redactPii ? `Tài khoản #${i + 1}` : a.name])
  );
  const catNameById = new Map(store.categories.map(c => [c.id, c.name]));

  if (name === 'get_financial_overview') {
    const snapshot = buildFinancialContextSnapshot({
      accounts: store.accounts,
      categories: store.categories,
      transactions: store.transactions,
      budgets: store.budgets,
      debts: store.debts,
      investments: store.investments,
      recurringRules: store.recurringRules,
      redactPii: store.redactPii,
      refDate: now,
    });
    return { response: snapshot as unknown as Record<string, unknown>, usedFinancialData: true };
  }

  if (name === 'query_transactions') {
    const startDate = typeof args.startDate === 'string' && validDay(args.startDate) ? args.startDate : '';
    const endDate = typeof args.endDate === 'string' && validDay(args.endDate) ? args.endDate : '';
    const typeFilter = typeof args.type === 'string' ? args.type.trim().toLowerCase() : '';
    const accountFilter = typeof args.accountName === 'string' ? fold(args.accountName) : '';
    const categoryFilter = typeof args.categoryName === 'string' ? fold(args.categoryName) : '';
    const searchFilter = typeof args.search === 'string' ? fold(args.search) : '';
    const limit = Math.max(1, Math.min(30, Number(args.limit) || 20));

    const matched = store.transactions
      .filter(tx => {
        if (tx.deletedAt) return false;
        if (startDate && tx.date < startDate) return false;
        if (endDate && tx.date > endDate) return false;
        if (typeFilter && tx.type !== typeFilter) return false;
        if (accountFilter) {
          const acc = activeAccounts.find(a => a.id === tx.accountId);
          const tgt = tx.targetAccountId ? activeAccounts.find(a => a.id === tx.targetAccountId) : undefined;
          const accMatch = acc && fold(acc.name).includes(accountFilter);
          const tgtMatch = tgt && fold(tgt.name).includes(accountFilter);
          if (!accMatch && !tgtMatch) return false;
        }
        if (categoryFilter) {
          const cat = catNameById.get(tx.categoryId) || '';
          if (!fold(cat).includes(categoryFilter)) return false;
        }
        if (searchFilter) {
          const hay = fold(`${tx.description || ''} ${tx.note || ''} ${tx.person || ''}`);
          if (!hay.includes(searchFilter)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : (b.createdAt || '').localeCompare(a.createdAt || '')));

    let totalIncomeVnd = 0;
    let totalExpenseVnd = 0;
    const byCategory = new Map<string, number>();

    for (const tx of matched) {
      if (tx.type === 'income') totalIncomeVnd += tx.amount;
      else if (tx.type === 'expense') {
        totalExpenseVnd += tx.amount;
        const cName = catNameById.get(tx.categoryId) || 'Khác';
        byCategory.set(cName, (byCategory.get(cName) || 0) + tx.amount);
      }
    }

    const items = matched.slice(0, limit).map(tx => ({
      date: tx.date,
      type: tx.type,
      amountVnd: tx.amount,
      account: accNameById.get(tx.accountId) || 'Khác',
      targetAccount: tx.targetAccountId ? accNameById.get(tx.targetAccountId) : undefined,
      category: catNameById.get(tx.categoryId) || 'Khác',
      description: tx.description,
    }));

    return {
      response: {
        totalCount: matched.length,
        totalIncomeVnd: Math.round(totalIncomeVnd),
        totalExpenseVnd: Math.round(totalExpenseVnd),
        categoryBreakdown: [...byCategory.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([category, amountVnd]) => ({ category, amountVnd: Math.round(amountVnd) })),
        transactions: items,
      },
      usedFinancialData: true,
    };
  }

  if (name === 'get_budgets_and_alerts') {
    const items = store.budgets.map(b => {
      const m = evaluateSmartBudget(b, store.transactions, now);
      return {
        category: catNameById.get(b.categoryId) || 'Khác',
        limitVnd: m.effectiveLimitVnd,
        spentVnd: m.spentVnd,
        remainingVnd: Math.max(0, m.effectiveLimitVnd - m.spentVnd),
        usagePercent: m.usagePercent,
        paceRatio: m.paceRatio,
        status: m.status,
      };
    });
    return { response: { asOfDate: localDay(now), budgets: items }, usedFinancialData: true };
  }

  if (name === 'get_debts_and_cards') {
    const activeDebts = store.debts
      .filter(d => !d.deletedAt && d.status === 'active' && d.remainingAmount > 0)
      .map(d => ({
        type: d.type,
        title: store.redactPii ? (d.type === 'debt' ? 'Khoản nợ' : 'Khoản cho vay') : d.lenderName || d.person,
        remainingAmountVnd: Math.round(d.remainingAmount),
        totalAmountVnd: Math.round(d.amount),
        dueDate: d.dueDate || null,
        interestRate: d.interestRate || 0,
      }));
    const creditCards = computeCreditCardUtilization(activeAccounts, now).map((c, i) => ({
      name: store.redactPii ? `Thẻ #${i + 1}` : c.name,
      usedVnd: c.usedAmount,
      limitVnd: c.creditLimit,
      utilizationPercent: c.utilizationPercent,
      daysUntilDue: c.daysUntilDue,
    }));
    return { response: { debtsAndLoans: activeDebts, creditCards }, usedFinancialData: true };
  }

  if (name === 'get_investments') {
    const summary = summarizePortfolio(store.investments || []);
    const holdings = (store.investments || []).map(h => ({
      symbol: h.symbol,
      name: h.name,
      assetClass: h.assetClass,
      quantity: h.quantity,
      unit: h.unit,
      avgCostVnd: h.avgCostVnd,
      currentPriceVnd: h.lastMarketPriceVnd ?? h.manualPriceVnd ?? h.avgCostVnd,
    }));
    return {
      response: {
        totalMarketValueVnd: summary.totalMarketValueVnd,
        totalCostBasisVnd: summary.totalCostBasisVnd,
        totalUnrealizedPnlVnd: summary.totalUnrealizedPnlVnd,
        holdings,
      },
      usedFinancialData: true,
    };
  }

  if (name === 'get_savings_goals') {
    const goals = (store.savingsGoals || []).map(g => ({
      name: g.name,
      currentAmountVnd: g.currentAmount,
      targetAmountVnd: g.targetAmount,
      progressPercent: Math.min(100, Math.round((g.currentAmount / Math.max(1, g.targetAmount)) * 100)),
      deadline: g.deadline || null,
    }));
    return { response: { goalsCount: goals.length, goals }, usedFinancialData: true };
  }

  if (name === 'get_cashflow_forecast') {
    const liquid = activeAccounts
      .filter(a => a.type !== 'savings' && a.balance > 0)
      .reduce((s, a) => s + a.balance, 0);
    const fc = generateCashflowForecast(liquid, store.userProfile || {}, store.recurringRules || [], store.debts || [], 30);
    return {
      response: {
        startBalanceVnd: fc.startBalance,
        minBalanceVnd: fc.minBalance,
        endBalanceVnd: fc.endBalance,
        totalInflowVnd: fc.totalInflow,
        totalOutflowVnd: fc.totalOutflow,
        alertsCount: fc.alerts.length,
        alerts: fc.alerts.slice(0, 5),
      },
      usedFinancialData: true,
    };
  }

  if (name === 'propose_transaction') {
    const validKinds = ['expense', 'income', 'transfer', 'lend', 'debt_repay'] as const;
    const rawKind = typeof args.kind === 'string' ? args.kind.trim().toLowerCase() : 'expense';
    const kind = (validKinds.includes(rawKind as any) ? rawKind : 'expense') as AiParsedCommand['kind'];
    const amount = Number.isFinite(Number(args.amount)) ? Math.round(Number(args.amount)) : 0;
    const accountInput = typeof args.account === 'string' ? args.account.trim() : '';
    const targetInput = typeof args.account_to === 'string' ? args.account_to.trim() : '';
    const catInput = typeof args.category === 'string' ? args.category.trim() : '';
    const dateInput = typeof args.date === 'string' && validDay(args.date) ? args.date : localDay(now);
    const description = typeof args.description === 'string' && args.description.trim()
      ? args.description.trim().slice(0, 200)
      : kind === 'income' ? 'Khoản thu' : kind === 'transfer' ? 'Chuyển khoản' : 'Khoản chi';

    const aliasHit = accountInput ? mentionedAccounts(accountInput, activeAccounts.map(a => a.name))[0] : undefined;
    const matchedAcc =
      activeAccounts.find(a => fold(a.name) === fold(accountInput)) ||
      (aliasHit ? activeAccounts.find(a => a.name === aliasHit.name) : undefined) ||
      activeAccounts.find(a => accountInput && fold(a.name).includes(fold(accountInput)));
    const targetAliasHit = kind === 'transfer' && targetInput ? mentionedAccounts(targetInput, activeAccounts.map(a => a.name))[0] : undefined;
    const matchedTarget =
      kind === 'transfer' && targetInput
        ? activeAccounts.find(a => fold(a.name) === fold(targetInput)) ||
          (targetAliasHit ? activeAccounts.find(a => a.name === targetAliasHit.name) : undefined) ||
          activeAccounts.find(a => fold(a.name).includes(fold(targetInput)))
        : undefined;
    const matchedCat =
      store.categories.find(c => fold(c.name) === fold(catInput)) ||
      store.categories.find(c => c.type === (kind === 'income' ? 'income' : 'expense'));

    const proposedCommand: AiParsedCommand = {
      kind,
      amount: amount > 0 ? amount : 0,
      currency: 'VND',
      account: matchedAcc?.name || accountInput,
      account_id: matchedAcc?.id,
      account_to: kind === 'transfer' ? matchedTarget?.name || targetInput || null : null,
      account_to_id: matchedTarget?.id,
      category: kind === 'transfer' ? '' : matchedCat?.name || '',
      category_id: kind === 'transfer' ? undefined : matchedCat?.id,
      date: dateInput,
      description,
      person: typeof args.person === 'string' ? args.person.slice(0, 100) : null,
      note: 'Tạo bằng AI',
    };

    return {
      response: {
        draftCreated: true,
        requiresUserConfirmation: true,
        accountFound: Boolean(matchedAcc),
        accountName: matchedAcc?.name || null,
        accountBalanceVnd: matchedAcc?.balance ?? null,
        amountVnd: proposedCommand.amount,
      },
      usedFinancialData: true,
      proposedCommand,
    };
  }

  return { response: { error: `Unknown tool: ${name}` }, usedFinancialData: false };
}
