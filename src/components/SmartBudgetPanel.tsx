import React, { useMemo } from 'react';
import { Flame, Sparkles } from 'lucide-react';
import { Budget, Category, Transaction } from '../types';
import { calculate503020, evaluateSmartBudget, suggestBudgetsFromHistory } from '../services/smartBudget';
import { GlassButton, GlassPanel, formatCompact, formatVnd } from '../ui/glass';

interface SmartBudgetPanelProps {
  budgets: Budget[];
  categories: Category[];
  transactions: Transaction[];
  monthlyIncomeEstimate?: number;
  onApplySuggestion: (categoryId: string, limit: number) => void;
}

export const SmartBudgetPanel: React.FC<SmartBudgetPanelProps> = ({
  budgets,
  categories,
  transactions,
  monthlyIncomeEstimate = 0,
  onApplySuggestion,
}) => {
  const metrics = useMemo(
    () => budgets.map(b => evaluateSmartBudget(b, transactions)),
    [budgets, transactions]
  );

  const suggestions = useMemo(
    () => suggestBudgetsFromHistory(transactions).filter(s => !budgets.some(b => b.categoryId === s.categoryId)).slice(0, 3),
    [transactions, budgets]
  );

  const fastItems = metrics.filter(m => m.status === 'fast' || m.status === 'exceeded');
  const incomeSplit = monthlyIncomeEstimate > 0 ? calculate503020(monthlyIncomeEstimate) : null;

  if (fastItems.length === 0 && suggestions.length === 0 && !incomeSplit) return null;

  return (
    <GlassPanel padded className="space-y-3">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
        <h3 className="text-[14px] font-bold text-[var(--fg)]">Phân tích ngân sách thông minh</h3>
      </div>

      {fastItems.length > 0 && (
        <div className="space-y-1.5">
          {fastItems.map(m => {
            const cat = categories.find(c => c.id === m.categoryId)?.name || 'Danh mục';
            return (
              <div
                key={m.budgetId}
                className="rounded-2xl p-2.5 flex items-center gap-2 text-[12px]"
                style={{ background: 'rgba(217, 119, 6, 0.12)', border: '1px solid rgba(217, 119, 6, 0.24)' }}
              >
                <Flame className="w-4 h-4 shrink-0" style={{ color: 'var(--warning)' }} />
                <span className="text-[var(--fg)]">
                  <strong>{cat}</strong>: nhịp chi {Math.round(m.paceRatio * 100)}%
                  {m.projectedExhaustionDay ? ` · dự kiến chạm trần ngày ${m.projectedExhaustionDay}` : ''}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {incomeSplit && (
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl p-2.5 bg-[var(--glass-well)] border border-[var(--glass-border-outer)] min-w-0">
            <p className="text-[10.5px] text-[var(--fg-muted)] truncate">Thiết yếu (50%)</p>
            <p className="text-[12.5px] font-bold text-[var(--fg)] tabular-nums truncate mt-0.5" title={formatVnd(incomeSplit.needsVnd)}>
              {formatCompact(incomeSplit.needsVnd)}
            </p>
          </div>
          <div className="rounded-2xl p-2.5 bg-[var(--glass-well)] border border-[var(--glass-border-outer)] min-w-0">
            <p className="text-[10.5px] text-[var(--fg-muted)] truncate">Mong muốn (30%)</p>
            <p className="text-[12.5px] font-bold text-[var(--fg)] tabular-nums truncate mt-0.5" title={formatVnd(incomeSplit.wantsVnd)}>
              {formatCompact(incomeSplit.wantsVnd)}
            </p>
          </div>
          <div className="rounded-2xl p-2.5 bg-[var(--glass-well)] border border-[var(--glass-border-outer)] min-w-0">
            <p className="text-[10.5px] text-[var(--fg-muted)] truncate">Tiết kiệm (20%)</p>
            <p className="text-[12.5px] font-bold tabular-nums truncate mt-0.5" style={{ color: 'var(--income)' }} title={formatVnd(incomeSplit.savingsVnd)}>
              {formatCompact(incomeSplit.savingsVnd)}
            </p>
          </div>
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11.5px] font-semibold text-[var(--fg-muted)]">Gợi ý hạn mức (trung vị 3 tháng gần nhất):</p>
          {suggestions.map(s => {
            const cat = categories.find(c => c.id === s.categoryId)?.name || 'Danh mục';
            return (
              <div
                key={s.categoryId}
                className="flex items-center justify-between gap-2 text-[12.5px] rounded-2xl px-3 py-2 bg-[var(--glass-well)] border border-[var(--glass-border-outer)]"
              >
                <span className="text-[var(--fg)] truncate">
                  <strong>{cat}</strong>: {formatVnd(s.suggestedLimitVnd)}/tháng
                </span>
                <GlassButton size="sm" variant="primary" onClick={() => onApplySuggestion(s.categoryId, s.suggestedLimitVnd)}>
                  Áp dụng
                </GlassButton>
              </div>
            );
          })}
        </div>
      )}
    </GlassPanel>
  );
};
