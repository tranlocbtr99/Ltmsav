import React, { useEffect, useState } from 'react';
import { Check, Pencil, X, ArrowRightLeft } from 'lucide-react';
import { Account, AiParsedCommand, Category } from '../types';
import { GlassButton, GlassPanel, formatVnd } from '../ui/glass';

interface AiDraftCardProps {
  command: AiParsedCommand;
  accounts: Account[];
  categories: Category[];
  onUpdate: (next: AiParsedCommand) => void;
  onConfirm: (finalCmd: AiParsedCommand) => void;
  onDismiss: () => void;
}

const KIND_LABELS: Record<string, string> = {
  expense: 'Chi tiêu',
  income: 'Thu nhập',
  transfer: 'Chuyển ví',
  lend: 'Cho vay',
  debt_repay: 'Trả nợ',
};

export const AiDraftCard: React.FC<AiDraftCardProps> = ({
  command,
  accounts,
  categories,
  onUpdate,
  onConfirm,
  onDismiss,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AiParsedCommand>(command);
  const [amountInput, setAmountInput] = useState(String(command.amount || ''));

  const activeAccounts = accounts.filter(a => !a.deletedAt);

  useEffect(() => {
    setDraft(command);
    setAmountInput(String(command.amount || ''));
  }, [command]);

  const resolveAccId = (cmd: AiParsedCommand) =>
    cmd.account_id ||
    activeAccounts.find(a => a.name.toLowerCase() === (cmd.account || '').toLowerCase())?.id ||
    activeAccounts[0]?.id ||
    '';

  const resolveTargetAccId = (cmd: AiParsedCommand) =>
    cmd.account_to_id ||
    activeAccounts.find(a => a.name.toLowerCase() === (cmd.account_to || '').toLowerCase())?.id ||
    activeAccounts.find(a => a.id !== resolveAccId(cmd))?.id ||
    '';

  const effectiveCatType = draft.kind === 'income' ? 'income' : 'expense';
  const filteredCats = categories.filter(c => c.type === effectiveCatType);
  const catOptions = filteredCats.length > 0 ? filteredCats : categories;

  const resolveCatId = (cmd: AiParsedCommand) => {
    const type = cmd.kind === 'income' ? 'income' : 'expense';
    const byId = categories.find(c => c.id === cmd.category_id && c.type === type);
    if (byId) return byId.id;
    const byName = categories.find(c => c.name.toLowerCase() === (cmd.category || '').toLowerCase() && c.type === type);
    if (byName) return byName.id;
    return categories.find(c => c.type === type)?.id || categories[0]?.id || '';
  };

  const buildNormalized = (): AiParsedCommand => {
    const parsedAmount = Number(amountInput.replace(/[^\d]/g, '')) || 0;
    const accId = resolveAccId(draft);
    const accObj = activeAccounts.find(a => a.id === accId);
    const targetId = draft.kind === 'transfer' ? resolveTargetAccId(draft) : undefined;
    const targetObj = targetId ? activeAccounts.find(a => a.id === targetId) : undefined;
    const catId = resolveCatId(draft);
    const catObj = categories.find(c => c.id === catId);

    return {
      ...draft,
      amount: parsedAmount,
      account_id: accObj?.id,
      account: accObj?.name || draft.account,
      account_to_id: draft.kind === 'transfer' ? targetObj?.id : undefined,
      account_to: draft.kind === 'transfer' ? (targetObj?.name || draft.account_to) : null,
      category_id: catObj?.id,
      category: catObj?.name || draft.category,
      description: (draft.description || '').trim() || catObj?.name || 'Giao dịch',
      date: draft.date || new Date().toISOString().slice(0, 10),
    };
  };

  const switchKind = (nextKind: 'expense' | 'income' | 'transfer') => {
    const catType = nextKind === 'income' ? 'income' : 'expense';
    const nextCat =
      categories.find(c => c.id === draft.category_id && c.type === catType) ||
      categories.find(c => c.type === catType);
    const srcId = resolveAccId(draft);
    const target = nextKind === 'transfer' ? activeAccounts.find(a => a.id !== srcId) : undefined;
    setDraft(prev => ({
      ...prev,
      kind: nextKind,
      category_id: nextCat?.id,
      category: nextCat?.name || prev.category,
      account_to_id: target?.id,
      account_to: target?.name || null,
    }));
  };

  const isIncome = command.kind === 'income';
  const isTransfer = command.kind === 'transfer';

  if (editing) {
    return (
      <GlassPanel padded className="space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--glass-border-outer)]">
          <span className="text-[12.5px] font-extrabold text-[var(--fg)] inline-flex items-center gap-1.5">
            <span className="sm-seal-dot" style={{ background: 'var(--accent)' }} aria-hidden="true" />
            <Pencil size={13} style={{ color: 'var(--accent)' }} /> Sửa giao dịch AI đề xuất
          </span>
          <button
            type="button"
            onClick={() => {
              setDraft(command);
              setAmountInput(String(command.amount || ''));
              setEditing(false);
            }}
            className="text-[11.5px] font-semibold text-[var(--fg-muted)]"
          >
            Hủy sửa
          </button>
        </div>

        {/* Type switcher */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--glass-well)]">
          {([
            ['expense', 'Chi tiêu'],
            ['income', 'Thu nhập'],
            ['transfer', 'Chuyển ví'],
          ] as const).map(([val, label]) => {
            const active = draft.kind === val;
            return (
              <button
                key={val}
                type="button"
                aria-pressed={active}
                onClick={() => switchKind(val)}
                className="h-8 rounded-xl text-[12px] font-bold transition"
                style={{
                  background: active
                    ? val === 'income'
                      ? 'color-mix(in srgb, var(--income) 18%, transparent)'
                      : val === 'transfer'
                        ? 'var(--accent)'
                        : 'color-mix(in srgb, var(--expense) 18%, transparent)'
                    : 'transparent',
                  color: active
                    ? val === 'transfer'
                      ? 'var(--accent-fg)'
                      : val === 'income'
                        ? 'var(--income)'
                        : 'var(--expense)'
                    : 'var(--fg-muted)',
                  border: active && val !== 'transfer'
                    ? `1px solid color-mix(in srgb, ${val === 'income' ? 'var(--income)' : 'var(--expense)'} 42%, transparent)`
                    : '1px solid transparent',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px] font-semibold text-[var(--fg-muted)]">
            <span>Số tiền (VND)</span>
            <input
              aria-label="Số tiền giao dịch"
              inputMode="numeric"
              value={amountInput}
              onChange={e => setAmountInput(e.target.value.replace(/[^\d]/g, ''))}
              className="lg-input text-[13px] font-bold tabular-nums"
              style={{ height: 38 }}
            />
          </label>
          <label className="space-y-1 text-[11px] font-semibold text-[var(--fg-muted)]">
            <span>Ngày</span>
            <input
              aria-label="Ngày giao dịch"
              type="date"
              value={draft.date || new Date().toISOString().slice(0, 10)}
              onChange={e => setDraft(prev => ({ ...prev, date: e.target.value }))}
              className="lg-input text-[12.5px]"
              style={{ height: 38 }}
            />
          </label>
        </div>

        <label className="block space-y-1 text-[11px] font-semibold text-[var(--fg-muted)]">
          <span>Mô tả</span>
          <input
            aria-label="Mô tả giao dịch"
            value={draft.description || ''}
            onChange={e => setDraft(prev => ({ ...prev, description: e.target.value }))}
            placeholder="Nhập mô tả..."
            className="lg-input text-[13px]"
            style={{ height: 38 }}
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px] font-semibold text-[var(--fg-muted)]">
            <span>{draft.kind === 'transfer' ? 'Từ ví' : 'Ví / Tài khoản'}</span>
            <select
              aria-label="Chọn ví nguồn"
              value={resolveAccId(draft)}
              onChange={e => {
                const acc = activeAccounts.find(a => a.id === e.target.value);
                setDraft(prev => ({ ...prev, account_id: acc?.id, account: acc?.name || '' }));
              }}
              className="lg-input text-[12.5px]"
              style={{ height: 38 }}
            >
              {activeAccounts.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </label>

          {draft.kind === 'transfer' ? (
            <label className="space-y-1 text-[11px] font-semibold text-[var(--fg-muted)]">
              <span>Đến ví</span>
              <select
                aria-label="Chọn ví đích"
                value={resolveTargetAccId(draft)}
                onChange={e => {
                  const acc = activeAccounts.find(a => a.id === e.target.value);
                  setDraft(prev => ({ ...prev, account_to_id: acc?.id, account_to: acc?.name || '' }));
                }}
                className="lg-input text-[12.5px]"
                style={{ height: 38 }}
              >
                {activeAccounts.map(a => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
          ) : (
            <label className="space-y-1 text-[11px] font-semibold text-[var(--fg-muted)]">
              <span>Danh mục</span>
              <select
                aria-label="Chọn danh mục"
                value={resolveCatId(draft)}
                onChange={e => {
                  const cat = categories.find(c => c.id === e.target.value);
                  setDraft(prev => ({ ...prev, category_id: cat?.id, category: cat?.name || '' }));
                }}
                className="lg-input text-[12.5px]"
                style={{ height: 38 }}
              >
                {catOptions.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="flex flex-wrap gap-2 justify-end pt-1">
          <GlassButton size="sm" onClick={onDismiss}>
            <X size={14} /> Hủy
          </GlassButton>
          <GlassButton
            size="sm"
            onClick={() => {
              const norm = buildNormalized();
              onUpdate(norm);
              setEditing(false);
            }}
          >
            Xong
          </GlassButton>
          <GlassButton
            size="sm"
            variant="primary"
            onClick={() => {
              const norm = buildNormalized();
              onUpdate(norm);
              onConfirm(norm);
            }}
          >
            <Check size={14} /> Lưu &amp; Ghi sổ
          </GlassButton>
        </div>
      </GlassPanel>
    );
  }

  return (
    <GlassPanel padded className="space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-extrabold border"
              style={{
                background: isTransfer
                  ? 'var(--accent)'
                  : isIncome
                    ? 'color-mix(in srgb, var(--income) 15%, transparent)'
                    : 'color-mix(in srgb, var(--expense) 15%, transparent)',
                borderColor: isTransfer
                  ? 'transparent'
                  : isIncome
                    ? 'color-mix(in srgb, var(--income) 36%, transparent)'
                    : 'color-mix(in srgb, var(--expense) 36%, transparent)',
                color: isTransfer ? 'var(--accent-fg)' : isIncome ? 'var(--income)' : 'var(--expense)',
              }}
            >
              {KIND_LABELS[command.kind] || 'Chi tiêu'}
            </span>
            <span className="text-[13.5px] font-bold text-[var(--fg)] truncate">
              {command.description || command.category || 'Giao dịch nháp'}
            </span>
          </div>
          <div className="text-[11.5px] text-[var(--fg-muted)] flex items-center gap-1 flex-wrap">
            <span>{command.account || 'Chưa rõ ví'}</span>
            {isTransfer && command.account_to && (
              <>
                <ArrowRightLeft size={10} />
                <span>{command.account_to}</span>
              </>
            )}
            <span>· {command.category || 'Khác'}</span>
            <span>· {command.date}</span>
          </div>
        </div>
        <div
          className="text-[15px] font-extrabold tabular-nums shrink-0"
          style={{ color: isIncome ? 'var(--income)' : isTransfer ? 'var(--accent)' : 'var(--expense)' }}
        >
          {isIncome ? '+' : isTransfer ? '' : '−'}
          {formatVnd(command.amount)}
        </div>
      </div>

      <div className="sm-divider" aria-hidden="true" />

      <div className="flex flex-wrap gap-2 justify-end">
        <GlassButton size="sm" onClick={() => setEditing(true)}>
          <Pencil size={13} /> Sửa
        </GlassButton>
        <GlassButton size="sm" onClick={onDismiss}>
          <X size={14} /> Hủy
        </GlassButton>
        <GlassButton size="sm" variant="primary" onClick={() => onConfirm(command)}>
          <Check size={14} /> Đồng ý ghi
        </GlassButton>
      </div>
    </GlassPanel>
  );
};
