import React, { useEffect, useId, useState } from 'react';
import { X, Plus, RotateCcw, BookmarkPlus } from 'lucide-react';
import { confirmAction } from './Confirmation';
import { DateField } from './DateField';
import { IOSSelect } from './IOSSelect';
import { CategoryPicker } from './CategoryPicker';
import { localDateKey } from '../services/recurrence';
import { categoryTypeFor } from '../services/categoryCatalog';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Account, Category, CategoryActions, Transaction, TransactionType } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { GlassTabs } from '../ui/glass';

interface AddTransactionModalProps extends CategoryActions {
  accounts: Account[];
  categories: Category[];
  isOpen: boolean;
  onClose: () => void;
  onAdd: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
}

const AMOUNT_SHORTCUTS = [20000, 50000, 100000, 200000, 500000, 1000000];
const TEMPLATE_KEY = 'ltmsav_tx_templates_v1';

interface TxTemplateItem {
  id: string;
  label: string;
  type: TransactionType;
  amount: number;
  accountId: string;
  categoryId: string;
  description: string;
}

function loadTemplates(): TxTemplateItem[] {
  try {
    const raw = localStorage.getItem(TEMPLATE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  accounts,
  categories,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  isOpen,
  onClose,
  onAdd,
}) => {
  const { t } = useLanguage();
  const formId = useId();

  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState<string>('');
  const [accountId, setAccountId] = useState<string>(accounts[0]?.id || '');
  const [targetAccountId, setTargetAccountId] = useState<string>(accounts[1]?.id || accounts[0]?.id || '');
  const [categoryId, setCategoryId] = useState<string>(categories.find(c => c.type === 'expense')?.id || '');
  const [date, setDate] = useState<string>(localDateKey(new Date()));
  const [description, setDescription] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [person, setPerson] = useState<string>('');
  const [submitError, setSubmitError] = useState('');
  const [templates, setTemplates] = useState<TxTemplateItem[]>(loadTemplates);

  const saveCurrentTemplate = () => {
    if (numAmount <= 0 || !description.trim()) {
      setSubmitError('Nhập số tiền và mô tả trước khi lưu mẫu.');
      return;
    }
    const item: TxTemplateItem = {
      id: `tpl_${Date.now()}`,
      label: description.trim().slice(0, 24),
      type,
      amount: numAmount,
      accountId,
      categoryId,
      description: description.trim(),
    };
    const next = [item, ...templates.filter(x => x.label !== item.label)].slice(0, 8);
    setTemplates(next);
    try { localStorage.setItem(TEMPLATE_KEY, JSON.stringify(next)); } catch {}
    setSubmitError('');
  };

  const applyTemplate = (tpl: TxTemplateItem) => {
    setType(tpl.type);
    setAmount(String(tpl.amount));
    if (accounts.some(a => a.id === tpl.accountId)) setAccountId(tpl.accountId);
    if (tpl.categoryId) setCategoryId(tpl.categoryId);
    setDescription(tpl.description);
    setSubmitError('');
  };

  const removeTemplate = (id: string) => {
    const next = templates.filter(x => x.id !== id);
    setTemplates(next);
    try { localStorage.setItem(TEMPLATE_KEY, JSON.stringify(next)); } catch {}
  };

  useEffect(() => {
    if (isOpen) {
      setAccountId(accounts[0]?.id || '');
      setTargetAccountId(accounts[1]?.id || '');
      setSubmitError('');
    }
  }, [isOpen, accounts]);

  const requestClose = async () => {
    if (!(amount || description || note || person) || (await confirmAction(t('discardTransactionDraft')))) {
      onClose();
    }
  };

  const dialogRef = useDialogFocus(isOpen, requestClose);
  if (!isOpen) return null;

  const numAmount = Math.max(0, parseInt(amount.replace(/\D/g, ''), 10) || 0);
  const selectedAccount = accounts.find(a => a.id === accountId);

  const accentColor =
    type === 'income'
      ? 'var(--income)'
      : type === 'transfer'
      ? 'var(--accent)'
      : type === 'lend'
      ? 'var(--loan)'
      : 'var(--expense)';

  const handleQuickAdd = (delta: number) => {
    setAmount(String(numAmount + delta));
  };

  const handleTypeChange = (newType: TransactionType) => {
    setType(newType);
    setCategoryId(categories.find(c => c.type === categoryTypeFor(newType))?.id || '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (numAmount <= 0 || !Number.isSafeInteger(numAmount)) {
      setSubmitError('Số tiền phải là số nguyên dương hợp lệ.');
      return;
    }
    if (!accounts.some(a => a.id === accountId)) {
      setSubmitError('Vui lòng chọn tài khoản nguồn hợp lệ.');
      return;
    }
    if (
      type === 'transfer' &&
      (!targetAccountId || targetAccountId === accountId || !accounts.some(a => a.id === targetAccountId))
    ) {
      setSubmitError('Tài khoản nhận phải khác tài khoản nguồn.');
      return;
    }
    if (type !== 'transfer' && !categories.some(c => c.id === categoryId && c.type === categoryTypeFor(type))) {
      setSubmitError('Vui lòng chọn danh mục hợp lệ.');
      return;
    }
    setSubmitError('');

    try {
      onAdd({
        type,
        amount: numAmount,
        accountId,
        targetAccountId: type === 'transfer' ? targetAccountId : undefined,
        categoryId,
        date,
        description:
          description.trim() ||
          (type === 'transfer' ? t('transfer') : type === 'income' ? t('newIncome') : t('newExpense')),
        note: note.trim() || undefined,
        person: person.trim() || undefined,
      });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : String(error));
      return;
    }

    onClose();
    setAmount('');
    setDescription('');
    setNote('');
    setPerson('');
  };

  const suggestions =
    type === 'expense'
      ? ['Cà phê ☕', 'Ăn trưa 🍜', 'Đi chợ 🛒', 'Đổ xăng ⛽', 'Mua sắm 🛍️', 'Tiền điện ⚡']
      : type === 'income'
      ? ['Lương 💵', 'Thưởng 🎁', 'Thu nợ 🔄', 'Bán hàng 📈']
      : type === 'lend'
      ? ['Cho bạn mượn 🤝', 'Tạm ứng 👥']
      : ['Chuyển tiết kiệm 🏦', 'Rút tiền mặt 🏧'];

  const ctaLabel =
    type === 'income'
      ? 'Ghi khoản thu'
      : type === 'transfer'
      ? 'Chuyển tiền'
      : type === 'lend'
      ? 'Ghi cho vay'
      : 'Ghi khoản chi';

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center sm-dialog-backdrop p-2 sm:p-4 animate-fade-in"
      style={{
        paddingTop: 'max(8px, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(8px, env(safe-area-inset-bottom, 0px))',
      }}
      onClick={e => {
        if (e.target === e.currentTarget) void requestClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('addTransactionTitle')}
        className="transaction-dialog sm-dialog w-full sm:max-w-lg max-h-[92dvh] overflow-hidden flex flex-col animate-pop-in"
      >
        {/* Drag handle (mobile) */}
        <div className="pt-3 sm:hidden">
          <div className="sm-sheet-grabber !mb-0 !mt-0" aria-hidden="true" />
        </div>

        {/* Clean Single Header */}
        <header className="flex items-center justify-between px-4 sm:px-5 pt-3 pb-2.5 border-b border-[var(--glass-border-outer)]">
          <div className="min-w-0">
            <h2 className="text-[19px] sm:text-[20px] font-bold tracking-[-0.02em] text-[var(--fg)] flex items-center gap-2">
              <span
                className="sm-seal-dot"
                style={{ background: accentColor }}
                aria-hidden="true"
              />
              <span className="truncate">{t('addTransactionTitle')}</span>
            </h2>
            {selectedAccount && (
              <p className="text-[11.5px] text-[var(--fg-muted)] tabular-nums truncate mt-0.5">
                {selectedAccount.name} · Số dư {selectedAccount.balance.toLocaleString('vi-VN')} ₫
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void requestClose()}
            aria-label={t('cancel')}
            className="lg-orb shrink-0"
            style={{ width: 36, height: 36 }}
          >
            <X size={18} />
          </button>
        </header>

        {/* Scrollable Body */}
        <form
          id={formId}
          noValidate
          onSubmit={handleSubmit}
          className="min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4 flex-1"
        >
          {/* Sliding Liquid Glass Type Tabs */}
          <GlassTabs<TransactionType>
            ariaLabel={t('transactionType')}
            value={type}
            onChange={handleTypeChange}
            className="[&_.lg-tab]:!px-1 [&_.lg-tab]:!text-[12px]"
            options={[
              { value: 'expense', label: t('expense') },
              { value: 'income', label: t('income') },
              { value: 'transfer', label: /^Chuyển\s+/i.test(t('transfer')) ? 'Chuyển' : t('transfer') },
              { value: 'lend', label: t('loan') },
            ]}
          />

          {/* Quick Saved Templates (Mẫu ghi nhanh) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--fg-muted)]">Mẫu ghi nhanh (1 chạm)</span>
              <button
                type="button"
                onClick={saveCurrentTemplate}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent)] fg-press"
              >
                <BookmarkPlus size={12} /> Lưu làm mẫu
              </button>
            </div>
            {templates.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {templates.map(tpl => (
                  <div
                    key={tpl.id}
                    className="inline-flex items-center gap-1 shrink-0 rounded-full pl-2.5 pr-1 py-1 bg-[var(--glass-control)] border border-[var(--glass-border-outer)] text-[11px] font-semibold text-[var(--fg)]"
                  >
                    <button type="button" onClick={() => applyTemplate(tpl)} className="tabular-nums">
                      {tpl.label} · {Math.round(tpl.amount / 1000)}k
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTemplate(tpl.id)}
                      aria-label={`Xóa mẫu ${tpl.label}`}
                      className="w-4 h-4 rounded-full hover:bg-[var(--glass-well)] hover:text-[var(--expense)] flex items-center justify-center text-[var(--fg-muted)]"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Hero Amount Card */}
          <div className="p-4 rounded-[24px] bg-[var(--glass-well)] border border-[var(--glass-border-outer)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                {t('amountVnd')}
              </span>
              {numAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount('')}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  <RotateCcw size={11} /> Xóa
                </button>
              )}
            </div>

            <div className="flex items-baseline justify-center gap-1.5 min-w-0">
              <input
                type="text"
                inputMode="numeric"
                value={numAmount ? numAmount.toLocaleString('vi-VN') : ''}
                onChange={e => setAmount(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                required
                className="min-w-0 max-w-full text-center bg-transparent border-0 text-[clamp(28px,9vw,38px)] leading-none font-extrabold tracking-[-0.03em] tabular-nums focus:outline-none py-1"
                style={{
                  color: numAmount > 0 ? accentColor : 'var(--fg-muted)',
                  width: `${Math.max(2, (numAmount ? numAmount.toLocaleString('vi-VN') : '0').length)}ch`,
                }}
              />
              <span
                className="shrink-0 text-[22px] font-bold pointer-events-none"
                style={{ color: numAmount > 0 ? accentColor : 'var(--fg-muted)' }}
              >
                ₫
              </span>
            </div>

            {/* Quick amount chips (horizontal scroll) */}
            <div className="lg-carousel">
              {AMOUNT_SHORTCUTS.map(val => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAdd(val)}
                  className="shrink-0 px-3 py-1.5 rounded-full text-[12px] font-semibold bg-[var(--glass-control)] border border-[var(--glass-border)] text-[var(--fg)] active:scale-95 transition tabular-nums"
                >
                  +{val >= 1000000 ? `${val / 1000000}M` : `${val / 1000}k`}
                </button>
              ))}
            </div>
          </div>

          {/* Description + Quick chips */}
          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)] block px-1">
              {t('transactionDesc')}
            </label>
            <input
              type="text"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder={t('transactionDescPlaceholder')}
              className="lg-input"
              required
            />
            <div className="lg-carousel">
              {suggestions.map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setDescription(s.replace(/ [^\s]+$/, ''))}
                  className="shrink-0 px-2.5 py-1 rounded-full text-[11.5px] font-medium bg-[var(--glass-well)] border border-[var(--glass-border-outer)] text-[var(--fg-muted)] hover:text-[var(--fg)] active:scale-95 transition"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Account & Category grouped glass block */}
          <div className="p-3.5 rounded-[22px] bg-[var(--glass-well)] border border-[var(--glass-border-outer)] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)] mb-1 block">
                  {type === 'transfer' ? t('fromAccount') : t('moneySourcesCount')}
                </label>
                <IOSSelect
                  label={type === 'transfer' ? t('fromAccount') : t('moneySourcesCount')}
                  value={accountId}
                  onChange={e => setAccountId(e.target.value)}
                  className="lg-input"
                >
                  {accounts.map(acc => (
                    <option
                      key={acc.id}
                      value={acc.id}
                      data-icon={acc.iconName}
                      data-color={acc.color}
                      data-detail={`${acc.balance.toLocaleString('vi-VN')} ₫`}
                    >
                      {acc.name}
                    </option>
                  ))}
                </IOSSelect>
              </div>

              {type === 'transfer' ? (
                <div className="min-w-0">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)] mb-1 block">
                    {t('toAccountLabel')}
                  </label>
                  <IOSSelect
                    label={t('toAccountLabel')}
                    value={targetAccountId}
                    onChange={e => setTargetAccountId(e.target.value)}
                    className="lg-input"
                  >
                    {accounts
                      .filter(a => a.id !== accountId)
                      .map(acc => (
                        <option
                          key={acc.id}
                          value={acc.id}
                          data-icon={acc.iconName}
                          data-color={acc.color}
                          data-detail={`${acc.balance.toLocaleString('vi-VN')} ₫`}
                        >
                          {acc.name}
                        </option>
                      ))}
                  </IOSSelect>
                </div>
              ) : (
                <div className="min-w-0">
                  <CategoryPicker
                    categories={categories}
                    type={categoryTypeFor(type)}
                    value={categoryId}
                    onChange={setCategoryId}
                    onCreateCategory={onCreateCategory}
                    onUpdateCategory={onUpdateCategory}
                    onDeleteCategory={onDeleteCategory}
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)] mb-1 block">
                  {t('transactionDate')}
                </label>
                <DateField
                  label={t('transactionDate')}
                  type="date"
                  value={date}
                  onChange={e => setDate(e.target.value)}
                  className="lg-input"
                  required
                />
              </div>

              {(type === 'lend' || type === 'debt_repay') && (
                <div className="min-w-0">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)] mb-1 block">
                    {t('relatedPersonLabel')}
                  </label>
                  <input
                    type="text"
                    value={person}
                    onChange={e => setPerson(e.target.value)}
                    placeholder={t('relatedPersonExample')}
                    className="lg-input"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)] mb-1 block">
                {t('extraNote')}
              </label>
              <input
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder={t('locationDetails')}
                className="lg-input"
              />
            </div>
          </div>
        </form>

        {/* Single Clear Footer Action */}
        <footer
          className="px-4 sm:px-5 pt-3 border-t border-[var(--glass-border-outer)] bg-[var(--glass-sheet)] space-y-2.5"
          style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }}
        >
          {submitError && (
            <p
              role="alert"
              className="px-3.5 py-2.5 rounded-2xl border text-[12.5px] font-medium"
              style={{
                background: 'color-mix(in srgb, var(--expense) 11%, transparent)',
                borderColor: 'color-mix(in srgb, var(--expense) 30%, transparent)',
                color: 'var(--expense)',
              }}
            >
              {submitError}
            </p>
          )}
          <button
            type="submit"
            form={formId}
            disabled={numAmount <= 0}
            className="lg-btn lg-btn-primary w-full py-3.5 text-[15px] font-bold disabled:opacity-45 disabled:pointer-events-none"
          >
            <Plus size={18} />
            <span>{ctaLabel}</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
