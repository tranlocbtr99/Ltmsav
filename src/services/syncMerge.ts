/**
 * Non-destructive 2-way merge engine for LTMsav multi-device cloud sync.
 *
 * Strategy:
 * - Merges accounts, transactions, debts, investments, budgets, categories,
 *   and recurringRules by ID (categoryId for budgets).
 * - Uses last-write-wins (updatedAt || createdAt) per record, honoring deletedAt tombstones.
 * - Preserves local device settings (cloudToken, PIN, theme, API key).
 * - Adjusts merged account balances by the exact delta of non-conflicting transactions
 *   added ONLY on the opposite device, so offline writes on Device A and Device B
 *   never silently clobber each other.
 */

interface SyncRecord {
  id: string;
  updatedAt?: string;
  createdAt?: string;
  deletedAt?: string;
  [k: string]: unknown;
}

function recordTime(r: SyncRecord | undefined): string {
  if (!r) return '';
  return String(r.deletedAt || r.updatedAt || r.createdAt || '');
}

function mergeById<T extends SyncRecord>(local: T[] = [], remote: T[] = []): T[] {
  const map = new Map<string, T>();
  for (const item of local) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const item of remote) {
    if (!item || !item.id) continue;
    const prev = map.get(item.id);
    if (!prev || recordTime(item) > recordTime(prev)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

function txEffect(tx: any): { accountId: string; delta: number }[] {
  if (!tx || tx.deletedAt || !Number.isFinite(Number(tx.amount)) || Number(tx.amount) <= 0) {
    return [];
  }
  const amt = Number(tx.amount);
  if (tx.type === 'income') return [{ accountId: tx.accountId, delta: amt }];
  if (tx.type === 'transfer' && tx.targetAccountId && tx.targetAccountId !== tx.accountId) {
    return [
      { accountId: tx.accountId, delta: -amt },
      { accountId: tx.targetAccountId, delta: amt },
    ];
  }
  return [{ accountId: tx.accountId, delta: -amt }];
}

export interface MergeResult {
  mergedJson: string;
  changedLocal: boolean;
  changedRemote: boolean;
  addedTransactionsCount: number;
}

export function mergeBackupPayloads(localRawJson: string, remoteRawJson: string): MergeResult {
  const localPkg = JSON.parse(localRawJson) as Record<string, any>;
  const remotePkg = JSON.parse(remoteRawJson) as Record<string, any>;

  const localData = (localPkg.data || localPkg) as Record<string, any>;
  const remoteData = (remotePkg.data || remotePkg) as Record<string, any>;

  const localTxs: SyncRecord[] = Array.isArray(localData.transactions) ? localData.transactions : [];
  const remoteTxs: SyncRecord[] = Array.isArray(remoteData.transactions) ? remoteData.transactions : [];
  const localTxMap = new Map(localTxs.map(t => [t.id, t]));
  const remoteTxMap = new Map(remoteTxs.map(t => [t.id, t]));

  const mergedTransactions = mergeById(localTxs, remoteTxs);

  const localAccounts: SyncRecord[] = Array.isArray(localData.accounts) ? localData.accounts : [];
  const remoteAccounts: SyncRecord[] = Array.isArray(remoteData.accounts) ? remoteData.accounts : [];
  const localAccMap = new Map(localAccounts.map(a => [a.id, a]));
  const remoteAccMap = new Map(remoteAccounts.map(a => [a.id, a]));

  const allAccIds = new Set([...localAccMap.keys(), ...remoteAccMap.keys()]);
  const mergedAccounts: SyncRecord[] = [];
  const deltaByAcc = new Map<string, number>();

  for (const id of allAccIds) {
    const la = localAccMap.get(id);
    const ra = remoteAccMap.get(id);
    if (la && !ra) {
      mergedAccounts.push({ ...la });
    } else if (!la && ra) {
      mergedAccounts.push({ ...ra });
    } else if (la && ra) {
      // Pick newer metadata/balance as base, then reconcile transactions exclusive to the opposite side.
      const useRemoteBase = recordTime(ra) > recordTime(la);
      const base = { ...(useRemoteBase ? ra : la) };
      const otherSideTxs = useRemoteBase ? localTxs : remoteTxs;
      const baseSideMap = useRemoteBase ? remoteTxMap : localTxMap;

      let extraDelta = 0;
      for (const tx of otherSideTxs) {
        if (baseSideMap.has(tx.id)) continue; // Already accounted for on base side
        for (const eff of txEffect(tx)) {
          if (eff.accountId === id) extraDelta += eff.delta;
        }
      }
      if (extraDelta !== 0) {
        base.balance = Number(base.balance || 0) + extraDelta;
        deltaByAcc.set(id, extraDelta);
      }
      mergedAccounts.push(base);
    }
  }

  // Merge budgets by categoryId (fallback id)
  const budgetMap = new Map<string, any>();
  for (const b of Array.isArray(localData.budgets) ? localData.budgets : []) {
    const k = b.categoryId || b.id;
    if (k) budgetMap.set(k, b);
  }
  for (const b of Array.isArray(remoteData.budgets) ? remoteData.budgets : []) {
    const k = b.categoryId || b.id;
    if (!k) continue;
    const prev = budgetMap.get(k);
    if (!prev || recordTime(b) > recordTime(prev)) {
      budgetMap.set(k, b);
    }
  }

  const localPet = localData.savingsPet;
  const remotePet = remoteData.savingsPet;
  let mergedPet = localPet || remotePet;
  if (localPet && remotePet) {
    const newer = String(remotePet.updatedAt || '') > String(localPet.updatedAt || '') ? remotePet : localPet;
    const older = newer === remotePet ? localPet : remotePet;
    const historyMap = new Map<string, any>();
    for (const h of [...(older.feedHistory || []), ...(newer.feedHistory || [])]) {
      if (h && h.id) historyMap.set(h.id, h);
    }
    mergedPet = {
      ...newer,
      totalFedVnd: Math.max(Number(localPet.totalFedVnd || 0), Number(remotePet.totalFedVnd || 0)),
      streakDays: Math.max(Number(localPet.streakDays || 0), Number(remotePet.streakDays || 0)),
      feedHistory: Array.from(historyMap.values())
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 30),
    };
  }

  const mergedData: Record<string, any> = {
    ...localData,
    accounts: mergedAccounts,
    transactions: mergedTransactions,
    categories: mergeById(localData.categories, remoteData.categories),
    debts: mergeById(localData.debts, remoteData.debts),
    investments: mergeById(localData.investments, remoteData.investments),
    recurringRules: mergeById(localData.recurringRules, remoteData.recurringRules),
    savingsGoals: mergeById(localData.savingsGoals, remoteData.savingsGoals),
    ...(mergedPet ? { savingsPet: mergedPet } : {}),
    budgets: Array.from(budgetMap.values()),
    // Preserve device-local settings (cloudToken, PIN, theme, Gemini API key)
    settings: localData.settings,
  };

  let addedTransactionsCount = 0;
  for (const tx of remoteTxs) {
    if (!localTxMap.has(tx.id) && !tx.deletedAt) addedTransactionsCount++;
  }

  let changedLocal = addedTransactionsCount > 0 || deltaByAcc.size > 0;
  if (!changedLocal) {
    changedLocal =
      mergedAccounts.length !== localAccounts.length ||
      mergedTransactions.length !== localTxs.length ||
      JSON.stringify(mergedAccounts) !== JSON.stringify(localAccounts) ||
      JSON.stringify(mergedTransactions) !== JSON.stringify(localTxs) ||
      JSON.stringify(mergedData.debts) !== JSON.stringify(localData.debts || []) ||
      JSON.stringify(mergedData.investments) !== JSON.stringify(localData.investments || []) ||
      JSON.stringify(mergedData.savingsGoals) !== JSON.stringify(localData.savingsGoals || []) ||
      JSON.stringify(mergedData.budgets) !== JSON.stringify(localData.budgets || []);
  }

  const changedRemote =
    mergedAccounts.length !== remoteAccounts.length ||
    mergedTransactions.length !== remoteTxs.length ||
    JSON.stringify(mergedAccounts) !== JSON.stringify(remoteAccounts) ||
    JSON.stringify(mergedTransactions) !== JSON.stringify(remoteTxs) ||
    JSON.stringify(mergedData.debts) !== JSON.stringify(remoteData.debts || []) ||
    JSON.stringify(mergedData.investments) !== JSON.stringify(remoteData.investments || []) ||
    JSON.stringify(mergedData.savingsGoals) !== JSON.stringify(remoteData.savingsGoals || []) ||
    JSON.stringify(mergedData.budgets) !== JSON.stringify(remoteData.budgets || []);

  const mergedPkg = {
    ...localPkg,
    exportedAt: new Date().toISOString(),
    data: mergedData,
  };

  return {
    mergedJson: JSON.stringify(mergedPkg),
    changedLocal,
    changedRemote,
    addedTransactionsCount,
  };
}
