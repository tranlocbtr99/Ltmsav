import { CloudAccountProfile } from '../types';
import { decryptBackupText, encryptBackupText, sha256Hex } from './e2eCrypto';

export interface CloudBackupMeta {
  exists: boolean;
  isEncrypted?: boolean;
  checksum?: string;
  sizeBytes?: number;
  schemaVersion?: number;
  appVersion?: string;
  updatedAt?: string;
}

export const DEFAULT_CLOUD_API_BASE_URL = 'https://ltmsav-api.tranlocbtr99.workers.dev';

export interface AuthResult {
  token: string;
  user: CloudAccountProfile;
}

function cleanBase(url: string): string {
  return (url || '').trim().replace(/\/+$/, '');
}

async function apiJson<T>(
  baseUrl: string,
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<T> {
  const base = cleanBase(baseUrl);
  if (!base) throw new Error('Chưa cấu hình URL Backend LTMsav.');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const res = await fetch(`${base}${path}`, { ...options, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((body as { error?: string }).error || `Lỗi máy chủ (${res.status})`);
  }
  return body as T;
}

export const cloudClient = {
  register(baseUrl: string, input: { username: string; nickname: string; password: string; email?: string; phone?: string }) {
    return apiJson<AuthResult>(baseUrl, '/api/auth/register', { method: 'POST', body: JSON.stringify(input) });
  },

  login(baseUrl: string, input: { username: string; password: string; deviceName?: string }) {
    return apiJson<AuthResult>(baseUrl, '/api/auth/login', { method: 'POST', body: JSON.stringify(input) });
  },

  logout(baseUrl: string, token: string) {
    return apiJson<{ ok: boolean }>(baseUrl, '/api/auth/logout', { method: 'POST', token });
  },

  getMe(baseUrl: string, token: string) {
    return apiJson<{ user: CloudAccountProfile }>(baseUrl, '/api/me', { token });
  },

  updateProfile(baseUrl: string, token: string, patch: { nickname?: string; email?: string; phone?: string; avatarUrl?: string }) {
    return apiJson<{ user: CloudAccountProfile }>(baseUrl, '/api/me', {
      method: 'PATCH',
      token,
      body: JSON.stringify(patch),
    });
  },

  setRecoveryPin(baseUrl: string, token: string, pin: string) {
    return apiJson<{ ok: boolean }>(baseUrl, '/api/me/set-recovery-pin', {
      method: 'POST',
      token,
      body: JSON.stringify({ pin }),
    });
  },

  resetWithPin(baseUrl: string, input: { username: string; pin: string; newPassword: string }) {
    return apiJson<{ ok: boolean }>(baseUrl, '/api/auth/reset-with-pin', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getBackupMeta(baseUrl: string, token: string) {
    return apiJson<CloudBackupMeta>(baseUrl, '/api/backup/meta', { token });
  },

  /**
   * Uploads backup to Cloudflare D1.
   * Server enforces 1-Latest-Backup per user (old backup is automatically replaced/deleted).
   */
  async uploadBackup(
    baseUrl: string,
    token: string,
    rawJson: string,
    meta: { schemaVersion: number; appVersion: string },
    passphrase?: string
  ): Promise<CloudBackupMeta> {
    const isEncrypted = !!(passphrase && passphrase.length >= 4);
    const payload = isEncrypted ? await encryptBackupText(rawJson, passphrase!) : rawJson;
    const checksum = await sha256Hex(rawJson);
    const encoded = btoa(unescape(encodeURIComponent(payload)));

    return apiJson<CloudBackupMeta>(baseUrl, '/api/backup', {
      method: 'PUT',
      token,
      body: JSON.stringify({
        payloadBase64: encoded,
        isEncrypted,
        checksum,
        sizeBytes: rawJson.length,
        schemaVersion: meta.schemaVersion,
        appVersion: meta.appVersion,
      }),
    });
  },

  async downloadBackup(baseUrl: string, token: string, passphrase?: string): Promise<string> {
    const res = await apiJson<{
      payloadBase64: string;
      isEncrypted: boolean;
      checksum: string;
    }>(baseUrl, '/api/backup', { token });
    const payload = decodeURIComponent(escape(atob(res.payloadBase64)));
    if (res.isEncrypted) {
      if (!passphrase) throw new Error('Bản sao lưu này đã được mã hóa E2E. Vui lòng nhập mật khẩu mã hóa.');
      return decryptBackupText(payload, passphrase);
    }
    return payload;
  },

  deleteBackup(baseUrl: string, token: string) {
    return apiJson<{ ok: boolean }>(baseUrl, '/api/backup', { method: 'DELETE', token });
  },

  listShares(baseUrl: string, token: string) {
    return apiJson<{
      mine: SharedBalanceItem[];
      sharedWithMe: SharedBalanceItem[];
    }>(baseUrl, '/api/shares', { token });
  },

  createShare(
    baseUrl: string,
    token: string,
    input: {
      label: string;
      targetUsername?: string;
      snapshot: SharedBalanceSnapshot;
      expiresInDays?: number | null;
    }
  ) {
    return apiJson<SharedBalanceItem>(baseUrl, '/api/shares', {
      method: 'POST',
      token,
      body: JSON.stringify(input),
    });
  },

  updateShare(baseUrl: string, token: string, shareToken: string, snapshot: SharedBalanceSnapshot, label?: string) {
    return apiJson<{ ok: boolean; updatedAt: string }>(baseUrl, `/api/shares/${shareToken}`, {
      method: 'PUT',
      token,
      body: JSON.stringify({ snapshot, label }),
    });
  },

  deleteShare(baseUrl: string, token: string, shareToken: string) {
    return apiJson<{ ok: boolean }>(baseUrl, `/api/shares/${shareToken}`, {
      method: 'DELETE',
      token,
    });
  },
};

export interface SharedBalanceSnapshot {
  showTotal: boolean;
  totalBalance: number;
  showCashflow?: boolean;
  thisMonthIncome?: number;
  thisMonthExpense?: number;
  accounts: { id: string; name: string; type: string; balance: number }[];
}

export interface SharedBalanceItem {
  token: string;
  label: string;
  ownerName?: string;
  targetUsername?: string;
  snapshot: SharedBalanceSnapshot;
  expiresAt?: number | null;
  updatedAt: string;
  shareUrl: string;
}
