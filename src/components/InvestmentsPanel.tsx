import React, { useMemo, useState } from 'react';
import { TrendingUp, RefreshCw, Plus, Trash2, Coins, LineChart, Landmark } from 'lucide-react';
import { InvestmentAssetClass, InvestmentHolding, InvestmentUnit } from '../types';
import { summarizePortfolio } from '../services/portfolioCalc';
import { fetchMarketPrices } from '../services/marketPriceService';
import { EmptyState, GlassButton, GlassPanel, formatCompact, formatVnd } from '../ui/glass';

interface InvestmentsPanelProps {
  holdings: InvestmentHolding[];
  cloudApiBaseUrl?: string;
  onUpsert: (holding: InvestmentHolding) => void;
  onDelete: (id: string) => void;
  onToast?: (msg: string) => void;
}

const fmt = (n: number) => formatVnd(n);

const CLASS_META: Record<InvestmentAssetClass, { label: string; defaultUnit: InvestmentUnit }> = {
  stock: { label: 'Cổ phiếu', defaultUnit: 'share' },
  bond: { label: 'Trái phiếu', defaultUnit: 'bond' },
  etf: { label: 'ETF / Chứng chỉ quỹ', defaultUnit: 'share' },
  gold: { label: 'Vàng', defaultUnit: 'chi' },
};

const UNIT_LABEL: Record<InvestmentUnit, string> = {
  share: 'cp',
  bond: 'tp',
  chi: 'chỉ',
  luong: 'lượng',
  oz: 'oz',
};

