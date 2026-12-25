import { registerPlugin } from '@capacitor/core';
import { Account, BankCaptureStatus, BankDebugLogEntry, Category, PendingBankTx, Transaction } from '../types';
import { parseBankNotification, RawBankNotificationInput } from './bankNotificationParser';
import { storage } from './storage';

export interface SharedImagePayload {
  imageBase64: string | null;
  mimeType?: string;
  receivedAt?: string;
}

export interface NativeOtaProgressPayload {
  status: 'downloading' | 'ready' | 'error' | 'cancelled';
  version: string;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  filePath?: string;
  error?: string;
}

export interface NativeDownloadedOtaInfo {
  version: string | null;
  filePath?: string;
  fileSize?: number;
  downloadedAt?: string;
}

interface BankCapturePluginInterface {
  isPermissionGranted(): Promise<{ granted: boolean }>;
  getServiceStatus(): Promise<BankCaptureStatus>;
  openNotificationAccessSettings(): Promise<void>;
  setEnabled(opts: { enabled: boolean }): Promise<void>;
  setIncludeSms(opts: { includeSms: boolean }): Promise<void>;
  setWhitelist(opts: { packages: string[] }): Promise<void>;
  drainPendingNotifications(): Promise<{ items: RawBankNotificationInput[] }>;
  getDebugLog(): Promise<{ items: BankDebugLogEntry[] }>;
  clearDebugLog(): Promise<void>;
  getPendingSharedImage(): Promise<SharedImagePayload>;
  clearPendingSharedImage(): Promise<void>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  scheduleReminder(opts: { id: number; title: string; body: string; triggerAtMillis: number; repeatDaily?: boolean }): Promise<{ scheduled: boolean; id: number }>;
  cancelReminder(opts: { id: number }): Promise<void>;
  exportJsonBackup(opts: { filename: string; content: string; share?: boolean }): Promise<{ success: boolean; path: string }>;
  setSystemBarsTheme(opts: { isDark: boolean }): Promise<void>;
  downloadOtaApk(opts: { url: string; version: string }): Promise<{ started: boolean }>;
  cancelOtaDownload(): Promise<void>;
  getDownloadedOta(): Promise<NativeDownloadedOtaInfo>;
  installDownloadedOta(): Promise<{ started: boolean; needsUnknownSourcesPermission?: boolean }>;
  clearDownloadedOta(): Promise<void>;
  addListener(eventName: 'otaDownloadProgress', listenerFunc: (data: NativeOtaProgressPayload) => void): Promise<{ remove: () => Promise<void> }>;
}

const BankCapture = registerPlugin<BankCapturePluginInterface>('BankCapture');

export async function isBankNotificationAccessGranted(): Promise<boolean> {
  try {
    const res = await BankCapture.isPermissionGranted();
    return !!res.granted;
  } catch {
    return false;
  }
}

export async function getBankCaptureStatus(): Promise<BankCaptureStatus | null> {
  try {
    return await BankCapture.getServiceStatus();
  } catch {
    return null;
  }
}

export async function openBankNotificationSettings(): Promise<void> {
  await BankCapture.openNotificationAccessSettings();
}

export async function syncBankCaptureConfig(enabled: boolean, whitelist?: string[], includeSms?: boolean): Promise<void> {
  try {
    await BankCapture.setEnabled({ enabled });
    if (whitelist && whitelist.length > 0) {
      await BankCapture.setWhitelist({ packages: whitelist });
    }
    if (typeof includeSms === 'boolean') {
      await BankCapture.setIncludeSms({ includeSms });
    }
  } catch {
    // Web/PWA environment — plugin unavailable
  }
}

export async function syncBankIncludeSms(includeSms: boolean): Promise<void> {
  try {
    await BankCapture.setIncludeSms({ includeSms });
  } catch {
    // Web/PWA environment
  }
}

export async function getBankDebugLog(): Promise<BankDebugLogEntry[]> {
  try {
    const res = await BankCapture.getDebugLog();
    return Array.isArray(res.items) ? res.items : [];
  } catch {
    return [];
  }
}

export async function clearBankDebugLog(): Promise<void> {
  try {
    await BankCapture.clearDebugLog();
  } catch {
    // Web/PWA environment
  }
}

export async function getPendingSharedImage(): Promise<SharedImagePayload | null> {
  try {
    const res = await BankCapture.getPendingSharedImage();
    return res && res.imageBase64 ? res : null;
  } catch {
    return null;
  }
}

export async function clearPendingSharedImage(): Promise<void> {
  try {
    await BankCapture.clearPendingSharedImage();
  } catch {
    // Web/PWA environment
  }
}

export async function requestReminderPermission(): Promise<boolean> {
  try {
    const res = await BankCapture.requestNotificationPermission();
    return !!res.granted;
  } catch {
    if (typeof Notification !== 'undefined' && Notification.requestPermission) {
      return (await Notification.requestPermission()) === 'granted';
    }
    return false;
  }
}

export async function scheduleNativeReminder(opts: {
  id: number;
  title: string;
  body: string;
  triggerAtMillis: number;
  repeatDaily?: boolean;
}): Promise<boolean> {
  try {
    const res = await BankCapture.scheduleReminder(opts);
    return !!res.scheduled;
  } catch {
    return false;
  }
}

export async function cancelNativeReminder(id: number): Promise<void> {
  try {
    await BankCapture.cancelReminder({ id });
  } catch {
    // Web/PWA environment
  }
}

export async function syncSystemBarsTheme(isDark: boolean): Promise<void> {
  try {
    await BankCapture.setSystemBarsTheme({ isDark });
  } catch {
    // Web/PWA environment
  }
}

export async function exportNativeJsonBackup(
  filename: string,
  content: string,
  share = false
): Promise<{ success: boolean; path: string } | null> {
  try {
    return await BankCapture.exportJsonBackup({ filename, content, share });
  } catch {
    return null;
  }
}

export async function startNativeOtaDownload(url: string, version: string): Promise<{ started: boolean }> {
  return await BankCapture.downloadOtaApk({ url, version });
}

export async function cancelNativeOtaDownload(): Promise<void> {
  try {
    await BankCapture.cancelOtaDownload();
  } catch {
    // Web/PWA fallback
  }
}

export async function getNativeDownloadedOta(): Promise<NativeDownloadedOtaInfo | null> {
  try {
    const res = await BankCapture.getDownloadedOta();
    return res && res.version ? res : null;
  } catch {
    return null;
  }
}

export async function installNativeDownloadedOta(): Promise<{ started: boolean; needsUnknownSourcesPermission?: boolean }> {
  return await BankCapture.installDownloadedOta();
}

export async function clearNativeDownloadedOta(): Promise<void> {
  try {
    await BankCapture.clearDownloadedOta();
  } catch {
    // Web/PWA fallback
  }
}

export async function subscribeNativeOtaProgress(
  onProgress: (data: NativeOtaProgressPayload) => void
): Promise<(() => void) | null> {
  try {
    const handle = await BankCapture.addListener('otaDownloadProgress', onProgress);
    return () => {
      void handle.remove();
    };
  } catch {
    return null;
  }
}

export async function pullPendingBankNotifications(
  accounts: Account[],
  categories: Category[],
  existingTx: Transaction[]
): Promise<PendingBankTx[]> {
  try {
    const { items } = await BankCapture.drainPendingNotifications();
    const added: PendingBankTx[] = [];
    for (const raw of items || []) {
      const parsed = parseBankNotification(raw, accounts, categories, existingTx);
      if (parsed && storage.addPendingBankTx(parsed)) {
        added.push(parsed);
      }
    }
    return added;
  } catch {
    return [];
  }
}
