import React, { useMemo, useState } from 'react';
import { Plus, Search, X, Trash2, RotateCcw, Download } from 'lucide-react';
import { Account, BankCaptureStatus, BankDebugLogEntry, Category, PendingBankApproveOptions, PendingBankTx, Transaction } from '../types';
import { DynamicIcon } from '../components/DynamicIcon';
import { PendingInboxPanel } from '../components/PendingInboxPanel';
import { GlassButton, GlassPanel, GlassTabs, Row, SectionLabel, formatCompact, formatVnd } from '../ui/glass';
import { BloomStatsChart, IllustratedEmptyState } from '../ui/Artwork';
import { buildTransactionsCsv } from '../services/csvExport';

export type LedgerTab = 'history' | 'pending' | 'reports' | 'trash';

interface LedgerScreenProps {
  tab: LedgerTab;
  onTabChange: (t: LedgerTab) => void;
  accountFilter?: string;
  onAccountFilterChange?: (accountId: string) => void;
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  pendingBankTxs: PendingBankTx[];
  captureEnabled: boolean;
  includeSms: boolean;
  bankStatus: BankCaptureStatus | null;
  bankDebugLog: BankDebugLogEntry[];
  onToggleCapture: () => void;
  onToggleIncludeSms: () => void;
  onOpenNotifSettings: () => void;
  onSyncBank: () => void;
  onRefreshDebug: () => void;
  onClearDebug: () => void;
  onApprovePending: (item: PendingBankTx, opts: PendingBankApproveOptions) => void;
  onIgnorePending: (id: string) => void;
  onClearResolved: () => void;
  onRestoreTx: (id: string) => void;
  onPermanentDeleteTx: (id: string) => void;
  onSelectTx: (tx: Transaction) => void;
  onOpenAdd: () => void;
}

