import { RecurringRule, Transaction } from '../types';

export interface RecurringSuggestion {
  key: string;
  title: string;
  type: 'expense' | 'income';
  averageAmount: number;
  frequency: 'weekly' | 'monthly';
  day: number;
  accountId: string;
  categoryId: string;
  occurrences: number;
  lastDate: string;
}

function normalizeLabel(desc: string): string {
  return desc
    .toLowerCase()
    .replace(/[0-9]+/g, '')
    .replace(/[^\p{L}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseLocalDayMs(dateStr: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!m) return NaN;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
}

/**
 * Scans transaction history to detect repeated weekly (~7d) or monthly (~28-32d) bills/income.
 * Excludes patterns already covered by existing RecurringRules.
 */
export function detectRecurringCandidates(
  transactions: Transaction[],
  existingRules: RecurringRule[]
): RecurringSuggestion[] {
  const groups = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    if (tx.deletedAt) continue;
    if (tx.type !== 'expense' && tx.type !== 'income') continue;
    const label = normalizeLabel(tx.description || '');
    if (label.length < 3) continue;
    const key = `${tx.type}|${tx.categoryId}|${label}`;
    const list = groups.get(key) || [];
    list.push(tx);
    groups.set(key, list);
  }

  const existingKeys = new Set(
    existingRules.map(r => `${r.type}|${r.categoryId}|${normalizeLabel(r.title)}`)
  );

  const suggestions: RecurringSuggestion[] = [];
  const DAY_MS = 86_400_000;

  for (const [key, list] of groups.entries()) {
    if (existingKeys.has(key)) continue;
    if (list.length < 2) continue;

    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const intervals: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const diff = Math.round((parseLocalDayMs(sorted[i].date) - parseLocalDayMs(sorted[i - 1].date)) / DAY_MS);
      if (diff > 0) intervals.push(diff);
    }
    if (intervals.length === 0) continue;

    const avgInterval = intervals.reduce((s, d) => s + d, 0) / intervals.length;
    const avgAmount = Math.round(sorted.reduce((s, t) => s + t.amount, 0) / sorted.length);
    const maxDev = Math.max(...sorted.map(t => Math.abs(t.amount - avgAmount) / Math.max(1, avgAmount)));

    // Allow up to 20% variation (e.g., electricity/water bills)
    if (maxDev > 0.2) continue;

    let frequency: 'weekly' | 'monthly' | null = null;
    if (avgInterval >= 6 && avgInterval <= 8) frequency = 'weekly';
    else if (avgInterval >= 26 && avgInterval <= 35) frequency = 'monthly';
    if (!frequency) continue;

    const latest = sorted[sorted.length - 1];
    const latestDate = new Date(parseLocalDayMs(latest.date));
    const day = frequency === 'monthly' ? latestDate.getDate() : latestDate.getDay();

    suggestions.push({
      key,
      title: latest.description.trim(),
      type: latest.type as 'expense' | 'income',
      averageAmount: avgAmount,
      frequency,
      day,
      accountId: latest.accountId,
      categoryId: latest.categoryId,
      occurrences: sorted.length,
      lastDate: latest.date,
    });
  }

  return suggestions.sort((a, b) => b.occurrences - a.occurrences || b.averageAmount - a.averageAmount);
}
