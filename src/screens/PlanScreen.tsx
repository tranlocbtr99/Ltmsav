import React, { useMemo, useState } from 'react';
import { Plus, Trash2, CalendarClock, Sparkles, AlertTriangle, Wallet, CheckCircle2, PiggyBank, BellRing } from 'lucide-react';
import { Account, AppSettings, Budget, Category, DebtOrLoan, LocalReminderConfig, RecurringRule, SavingsGoal, Transaction } from '../types';
import { DEFAULT_REMINDER_CONFIG } from '../services/reminderManager';
import { evaluateSmartBudget } from '../services/smartBudget';
import { detectRecurringCandidates } from '../services/recurringDetector';
import { generateCashflowForecast } from '../services/forecastEngine';
import { dueDates, occurrenceNote } from '../services/recurrence';
import { SmartBudgetPanel } from '../components/SmartBudgetPanel';
import { EmptyState, GlassButton, GlassPanel, GlassTabs, Row, Sheet, formatCompact, formatVnd } from '../ui/glass';

const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function formatRecurringSchedule(r: RecurringRule): string {
  if (r.frequency === 'weekly') {
    const days = (r.daysOfWeek && r.daysOfWeek.length > 0 ? r.daysOfWeek : [r.day % 7])
      .map(d => WEEKDAY_LABELS[d] ?? `T${d + 1}`)
      .join(', ');
    return `Hàng tuần (${days}) · ${r.type === 'income' ? 'Thu' : 'Chi'}`;
  }
  return `Ngày ${r.day} hàng tháng · ${r.type === 'income' ? 'Thu' : 'Chi'}`;
}

interface PlanScreenProps {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  debts: DebtOrLoan[];
  recurringRules: RecurringRule[];
  savingsGoals: SavingsGoal[];
  settings: AppSettings;
  onSetBudget: (categoryId: string, limit: number) => void;
  onDeleteBudget: (id: string) => void;
  onSaveRecurring: (rules: RecurringRule[]) => void;
  onUpsertGoal: (goal: Omit<SavingsGoal, 'id' | 'createdAt'> & { id?: string }) => void;
  onDepositGoal: (goalId: string, amount: number) => void;
  onDeleteGoal: (id: string) => void;
  onSaveReminders: (config: LocalReminderConfig) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  onToast: (msg: string) => void;
}

