export interface MarketQuote {
  symbol: string;
  priceVnd: number;
  changePercent?: number;
  unit?: string;
  source: string;
  updatedAt: string;
}

export interface MarketPricesResponse {
  quotes: Record<string, MarketQuote>;
  fetchedAt: string;
  cached?: boolean;
}

const CACHE_KEY = 'ltmsav_market_prices_cache_v1';
const LOCAL_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function readCachedMarketPrices(): MarketPricesResponse | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as MarketPricesResponse;
  } catch {
    return null;
  }
}

export async function fetchMarketPrices(
  apiBaseUrl: string,
  symbols: string[],
  includeGold: boolean,
  forceRefresh = false
): Promise<MarketPricesResponse | null> {
  const cleanSymbols = [...new Set(symbols.map(s => s.trim().toUpperCase()).filter(Boolean))];
  const cached = readCachedMarketPrices();
  const cachedQuotes = cached?.quotes || {};
  const hasAllSymbols = cleanSymbols.every(sym => Boolean(cachedQuotes[sym]));
  const hasGoldIfNeeded = !includeGold || Object.keys(cachedQuotes).some(k => !cleanSymbols.includes(k));
  if (!forceRefresh && cached && Date.now() - Date.parse(cached.fetchedAt) < LOCAL_TTL_MS && hasAllSymbols && hasGoldIfNeeded) {
    return cached;
  }

  const base = (apiBaseUrl || '').replace(/\/+$/, '');
  if (!base) return cached;

  const params = new URLSearchParams();
  if (cleanSymbols.length > 0) params.set('symbols', cleanSymbols.join(','));
  if (includeGold) params.set('gold', '1');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${base}/api/market/prices?${params.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) return cached;
    const data = (await res.json()) as MarketPricesResponse;
    if (data && data.quotes && typeof data.quotes === 'object') {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
      } catch {
        // ignore storage quota
      }
      return data;
    }
    return cached;
  } catch {
    return cached;
  } finally {
    clearTimeout(timer);
  }
}