export const InvestmentsPanel: React.FC<InvestmentsPanelProps> = ({
  holdings,
  cloudApiBaseUrl = '',
  onUpsert,
  onDelete,
  onToast,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [assetClass, setAssetClass] = useState<InvestmentAssetClass>('stock');
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<InvestmentUnit>('share');
  const [qtyStr, setQtyStr] = useState('');
  const [costStr, setCostStr] = useState('');
  const [manualPriceStr, setManualPriceStr] = useState('');

  const summary = useMemo(() => summarizePortfolio(holdings), [holdings]);
  const metricById = useMemo(
    () => new Map(summary.items.map(i => [i.holdingId, i])),
    [summary.items]
  );

  const handleClassChange = (next: InvestmentAssetClass) => {
    setAssetClass(next);
    setUnit(CLASS_META[next].defaultUnit);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = symbol.trim().toUpperCase();
    const quantity = Number(qtyStr.replace(/,/g, '.'));
    const avgCostVnd = Number(costStr.replace(/[^\d]/g, ''));
    const manualPriceVnd = manualPriceStr.trim() ? Number(manualPriceStr.replace(/[^\d]/g, '')) : undefined;
    if (!sym || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(avgCostVnd) || avgCostVnd <= 0) {
      onToast?.('Vui lòng nhập mã, số lượng và giá vốn hợp lệ.');
      return;
    }
    onUpsert({
      id: `inv_${Date.now()}`,
      name: name.trim() || sym,
      assetClass,
      symbol: sym,
      unit,
      quantity,
      avgCostVnd,
      manualPriceVnd: manualPriceVnd && manualPriceVnd > 0 ? manualPriceVnd : undefined,
    });
    setSymbol(''); setName(''); setQtyStr(''); setCostStr(''); setManualPriceStr('');
    setShowForm(false);
    onToast?.(`Đã thêm tài sản ${sym}`);
  };

  const handleRefreshPrices = async () => {
    if (!cloudApiBaseUrl) {
      onToast?.('Chưa cấu hình URL Backend LTMsav để cập nhật giá tự động.');
      return;
    }
    setSyncing(true);
    try {
      const symbols = holdings.filter(h => h.assetClass !== 'gold').map(h => h.symbol);
      const hasGold = holdings.some(h => h.assetClass === 'gold');
      const data = await (
        fetchMarketPrices as (
          apiBaseUrl: string,
          symbols: string[],
          includeGold: boolean,
          forceRefresh?: boolean
        ) => ReturnType<typeof fetchMarketPrices>
      )(cloudApiBaseUrl, symbols, hasGold, true);
      if (!data) {
        onToast?.('Không lấy được giá mới — đang giữ giá hiện tại.');
        return;
      }
      let updated = 0;
      for (const h of holdings) {
        const q = data.quotes[h.symbol.toUpperCase()];
        if (q && q.priceVnd > 0) {
          onUpsert({
            ...h,
            lastMarketPriceVnd: q.priceVnd,
            lastMarketUpdatedAt: q.updatedAt,
          });
          updated += 1;
        }
      }
      onToast?.(updated > 0 ? `Đã cập nhật giá cho ${updated} tài sản.` : 'Chưa có giá mới khớp mã tài sản.');
    } finally {
      setSyncing(false);
    }
  };

  const isUp = summary.totalUnrealizedPnlVnd >= 0;

  return (
    <div className="space-y-4">
      <GlassPanel padded className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[var(--fg-muted)]">Tổng giá trị danh mục đầu tư</p>
            <p className="text-[clamp(1.375rem,6vw,1.625rem)] font-extrabold text-[var(--fg)] tracking-tight tabular-nums">
              {fmt(summary.totalMarketValueVnd)}
            </p>
            <p
              className="text-[12px] font-semibold tabular-nums mt-0.5"
              style={{ color: isUp ? 'var(--income)' : 'var(--expense)' }}
            >
              {isUp ? '+' : ''}{fmt(summary.totalUnrealizedPnlVnd)} ({isUp ? '+' : ''}{summary.totalUnrealizedPnlPercent}%)
              <span className="text-[var(--fg-muted)] font-normal"> · Vốn: {formatCompact(summary.totalCostBasisVnd)}</span>
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <GlassButton size="sm" onClick={handleRefreshPrices} disabled={syncing}>
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} /> Giá mới
            </GlassButton>
            <GlassButton size="sm" variant="primary" onClick={() => setShowForm(v => !v)}>
              <Plus className="w-3.5 h-3.5" /> Thêm
            </GlassButton>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-[var(--glass-well)] p-2.5 border border-[var(--glass-border-outer)] min-w-0">
            <LineChart className="w-4 h-4 mx-auto mb-1" style={{ color: 'var(--accent)' }} />
            <p className="text-[10.5px] text-[var(--fg-muted)] truncate">Cổ phiếu / ETF</p>
            <p className="text-[12.5px] font-bold text-[var(--fg)] tabular-nums truncate" title={fmt(summary.byClass.stock + summary.byClass.etf)}>
              {formatCompact(summary.byClass.stock + summary.byClass.etf)}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--glass-well)] p-2.5 border border-[var(--glass-border-outer)] min-w-0">
            <Landmark className="w-4 h-4 mx-auto mb-1" style={{ color: 'var(--accent-2)' }} />
            <p className="text-[10.5px] text-[var(--fg-muted)] truncate">Trái phiếu</p>
            <p className="text-[12.5px] font-bold text-[var(--fg)] tabular-nums truncate" title={fmt(summary.byClass.bond)}>
              {formatCompact(summary.byClass.bond)}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--glass-well)] p-2.5 border border-[var(--glass-border-outer)] min-w-0">
            <Coins className="w-4 h-4 mx-auto mb-1" style={{ color: 'var(--warning)' }} />
            <p className="text-[10.5px] text-[var(--fg-muted)] truncate">Vàng</p>
            <p className="text-[12.5px] font-bold text-[var(--fg)] tabular-nums truncate" title={fmt(summary.byClass.gold)}>
              {formatCompact(summary.byClass.gold)}
            </p>
          </div>
        </div>
      </GlassPanel>

      {showForm && (
        <GlassPanel padded>
          <form onSubmit={handleSave} className="space-y-3">
            <h3 className="text-[14.5px] font-bold text-[var(--fg)]">Thêm tài sản đầu tư</h3>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(CLASS_META) as InvestmentAssetClass[]).map(k => (
                <GlassButton
                  key={k}
                  size="sm"
                  variant={assetClass === k ? 'primary' : 'clear'}
                  onClick={() => handleClassChange(k)}
                  className="w-full"
                >
                  {CLASS_META[k].label}
                </GlassButton>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={symbol} onChange={e => setSymbol(e.target.value)} placeholder="Mã (VD: FPT, SJC)" className="lg-input" />
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Tên hiển thị" className="lg-input" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={qtyStr} onChange={e => setQtyStr(e.target.value)} inputMode="decimal" placeholder="Số lượng" className="lg-input" />
              <select value={unit} onChange={e => setUnit(e.target.value as InvestmentUnit)} className="lg-input">
                <option value="share">Cổ phiếu</option>
                <option value="bond">Trái phiếu</option>
                <option value="chi">Chỉ vàng</option>
                <option value="luong">Lượng vàng</option>
                <option value="oz">Ounce (oz)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input value={costStr} onChange={e => setCostStr(e.target.value)} inputMode="numeric" placeholder="Giá vốn / đv" className="lg-input" />
              <input value={manualPriceStr} onChange={e => setManualPriceStr(e.target.value)} inputMode="numeric" placeholder="Giá TT (tùy chọn)" className="lg-input" />
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <GlassButton size="sm" onClick={() => setShowForm(false)}>Hủy</GlassButton>
              <GlassButton type="submit" size="sm" variant="primary">Lưu tài sản</GlassButton>
            </div>
          </form>
        </GlassPanel>
      )}

      {holdings.length === 0 ? (
        <EmptyState
          icon={<TrendingUp size={20} />}
          title="Chưa có khoản đầu tư nào"
          description="Theo dõi cổ phiếu, trái phiếu, ETF và vàng với giá vốn & lãi/lỗ tạm tính."
        />
      ) : (
        <GlassPanel divided>
          {holdings.map(h => {
            const m = metricById.get(h.id);
            const profit = (m?.unrealizedPnlVnd || 0) >= 0;
            return (
              <div key={h.id} className="px-4 py-3 flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[14.5px] font-bold text-[var(--fg)]">{h.symbol}</span>
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[var(--glass-well)] text-[var(--fg-muted)]">
                      {CLASS_META[h.assetClass].label}
                    </span>
                  </div>
                  <p className="text-[12px] text-[var(--fg-muted)] truncate mt-0.5 tabular-nums">
                    {h.quantity} {UNIT_LABEL[h.unit]} × {formatCompact(m?.effectiveUnitPriceVnd || h.avgCostVnd)} ({m?.priceSource === 'market' ? 'giá TT' : m?.priceSource === 'manual' ? 'giá tay' : 'giá vốn'})
                  </p>
                </div>
                <div className="text-right shrink-0 flex items-center gap-2">
                  <div>
                    <p className="text-[14px] font-bold text-[var(--fg)] tabular-nums">{fmt(m?.marketValueVnd || 0)}</p>
                    <p
                      className="text-[11.5px] font-semibold tabular-nums"
                      style={{ color: profit ? 'var(--income)' : 'var(--expense)' }}
                    >
                      {profit ? '+' : ''}{formatCompact(m?.unrealizedPnlVnd || 0)} ({profit ? '+' : ''}{m?.unrealizedPnlPercent || 0}%)
                    </p>
                  </div>
                  <GlassButton
                    size="sm"
                    variant="danger"
                    aria-label={`Xóa ${h.symbol}`}
                    onClick={() => onDelete(h.id)}
                    className="!px-2.5"
                  >
                    <Trash2 size={14} />
                  </GlassButton>
                </div>
              </div>
            );
          })}
        </GlassPanel>
      )}
    </div>
  );
};