export const LedgerScreen: React.FC<LedgerScreenProps> = ({
  tab,
  onTabChange,
  accountFilter = 'all',
  onAccountFilterChange,
  transactions,
  accounts,
  categories,
  pendingBankTxs,
  captureEnabled,
  includeSms,
  bankStatus,
  bankDebugLog,
  onToggleCapture,
  onToggleIncludeSms,
  onOpenNotifSettings,
  onSyncBank,
  onRefreshDebug,
  onClearDebug,
  onApprovePending,
  onIgnorePending,
  onClearResolved,
  onRestoreTx,
  onPermanentDeleteTx,
  onSelectTx,
  onOpenAdd,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income' | 'transfer'>('all');
  const [selectedDay, setSelectedDay] = useState<string>('all');
  const [reportMonth, setReportMonth] = useState(() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
  });

  const dayStripDays = useMemo(() => {
    const out: { key: string; dow: string; dd: string; hasInc: boolean; hasExp: boolean }[] = [];
    const dowMap = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const activity = new Map<string, { hasInc: boolean; hasExp: boolean }>();
    for (const tx of transactions) {
      if (tx.deletedAt) continue;
      const k = tx.date.slice(0, 10);
      const prev = activity.get(k) || { hasInc: false, hasExp: false };
      if (tx.type === 'income') prev.hasInc = true;
      else if (tx.type === 'expense') prev.hasExp = true;
      activity.set(k, prev);
    }
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const act = activity.get(key);
      out.push({
        key,
        dow: dowMap[d.getDay()],
        dd: String(d.getDate()).padStart(2, '0'),
        hasInc: !!act?.hasInc,
        hasExp: !!act?.hasExp,
      });
    }
    return out;
  }, [transactions]);

  const handleExportCsv = () => {
    const csv = buildTransactionsCsv(transactions, accounts, categories);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `LTMsav_SaoKe_${reportMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pendingCount = pendingBankTxs.filter(i => i.status === 'pending').length;
  const deletedTxs = useMemo(
    () =>
      transactions
        .filter(t => Boolean(t.deletedAt))
        .sort((a, b) => String(b.deletedAt || '').localeCompare(String(a.deletedAt || ''))),
    [transactions]
  );
  const catMap = useMemo(() => new Map(categories.map(c => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map(a => [a.id, a])), [accounts]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = transactions
      .filter(tx => !tx.deletedAt)
      .filter(tx => (accountFilter === 'all' ? true : tx.accountId === accountFilter || tx.targetAccountId === accountFilter))
      .filter(tx => (typeFilter === 'all' ? true : tx.type === typeFilter))
      .filter(tx => (selectedDay === 'all' ? true : tx.date.startsWith(selectedDay)))
      .filter(tx => {
        if (!q) return true;
        const cat = catMap.get(tx.categoryId)?.name?.toLowerCase() || '';
        const acc = accMap.get(tx.accountId)?.name?.toLowerCase() || '';
        return (tx.description || '').toLowerCase().includes(q) || cat.includes(q) || acc.includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    const map = new Map<string, Transaction[]>();
    for (const tx of list) {
      const key = tx.date.slice(0, 10);
      const arr = map.get(key) || [];
      arr.push(tx);
      map.set(key, arr);
    }
    return [...map.entries()];
  }, [transactions, query, typeFilter, selectedDay, accountFilter, catMap, accMap]);

  const report = useMemo(() => {
    let income = 0;
    let expense = 0;
    const byCat = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.deletedAt || !tx.date.startsWith(reportMonth)) continue;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') {
        expense += tx.amount;
        byCat.set(tx.categoryId, (byCat.get(tx.categoryId) || 0) + tx.amount);
      }
    }
    const items = [...byCat.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, amount]) => ({
        id,
        cat: catMap.get(id),
        amount,
        pct: expense > 0 ? Math.round((amount / expense) * 100) : 0,
      }));
    return { income, expense, net: income - expense, items };
  }, [transactions, reportMonth, catMap]);

  return (
    <div className="space-y-4 lg-enter">
      <div className="flex items-center justify-between pt-1">
        <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--fg)]">Sổ cái</h1>
        <GlassButton variant="primary" size="sm" onClick={onOpenAdd}>
          <Plus size={15} /> Thêm
        </GlassButton>
      </div>

      <GlassTabs<LedgerTab>
        ariaLabel="Phân mục sổ cái"
        value={tab}
        onChange={onTabChange}
        options={[
          { value: 'history', label: 'Giao dịch' },
          { value: 'pending', label: pendingCount > 0 ? `Chờ (${pendingCount})` : 'Chờ duyệt' },
          { value: 'reports', label: 'Báo cáo' },
          { value: 'trash', label: deletedTxs.length > 0 ? `Rác (${deletedTxs.length})` : 'Thùng rác' },
        ]}
      />

      {tab === 'history' && (
        <div className="space-y-3">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--fg-muted)]" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Tìm giao dịch, danh mục, ví..."
              className="lg-input"
              style={{ paddingLeft: 38, borderRadius: 999 }}
            />
          </div>
          <GlassTabs
            ariaLabel="Lọc loại giao dịch"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: 'all', label: 'Tất cả' },
              { value: 'expense', label: 'Chi' },
              { value: 'income', label: 'Thu' },
              { value: 'transfer', label: 'Chuyển' },
            ]}
          />
          <div className="fg-day-strip" role="group" aria-label="Chọn nhanh 7 ngày gần nhất">
            <button
              type="button"
              className="fg-day-chip"
              aria-pressed={selectedDay === 'all'}
              onClick={() => setSelectedDay('all')}
            >
              <span>7N</span>
              <span className="text-[10px] opacity-80">Hết</span>
            </button>
            {dayStripDays.map(d => (
              <button
                key={d.key}
                type="button"
                className="fg-day-chip tabular-nums"
                aria-pressed={selectedDay === d.key}
                onClick={() => setSelectedDay(prev => (prev === d.key ? 'all' : d.key))}
              >
                <span className="text-[9.5px] opacity-80">{d.dow}</span>
                <span className="text-[12.5px] font-extrabold leading-tight">{d.dd}</span>
                <span className="flex items-center gap-0.5 h-1.5 mt-0.5">
                  {d.hasInc && <span className="w-1 h-1 rounded-full" style={{ background: 'var(--income)' }} />}
                  {d.hasExp && <span className="w-1 h-1 rounded-full" style={{ background: 'var(--expense)' }} />}
                </span>
              </button>
            ))}
          </div>
          {accountFilter !== 'all' && (
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-full bg-[var(--glass-surface-strong)] border border-[var(--glass-border-outer)] text-[12.5px]">
              <span className="text-[var(--fg)] truncate">
                Đang lọc ví: <strong>{accMap.get(accountFilter)?.name || 'Tài khoản'}</strong>
              </span>
              {onAccountFilterChange && (
                <button
                  type="button"
                  onClick={() => onAccountFilterChange('all')}
                  aria-label="Xóa lọc ví"
                  className="inline-flex items-center gap-1 text-[var(--accent)] font-semibold shrink-0"
                >
                  <X size={14} /> Bỏ lọc
                </button>
              )}
            </div>
          )}
          {grouped.length === 0 ? (
            <IllustratedEmptyState
              imageSrc="/illustrations/empty-transactions.svg"
              title="Không có giao dịch phù hợp"
              description="Thử chọn lại ngày/bộ lọc hoặc thêm giao dịch mới."
              action={<GlassButton variant="primary" size="sm" onClick={onOpenAdd}>Thêm giao dịch</GlassButton>}
            />
          ) : (
            grouped.map(([date, list]) => (
              <div key={date}>
                <SectionLabel>{date}</SectionLabel>
                <GlassPanel divided>
                  {list.map(tx => {
                    const cat = catMap.get(tx.categoryId);
                    const acc = accMap.get(tx.accountId);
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
                        subtitle={acc?.name || ''}
                        trailing={
                          <span
                            className="text-[14px] font-bold tabular-nums"
                            style={{ color: isInc ? 'var(--income)' : isTr ? 'var(--fg-muted)' : 'var(--expense)' }}
                          >
                            {isInc ? '+' : isTr ? '' : '−'}{new Intl.NumberFormat('vi-VN').format(tx.amount)}
                          </span>
                        }
                      />
                    );
                  })}
                </GlassPanel>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'history' && deletedTxs.length > 0 && (
        <div className="fg-bin-undo">
          <div className="min-w-0">
            <p className="text-[12px] font-bold text-[var(--fg)] truncate">
              Đã xóa gần đây: {deletedTxs[0].description}
            </p>
            <p className="text-[11px] text-[var(--fg-muted)]">
              {deletedTxs.length} mục trong thùng rác
            </p>
          </div>
          <GlassButton size="sm" variant="primary" onClick={() => onRestoreTx(deletedTxs[0].id)}>
            <RotateCcw size={13} /> Hoàn tác
          </GlassButton>
        </div>
      )}

      {tab === 'pending' && (
        <PendingInboxPanel
          items={pendingBankTxs}
          accounts={accounts}
          categories={categories}
          captureEnabled={captureEnabled}
          includeSms={includeSms}
          status={bankStatus}
          debugLog={bankDebugLog}
          onToggleCapture={onToggleCapture}
          onToggleIncludeSms={onToggleIncludeSms}
          onOpenSettings={onOpenNotifSettings}
          onSyncNow={onSyncBank}
          onRefreshDebug={onRefreshDebug}
          onClearDebug={onClearDebug}
          onApprove={onApprovePending}
          onIgnore={onIgnorePending}
          onClearResolved={onClearResolved}
        />
      )}

      {tab === 'trash' && (
        <div className="space-y-3">
          {deletedTxs.length === 0 ? (
            <IllustratedEmptyState
              imageSrc="/illustrations/empty-transactions.svg"
              title="Thùng rác trống"
              description="Các giao dịch bị xóa sẽ tạm lưu ở đây để bạn có thể khôi phục bất kỳ lúc nào."
            />
          ) : (
            <GlassPanel divided>
              {deletedTxs.map(tx => {
                const cat = catMap.get(tx.categoryId);
                return (
                  <div key={tx.id} className="p-3.5 flex items-center justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-bold text-[var(--fg)] truncate">
                        {tx.description || cat?.name || 'Giao dịch'}
                      </p>
                      <p className="text-[11.5px] text-[var(--fg-muted)] tabular-nums">
                        {tx.date} · {formatVnd(tx.amount)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <GlassButton size="sm" variant="primary" onClick={() => onRestoreTx(tx.id)}>
                        <RotateCcw size={13} /> Khôi phục
                      </GlassButton>
                      <GlassButton size="sm" onClick={() => onPermanentDeleteTx(tx.id)} aria-label="Xóa vĩnh viễn">
                        <Trash2 size={13} style={{ color: 'var(--expense)' }} />
                      </GlassButton>
                    </div>
                  </div>
                );
              })}
            </GlassPanel>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[13px] font-semibold text-[var(--fg-muted)]">Tháng thống kê</span>
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={reportMonth}
                onChange={e => setReportMonth(e.target.value)}
                className="lg-input"
                style={{ width: 148, height: 36 }}
              />
              <GlassButton size="sm" onClick={handleExportCsv}>
                <Download size={14} /> Xuất CSV
              </GlassButton>
            </div>
          </div>

          <GlassPanel>
            <div className="grid grid-cols-3 lg-divide-x text-center">
              <div className="p-3.5 min-w-0">
                <p className="text-[11px] text-[var(--fg-muted)]">Thu vào</p>
                <p
                  className="text-[13.5px] font-bold tabular-nums mt-0.5 truncate"
                  style={{ color: 'var(--income)' }}
                  title={formatVnd(report.income)}
                >
                  +{formatCompact(report.income)}
                </p>
              </div>
              <div className="p-3.5 min-w-0">
                <p className="text-[11px] text-[var(--fg-muted)]">Chi ra</p>
                <p
                  className="text-[13.5px] font-bold tabular-nums mt-0.5 truncate"
                  style={{ color: 'var(--expense)' }}
                  title={formatVnd(report.expense)}
                >
                  −{formatCompact(report.expense)}
                </p>
              </div>
              <div className="p-3.5 min-w-0">
                <p className="text-[11px] text-[var(--fg-muted)]">Cân đối</p>
                <p
                  className="text-[13.5px] font-bold tabular-nums mt-0.5 truncate text-[var(--fg)]"
                  title={formatVnd(report.net)}
                >
                  {report.net >= 0 ? `+${formatCompact(report.net)}` : formatCompact(report.net)}
                </p>
              </div>
            </div>
          </GlassPanel>

          {report.items.length === 0 ? (
            <IllustratedEmptyState
              imageSrc="/art/empty-glass-vault.jpg"
              title="Chưa có chi tiêu trong tháng này"
              description="Ghi chép thu chi để xem cơ cấu chi tiêu chi tiết theo danh mục."
            />
          ) : (
            <>
              <BloomStatsChart
                totalExpense={report.expense}
                items={report.items.map(it => ({
                  id: it.id,
                  label: it.cat?.name || 'Khác',
                  amount: it.amount,
                  pct: it.pct,
                  color: it.cat?.color || 'var(--accent)',
                }))}
              />
              <GlassPanel padded className="space-y-3">
                <h3 className="text-[14px] font-bold text-[var(--fg)]">Cơ cấu chi tiêu</h3>
                {report.items.map(it => (
                  <div key={it.id} className="space-y-1">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-semibold text-[var(--fg)]">{it.cat?.name || 'Khác'}</span>
                      <span className="tabular-nums font-bold text-[var(--fg)]">
                        {formatVnd(it.amount)} <span className="text-[11px] font-normal text-[var(--fg-muted)]">({it.pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--glass-well)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(3, it.pct)}%`, background: it.cat?.color || 'var(--accent)' }}
                      />
                    </div>
                  </div>
                ))}
              </GlassPanel>
            </>
          )}
        </div>
      )}
    </div>
  );
};
