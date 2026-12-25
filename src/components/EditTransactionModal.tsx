import { confirmAction } from './Confirmation';
import { DateField } from './DateField';
import { IOSSelect } from './IOSSelect';
import { CategoryPicker } from './CategoryPicker';
import { categoryTypeFor } from '../services/categoryCatalog';
import { useDialogFocus } from '../hooks/useDialogFocus';
import React, { useState, useEffect, useId } from 'react';
import { Transaction, Account, Category, TransactionType, CategoryActions } from '../types';
import { X, Check, Trash2, AlertCircle, RotateCcw } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { GlassTabs } from '../ui/glass';

interface EditTransactionModalProps extends CategoryActions {
  transaction: Transaction | null;
  accounts: Account[];
  categories: Category[];
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string, updated: Partial<Transaction>) => void;
  onDelete: (id: string) => void;
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  transaction,
  accounts,
  categories,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  isOpen,
  onClose,
  onSave,
  onDelete,
}) => {
  const { t } = useLanguage();
  const formId = useId();

  const [type, setType] = useState<TransactionType>(transaction?.type || 'expense');
  const [amount, setAmount] = useState<string>(transaction?.amount.toString() || '');
  const [accountId, setAccountId] = useState<string>(transaction?.accountId || '');
  const [targetAccountId, setTargetAccountId] = useState<string>(
    transaction?.targetAccountId || accounts.find(a => a.id !== transaction?.accountId)?.id || ''
  );
  const [categoryId, setCategoryId] = useState<string>(transaction?.categoryId || '');
  const [date, setDate] = useState<string>(transaction?.date || '');
  const [description, setDescription] = useState<string>(transaction?.description || '');
  const [note, setNote] = useState<string>(transaction?.note || '');
  const [person, setPerson] = useState<string>(transaction?.person || '');
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (transaction) {
      setType(transaction.type);
      setAmount(transaction.amount.toString());
      setAccountId(transaction.accountId);
      setTargetAccountId(
        transaction.targetAccountId || accounts.find(a => a.id !== transaction.accountId)?.id || ''
      );
      setCategoryId(transaction.categoryId);
      setDate(transaction.date);
      setDescription(transaction.description);
      setNote(transaction.note || '');
      setPerson(transaction.person || '');
      setSubmitError('');
    }
  }, [transaction]);

  const requestClose = async () => {
    const dirty =
      transaction &&
      (type !== transaction.type ||
        Number(amount) !== transaction.amount ||
        accountId !== transaction.accountId ||
        categoryId !== transaction.categoryId ||
        date !== transaction.date ||
        description !== transaction.description ||
        note !== (transaction.note || '') ||
        person !== (transaction.person || '') ||
        (type === 'transfer' && targetAccountId !== transaction.targetAccountId));
    if (!dirty || (await confirmAction(t('discardTransactionDraft')))) onClose();
  };

  const dialogRef = useDialogFocus(isOpen, requestClose);
  if (!isOpen || !transaction) return null;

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
    setAmount((numAmount + delta).toString());
  };

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setCategoryId(categories.find(c => c.type === categoryTypeFor(nextType))?.id || '');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isSafeInteger(numAmount) || numAmount <= 0) return;
    if (
      type !== 'transfer' &&
      !categories.some(
        c =>
          c.id === categoryId &&
          (c.type === categoryTypeFor(type) ||
            (type === 'lend' && transaction.type === 'lend' && c.id === transaction.categoryId))
      )
    ) {
      setSubmitError(t('chooseCategory'));
      return;
    }

    try {
      onSave(transaction.id, {
        type,
        amount: numAmount,
        accountId,
        targetAccountId: type === 'transfer' ? targetAccountId : undefined,
        categoryId,
        date,
        description: description.trim() || t('transactions'),
        note: note.trim() || undefined,
        person: person.trim() || undefined,
      });
      onClose();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <div
      className="transaction-overlay fixed inset-0 z-50 flex items-end sm:items-center justify-center sm-dialog-backdrop p-2 sm:p-4 animate-fade-in"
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
        aria-label={t('editTransactionTitle')}
        className="transaction-dialog sm-dialog w-full sm:max-w-lg max-h-[92dvh] overflow-hidden flex flex-col animate-pop-in"
      >
        <div className="pt-3 sm:hidden">
          <div className="sm-sheet-grabber !mb-0 !mt-0" aria-hidden="true" />
        </div>

        <header className="silver-editor-toolbar flex items-center justify-between px-4 sm:px-5 pt-3 pb-2.5 border-b border-[var(--glass-border-outer)]">
          <div className="min-w-0">
            <h2 className="silver-editor-title !p-0 !m-0 text-[19px] sm:text-[20px] font-bold tracking-[-0.02em] text-[var(--fg)] flex items-center gap-2">
              <span className="sm-seal-dot" style={{ background: accentColor }} aria-hidden="true" />
              <span className="truncate">{t('editTransactionTitle')}</span>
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
            className="silver-round-button shrink-0"
            style={{ width: 36, height: 36 }}
          >
            <X size={18} />
          </button>
        </header>

        {/* Form Body */}
        <form
          id={formId}
          onSubmit={handleSave}
          className="silver-editor-form min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4 flex-1"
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

          {/* Type Selector Tabs */}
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

          {/* Hero Amount Well */}
          <div className="p-4 rounded-[22px] bg-[var(--glass-well)] border border-[var(--glass-border-outer)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                {t('amountVnd')}
              </span>
              {numAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount('0')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold hover:opacity-80 transition"
                  style={{ color: 'var(--expense)' }}
                >
                  <RotateCcw size={11} /> {t('clearAmount')}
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
                className="amount-input min-w-0 max-w-full text-center bg-transparent border-0 text-[clamp(28px,9vw,38px)] leading-none font-extrabold tracking-[-0.03em] tabular-nums focus:outline-none py-1"
                style={{
                  color: numAmount > 0 ? accentColor : 'var(--fg-muted)',
                  width: `${Math.max(2, (numAmount ? numAmount.toLocaleString('vi-VN') : '0').length)}ch`,
                }}
                required
              />
              <span
                className="shrink-0 text-[22px] font-bold pointer-events-none"
                style={{ color: numAmount > 0 ? accentColor : 'var(--fg-muted)' }}
              >
                ₫
              </span>
            </div>

            <div className="lg-carousel">
              {[50000, 100000, 200000, 500000, 1000000].map(val => (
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

          {/* Description */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)] block px-1">
              {t('contentDesc')}
            </label>
            <input
              type="text"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder={t('contentDescPlaceholder')}
              className="lg-input"
              required
            />
          </div>

          {/* Account, Category, Date, Person, Note */}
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
                      data-detail={acc.balance.toLocaleString('vi-VN') + ' ₫'}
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
                          data-detail={acc.balance.toLocaleString('vi-VN') + ' ₫'}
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
                    legacyCategoryId={transaction.categoryId}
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
                    placeholder={t('relatedPersonExample2')}
                    className="lg-input"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--fg-muted)] mb-1 block">
                {t('extraNote')}
              </label>
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder={t('locationDetails2')}
                rows={2}
                className="lg-input !h-auto py-2.5"
              />
            </div>
          </div>

          {/* Balance Reversal Information Box */}
          <div className="p-3 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)] flex items-start gap-2.5 text-[12px] text-[var(--fg-muted)]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--income)' }} />
            <div className="min-w-0">
              <p className="text-[var(--fg)] font-semibold">{t('preserveLedger')}</p>
              <p className="tabular-nums break-words mt-0.5">
                {t('preserveLedgerDesc', {
                  old: transaction.amount.toLocaleString('vi-VN'),
                  new: numAmount.toLocaleString('vi-VN'),
                })}
              </p>
            </div>
          </div>
        </form>

        {/* Footer Actions */}
        <footer
          className="dialog-footer px-4 sm:px-5 pt-3 border-t border-[var(--glass-border-outer)] bg-[var(--glass-sheet)] flex items-center justify-between gap-3"
          style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            type="button"
            className="silver-delete-button shrink-0"
            onClick={async () => {
              if (
                !(await confirmAction(
                  t('deleteTxDesc', { amount: transaction.amount.toLocaleString('vi-VN') }),
                  { title: t('confirmDeleteTx'), destructive: true }
                ))
              )
                return;
              try {
                onDelete(transaction.id);
                onClose();
              } catch (error) {
                setSubmitError(error instanceof Error ? error.message : String(error));
              }
            }}
          >
            <Trash2 size={17} />
            <span>{t('delete')}</span>
          </button>

          <button
            type="submit"
            form={formId}
            className="lg-btn lg-btn-primary flex-1 sm:flex-none px-5 py-2.5 text-[14px] font-bold"
          >
            <Check className="w-4 h-4" />
            <span>{t('saveChanges')}</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
