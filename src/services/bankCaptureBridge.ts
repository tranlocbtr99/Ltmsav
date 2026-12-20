import { registerPlugin } from '@capacitor/core';
import { Account, Category, PendingBankTx, Transaction } from '../types';
import { parseBankNotification, RawBankNotificationInput } from './bankNotificationParser';
import { storage } from './storage';

interface BankCapturePluginInterface {
  isPermissionGranted(): Promise<{ granted: boolean }>;
  openNotificationAccessSettings(): Promise<void>;
  setEnabled(opts: { enabled: boolean }): Promise<void>;
  setWhitelist(opts: { packages: string[] }): Promise<void>;
  drainPendingNotifications(): Promise<{ items: RawBankNotificationInput[] }>;
  exportJsonBackup(opts: { filename: string; content: string; share?: boolean }): Promise<{ success: boolean; path: string }>;
  setSystemBarsTheme(opts: { isDark: boolean }): Promise<void>;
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

export async function openBankNotificationSettings(): Promise<void> {
  await BankCapture.openNotificationAccessSettings();
}

export async function syncBankCaptureConfig(enabled: boolean, whitelist?: string[]): Promise<void> {
  try {
    await BankCapture.setEnabled({ enabled });
    if (whitelist && whitelist.length > 0) {
      await BankCapture.setWhitelist({ packages: whitelist });
    }
  } catch {
    // Web/PWA environment — plugin unavailable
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
