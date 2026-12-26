/**
 * Offline-first remote AI training config synced from Cloudflare D1 (`/api/ai/config`).
 * Allows tuning prompts, extra rules, and warning thresholds live from `/admin`
 * without rebuilding or updating the LTMsav APK.
 */

export interface RemoteAiConfig {
  version: string;
  extraRules: string;
  generalPrompt: string;
  personalPrompt: string;
  expenseWarningThreshold: number;
  walletDrainPercent: number;
  fetchedAt?: number;
}

const STORAGE_KEY = 'ltmsav_ai_remote_config';
const DEFAULT_BACKEND = 'https://ltmsav-api.tranlocbtr99.workers.dev';
const CACHE_TTL_MS = 10 * 60_000; // 10 minutes

export const DEFAULT_REMOTE_AI_CONFIG: RemoteAiConfig = {
  version: '0',
  extraRules: '',
  generalPrompt: '',
  personalPrompt: '',
  expenseWarningThreshold: 1_000_000,
  walletDrainPercent: 30,
};

export function getCachedRemoteAiConfig(): RemoteAiConfig {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_REMOTE_AI_CONFIG;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_REMOTE_AI_CONFIG;
    const parsed = JSON.parse(raw) as Partial<RemoteAiConfig>;
    return {
      version: String(parsed.version || '0'),
      extraRules: typeof parsed.extraRules === 'string' ? parsed.extraRules : '',
      generalPrompt: typeof parsed.generalPrompt === 'string' ? parsed.generalPrompt : '',
      personalPrompt: typeof parsed.personalPrompt === 'string' ? parsed.personalPrompt : '',
      expenseWarningThreshold:
        typeof parsed.expenseWarningThreshold === 'number' && parsed.expenseWarningThreshold > 0
          ? parsed.expenseWarningThreshold
          : 1_000_000,
      walletDrainPercent:
        typeof parsed.walletDrainPercent === 'number' && parsed.walletDrainPercent > 0
          ? parsed.walletDrainPercent
          : 30,
      fetchedAt: parsed.fetchedAt,
    };
  } catch {
    return DEFAULT_REMOTE_AI_CONFIG;
  }
}

export async function refreshRemoteAiConfig(cloudApiBaseUrl?: string, force = false): Promise<RemoteAiConfig> {
  const cached = getCachedRemoteAiConfig();
  if (!force && cached.fetchedAt && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }

  const base = (cloudApiBaseUrl || DEFAULT_BACKEND).trim().replace(/\/+$/, '');
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${base}/api/ai/config`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return cached;

    const data = (await res.json()) as Partial<RemoteAiConfig>;
    const next: RemoteAiConfig = {
      version: String(data.version || '1'),
      extraRules: typeof data.extraRules === 'string' ? data.extraRules.slice(0, 4000) : '',
      generalPrompt: typeof data.generalPrompt === 'string' ? data.generalPrompt.slice(0, 8000) : '',
      personalPrompt: typeof data.personalPrompt === 'string' ? data.personalPrompt.slice(0, 8000) : '',
      expenseWarningThreshold:
        typeof data.expenseWarningThreshold === 'number' && data.expenseWarningThreshold > 0
          ? data.expenseWarningThreshold
          : 1_000_000,
      walletDrainPercent:
        typeof data.walletDrainPercent === 'number' && data.walletDrainPercent > 0
          ? data.walletDrainPercent
          : 30,
      fetchedAt: Date.now(),
    };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      /* ignore quota errors */
    }
    return next;
  } catch {
    return cached;
  }
}