export const PlanScreen: React.FC<PlanScreenProps> = ({
  accounts,
  categories,
  transactions,
  budgets,
  debts,
  recurringRules,
  savingsGoals,
  settings,
  onSetBudget,
  onDeleteBudget,
  onSaveRecurring,
  onUpsertGoal,
  onDepositGoal,
  onDeleteGoal,
  onSaveReminders,
  onAddTransaction,
  onToast,
}) => {
  const [sub, setSub] = useState<'budgets' | 'goals' | 'recurring' | 'forecast'>('budgets');
  const [addBudgetOpen, setAddBudgetOpen] = useState(false);
  const [budgetCatId, setBudgetCatId] = useState(() => categories.find(c => c.type === 'expense')?.id || '');
  const [budgetAmt, setBudgetAmt] = useState('');

  const [addGoalOpen, setAddGoalOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');
  const [goalDeadline, setGoalDeadline] = useState('');
  const [depositGoal, setDepositGoal] = useState<SavingsGoal | null>(null);
  const [depositAmt, setDepositAmt] = useState('');

  const reminders: LocalReminderConfig = { ...DEFAULT_REMINDER_CONFIG, ...(settings.reminders || {}) };

  const [addRuleOpen, setAddRuleOpen] = useState(false);
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleAmt, setRuleAmt] = useState('');
  const [ruleDay, setRuleDay] = useState('5');
  const [ruleType, setRuleType] = useState<'expense' | 'income'>('expense');

  const activeAccounts = useMemo(() => accounts.filter(a => !a.deletedAt), [accounts]);
  const expenseCategories = useMemo(() => categories.filter(c => c.type === 'expense'), [categories]);
  const catMap = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);

  const dueOccurrences = useMemo(() => {
    const now = new Date();
    const list: { rule: RecurringRule; date: string }[] = [];
    for (const rule of recurringRules) {
      for (const date of dueDates(rule, now, transactions)) {
        list.push({ rule, date });
      }
    }
    return list;
  }, [recurringRules, transactions]);

  const handlePostDueOccurrences = () => {
    let posted = 0;
    let failed = 0;
    for (const { rule, date } of dueOccurrences) {
      try {
        onAddTransaction({
          type: rule.type,
          amount: rule.amount,
          accountId: rule.accountId,
          categoryId: rule.categoryId,
          date,
          description: rule.title,
          note: occurrenceNote(rule, date),
          recurringOccurrenceId: `${rule.id}/${date}`,
        });
        posted += 1;
      } catch {
        failed += 1;
      }
    }
    if (posted > 0 && failed === 0) {
      onToast(`Đã ghi nhận ${posted} giao dịch định kỳ đến hạn.`);
    } else if (posted > 0 && failed > 0) {
      onToast(`Đã ghi ${posted} khoản, ${failed} khoản không thể ghi (kiểm tra số dư/ví).`);
    } else if (failed > 0) {
      onToast('Không thể ghi nhận khoản đến hạn (kiểm tra số dư hoặc ví).');
    }
  };

  const budgetMetrics = useMemo(
    () => budgets.map(b => ({ budget: b, metric: evaluateSmartBudget(b, transactions) })),
    [budgets, transactions]
  );

  const detectedRecurring = useMemo(
    () => detectRecurringCandidates(transactions, recurringRules).slice(0, 3),
    [transactions, recurringRules]
  );

  const forecast = useMemo(() => {
    const liquid = accounts
      .filter(a => !a.deletedAt && a.type !== 'savings' && a.balance > 0)
      .reduce((s, a) => s + a.balance, 0);
    return generateCashflowForecast(liquid, settings.userProfile || {}, recurringRules, debts, 30);
  }, [accounts, settings.userProfile, recurringRules, debts]);

  const submitBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Number(budgetAmt.replace(/[^\d]/g, '')) || 0;
    const cid = budgetCatId || expenseCategories[0]?.id;
    if (!cid || limit <= 0) { onToast('Chọn danh mục và hạn mức hợp lệ.'); return; }
    onSetBudget(cid, limit);
    setBudgetAmt('');
    setAddBudgetOpen(false);
  };

  const submitRule = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(ruleAmt.replace(/[^\d]/g, '')) || 0;
    const day = Math.min(31, Math.max(1, Number(ruleDay) || 1));
    const defaultAccountId = activeAccounts[0]?.id;
    const defaultCategoryId = categories.find(c => c.type === ruleType)?.id || categories[0]?.id;
    if (!defaultAccountId || !defaultCategoryId) {
      onToast('Hãy tạo ít nhất 1 ví trước khi thêm lịch định kỳ.');
      return;
    }
    if (!ruleTitle.trim() || amount <= 0) { onToast('Nhập tên và số tiền hợp lệ.'); return; }
    const next: RecurringRule = {
      id: `rec_${Date.now()}`,
      title: ruleTitle.trim(),
      amount,
      type: ruleType,
      accountId: defaultAccountId,
      categoryId: defaultCategoryId,
      day,
      startMonth: new Date().toISOString().slice(0, 7),
      frequency: 'monthly',
    };
    try {
      onSaveRecurring([next, ...recurringRules]);
      setRuleTitle(''); setRuleAmt(''); setAddRuleOpen(false);
      onToast('Đã thêm lịch định kỳ.');
    } catch (err: any) {
      onToast(err?.message || 'Lịch định kỳ không hợp lệ.');
    }
  };

  const submitGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAmount = Number(goalTarget.replace(/[^\d]/g, '')) || 0;
    const currentAmount = Number(goalCurrent.replace(/[^\d]/g, '')) || 0;
    if (!goalName.trim() || targetAmount <= 0) {
      onToast('Nhập tên và số tiền mục tiêu hợp lệ.');
      return;
    }
    const palette = ['#007aff', '#059669', '#7c3aed', '#e11d48', '#d97706'];
    onUpsertGoal({
      name: goalName.trim(),
      targetAmount,
      currentAmount,
      deadline: goalDeadline || undefined,
      color: palette[savingsGoals.length % palette.length],
      iconName: 'PiggyBank',
    });
    setGoalName(''); setGoalTarget(''); setGoalCurrent(''); setGoalDeadline('');
    setAddGoalOpen(false);
  };

  const submitDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositGoal) return;
    const amt = Number(depositAmt.replace(/[^\d]/g, '')) || 0;
    if (amt <= 0) { onToast('Nhập số tiền góp hợp lệ.'); return; }
    onDepositGoal(depositGoal.id, amt);
    setDepositGoal(null); setDepositAmt('');
  };

  return (
    <div className="space-y-4 lg-enter">
      <div className="flex items-center justify-between pt-1">
        <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--fg)]">Kế hoạch</h1>
        {sub !== 'forecast' && (
          <GlassButton
            variant="primary"
            size="sm"
            onClick={() => (sub === 'budgets' ? setAddBudgetOpen(true) : sub === 'goals' ? setAddGoalOpen(true) : setAddRuleOpen(true))}
          >
            <Plus size={15} /> {sub === 'budgets' ? 'Hạn mức' : sub === 'goals' ? 'Thêm hũ' : 'Thêm lịch'}
          </GlassButton>
        )}
      </div>

      <GlassTabs
        ariaLabel="Phân mục kế hoạch"
        value={sub}
        onChange={setSub}
        options={[
          { value: 'budgets', label: 'Ngân sách' },
          { value: 'goals', label: savingsGoals.length ? `Hũ (${savingsGoals.length})` : 'Tiết kiệm' },
          { value: 'recurring', label: 'Định kỳ' },
          { value: 'forecast', label: 'Dự báo' },
        ]}
      />

      {dueOccurrences.length > 0 && (
        <GlassPanel padded className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 size={18} style={{ color: 'var(--accent)' }} className="shrink-0" />
            <div className="min-w-0">
              <p className="text-[13px] font-bold text-[var(--fg)] truncate">
                {dueOccurrences.length} khoản định kỳ đến hạn
              </p>
              <p className="text-[11.5px] text-[var(--fg-muted)] truncate">
                {dueOccurrences.slice(0, 2).map(d => d.rule.title).join(', ')}
                {dueOccurrences.length > 2 ? ` +${dueOccurrences.length - 2}` : ''}
              </p>
            </div>
          </div>
          <GlassButton size="sm" variant="primary" onClick={handlePostDueOccurrences}>
            Ghi nhận đến hạn
          </GlassButton>
        </GlassPanel>
      )}

      {sub === 'budgets' && (
        <div className="space-y-3">
          <SmartBudgetPanel
            budgets={budgets}
            categories={categories}
            transactions={transactions}
            monthlyIncomeEstimate={(settings.userProfile?.monthlyAllowance || 0) + (settings.userProfile?.partTimeIncome || 0)}
            onApplySuggestion={onSetBudget}
          />

          {budgetMetrics.length === 0 ? (
            <EmptyState
              icon={<Wallet size={20} />}
              title="Chưa thiết lập ngân sách tháng"
              description="Đặt hạn mức theo danh mục để AI theo dõi tốc độ chi tiêu."
              action={<GlassButton variant="primary" size="sm" onClick={() => setAddBudgetOpen(true)}>Tạo ngân sách</GlassButton>}
            />
          ) : (
            <GlassPanel divided>
              {budgetMetrics.map(({ budget, metric }) => {
                const cat = catMap.get(budget.categoryId);
                const color =
                  metric.status === 'exceeded' ? 'var(--expense)' :
                  metric.status === 'fast' ? 'var(--warning)' : 'var(--income)';
                return (
                  <div key={budget.id} className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-bold text-[var(--fg)]">{cat?.name || 'Danh mục'}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-bold tabular-nums" style={{ color }}>
                          {metric.usagePercent}%
                        </span>
                        <button type="button" onClick={() => onDeleteBudget(budget.id)} aria-label="Xóa" className="text-[var(--fg-muted)] hover:text-[var(--expense)]">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--glass-well)] overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, metric.usagePercent)}%`, background: color }} />
                    </div>
                    <div className="flex justify-between text-[12px] text-[var(--fg-muted)] tabular-nums">
                      <span>Đã chi {formatVnd(metric.spentVnd)}</span>
                      <span>Hạn mức {formatVnd(metric.effectiveLimitVnd)}</span>
                    </div>
                  </div>
                );
              })}
            </GlassPanel>
          )}
        </div>
      )}

      {sub === 'goals' && (
        <div className="space-y-3">
          {savingsGoals.length === 0 ? (
            <EmptyState
              icon={<PiggyBank size={20} />}
              title="Chưa có hũ tiết kiệm nào"
              description="Tạo mục tiêu (quỹ dự phòng, mua laptop, du lịch...) để theo dõi tiến độ trực quan."
              action={<GlassButton variant="primary" size="sm" onClick={() => setAddGoalOpen(true)}>Tạo hũ tiết kiệm</GlassButton>}
            />
          ) : (
            <div className="space-y-2.5">
              {savingsGoals.map(g => {
                const pct = Math.min(100, Math.round((g.currentAmount / Math.max(1, g.targetAmount)) * 100));
                const remaining = Math.max(0, g.targetAmount - g.currentAmount);
                let monthlyHint = '';
                if (g.deadline && remaining > 0) {
                  const days = Math.max(1, Math.ceil((Date.parse(g.deadline) - Date.now()) / 86_400_000));
                  const months = Math.max(1, days / 30);
                  monthlyHint = `Gợi ý ~${formatCompact(Math.ceil(remaining / months))}/tháng`;
                }
                return (
                  <GlassPanel key={g.id} padded className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-7 h-7 rounded-xl inline-flex items-center justify-center shrink-0"
                            style={{ background: `${g.color}22`, color: g.color }}
                          >
                            <PiggyBank size={15} />
                          </span>
                          <span className="text-[14.5px] font-bold text-[var(--fg)] truncate">{g.name}</span>
                        </div>
                        {(g.deadline || monthlyHint) && (
                          <p className="text-[11.5px] text-[var(--fg-muted)] mt-1 tabular-nums">
                            {g.deadline ? `Hạn: ${g.deadline}` : ''}{g.deadline && monthlyHint ? ' · ' : ''}{monthlyHint}
                          </p>
                        )}
                      </div>
                      <span className="text-[14px] font-extrabold tabular-nums shrink-0" style={{ color: g.color }}>
                        {pct}%
                      </span>
                    </div>
                    <div className="fg-pot-bar">
                      <div className="fg-pot-fill" style={{ width: `${Math.max(pct > 0 ? 4 : 0, pct)}%`, background: g.color }} />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
                      <span className="text-[var(--fg-muted)]">
                        <strong className="text-[var(--fg)]">{formatVnd(g.currentAmount)}</strong> / {formatVnd(g.targetAmount)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <GlassButton size="sm" variant="primary" onClick={() => { setDepositGoal(g); setDepositAmt(''); }}>
                          + Góp
                        </GlassButton>
                        <button
                          type="button"
                          onClick={() => onDeleteGoal(g.id)}
                          aria-label={`Xóa hũ ${g.name}`}
                          className="w-8 h-8 rounded-full bg-rose-500/10 flex items-center justify-center text-[var(--expense)]"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </GlassPanel>
                );
              })}
            </div>
          )}
        </div>
      )}

      {sub === 'recurring' && (
        <div className="space-y-3">
          {/* Local Reminders Panel (offline AlarmManager on Android) */}
          <GlassPanel padded className="space-y-2.5">
            <div className="flex items-center gap-2">
              <BellRing size={15} style={{ color: 'var(--accent)' }} />
              <h3 className="text-[13.5px] font-bold text-[var(--fg)]">Nhắc nhở cục bộ (Offline · 0₫)</h3>
            </div>
            <div className="flex items-center justify-between gap-2 text-[12.5px]">
              <label className="inline-flex items-center gap-2 font-medium text-[var(--fg)]">
                <input
                  type="checkbox"
                  checked={reminders.dailyEnabled}
                  onChange={e => onSaveReminders({ ...reminders, dailyEnabled: e.target.checked })}
                />
                Nhắc ghi chép cuối ngày
              </label>
              <input
                type="time"
                value={reminders.dailyTime}
                onChange={e => onSaveReminders({ ...reminders, dailyTime: e.target.value })}
                className="lg-input text-[12px]"
                style={{ width: 108, height: 34, paddingTop: 0, paddingBottom: 0 }}
              />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-[12.5px]">
              <label className="inline-flex items-center gap-2 font-medium text-[var(--fg)]">
                <input
                  type="checkbox"
                  checked={reminders.creditDueEnabled}
                  onChange={e => onSaveReminders({ ...reminders, creditDueEnabled: e.target.checked })}
                />
                Nhắc chốt sao kê / hạn thẻ
              </label>
              <label className="inline-flex items-center gap-2 font-medium text-[var(--fg)]">
                <input
                  type="checkbox"
                  checked={reminders.installmentDueEnabled}
                  onChange={e => onSaveReminders({ ...reminders, installmentDueEnabled: e.target.checked })}
                />
                Nhắc kỳ trả góp hàng tháng
              </label>
            </div>
          </GlassPanel>
          {detectedRecurring.length > 0 && (
            <GlassPanel padded className="space-y-2">
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--accent)]">
                <Sparkles size={14} /> Tự động phát hiện khoản lặp lại
              </div>
              {detectedRecurring.map(c => (
                <div key={c.key} className="flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="text-[var(--fg)] truncate">
                    <strong>{c.title}</strong> · {formatVnd(c.averageAmount)} ({c.frequency === 'weekly' ? WEEKDAY_LABELS[c.day >= 0 && c.day <= 6 ? c.day : 0] : `ngày ${c.day}`})
                  </span>
                  <GlassButton
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      const resolvedAccountId =
                        activeAccounts.find(a => a.id === c.accountId)?.id || activeAccounts[0]?.id;
                      const resolvedCategoryId =
                        c.categoryId || categories.find(cat => cat.type === c.type)?.id || categories[0]?.id;
                      if (!resolvedAccountId || !resolvedCategoryId) {
                        onToast('Hãy tạo ít nhất 1 ví trước khi thêm lịch định kỳ.');
                        return;
                      }
                      const weekday = c.day >= 0 && c.day <= 6 ? c.day : 0;
                      const newRule: RecurringRule = {
                        id: `rec_${Date.now()}`,
                        title: c.title,
                        amount: c.averageAmount,
                        type: c.type,
                        accountId: resolvedAccountId,
                        categoryId: resolvedCategoryId,
                        day: c.frequency === 'weekly' ? Math.max(1, weekday || 1) : Math.min(31, Math.max(1, c.day || 1)),
                        startMonth: new Date().toISOString().slice(0, 7),
                        frequency: c.frequency,
                        ...(c.frequency === 'weekly' ? { daysOfWeek: [weekday] } : {}),
                      };
                      try {
                        onSaveRecurring([newRule, ...recurringRules]);
                        onToast(`Đã thêm lịch: ${c.title}`);
                      } catch (err: any) {
                        onToast(err?.message || 'Không thể thêm lịch định kỳ này.');
                      }
                    }}
                  >
                    Thêm
                  </GlassButton>
                </div>
              ))}
            </GlassPanel>
          )}

          {recurringRules.length === 0 ? (
            <EmptyState
              icon={<CalendarClock size={20} />}
              title="Chưa có lịch thu/chi định kỳ"
              action={<GlassButton variant="primary" size="sm" onClick={() => setAddRuleOpen(true)}>Tạo lịch định kỳ</GlassButton>}
            />
          ) : (
            <GlassPanel divided>
              {recurringRules.map(r => (
                <Row
                  key={r.id}
                  title={r.title}
                  subtitle={formatRecurringSchedule(r)}
                  trailing={
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-bold tabular-nums" style={{ color: r.type === 'income' ? 'var(--income)' : 'var(--expense)' }}>
                        {r.type === 'income' ? '+' : '−'}{formatVnd(r.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSaveRecurring(recurringRules.filter(x => x.id !== r.id))}
                        aria-label="Xóa"
                        className="w-8 h-8 rounded-full bg-rose-500/10 flex items-center justify-center text-[var(--expense)]"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  }
                />
              ))}
            </GlassPanel>
          )}
        </div>
      )}

      {sub === 'forecast' && (
        <div className="space-y-3">
          <GlassPanel>
            <div className="grid grid-cols-3 lg-divide-x text-center">
              <div className="p-3.5 min-w-0">
                <p className="text-[11px] text-[var(--fg-muted)]">Hiện tại</p>
                <p className="text-[13.5px] font-bold tabular-nums mt-0.5 truncate" title={formatVnd(forecast.startBalance)}>
                  {formatCompact(forecast.startBalance)}
                </p>
              </div>
              <div className="p-3.5 min-w-0">
                <p className="text-[11px] text-[var(--fg-muted)]">Thấp nhất</p>
                <p
                  className="text-[13.5px] font-bold tabular-nums mt-0.5 truncate"
                  style={{ color: forecast.minBalance < 0 ? 'var(--expense)' : 'var(--fg)' }}
                  title={formatVnd(forecast.minBalance)}
                >
                  {formatCompact(forecast.minBalance)}
                </p>
              </div>
              <div className="p-3.5 min-w-0">
                <p className="text-[11px] text-[var(--fg-muted)]">Sau 30 ngày</p>
                <p
                  className="text-[13.5px] font-bold tabular-nums mt-0.5 truncate"
                  style={{ color: 'var(--income)' }}
                  title={formatVnd(forecast.endBalance)}
                >
                  {formatCompact(forecast.endBalance)}
                </p>
              </div>
            </div>
          </GlassPanel>

          {forecast.alerts.length > 0 ? (
            <GlassPanel divided>
              {forecast.alerts.map((a, i) => (
                <div key={i} className="p-4 flex items-start gap-2.5">
                  <AlertTriangle size={17} style={{ color: 'var(--warning)' }} className="shrink-0 mt-0.5" />
                  <div className="text-[12.5px]">
                    <p className="font-bold text-[var(--fg)]">Thiếu hụt ngày {a.date}: {formatVnd(a.estimatedShortage)}</p>
                    <p className="text-[var(--fg-muted)] mt-0.5">{a.reason}</p>
                  </div>
                </div>
              ))}
            </GlassPanel>
          ) : (
            <GlassPanel padded className="text-center text-[13px] text-[var(--fg-muted)]">
              Dòng tiền 30 ngày tới an toàn, không có cảnh báo thiếu hụt.
            </GlassPanel>
          )}
        </div>
      )}

      <Sheet open={addBudgetOpen} title="Thêm ngân sách tháng" onClose={() => setAddBudgetOpen(false)}>
        <form onSubmit={submitBudget} className="space-y-3">
          <select value={budgetCatId} onChange={e => setBudgetCatId(e.target.value)} className="lg-input">
            {expenseCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input value={budgetAmt} onChange={e => setBudgetAmt(e.target.value)} inputMode="numeric" placeholder="Hạn mức / tháng (VND)" className="lg-input" />
          <GlassButton type="submit" variant="primary" className="w-full">Lưu ngân sách</GlassButton>
        </form>
      </Sheet>

      <Sheet open={addRuleOpen} title="Thêm lịch định kỳ" onClose={() => setAddRuleOpen(false)}>
        <form onSubmit={submitRule} className="space-y-3">
          <GlassTabs ariaLabel="Loại lịch" value={ruleType} onChange={setRuleType} options={[{ value: 'expense', label: 'Khoản chi' }, { value: 'income', label: 'Khoản thu' }]} />
          <input value={ruleTitle} onChange={e => setRuleTitle(e.target.value)} placeholder="Tên khoản (VD: Tiền nhà, Internet)" className="lg-input" />
          <div className="grid grid-cols-2 gap-2">
            <input value={ruleAmt} onChange={e => setRuleAmt(e.target.value)} inputMode="numeric" placeholder="Số tiền (VND)" className="lg-input" />
            <input value={ruleDay} onChange={e => setRuleDay(e.target.value)} inputMode="numeric" placeholder="Ngày trong tháng (1-31)" className="lg-input" />
          </div>
          <GlassButton type="submit" variant="primary" className="w-full">Lưu lịch định kỳ</GlassButton>
        </form>
      </Sheet>

      <Sheet open={addGoalOpen} title="Tạo hũ tiết kiệm" onClose={() => setAddGoalOpen(false)}>
        <form onSubmit={submitGoal} className="space-y-3">
          <input value={goalName} onChange={e => setGoalName(e.target.value)} placeholder="Tên mục tiêu (VD: Quỹ dự phòng, Du lịch Đà Lạt)" className="lg-input" />
          <div className="grid grid-cols-2 gap-2">
            <input value={goalTarget} onChange={e => setGoalTarget(e.target.value)} inputMode="numeric" placeholder="Mục tiêu (VND)" className="lg-input" />
            <input value={goalCurrent} onChange={e => setGoalCurrent(e.target.value)} inputMode="numeric" placeholder="Đã có sẵn (VND)" className="lg-input" />
          </div>
          <input type="date" value={goalDeadline} onChange={e => setGoalDeadline(e.target.value)} className="lg-input" />
          <GlassButton type="submit" variant="primary" className="w-full">Lưu hũ tiết kiệm</GlassButton>
        </form>
      </Sheet>

      <Sheet open={!!depositGoal} title={depositGoal ? `Góp vào: ${depositGoal.name}` : 'Góp tiết kiệm'} onClose={() => setDepositGoal(null)}>
        <form onSubmit={submitDeposit} className="space-y-3">
          <input value={depositAmt} onChange={e => setDepositAmt(e.target.value)} inputMode="numeric" placeholder="Số tiền góp thêm (VND)" className="lg-input" />
          <GlassButton type="submit" variant="primary" className="w-full">Xác nhận góp</GlassButton>
        </form>
      </Sheet>
    </div>
  );
};
