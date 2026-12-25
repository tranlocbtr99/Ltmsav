import React, { useMemo, useState } from 'react';
import {
  Plus,
  Landmark,
  CreditCard,
  PiggyBank,
  Banknote,
  Wallet,
  Trash2,
  SlidersHorizontal,
  Pencil,
  ArrowDownLeft,
  ArrowUpRight,
  Coins,
  ChevronLeft,
  ChevronRight,
  Rotate3D,
} from 'lucide-react';
import { Account, AccountType, DebtOrLoan, InvestmentHolding } from '../types';
import { summarizePortfolio } from '../services/portfolioCalc';
import { compareDebtStrategies, computeCreditCardUtilization } from '../services/debtOptimizer';
import { InvestmentsPanel } from '../components/InvestmentsPanel';
import { confirmAction } from '../components/Confirmation';
import { GlassButton, GlassPanel, GlassTabs, Sheet, formatCompact, formatVnd } from '../ui/glass';
import { CardEmvChip, EditorialBanner, IllustratedEmptyState } from '../ui/Artwork';

interface AssetsScreenProps {
  accounts: Account[];
  debts: DebtOrLoan[];
  investments: InvestmentHolding[];
  cloudApiBaseUrl?: string;
  assetsHidden: boolean;
  onViewAccount: (id: string) => void;
  onAddAccount: (acc: Omit<Account, 'id'>) => void;
  onEditAccount: (id: string, updates: Partial<Account>) => void;
  onAdjustBalance: (id: string, newBalance: number, reason: string) => void;
  onDeleteAccount: (id: string) => void;
  onAddDebtOrLoan: (item: Omit<DebtOrLoan, 'id' | 'createdAt' | 'status' | 'remainingAmount'>) => void;
  onRecordPayment: (id: string, amount: number) => void;
  onDeleteDebtOrLoan: (id: string) => void;
  onUpsertInvestment: (h: InvestmentHolding) => void;
  onDeleteInvestment: (id: string) => void;
  onToast: (msg: string) => void;
}

const ACC_LABEL: Record<AccountType, string> = {
  cash: 'Tiền mặt',
  bank: 'Ngân hàng',
  wallet: 'Ví điện tử',
  savings: 'Tiết kiệm',
  credit: 'Thẻ tín dụng',
};

const AccIcon: React.FC<{ type: AccountType }> = ({ type }) => {
  if (type === 'bank') return <Landmark size={17} />;
  if (type === 'savings') return <PiggyBank size={17} />;
  if (type === 'credit') return <CreditCard size={17} />;
  if (type === 'wallet') return <Wallet size={17} />;
  return <Banknote size={17} />;
};

