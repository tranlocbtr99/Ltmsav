import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Plus,
  Sparkles,
  BellRing,
  Wallet,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';
import { Account, Category, InvestmentHolding, SavingsGoal, SavingsPetState, Transaction } from '../types';
import { summarizePortfolio } from '../services/portfolioCalc';
import { DynamicIcon } from '../components/DynamicIcon';
import { SavingsPetMiniCard } from '../components/SavingsPetHabitat';
import { GlassPanel, GlassTabs, Row, SectionLabel, formatCompact, formatVnd } from '../ui/glass';
import { EditorialHeroCard, IllustratedEmptyState, MetalBankCard, ScenicForecastCard } from '../ui/Artwork';
import { ScreenId } from '../ui/Shell';

type Period = 'd' | 'w' | 'm' | 'q' | 'y';

interface CashflowBucket {
  key: string;
  tickLabel: string;
  fullLabel: string;
  showTick: boolean;
  income: number;
  expense: number;
}

const SHORT_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDayMonth(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function parseTxLocalDateKey(dateStr: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(dateStr);
  if (m) return m[1];
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? '' : localDateKey(parsed);
}

function parseTxHour(tx: Transaction, todayKey: string): number {
  const timeMatch = /T(\d{2}):\d{2}/.exec(tx.date);
  if (timeMatch) return Math.min(23, Math.max(0, Number(timeMatch[1])));
  if (tx.createdAt) {
    const created = new Date(tx.createdAt);
    if (!Number.isNaN(created.getTime()) && localDateKey(created) === todayKey) {
      return created.getHours();
    }
  }
  return 12;
}

interface HomeScreenProps {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  investments: InvestmentHolding[];
  savingsGoals?: SavingsGoal[];
  savingsPet?: SavingsPetState;
  pendingBankCount: number;
  forecastMinBalance?: number;
  forecastAlertCount?: number;
  forecastSeries?: number[];
  assetsHidden: boolean;
  onToggleHidden: () => void;
  onOpenAdd: () => void;
  onSelectTx: (tx: Transaction) => void;
  onNavigate: (id: ScreenId) => void;
  onOpenPending: () => void;
  onOpenPet?: () => void;
  onQuickFeedPet?: (amount: number) => void;
}



export const HomeScreen: React.FC<HomeScreenProps> = ({
  accounts,
  categories,
  transactions,
  investments,
  savingsGoals = [],
  savingsPet,
  pendingBankCount,
  forecastMinBalance,
  forecastAlertCount = 0,
  forecastSeries,
  assetsHidden,
  onToggleHidden,
  onOpenAdd,
  onSelectTx,
  onNavigate,
  onOpenPending,
  onOpenPet,
  onQuickFeedPet,
}) => {
  const [period, setPeriod] = useState<Period>('m');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [barsReady, setBarsReady] = useState(true);
  const prevPeriodRef = useRef<Period>(period);

  useEffect(() => {
    if (prevPeriodRef.current === period) return;
    prevPeriodRef.current = period;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setBarsReady(true);
      return;
    }
    setBarsReady(false);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setBarsReady(true));
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [period]);

  const activeAccounts = useMemo(() => accounts.filter(a => !a.deletedAt), [accounts]);

  const balances = useMemo(() => {
    let total = 0;
    let savings = 0;
    for (const a of activeAccounts) {
      total += a.balance;
      if (a.type === 'savings') savings += a.balance;
    }
    const investVal = summarizePortfolio(investments).totalMarketValueVnd;
    return { total, savings, available: total - savings, investVal };
  }, [activeAccounts, investments]);

  const monthStats = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let income = 0;
    let expense = 0;
    for (const tx of transactions) {
      if (tx.deletedAt || !tx.date.startsWith(ym)) continue;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    return { income, expense };
  }, [transactions]);

  const chartSeries = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayKey = localDateKey(todayStart);
    const activeTx = transactions.filter(tx => !tx.deletedAt && (tx.type === 'income' || tx.type === 'expense'));
    const buckets: CashflowBucket[] = [];

    if (period === 'd') {
      const slots = [0, 4, 8, 12, 16, 20];
      for (const h of slots) {
        buckets.push({
          key: `h_${h}`,
          tickLabel: `${h}h`,
          fullLabel: `${h}h–${h + 4}h hôm nay`,
          showTick: true,
          income: 0,
          expense: 0,
        });
      }
      for (const tx of activeTx) {
        if (parseTxLocalDateKey(tx.date) !== todayKey) continue;
        const slotIdx = Math.min(5, Math.floor(parseTxHour(tx, todayKey) / 4));
        if (tx.type === 'income') buckets[slotIdx].income += tx.amount;
        else buckets[slotIdx].expense += tx.amount;
      }
    } else if (period === 'w' || period === 'm') {
      const count = period === 'w' ? 7 : 30;
      const tickIndices = period === 'w' ? new Set([0, 1, 2, 3, 4, 5, 6]) : new Set([0, 7, 14, 21, 29]);
      const byKey = new Map<string, CashflowBucket>();
      for (let i = count - 1; i >= 0; i--) {
        const d = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - i);
        const key = localDateKey(d);
        const idx = count - 1 - i;
        const dm = formatDayMonth(d);
        const bucket: CashflowBucket = {
          key,
          tickLabel: period === 'w' ? SHORT_WEEKDAYS[d.getDay()] : dm,
          fullLabel: i === 0 ? `Hôm nay (${dm})` : `${SHORT_WEEKDAYS[d.getDay()]}, ${dm}`,
          showTick: tickIndices.has(idx),
          income: 0,
          expense: 0,
        };
        buckets.push(bucket);
        byKey.set(key, bucket);
      }
      for (const tx of activeTx) {
        const b = byKey.get(parseTxLocalDateKey(tx.date));
        if (!b) continue;
        if (tx.type === 'income') b.income += tx.amount;
        else b.expense += tx.amount;
      }
    } else if (period === 'q') {
      const weekCount = 13;
      const tickIndices = new Set([0, 3, 6, 9, 12]);
      const ranges: { startKey: string; endKey: string; bucket: CashflowBucket }[] = [];
      for (let w = weekCount - 1; w >= 0; w--) {
        const end = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate() - w * 7);
        const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6);
        const idx = weekCount - 1 - w;
        const bucket: CashflowBucket = {
          key: `w_${idx}`,
          tickLabel: formatDayMonth(start),
          fullLabel: `${formatDayMonth(start)} – ${formatDayMonth(end)}`,
          showTick: tickIndices.has(idx),
          income: 0,
          expense: 0,
        };
        buckets.push(bucket);
        ranges.push({ startKey: localDateKey(start), endKey: localDateKey(end), bucket });
      }
      for (const tx of activeTx) {
        const k = parseTxLocalDateKey(tx.date);
        if (!k) continue;
        for (const r of ranges) {
          if (k >= r.startKey && k <= r.endKey) {
            if (tx.type === 'income') r.bucket.income += tx.amount;
            else r.bucket.expense += tx.amount;
            break;
          }
        }
      }
    } else {
      const byYm = new Map<string, CashflowBucket>();
      for (let m = 11; m >= 0; m--) {
        const d = new Date(todayStart.getFullYear(), todayStart.getMonth() - m, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const monthNum = d.getMonth() + 1;
        const bucket: CashflowBucket = {
          key: ym,
          tickLabel: `T${monthNum}`,
          fullLabel: `Tháng ${monthNum}/${d.getFullYear()}`,
          showTick: true,
          income: 0,
          expense: 0,
        };
        buckets.push(bucket);
        byYm.set(ym, bucket);
      }
      for (const tx of activeTx) {
        const ym = parseTxLocalDateKey(tx.date).slice(0, 7);
        const b = byYm.get(ym);
        if (!b) continue;
        if (tx.type === 'income') b.income += tx.amount;
        else b.expense += tx.amount;
      }
    }

    const maxVal = Math.max(0, ...buckets.flatMap(b => [b.income, b.expense]));
    return {
      buckets,
      maxVal,
      totalInc: buckets.reduce((s, b) => s + b.income, 0),
      totalExp: buckets.reduce((s, b) => s + b.expense, 0),
    };
  }, [transactions, period]);

  const activeBucket =
    selectedIdx !== null && selectedIdx >= 0 && selectedIdx < chartSeries.buckets.length
      ? chartSeries.buckets[selectedIdx]
      : null;

  const recentTx = useMemo(
    () => [...transactions].filter(t => !t.deletedAt).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
    [transactions]
  );

  const catMap = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);

  return (
    <div className="space-y-4 lg-enter">
      {/* 0. AeroIsland Floating Alert Pill for Pending Bank Notifications */}
      {pendingBankCount > 0 && (
        <button
          type="button"
          onClick={onOpenPending}
          className="fg-island"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <span
              className="w-6 h-6 rounded-full text-white flex items-center justify-center shrink-0"
              style={{ background: 'var(--expense)' }}
            >
              <BellRing size={13} />
            </span>
            <span className="text-[12.5px] font-bold truncate">
              {pendingBankCount} biến động ngân hàng chờ duyệt
            </span>
          </span>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/15 shrink-0">
            Duyệt →
          </span>
        </button>
      )}

      {/* 1. Grand Luxury Wealth Hero Stage */}
      <EditorialHeroCard className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-white/82">
              Số dư khả dụng
            </p>
            {monthStats.income > 0 && !assetsHidden && (
              <span className="px-2 py-0.5 rounded-full bg-white/16 border border-white/28 backdrop-blur-md text-[10px] font-bold text-white tabular-nums">
                Tiết kiệm {Math.max(0, Math.round(((monthStats.income - monthStats.expense) / monthStats.income) * 100))}%
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleHidden}
            aria-label={assetsHidden ? 'Hiện số dư' : 'Ẩn số dư'}
            className="w-8 h-8 rounded-full bg-white/16 hover:bg-white/26 border border-white/28 backdrop-blur-md flex items-center justify-center text-white shrink-0 fg-press"
          >
            {assetsHidden ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>

        <div>
          <div className="text-[clamp(2rem,9vw,2.55rem)] leading-[1.06] font-extrabold tracking-[-0.04em] text-white tabular-nums truncate drop-shadow-[0_3px_10px_rgba(0,0,0,0.45)]">
            {formatVnd(balances.available, assetsHidden)}
          </div>
          {balances.investVal > 0 && (
            <p className="text-[11.5px] font-semibold text-white/82 tabular-nums mt-1">
              + Danh mục đầu tư {formatCompact(balances.investVal, assetsHidden)}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <div
            className="fg-cashflow-pill"
            style={{
              background: 'linear-gradient(135deg, color-mix(in srgb, var(--income) 44%, rgba(11,14,19,0.74)), color-mix(in srgb, var(--income) 26%, rgba(11,14,19,0.5)))',
              borderColor: 'color-mix(in srgb, var(--income) 52%, rgba(255,253,248,0.22))',
            }}
          >
            <div className="relative z-10">
              <p className="text-[10.5px] font-semibold inline-flex items-center gap-1" style={{ color: 'rgba(232,248,241,0.92)' }}>
                <TrendingUp size={12} /> Thu tháng này
              </p>
              <p className="text-[15.5px] font-extrabold text-white tabular-nums truncate mt-0.5">
                +{formatCompact(monthStats.income, assetsHidden)}
              </p>
            </div>
          </div>
          <div
            className="fg-cashflow-pill"
            style={{
              background: 'linear-gradient(135deg, color-mix(in srgb, var(--expense) 44%, rgba(11,14,19,0.74)), color-mix(in srgb, var(--expense) 26%, rgba(11,14,19,0.5)))',
              borderColor: 'color-mix(in srgb, var(--expense) 52%, rgba(255,253,248,0.22))',
            }}
          >
            <div className="relative z-10">
              <p className="text-[10.5px] font-semibold inline-flex items-center gap-1" style={{ color: 'rgba(252,235,232,0.92)' }}>
                <TrendingDown size={12} /> Chi tháng này
              </p>
              <p className="text-[15.5px] font-extrabold text-white tabular-nums truncate mt-0.5">
                −{formatCompact(monthStats.expense, assetsHidden)}
              </p>
            </div>
          </div>
        </div>

        {(monthStats.income > 0 || monthStats.expense > 0) && !assetsHidden && (() => {
          const totalFlow = Math.max(1, monthStats.income + monthStats.expense);
          const incPct = Math.round((monthStats.income / totalFlow) * 100);
          return (
            <div className="space-y-1 pt-0.5">
              <div className="fg-ratio-track">
                <div
                  className="fg-ratio-fill"
                  style={{ width: `${incPct}%`, background: 'linear-gradient(90deg, color-mix(in srgb, var(--income) 78%, #f2ede2), var(--income))' }}
                />
                <div
                  className="fg-ratio-fill"
                  style={{ width: `${100 - incPct}%`, background: 'linear-gradient(90deg, color-mix(in srgb, var(--expense) 78%, #f2ede2), var(--expense))' }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-semibold text-white/75 tabular-nums">
                <span>Tỷ lệ Thu {incPct}%</span>
                <span>Chi {100 - incPct}%</span>
              </div>
            </div>
          );
        })()}
      </EditorialHeroCard>

      {/* 2. Revolut / iOS Control Center 4 Circular Glass Action Orbs */}
      <div className="grid grid-cols-4 gap-2 text-center">
        <button type="button" onClick={onOpenAdd} className="flex flex-col items-center gap-1.5">
          <span className="lg-orb lg-orb-primary"><Plus size={22} /></span>
          <span className="text-[11.5px] font-semibold text-[var(--fg)]">Ghi nhanh</span>
        </button>
        <button type="button" onClick={() => onNavigate('ai')} className="flex flex-col items-center gap-1.5">
          <span className="lg-orb"><Sparkles size={20} style={{ color: 'var(--accent)' }} /></span>
          <span className="text-[11.5px] font-semibold text-[var(--fg)]">Trợ lý AI</span>
        </button>
        <button type="button" onClick={onOpenPending} className="flex flex-col items-center gap-1.5 relative">
          <span className="lg-orb relative">
            <BellRing size={20} />
            {pendingBankCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--expense)] text-white text-[10px] font-bold flex items-center justify-center">
                {pendingBankCount}
              </span>
            )}
          </span>
          <span className="text-[11.5px] font-semibold text-[var(--fg)]">Quét bank</span>
        </button>
        <button type="button" onClick={() => onNavigate('assets')} className="flex flex-col items-center gap-1.5">
          <span className="lg-orb"><Wallet size={20} /></span>
          <span className="text-[11.5px] font-semibold text-[var(--fg)]">Tài sản</span>
        </button>
      </div>

      {/* 2b. Compact Animated Savings Spirit Pet Companion */}
      {savingsPet && onOpenPet && onQuickFeedPet && (
        <SavingsPetMiniCard
          pet={savingsPet}
          accounts={accounts}
          savingsGoals={savingsGoals}
          onOpenHabitat={onOpenPet}
          onQuickFeed={onQuickFeedPet}
        />
      )}

      {/* 3. Apple Wallet Horizontal Translucent Account Cards */}
      {activeAccounts.length > 0 && (
        <div>
          <SectionLabel
            action={
              <button type="button" onClick={() => onNavigate('assets')} className="text-[12px] font-semibold text-[var(--accent)]">
                Quản lý ({activeAccounts.length})
              </button>
            }
          >
            Ví & Tài khoản
          </SectionLabel>
          <div className="lg-carousel">
            {activeAccounts.map(acc => (
              <MetalBankCard
                key={acc.id}
                account={acc}
                assetsHidden={assetsHidden}
                onClick={() => onNavigate('assets')}
              />
            ))}
          </div>
        </div>
      )}

      {/* 4. Paired Bar Cashflow Chart (Thu / Chi) */}
      {!assetsHidden && (
        <GlassPanel padded className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-bold text-[var(--fg)]">Dòng tiền</h2>
            <div className="flex items-center gap-3 text-[11px] font-semibold tabular-nums">
              <span style={{ color: 'var(--income)' }}>● +{formatCompact(chartSeries.totalInc)}</span>
              <span style={{ color: 'var(--expense)' }}>● −{formatCompact(chartSeries.totalExp)}</span>
            </div>
          </div>

          <GlassTabs<Period>
            ariaLabel="Chọn kỳ thống kê"
            value={period}
            onChange={(next) => { setPeriod(next); setSelectedIdx(null); }}
            options={[
              { value: 'd', label: 'Ngày' },
              { value: 'w', label: '7N' },
              { value: 'm', label: '1T' },
              { value: 'q', label: '3T' },
              { value: 'y', label: '1N' },
            ]}
          />

          {activeBucket && (
            <div
              key={`${period}-${activeBucket.key}`}
              className="lg-enter flex items-center justify-between gap-2 px-3 py-1.5 rounded-full bg-[var(--glass-control)] border border-[var(--glass-border)] text-[11.5px] font-semibold tabular-nums shadow-sm"
            >
              <span className="text-[var(--fg)] truncate">{activeBucket.fullLabel}</span>
              <div className="flex items-center gap-2 shrink-0">
                <span style={{ color: 'var(--income)' }}>Thu +{formatCompact(activeBucket.income)}</span>
                <span className="text-[var(--fg-faint)]">·</span>
                <span style={{ color: 'var(--expense)' }}>Chi −{formatCompact(activeBucket.expense)}</span>
              </div>
            </div>
          )}

          <div className="space-y-1.5" role="region" aria-label="Biểu đồ cột đôi dòng tiền">
            <div className="relative h-[116px] pt-2">
              {/* Dashed horizontal gridlines: 100%, 50%, 0% */}
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                {[chartSeries.maxVal, chartSeries.maxVal / 2, 0].map((val, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <span className="w-9 text-[9.5px] font-medium text-[var(--fg-faint)] tabular-nums text-right shrink-0">
                      {val > 0 ? formatCompact(val) : '0'}
                    </span>
                    <div
                      className="flex-1 border-t border-dashed"
                      style={{ borderColor: idx === 2 ? 'var(--glass-border-outer)' : 'var(--glass-border-outer)', opacity: idx === 2 ? 0.9 : 0.65 }}
                    />
                  </div>
                ))}
              </div>

              {/* Paired bars */}
              <div
                className={`relative z-10 h-full pl-10 flex items-end ${
                  period === 'm' ? 'gap-[2px]' : period === 'q' || period === 'y' ? 'gap-1' : 'gap-2'
                }`}
              >
                {chartSeries.buckets.map((b, idx) => {
                  const denom = chartSeries.maxVal || 1;
                  const incPct = b.income > 0 ? Math.max(4, (b.income / denom) * 100) : 0;
                  const expPct = b.expense > 0 ? Math.max(4, (b.expense / denom) * 100) : 0;
                  const isSelected = selectedIdx === idx;
                  const dimmed = selectedIdx !== null && !isSelected;
                  const barRadius = period === 'm' ? 'rounded-t-[2px]' : 'rounded-t-[4px]';
                  const pairGap = period === 'm' ? 'gap-[1px]' : 'gap-[2px]';
                  const staggerMs = Math.min(idx * (period === 'm' ? 8 : 22), 220);
                  const barSpringStyle: React.CSSProperties = {
                    transformOrigin: 'bottom',
                    transform: barsReady ? 'scaleY(1)' : 'scaleY(0.06)',
                    opacity: barsReady ? 1 : 0.25,
                    transition:
                      'transform 460ms cubic-bezier(0.34, 1.48, 0.64, 1), opacity 240ms ease, height 420ms cubic-bezier(0.34, 1.48, 0.64, 1)',
                    transitionDelay: barsReady ? `${staggerMs}ms` : '0ms',
                  };
                  return (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setSelectedIdx(prev => (prev === idx ? null : idx))}
                      aria-pressed={isSelected}
                      aria-label={`${b.fullLabel}: Thu ${formatVnd(b.income)}, Chi ${formatVnd(b.expense)}`}
                      className={`flex-1 h-full flex items-end justify-center ${pairGap} px-[1px] rounded-md transition-opacity duration-150 ${
                        isSelected ? 'bg-[var(--glass-well)]' : ''
                      } ${dimmed ? 'opacity-45' : 'opacity-100'}`}
                    >
                      <span
                        className={`flex-1 max-w-[10px] ${barRadius}`}
                        style={{
                          ...barSpringStyle,
                          height: `${incPct}%`,
                          minHeight: b.income > 0 ? 3 : 0,
                          background: 'linear-gradient(180deg, var(--income) 0%, color-mix(in srgb, var(--income) 62%, transparent) 100%)',
                        }}
                      />
                      <span
                        className={`flex-1 max-w-[10px] ${barRadius}`}
                        style={{
                          ...barSpringStyle,
                          height: `${expPct}%`,
                          minHeight: b.expense > 0 ? 3 : 0,
                          background: 'linear-gradient(180deg, var(--expense) 0%, color-mix(in srgb, var(--expense) 62%, transparent) 100%)',
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* X-axis ticks */}
            <div className="pl-10 flex items-center justify-between text-[10px] font-medium text-[var(--fg-muted)] tabular-nums">
              {chartSeries.buckets.filter(b => b.showTick).map(b => (
                <span key={b.key} className="truncate">
                  {b.tickLabel}
                </span>
              ))}
            </div>
          </div>
        </GlassPanel>
      )}

      {/* 4b. Scenic FrostForecast 30-day Cashflow Card (Real Balance Curve) */}
      {typeof forecastMinBalance === 'number' && !assetsHidden && (
        <ScenicForecastCard
          minBalance={forecastMinBalance}
          alertCount={forecastAlertCount}
          points={forecastSeries}
          onOpen={() => onNavigate('plan')}
        />
      )}

      {/* 5. Recent Transactions Glass Sheet */}
      <div>
        <SectionLabel
          action={
            <button type="button" onClick={() => onNavigate('ledger')} className="text-[12px] font-semibold text-[var(--accent)]">
              Xem tất cả
            </button>
          }
        >
          Giao dịch gần nhất
        </SectionLabel>
        {recentTx.length === 0 ? (
          <IllustratedEmptyState
            imageSrc="/art/empty-glass-vault.jpg"
            title="Chưa có giao dịch nào"
            description="Bấm “Ghi nhanh”, đọc giọng nói hoặc quét hóa đơn để bắt đầu theo dõi."
            action={
              <button
                type="button"
                onClick={onOpenAdd}
                className="lg-btn lg-btn-sm lg-btn-primary fg-press"
              >
                + Ghi nhanh
              </button>
            }
          />
        ) : (
          <GlassPanel divided>
            {recentTx.map(tx => {
              const cat = catMap.get(tx.categoryId);
              const isInc = tx.type === 'income';
              const isTr = tx.type === 'transfer';
              return (
                <Row
                  key={tx.id}
                  onClick={() => onSelectTx(tx)}
                  icon={
                    <div
                      className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                      style={{
                        background: `color-mix(in srgb, ${cat?.color || 'var(--accent)'} 14%, transparent)`,
                        color: cat?.color || 'var(--accent)',
                      }}
                    >
                      <DynamicIcon name={cat?.iconName || (isTr ? 'ArrowRightLeft' : 'Receipt')} className="w-4 h-4" />
                    </div>
                  }
                  title={tx.description || cat?.name || 'Giao dịch'}
                  subtitle={tx.date}
                  trailing={
                    <span
                      className="text-[14px] font-bold tabular-nums"
                      style={{ color: isInc ? 'var(--income)' : isTr ? 'var(--fg-muted)' : 'var(--expense)' }}
                    >
                      {assetsHidden ? '••••' : `${isInc ? '+' : isTr ? '' : '−'}${new Intl.NumberFormat('vi-VN').format(tx.amount)}`}
                    </span>
                  }
                />
              );
            })}
          </GlassPanel>
        )}
      </div>
    </div>
  );
};
