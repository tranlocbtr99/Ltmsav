import { InvestmentHolding, InvestmentLot } from '../types';

export interface HoldingMetrics {
  holdingId: string;
  costBasisVnd: number;
  effectiveUnitPriceVnd: number;
  marketValueVnd: number;
  unrealizedPnlVnd: number;
  unrealizedPnlPercent: number;
  realizedPnlVnd: number;
  priceSource: 'manual' | 'market' | 'cost';
}

export interface PortfolioSummary {
  totalCostBasisVnd: number;
  totalMarketValueVnd: number;
  totalUnrealizedPnlVnd: number;
  totalUnrealizedPnlPercent: number;
  totalRealizedPnlVnd: number;
  byClass: Record<'stock' | 'bond' | 'etf' | 'gold', number>;
  items: HoldingMetrics[];
}

/** 1 lượng vàng = 10 chỉ vàng */
export const CHI_PER_LUONG = 10;
/** 1 troy ounce ≈ 0.829426 lượng vàng VN */
export const LUONG_PER_TROY_OZ = 31.1034768 / 37.5;

export function convertGoldUnit(quantity: number, from: 'chi' | 'luong' | 'oz', to: 'chi' | 'luong' | 'oz'): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  const inLuong =
    from === 'luong' ? quantity :
    from === 'chi' ? quantity / CHI_PER_LUONG :
    quantity * LUONG_PER_TROY_OZ;
  return to === 'luong' ? inLuong : to === 'chi' ? inLuong * CHI_PER_LUONG : inLuong / LUONG_PER_TROY_OZ;
}

/**
 * Recompute quantity, weighted average cost (WAC), and realized P&L from chronological lots.
 */
export function recalculateFromLots(lots: InvestmentLot[]): {
  quantity: number;
  avgCostVnd: number;
  realizedPnlVnd: number;
} {
  const sorted = [...lots].sort((a, b) => a.date.localeCompare(b.date));
  let quantity = 0;
  let totalCost = 0;
  let realizedPnlVnd = 0;

  for (const lot of sorted) {
    const qty = Math.max(0, lot.quantity || 0);
    const price = Math.max(0, lot.priceVnd || 0);
    const fee = Math.max(0, lot.feeVnd || 0);

    if (lot.side === 'buy') {
      totalCost += qty * price + fee;
      quantity += qty;
    } else if (lot.side === 'sell') {
      if (quantity <= 0 || qty <= 0) continue;
      const soldQty = Math.min(quantity, qty);
      const avgCost = totalCost / quantity;
      const proceeds = soldQty * price - fee;
      realizedPnlVnd += proceeds - soldQty * avgCost;
      totalCost -= soldQty * avgCost;
      quantity -= soldQty;
      if (quantity < 1e-9) {
        quantity = 0;
        totalCost = 0;
      }
    } else if (lot.side === 'dividend') {
      realizedPnlVnd += Math.max(0, price * (qty || 1) - fee);
    }
  }

  return {
    quantity: Math.round(quantity * 1e6) / 1e6,
    avgCostVnd: quantity > 0 ? Math.round(totalCost / quantity) : 0,
    realizedPnlVnd: Math.round(realizedPnlVnd),
  };
}

export function computeHoldingMetrics(holding: InvestmentHolding): HoldingMetrics {
  const quantity = Math.max(0, holding.quantity || 0);
  const avgCost = Math.max(0, holding.avgCostVnd || 0);
  const costBasisVnd = Math.round(quantity * avgCost);

  let effectiveUnitPriceVnd = avgCost;
  let priceSource: HoldingMetrics['priceSource'] = 'cost';
  if (typeof holding.manualPriceVnd === 'number' && holding.manualPriceVnd > 0) {
    effectiveUnitPriceVnd = holding.manualPriceVnd;
    priceSource = 'manual';
  } else if (typeof holding.lastMarketPriceVnd === 'number' && holding.lastMarketPriceVnd > 0) {
    effectiveUnitPriceVnd = holding.lastMarketPriceVnd;
    priceSource = 'market';
  }

  const marketValueVnd = Math.round(quantity * effectiveUnitPriceVnd);
  const unrealizedPnlVnd = marketValueVnd - costBasisVnd;
  const unrealizedPnlPercent = costBasisVnd > 0 ? Math.round((unrealizedPnlVnd / costBasisVnd) * 10000) / 100 : 0;

  return {
    holdingId: holding.id,
    costBasisVnd,
    effectiveUnitPriceVnd,
    marketValueVnd,
    unrealizedPnlVnd,
    unrealizedPnlPercent,
    realizedPnlVnd: Math.round(holding.realizedPnlVnd || 0),
    priceSource,
  };
}

export function summarizePortfolio(holdings: InvestmentHolding[]): PortfolioSummary {
  const active = holdings.filter(h => !h.deletedAt && h.quantity > 0);
  const byClass: PortfolioSummary['byClass'] = { stock: 0, bond: 0, etf: 0, gold: 0 };
  const items: HoldingMetrics[] = [];

  let totalCostBasisVnd = 0;
  let totalMarketValueVnd = 0;
  let totalRealizedPnlVnd = 0;

  for (const h of active) {
    const m = computeHoldingMetrics(h);
    items.push(m);
    totalCostBasisVnd += m.costBasisVnd;
    totalMarketValueVnd += m.marketValueVnd;
    totalRealizedPnlVnd += m.realizedPnlVnd;
    byClass[h.assetClass] = (byClass[h.assetClass] || 0) + m.marketValueVnd;
  }

  const totalUnrealizedPnlVnd = totalMarketValueVnd - totalCostBasisVnd;
  const totalUnrealizedPnlPercent =
    totalCostBasisVnd > 0 ? Math.round((totalUnrealizedPnlVnd / totalCostBasisVnd) * 10000) / 100 : 0;

  return {
    totalCostBasisVnd,
    totalMarketValueVnd,
    totalUnrealizedPnlVnd,
    totalUnrealizedPnlPercent,
    totalRealizedPnlVnd,
    byClass,
    items,
  };
}