export const AssetsScreen: React.FC<AssetsScreenProps> = ({
  accounts,
  debts,
  investments,
  cloudApiBaseUrl,
  assetsHidden,
  onViewAccount,
  onAddAccount,
  onEditAccount,
  onAdjustBalance,
  onDeleteAccount,
  onAddDebtOrLoan,
  onRecordPayment,
  onDeleteDebtOrLoan,
  onUpsertInvestment,
  onDeleteInvestment,
  onToast,
}) => {
  const [sub, setSub] = useState<'wallets' | 'invest' | 'debts'>('wallets');
  const [addAccOpen, setAddAccOpen] = useState(false);
  const [editAcc, setEditAcc] = useState<Account | null>(null);
  const [editAccName, setEditAccName] = useState('');
  const [editAccType, setEditAccType] = useState<AccountType>('bank');
  const [editAccLimit, setEditAccLimit] = useState('');
  const [adjustAcc, setAdjustAcc] = useState<Account | null>(null);
  const [adjustStr, setAdjustStr] = useState('');
  const [addDebtOpen, setAddDebtOpen] = useState(false);
  const [payDebt, setPayDebt] = useState<DebtOrLoan | null>(null);
  const [payAmtStr, setPayAmtStr] = useState('');
  const [cardIdx, setCardIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  // New Account form
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accBal, setAccBal] = useState('');
  const [accLimit, setAccLimit] = useState('');

  // New Debt/Loan form
  const [debtType, setDebtType] = useState<'debt' | 'loan'>('debt');
  const [debtPerson, setDebtPerson] = useState('');
  const [debtAmt, setDebtAmt] = useState('');
  const [debtAccountId, setDebtAccountId] = useState('');
  const [debtRate, setDebtRate] = useState('');
  const [debtDue, setDebtDue] = useState('');

  const activeAccounts = useMemo(() => accounts.filter(a => !a.deletedAt), [accounts]);
  const activeDebts = useMemo(() => debts.filter(d => !d.deletedAt && d.status === 'active'), [debts]);
  const creditUtils = useMemo(() => computeCreditCardUtilization(activeAccounts), [activeAccounts]);
  const debtCompare = useMemo(() => compareDebtStrategies(activeDebts, 3_000_000), [activeDebts]);

  const summary = useMemo(() => {
    const cash = activeAccounts.filter(a => a.balance > 0).reduce((s, a) => s + a.balance, 0);
    const creditDebt = activeAccounts.filter(a => a.type === 'credit' && a.balance < 0).reduce((s, a) => s + Math.abs(a.balance), 0);
    const otherDebt = activeDebts.filter(d => d.type === 'debt' && !d.linkedAccountId).reduce((s, d) => s + d.remainingAmount, 0);
    const loans = activeDebts.filter(d => d.type === 'loan').reduce((s, d) => s + d.remainingAmount, 0);
    const investVal = summarizePortfolio(investments).totalMarketValueVnd;
    return { netWorth: cash + investVal + loans - creditDebt - otherDebt, totalDebt: creditDebt + otherDebt, investVal };
  }, [activeAccounts, activeDebts, investments]);

  const submitAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const balance = Number(accBal.replace(/[^\d-]/g, '')) || 0;
    const creditLimit = accType === 'credit' ? Number(accLimit.replace(/[^\d]/g, '')) || undefined : undefined;
    if (!accName.trim()) { onToast('Nhập tên ví/tài khoản.'); return; }
    onAddAccount({
      name: accName.trim(),
      type: accType,
      balance,
      creditLimit,
      currency: 'VND',
      iconName: accType === 'bank' ? 'Landmark' : accType === 'savings' ? 'PiggyBank' : accType === 'credit' ? 'CreditCard' : 'Wallet',
      color: accType === 'savings' ? '#8B5CF6' : accType === 'bank' ? '#0EA5E9' : '#10B981',
    });
    setAccName(''); setAccBal(''); setAccLimit(''); setAddAccOpen(false);
  };

  const openEditAccount = (acc: Account) => {
    setEditAcc(acc);
    setEditAccName(acc.name);
    setEditAccType(acc.type);
    setEditAccLimit(acc.creditLimit ? String(acc.creditLimit) : '');
  };

  const submitEditAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAcc) return;
    if (!editAccName.trim()) { onToast('Nhập tên ví/tài khoản.'); return; }
    const creditLimit = editAccType === 'credit' ? Number(editAccLimit.replace(/[^\d]/g, '')) || undefined : undefined;
    onEditAccount(editAcc.id, {
      name: editAccName.trim(),
      type: editAccType,
      creditLimit,
    });
    setEditAcc(null);
  };

  const openPayDebt = (d: DebtOrLoan) => {
    setPayDebt(d);
    setPayAmtStr('');
  };

  const submitDebtPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payDebt) return;
    const amt = Number(payAmtStr.replace(/[^\d]/g, '')) || 0;
    if (amt <= 0) { onToast('Nhập số tiền thanh toán hợp lệ.'); return; }
    if (amt > payDebt.remainingAmount) {
      onToast(`Số tiền vượt quá số còn lại (${formatVnd(payDebt.remainingAmount)}).`);
      return;
    }
    onRecordPayment(payDebt.id, amt);
    setPayDebt(null);
    setPayAmtStr('');
  };

  const submitDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(debtAmt.replace(/[^\d]/g, '')) || 0;
    const resolvedAccountId =
      activeAccounts.find(a => a.id === debtAccountId)?.id || activeAccounts[0]?.id || '';
    if (!resolvedAccountId) {
      onToast('Hãy tạo ít nhất 1 ví trước khi ghi nhận công nợ.');
      return;
    }
    if (!debtPerson.trim() || amount <= 0) { onToast('Nhập tên và số tiền hợp lệ.'); return; }
    try {
      onAddDebtOrLoan({
        type: debtType,
        person: debtPerson.trim(),
        amount,
        accountId: resolvedAccountId,
        interestRate: debtRate ? Number(debtRate.replace(',', '.')) : undefined,
        dueDate: debtDue || undefined,
      });
      setDebtPerson(''); setDebtAmt(''); setDebtRate(''); setDebtDue(''); setAddDebtOpen(false);
    } catch (err: any) {
      onToast(err?.message || 'Không thể lưu khoản mục này.');
    }
  };

  const handleConfirmDeleteAccount = async (acc: Account) => {
    const ok = await confirmAction(`Xóa ví "${acc.name}"?`, {
      destructive: true,
      title: 'Xóa tài khoản',
      confirmLabel: 'Xóa ví',
    });
    if (ok) onDeleteAccount(acc.id);
  };

  return (
    <div className="space-y-4 lg-enter">
      <div className="flex items-center justify-between pt-1">
        <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--fg)]">Tài sản</h1>
        <GlassButton variant="primary" size="sm" onClick={() => (sub === 'debts' ? setAddDebtOpen(true) : setAddAccOpen(true))}>
          <Plus size={15} /> {sub === 'debts' ? 'Thêm nợ/vay' : 'Thêm ví'}
        </GlassButton>
      </div>

      {/* Clear Glass Net Worth Hero */}
      <GlassPanel>
        <div className="p-4">
          <span className="text-[12px] font-medium text-[var(--fg-muted)]">Tài sản ròng</span>
          <div className="text-[clamp(1.625rem,7vw,1.875rem)] font-extrabold tracking-[-0.03em] text-[var(--fg)] tabular-nums mt-0.5 truncate">
            {formatVnd(summary.netWorth, assetsHidden)}
          </div>
        </div>
        <div className="grid grid-cols-2 lg-divide-x border-t border-[var(--glass-border-outer)]">
          <div className="px-4 py-3 min-w-0">
            <span className="text-[11px] text-[var(--fg-muted)]">Đầu tư (CP/Vàng)</span>
            <div className="text-[14px] font-bold tabular-nums text-[var(--fg)] truncate">{formatVnd(summary.investVal, assetsHidden)}</div>
          </div>
          <div className="px-4 py-3 min-w-0">
            <span className="text-[11px] text-[var(--fg-muted)]">Tổng nợ phải trả</span>
            <div className="text-[14px] font-bold tabular-nums truncate" style={{ color: 'var(--expense)' }}>
              {formatVnd(summary.totalDebt, assetsHidden)}
            </div>
          </div>
        </div>
      </GlassPanel>

      <GlassTabs
        ariaLabel="Phân mục tài sản"
        value={sub}
        onChange={setSub}
        options={[
          { value: 'wallets', label: `Ví (${activeAccounts.length})` },
          { value: 'invest', label: investments.length ? `Đầu tư (${investments.length})` : 'Đầu tư' },
          { value: 'debts', label: activeDebts.length ? `Nợ & Vay (${activeDebts.length})` : 'Nợ & Vay' },
        ]}
      />

      {sub === 'wallets' && (
        <div className="space-y-3">
          {/* LustreWallet Interactive Stacked / Flippable Card Deck */}
          {activeAccounts.length > 0 && (() => {
            const safeIdx = cardIdx % activeAccounts.length;
            const currentAcc = activeAccounts[safeIdx];
            const cardGrads: Record<AccountType, string> = {
              bank: 'linear-gradient(135deg, #0369a1, #1d4ed8 58%, #38bdf8)',
              cash: 'linear-gradient(135deg, #047857, #059669 58%, #34d399)',
              savings: 'linear-gradient(135deg, #6d28d9, #7c3aed 58%, #c084fc)',
              wallet: 'linear-gradient(135deg, #be185d, #db2777 58%, #fb7185)',
              credit: 'linear-gradient(135deg, #0f172a, #1e293b 58%, #475569)',
            };
            const shiftCard = (step: number) => {
              setCardIdx(i => (i + step + activeAccounts.length) % activeAccounts.length);
              setCardFlipped(false);
            };
            return (
              <div className="space-y-2">
                <div className="fg-lustre-stage">
                  <div
                    className="fg-lustre-stack"
                    onPointerMove={(e) => {
                      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
                      const el = e.currentTarget;
                      const r = el.getBoundingClientRect();
                      el.style.setProperty('--foil', `${(100 * (e.clientX - r.left)) / r.width}%`);
                      el.style.setProperty('--tilt', `${((e.clientX - r.left - r.width / 2) / r.width) * 5}deg`);
                    }}
                    onPointerLeave={(e) => e.currentTarget.style.setProperty('--tilt', '0deg')}
                  >
                    {activeAccounts.slice(0, 3).map((_, k) => {
                      if (k === 0) return null;
                      const ghostAcc = activeAccounts[(safeIdx + k) % activeAccounts.length];
                      return (
                        <div
                          key={ghostAcc.id}
                          className="fg-lustre-ghost"
                          style={{
                            zIndex: 3 - k,
                            transform: `translateY(${-k * 10}px) scale(${1 - k * 0.05})`,
                            background: cardGrads[ghostAcc.type] || cardGrads.bank,
                            opacity: 0.72 - k * 0.16,
                          }}
                        />
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setCardFlipped(f => !f)}
                      aria-label={`Lật thẻ ${currentAcc.name}`}
                      aria-pressed={cardFlipped}
                      className="fg-lustre-flip w-full h-full text-left text-white"
                      style={{ zIndex: 4, ['--flip' as any]: cardFlipped ? 1 : 0 }}
                    >
                      <div className="fg-lustre-face overflow-hidden" style={{ background: cardGrads[currentAcc.type] || cardGrads.bank }}>
                        <img
                          src="/illustrations/card-mesh-pattern.svg"
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover opacity-30 mix-blend-screen pointer-events-none"
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <CardEmvChip className="h-5" />
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-white/85">
                            <Rotate3D size={14} /> Chạm để lật
                          </span>
                        </div>
                        <div className="relative z-10">
                          <p className="text-[12.5px] font-semibold text-white/90 truncate">{currentAcc.name} · {ACC_LABEL[currentAcc.type]}</p>
                          <p className="text-[26px] font-extrabold tracking-tight tabular-nums mt-0.5 truncate">
                            {formatVnd(currentAcc.balance, assetsHidden)}
                          </p>
                        </div>
                        <div className="relative z-10 flex items-center justify-between text-[11px] font-medium text-white/85 tabular-nums">
                          <span>{currentAcc.bankName || currentAcc.currency || 'VND'}</span>
                          <span>{currentAcc.accountNumber ? `•••• ${currentAcc.accountNumber.slice(-4)}` : `${safeIdx + 1}/${activeAccounts.length}`}</span>
                        </div>
                      </div>
                      <div className="fg-lustre-face fg-lustre-back" style={{ background: 'linear-gradient(135deg, #0f172a, #1e293b)' }}>
                        <div className="flex items-center justify-between text-[11.5px] font-bold text-white/85">
                          <span>Chi tiết · {currentAcc.name}</span>
                          <Rotate3D size={14} />
                        </div>
                        <div className="space-y-1 text-[12px] text-white/90 tabular-nums">
                          {currentAcc.bankName && <p>Ngân hàng: <strong>{currentAcc.bankName}</strong></p>}
                          {currentAcc.accountNumber && <p>Số TK: <strong>{currentAcc.accountNumber}</strong></p>}
                          {currentAcc.type === 'credit' && (
                            <>
                              {currentAcc.creditLimit && <p>Hạn mức: <strong>{formatVnd(currentAcc.creditLimit, assetsHidden)}</strong></p>}
                              <p>Sao kê: ngày {currentAcc.statementDay || '—'} · Hạn trả: ngày {currentAcc.paymentDueDay || '—'}</p>
                            </>
                          )}
                          {currentAcc.type === 'savings' && (
                            <>
                              <p>Lãi suất: <strong>{currentAcc.interestRate || 0}%/năm</strong> · Kỳ hạn: {currentAcc.termMonths || '—'} tháng</p>
                              {currentAcc.maturityDate && <p>Đáo hạn: <strong>{currentAcc.maturityDate}</strong></p>}
                            </>
                          )}
                          {currentAcc.type !== 'credit' && currentAcc.type !== 'savings' && !currentAcc.accountNumber && (
                            <p className="text-white/75">Bấm "Chỉnh sửa" bên dưới để thêm tên ngân hàng & 4 số cuối giúp tự khớp thông báo.</p>
                          )}
                        </div>
                        <span className="text-[10.5px] text-white/60">LTMsav · Lustre Wallet</span>
                      </div>
                    </button>
                  </div>
                </div>
                {activeAccounts.length > 1 && (
                  <div className="flex items-center justify-center gap-3">
                    <GlassButton size="sm" onClick={() => shiftCard(-1)} aria-label="Thẻ trước">
                      <ChevronLeft size={14} />
                    </GlassButton>
                    <span className="text-[11.5px] font-semibold text-[var(--fg-muted)] tabular-nums">
                      {safeIdx + 1} / {activeAccounts.length}
                    </span>
                    <GlassButton size="sm" onClick={() => shiftCard(1)} aria-label="Thẻ sau">
                      <ChevronRight size={14} />
                    </GlassButton>
                  </div>
                )}
              </div>
            );
          })()}

          {creditUtils.length > 0 && (
            <GlassPanel padded className="space-y-2">
              <p className="text-[12.5px] font-bold text-[var(--fg)]">Hạn mức thẻ tín dụng</p>
              {creditUtils.map(c => (
                <div key={c.accountId} className="space-y-1">
                  <div className="flex justify-between text-[12px]">
                    <span className="font-semibold text-[var(--fg)]">{c.name}</span>
                    <span className="tabular-nums text-[var(--fg-muted)]">{c.utilizationPercent}% · còn {formatVnd(c.availableLimit, assetsHidden)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--glass-well)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, c.utilizationPercent)}%`, background: c.status === 'high' ? 'var(--expense)' : c.status === 'caution' ? 'var(--warning)' : 'var(--income)' }}
                    />
                  </div>
                </div>
              ))}
            </GlassPanel>
          )}

          {activeAccounts.length === 0 ? (
            <IllustratedEmptyState
              imageSrc="/illustrations/payment-banner.svg"
              title="Chưa có ví hoặc tài khoản"
              description="Thêm ví tiền mặt, ngân hàng hoặc thẻ tín dụng để bắt đầu quản lý tài sản."
              action={<GlassButton variant="primary" size="sm" onClick={() => setAddAccOpen(true)}>Tạo tài khoản đầu tiên</GlassButton>}
            />
          ) : (
            <GlassPanel divided>
              {activeAccounts.map(acc => (
                <div key={acc.id} className="px-4 py-3 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => onViewAccount(acc.id)}
                    className="flex items-center gap-3 w-full text-left"
                    aria-label={`Xem giao dịch ví ${acc.name}`}
                  >
                    <div className="w-9 h-9 rounded-2xl bg-[var(--glass-well)] flex items-center justify-center text-[var(--accent)] shrink-0">
                      <AccIcon type={acc.type} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14.5px] font-semibold text-[var(--fg)] truncate">{acc.name}</div>
                      <div className="text-[12px] text-[var(--fg-muted)] truncate mt-0.5">
                        {ACC_LABEL[acc.type]}
                        {acc.type === 'credit' && acc.creditLimit ? ` · Hạn mức ${formatCompact(acc.creditLimit, assetsHidden)}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="text-[14.5px] font-bold tabular-nums text-[var(--fg)]">
                        {formatVnd(acc.balance, assetsHidden)}
                      </span>
                    </div>
                  </button>
                  <div className="flex items-center justify-end gap-1.5">
                    <GlassButton
                      size="sm"
                      aria-label={`Sửa thông tin ${acc.name}`}
                      onClick={() => openEditAccount(acc)}
                    >
                      <Pencil size={13} /> Sửa
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      aria-label={`Điều chỉnh số dư ${acc.name}`}
                      onClick={() => { setAdjustAcc(acc); setAdjustStr(String(acc.balance)); }}
                    >
                      <SlidersHorizontal size={13} /> Số dư
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      variant="danger"
                      aria-label={`Xóa ${acc.name}`}
                      onClick={() => void handleConfirmDeleteAccount(acc)}
                      className="!px-2.5"
                    >
                      <Trash2 size={14} />
                    </GlassButton>
                  </div>
                </div>
              ))}
            </GlassPanel>
          )}
        </div>
      )}

      {sub === 'invest' && (
        <InvestmentsPanel
          holdings={investments}
          cloudApiBaseUrl={cloudApiBaseUrl}
          onUpsert={onUpsertInvestment}
          onDelete={onDeleteInvestment}
          onToast={onToast}
        />
      )}

      {sub === 'debts' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <EditorialBanner
              imageSrc="/illustrations/debt-banner.svg"
              eyebrow="Nghĩa vụ"
              title="Sổ nợ"
              accent="linear-gradient(135deg, #881337, #e11d48)"
            />
            <EditorialBanner
              imageSrc="/illustrations/loan-banner.svg"
              eyebrow="Phải thu"
              title="Cho vay"
              accent="linear-gradient(135deg, #065f46, #059669)"
            />
          </div>
          {debtCompare.interestSavedByAvalancheVnd > 0 && (
            <GlassPanel padded>
              <p className="text-[12.5px] font-bold text-[var(--accent)]">Chiến lược trả nợ tối ưu (Avalanche)</p>
              <p className="text-[12px] text-[var(--fg-muted)] mt-0.5">
                Ưu tiên trả lãi suất cao trước giúp tiết kiệm <strong>{formatVnd(debtCompare.interestSavedByAvalancheVnd)}</strong> tiền lãi (dự kiến sạch nợ sau {debtCompare.avalanche.monthsToDebtFree} tháng).
              </p>
            </GlassPanel>
          )}
          {activeDebts.length === 0 ? (
            <IllustratedEmptyState
              imageSrc="/illustrations/empty-debts.svg"
              title="Không có khoản nợ hay cho vay nào"
              description="Ghi lại khoản vay, thẻ tín dụng hoặc mua trả góp để LTMsav đưa vào dự báo dòng tiền."
              action={<GlassButton variant="primary" size="sm" onClick={() => setAddDebtOpen(true)}>Ghi nhận nợ / cho vay</GlassButton>}
            />
          ) : (
            <GlassPanel divided>
              {activeDebts.map(d => (
                <div key={d.id} className="px-4 py-3 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-9 h-9 rounded-2xl bg-[var(--glass-well)] flex items-center justify-center shrink-0"
                      style={{ color: d.type === 'loan' ? 'var(--income)' : 'var(--expense)' }}
                    >
                      {d.type === 'loan' ? <ArrowUpRight size={17} /> : <ArrowDownLeft size={17} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14.5px] font-semibold text-[var(--fg)] truncate">{d.person}</div>
                      <div className="text-[12px] text-[var(--fg-muted)] truncate mt-0.5">
                        {d.type === 'loan' ? 'Cho vay' : 'Nợ phải trả'}
                        {d.interestRate ? ` · ${d.interestRate}%/năm` : ''}
                        {d.dueDate ? ` · Hạn ${d.dueDate}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div
                        className="text-[14.5px] font-bold tabular-nums"
                        style={{ color: d.type === 'loan' ? 'var(--income)' : 'var(--expense)' }}
                      >
                        {formatVnd(d.remainingAmount, assetsHidden)}
                      </div>
                      {d.remainingAmount < d.amount && (
                        <div className="text-[11px] text-[var(--fg-muted)] tabular-nums">
                          / {formatCompact(d.amount, assetsHidden)}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <GlassButton size="sm" onClick={() => openPayDebt(d)}>
                      <Coins size={13} /> Trả 1 phần
                    </GlassButton>
                    <GlassButton size="sm" variant="primary" onClick={() => onRecordPayment(d.id, d.remainingAmount)}>
                      Tất toán
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      variant="danger"
                      onClick={() => onDeleteDebtOrLoan(d.id)}
                      aria-label={`Xóa ${d.person}`}
                      className="!px-2.5"
                    >
                      <Trash2 size={14} />
                    </GlassButton>
                  </div>
                </div>
              ))}
            </GlassPanel>
          )}
        </div>
      )}

      {/* Add Account Sheet */}
      <Sheet open={addAccOpen} title="Thêm ví / Tài khoản" onClose={() => setAddAccOpen(false)}>
        <form onSubmit={submitAccount} className="space-y-3">
          <select value={accType} onChange={e => setAccType(e.target.value as AccountType)} className="lg-input">
            <option value="bank">Ngân hàng</option>
            <option value="cash">Tiền mặt</option>
            <option value="wallet">Ví điện tử</option>
            <option value="savings">Sổ tiết kiệm</option>
            <option value="credit">Thẻ tín dụng</option>
          </select>
          <input value={accName} onChange={e => setAccName(e.target.value)} placeholder="Tên tài khoản (VD: MB Bank, Tiền mặt)" className="lg-input" />
          <input value={accBal} onChange={e => setAccBal(e.target.value)} inputMode="numeric" placeholder="Số dư hiện tại (VND)" className="lg-input" />
          {accType === 'credit' && (
            <input value={accLimit} onChange={e => setAccLimit(e.target.value)} inputMode="numeric" placeholder="Hạn mức tín dụng (VND)" className="lg-input" />
          )}
          <GlassButton type="submit" variant="primary" className="w-full">Lưu tài khoản</GlassButton>
        </form>
      </Sheet>

      {/* Edit Account Sheet */}
      <Sheet open={!!editAcc} title={`Sửa ví: ${editAcc?.name || ''}`} onClose={() => setEditAcc(null)}>
        <form onSubmit={submitEditAccount} className="space-y-3">
          <select value={editAccType} onChange={e => setEditAccType(e.target.value as AccountType)} className="lg-input">
            <option value="bank">Ngân hàng</option>
            <option value="cash">Tiền mặt</option>
            <option value="wallet">Ví điện tử</option>
            <option value="savings">Sổ tiết kiệm</option>
            <option value="credit">Thẻ tín dụng</option>
          </select>
          <input value={editAccName} onChange={e => setEditAccName(e.target.value)} placeholder="Tên tài khoản" className="lg-input" />
          {editAccType === 'credit' && (
            <input value={editAccLimit} onChange={e => setEditAccLimit(e.target.value)} inputMode="numeric" placeholder="Hạn mức tín dụng (VND)" className="lg-input" />
          )}
          <GlassButton type="submit" variant="primary" className="w-full">Lưu thay đổi</GlassButton>
        </form>
      </Sheet>

      {/* Adjust Balance Sheet */}
      <Sheet open={!!adjustAcc} title={`Điều chỉnh: ${adjustAcc?.name || ''}`} onClose={() => setAdjustAcc(null)}>
        <form
          onSubmit={e => {
            e.preventDefault();
            if (!adjustAcc) return;
            const n = Number(adjustStr.replace(/[^\d-]/g, ''));
            if (!Number.isFinite(n)) return;
            onAdjustBalance(adjustAcc.id, n, 'Điều chỉnh thủ công');
            setAdjustAcc(null);
          }}
          className="space-y-3"
        >
          <input value={adjustStr} onChange={e => setAdjustStr(e.target.value)} inputMode="numeric" placeholder="Số dư thực tế mới (VND)" className="lg-input" />
          <GlassButton type="submit" variant="primary" className="w-full">Cập nhật số dư</GlassButton>
        </form>
      </Sheet>

      {/* Partial Debt Payment Sheet */}
      <Sheet
        open={!!payDebt}
        title={payDebt ? `${payDebt.type === 'loan' ? 'Thu hồi' : 'Trả nợ'}: ${payDebt.person}` : ''}
        onClose={() => setPayDebt(null)}
      >
        {payDebt && (
          <form onSubmit={submitDebtPayment} className="space-y-3">
            <p className="text-[12.5px] text-[var(--fg-muted)]">
              Còn lại: <strong className="text-[var(--fg)] tabular-nums">{formatVnd(payDebt.remainingAmount, assetsHidden)}</strong>
            </p>
            <input
              value={payAmtStr}
              onChange={e => setPayAmtStr(e.target.value)}
              inputMode="numeric"
              placeholder="Số tiền thanh toán (VND)"
              className="lg-input"
            />
            <div className="grid grid-cols-3 gap-2">
              {[0.25, 0.5, 1].map(ratio => (
                <GlassButton
                  key={ratio}
                  size="sm"
                  onClick={() => setPayAmtStr(String(Math.round(payDebt.remainingAmount * ratio)))}
                >
                  {ratio === 1 ? 'Tất cả' : `${Math.round(ratio * 100)}%`}
                </GlassButton>
              ))}
            </div>
            <GlassButton type="submit" variant="primary" className="w-full">Xác nhận thanh toán</GlassButton>
          </form>
        )}
      </Sheet>

      {/* Add Debt/Loan Sheet */}
      <Sheet open={addDebtOpen} title="Ghi nhận Nợ / Cho vay" onClose={() => setAddDebtOpen(false)}>
        <form onSubmit={submitDebt} className="space-y-3">
          <GlassTabs
            ariaLabel="Loại công nợ"
            value={debtType}
            onChange={setDebtType}
            options={[
              { value: 'debt', label: 'Khoản nợ phải trả' },
              { value: 'loan', label: 'Cho người khác vay' },
            ]}
          />
          <input value={debtPerson} onChange={e => setDebtPerson(e.target.value)} placeholder="Tên người / Ngân hàng" className="lg-input" />
          <input value={debtAmt} onChange={e => setDebtAmt(e.target.value)} inputMode="numeric" placeholder="Số tiền (VND)" className="lg-input" />
          {activeAccounts.length > 0 ? (
            <select
              value={debtAccountId || activeAccounts[0]?.id || ''}
              onChange={e => setDebtAccountId(e.target.value)}
              aria-label="Chọn ví liên kết"
              className="lg-input"
            >
              {activeAccounts.map(a => (
                <option key={a.id} value={a.id}>{a.name} ({ACC_LABEL[a.type]})</option>
              ))}
            </select>
          ) : (
            <p className="text-[12px] text-[var(--expense)]">
              Chưa có ví nào. Hãy tạo ít nhất 1 ví trước khi ghi nhận công nợ.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <input value={debtRate} onChange={e => setDebtRate(e.target.value)} inputMode="decimal" placeholder="Lãi suất %/năm" className="lg-input" />
            <input value={debtDue} onChange={e => setDebtDue(e.target.value)} type="date" className="lg-input" />
          </div>
          <GlassButton type="submit" variant="primary" className="w-full">Lưu khoản mục</GlassButton>
        </form>
      </Sheet>
    </div>
  );
};
