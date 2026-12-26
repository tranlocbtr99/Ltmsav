import { DEFAULT_CLOUD_API_BASE_URL, cloudClient } from './cloudClient';
import { sha256Hex } from './e2eCrypto';
import { mergeBackupPayloads } from './syncMerge';

const LAST_CHECKSUM_KEY = 'ltmsav_last_sync_checksum';
const LAST_SYNC_AT_KEY = 'ltmsav_last_sync_at';

export interface AutoSyncStatus {
  state: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncAt?: string;
  message?: string;
}

let inFlight = false;

export function getLastSyncAt(): string | undefined {
  try {
    return localStorage.getItem(LAST_SYNC_AT_KEY) || undefined;
  } catch {
    return undefined;
  }
}

export async function runAutoSyncCycle(params: {
  baseUrl?: string;
  token: string;
  schemaVersion: number;
  appVersion: string;
  e2eEnabled?: boolean;
  exportLocalJson: () => string;
  applyMergedJson: (json: string) => { success: boolean; message: string };
}): Promise<{ synced: boolean; pulled: boolean; pushed: boolean; addedTxCount: number; message?: string }> {
  if (inFlight || !params.token) {
    return { synced: false, pulled: false, pushed: false, addedTxCount: 0 };
  }
  // Never silently upload unencrypted data when user enabled E2E encryption.
  if (params.e2eEnabled) {
    return { synced: false, pulled: false, pushed: false, addedTxCount: 0, message: 'Bật E2E: vui lòng sao lưu thủ công bằng mật khẩu mã hóa.' };
  }

  inFlight = true;
  const base = (params.baseUrl || DEFAULT_CLOUD_API_BASE_URL).trim().replace(/\/+$/, '');
  try {
    const localJson = params.exportLocalJson();
    const localHash = await sha256Hex(localJson);
    const lastHash = localStorage.getItem(LAST_CHECKSUM_KEY) || '';

    const meta = await cloudClient.getBackupMeta(base, params.token);
    let pulled = false;
    let pushed = false;
    let addedTxCount = 0;

    if (!meta.exists) {
      // First upload for this account
      await cloudClient.uploadBackup(base, params.token, localJson, {
        schemaVersion: params.schemaVersion,
        appVersion: params.appVersion,
      });
      localStorage.setItem(LAST_CHECKSUM_KEY, localHash);
      localStorage.setItem(LAST_SYNC_AT_KEY, new Date().toISOString());
      return { synced: true, pulled: false, pushed: true, addedTxCount: 0 };
    }

    if (meta.isEncrypted) {
      return { synced: false, pulled: false, pushed: false, addedTxCount: 0, message: 'Bản Cloud đang mã hóa E2E.' };
    }

    const remoteChanged = Boolean(meta.checksum && meta.checksum !== lastHash && meta.checksum !== localHash);
    const localChanged = localHash !== lastHash;

    if (!remoteChanged && !localChanged) {
      return { synced: true, pulled: false, pushed: false, addedTxCount: 0 };
    }

    if (remoteChanged) {
      const remoteJson = await cloudClient.downloadBackup(base, params.token);
      const merged = mergeBackupPayloads(localJson, remoteJson);
      addedTxCount = merged.addedTransactionsCount;

      if (merged.changedLocal) {
        const res = params.applyMergedJson(merged.mergedJson);
        if (!res.success) {
          return { synced: false, pulled: false, pushed: false, addedTxCount: 0, message: res.message };
        }
        pulled = true;
      }

      if (merged.changedRemote || merged.changedLocal) {
        const finalHash = await sha256Hex(merged.mergedJson);
        await cloudClient.uploadBackup(base, params.token, merged.mergedJson, {
          schemaVersion: params.schemaVersion,
          appVersion: params.appVersion,
        });
        localStorage.setItem(LAST_CHECKSUM_KEY, finalHash);
        pushed = true;
      } else {
        localStorage.setItem(LAST_CHECKSUM_KEY, meta.checksum || localHash);
      }
    } else if (localChanged) {
      await cloudClient.uploadBackup(base, params.token, localJson, {
        schemaVersion: params.schemaVersion,
        appVersion: params.appVersion,
      });
      localStorage.setItem(LAST_CHECKSUM_KEY, localHash);
      pushed = true;
    }

    localStorage.setItem(LAST_SYNC_AT_KEY, new Date().toISOString());
    return { synced: true, pulled, pushed, addedTxCount };
  } catch (err: any) {
    return {
      synced: false,
      pulled: false,
      pushed: false,
      addedTxCount: 0,
      message: err?.message || 'Đồng bộ tạm gián đoạn.',
    };
  } finally {
    inFlight = false;
  }
}
