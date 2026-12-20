import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { storage } from './services/storage';
import {
  Account,
  AppSettings,
  Budget,
  Category,
  DebtOrLoan,
  InvestmentHolding,
  PendingBankTx,
  RecurringRule,
  Transaction,
} from './types';
import {
  exportNativeJsonBackup,
  openBankNotificationSettings,
  pullPendingBankNotifications,
  syncBankCaptureConfig,
  syncSystemBarsTheme,
} from './services/bankCaptureBridge';
import { useOnlineStatus } from './hooks/usePWA';
import { TopBar, FloatingDock, ScreenId } from './ui/Shell';
import { HomeScreen } from './screens/HomeScreen';
import { LedgerScreen, LedgerTab } from './screens/LedgerScreen';
import { AiScreen } from './screens/AiScreen';
import { AssetsScreen } from './screens/AssetsScreen';
import { PlanScreen } from './screens/PlanScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { AddTransactionModal } from './components/AddTransactionModal';
import { EditTransactionModal } from './components/EditTransactionModal';
import { SecurityLockScreen } from './components/SecurityLockScreen';
import { SplashScreen } from './components/SplashScreen';
import { ConfirmationHost } from './components/Confirmation';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import { checkAppUpdate, AppUpdateInfo } from './services/updateManager';
import { runAutoSyncCycle } from './services/autoSync';
import release from '../release.json';

export const App: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [screen, setScreen] = useState<ScreenId>('home');
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('history');
  const [ledgerAccountId, setLedgerAccountId] = useState<string>('all');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [debts, setDebts] = useState<DebtOrLoan[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [investments, setInvestments] = useState<InvestmentHolding[]>([]);
  const [pendingBankTxs, setPendingBankTxs] = useState<PendingBankTx[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => storage.getSettings());
  const [isDark, setIsDark] = useState(false);

  const [assetsHidden, setAssetsHidden] = useState(() => {
    try { return localStorage.getItem('ltmsav_assets_hidden') === 'true'; }
    catch { return false; }
  });
  const [showSplash, setShowSplash] = useState(true);
  const [isLocked, setIsLocked] = useState(() => !!storage.getSettings().securityEnabled);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editTx, setEditTx] = useState<Transaction | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  };

  const reload = () => {
    setAccounts(storage.getAccounts());
    setCategories(storage.getCategories());
    setTransactions(storage.getTransactions());
    setBudgets(storage.getBudgets());
    setDebts(storage.getDebtsAndLoans());
    setRecurringRules(storage.getRecurringRules());
    setInvestments(storage.getInvestments());
    setPendingBankTxs(storage.getPendingBankTxs());
    setSettings(storage.getSettings());
  };

  useEffect(() => {
    reload();
    checkAppUpdate(release.versionName).then(info => {
      if (info?.isUpdateAvailable) setUpdateInfo(info);
    });
  }, []);

  // Sync CSS dark class, meta theme-color, AND native Android status/nav bar icon colors
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      setIsDark(dark);
      document.documentElement.classList.toggle('dark', dark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#07090f' : '#eef2f9');
      void syncSystemBarsTheme(dark);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings.theme]);

  // Auto-pull pending bank notifications on mount and when returning to foreground
  useEffect(() => {
    if (!settings.bankCaptureEnabled) return;
    let cancelled = false;
    let inFlight = false;

    const autoPull = async () => {
      if (inFlight || cancelled) return;
      inFlight = true;
      try {
        const added = await pullPendingBankNotifications(
          storage.getAccounts(),
          storage.getCategories(),
          storage.getTransactions()
        );
        if (!cancelled && added.length > 0) {
          setPendingBankTxs(storage.getPendingBankTxs());
          showToast(`Phát hiện ${added.length} biến động mới`);
        }
      } finally {
        inFlight = false;
      }
    };

    void autoPull();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void autoPull();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [settings.bankCaptureEnabled]);

  // Automatic non-destructive 2-way cloud sync across multiple devices (debounced 2.5s + on foreground).
  useEffect(() => {
    const cloudToken = settings.cloudToken || '';
    if (!cloudToken || !isOnline || settings.cloudBackupE2eEnabled) return;

    let cancelled = false;
    const syncOnce = async () => {
      const res = await runAutoSyncCycle({
        baseUrl: settings.cloudApiBaseUrl,
        token: cloudToken,
        schemaVersion: 8,
        appVersion: release.versionName,
        e2eEnabled: settings.cloudBackupE2eEnabled,
        exportLocalJson: () => storage.exportBackup(),
        applyMergedJson: (json) => storage.importBackup(json),
      });
      if (!cancelled && res.pulled) {
        reload();
        if (res.addedTxCount > 0) {
          showToast(`Đã tự động đồng bộ +${res.addedTxCount} giao dịch từ thiết bị khác`);
        }
      }
    };

    const timer = setTimeout(() => {
      void syncOnce();
    }, 2500);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncOnce();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [settings.cloudToken, settings.cloudApiBaseUrl, settings.cloudBackupE2eEnabled, isOnline, transactions, accounts]);

  const toggleHidden = () => {
    const next = !assetsHidden;
    setAssetsHidden(next);
    try { localStorage.setItem('ltmsav_assets_hidden', String(next)); } catch {}
  };

  const toggleTheme = () => {
    const next: AppSettings = { ...settings, theme: isDark ? 'light' : 'dark' };
    storage.saveSettings(next);
    setSettings(next);
  };

  const categoryActions = {
    onCreateCategory: (c: Omit<Category, 'id'>) => { const created = storage.addCategory(c); reload(); return created; },
    onUpdateCategory: (id: string, name: string) => { storage.updateCategory(id, name); reload(); },
    onDeleteCategory: (id: string) => { storage.deleteCategory(id); reload(); },
  };

  const handleAddTx = (tx: Omit<Transaction, 'id' | 'createdAt'>) => {
    const created = storage.addTransaction(tx);
    reload();
    showToast(`Đã ghi: ${created.description}`);
  };

  const handleExportBackup = async () => {
    const json = storage.exportBackup();
    const filename = `LTMsav_Backup_${new Date().toISOString().split('T')[0]}.json`;
    if (Capacitor.isNativePlatform()) {
      const res = await exportNativeJsonBackup(filename, json, true);
      if (res?.success) {
        showToast(`Đã lưu: ${res.path}`);
        return;
      }
    }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất tệp sao lưu JSON');
  };

  const handleImportBackup = (json: string) => {
    const res = storage.importBackup(json);
    if (res.success) reload();
    showToast(res.message);
    return res;
  };

  const handleApprovePending = (item: PendingBankTx) => {
    const accountId = item.matchedAccountId || accounts[0]?.id;
    const categoryId = item.suggestedCategoryId || categories.find(c => c.type === item.type)?.id || categories[0]?.id;
    if (!accountId || !categoryId) {
      showToast('Hãy tạo ít nhất 1 ví trước khi duyệt.');
      return;
    }
    try {
      storage.addTransaction({
        type: item.type,
        amount: item.amount,
        accountId,
        categoryId,
        date: item.receivedAt.slice(0, 10),
        description: item.description,
        note: `Tự động từ ${item.bankLabel}`,
      });
      storage.updatePendingBankTxStatus(item.id, 'approved');
      reload();
      showToast(`Đã duyệt: ${item.description}`);
    } catch (err: any) {
      showToast(err?.message || 'Không thể duyệt giao dịch này.');
    }
  };

  if (isLocked) {
    return (
      <SecurityLockScreen
        correctPin={settings.pinCode || '1234'}
        biometricEnabled={settings.biometricEnabled}
        onUnlock={() => setIsLocked(false)}
      />
    );
  }

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  const pendingCount = pendingBankTxs.filter(i => i.status === 'pending').length;

  return (
    <div className="lg-app">
      <TopBar
        current={screen}
        isDark={isDark}
        isOnline={isOnline}
        securityEnabled={settings.securityEnabled}
        onNavigate={setScreen}
        onToggleTheme={toggleTheme}
        onLock={() => setIsLocked(true)}
      />

      <main className="lg-main">
        <AppUpdateBanner updateInfo={updateInfo} />

        {screen === 'home' && (
          <HomeScreen
            accounts={accounts}
            categories={categories}
            transactions={transactions}
            investments={investments}
            pendingBankCount={pendingCount}
            assetsHidden={assetsHidden}
            onToggleHidden={toggleHidden}
            onOpenAdd={() => setIsAddOpen(true)}
            onSelectTx={setEditTx}
            onNavigate={setScreen}
            onOpenPending={() => { setLedgerTab('pending'); setScreen('ledger'); }}
          />
        )}

        {screen === 'ledger' && (
          <LedgerScreen
            tab={ledgerTab}
            onTabChange={setLedgerTab}
            accountFilter={ledgerAccountId}
            onAccountFilterChange={setLedgerAccountId}
            transactions={transactions}
            accounts={accounts}
            categories={categories}
            pendingBankTxs={pendingBankTxs}
            captureEnabled={!!settings.bankCaptureEnabled}
            onToggleCapture={async () => {
              const next = { ...settings, bankCaptureEnabled: !settings.bankCaptureEnabled };
              storage.saveSettings(next);
              setSettings(next);
              await syncBankCaptureConfig(!!next.bankCaptureEnabled, next.bankPackageWhitelist);
              showToast(next.bankCaptureEnabled ? 'Đã bật tự động bắt' : 'Đã tắt tự động bắt');
            }}
            onOpenNotifSettings={() => { void openBankNotificationSettings().catch(() => showToast('Chỉ hỗ trợ trên Android.')); }}
            onSyncBank={async () => {
              const added = await pullPendingBankNotifications(accounts, categories, transactions);
              reload();
              showToast(added.length > 0 ? `Phát hiện ${added.length} biến động mới` : 'Không có thông báo mới');
            }}
            onApprovePending={handleApprovePending}
            onIgnorePending={(id) => { storage.updatePendingBankTxStatus(id, 'ignored'); reload(); }}
            onClearResolved={() => { storage.clearResolvedPendingBankTxs(); reload(); }}
            onSelectTx={setEditTx}
            onOpenAdd={() => setIsAddOpen(true)}
          />
        )}

        {screen === 'ai' && (
          <AiScreen
            transactions={transactions}
            accounts={accounts}
            categories={categories}
            debts={debts}
            budgets={budgets}
            investments={investments}
            recurringRules={recurringRules}
            settings={settings}
            onAddTransaction={handleAddTx}
            onToast={showToast}
          />
        )}

        {screen === 'assets' && (
          <AssetsScreen
            accounts={accounts}
            debts={debts}
            investments={investments}
            cloudApiBaseUrl={settings.cloudApiBaseUrl}
            assetsHidden={assetsHidden}
            onViewAccount={(id) => { setLedgerAccountId(id); setLedgerTab('history'); setScreen('ledger'); }}
            onAddAccount={(acc) => { storage.addAccount(acc); reload(); showToast(`Đã thêm: ${acc.name}`); }}
            onEditAccount={(id, u) => { storage.updateAccount(id, u); reload(); showToast('Đã cập nhật ví'); }}
            onAdjustBalance={(id, b, r) => { storage.adjustAccountBalance(id, b, r); reload(); showToast('Đã điều chỉnh số dư'); }}
            onDeleteAccount={(id) => {
              const ok = storage.deleteAccount(id);
              if (ok) {
                if (ledgerAccountId === id) setLedgerAccountId('all');
                reload();
                showToast('Đã xóa ví');
              } else {
                showToast('Không thể xóa ví đang có giao dịch liên kết.');
              }
            }}
            onAddDebtOrLoan={(d) => { storage.addDebtOrLoan(d); reload(); showToast(`Đã ghi nhận: ${d.person}`); }}
            onRecordPayment={(id, amt) => { storage.recordDebtPayment(id, amt); reload(); showToast('Đã ghi thanh toán'); }}
            onDeleteDebtOrLoan={(id) => { storage.deleteDebtOrLoan(id); reload(); showToast('Đã xóa khoản mục'); }}
            onUpsertInvestment={(h) => { storage.upsertInvestment(h); reload(); }}
            onDeleteInvestment={(id) => { storage.deleteInvestment(id); reload(); showToast('Đã xóa tài sản'); }}
            onToast={showToast}
          />
        )}

        {screen === 'plan' && (
          <PlanScreen
            accounts={accounts}
            categories={categories}
            transactions={transactions}
            budgets={budgets}
            debts={debts}
            recurringRules={recurringRules}
            settings={settings}
            onSetBudget={(catId, limit) => { storage.setBudget(catId, limit); reload(); showToast('Đã cập nhật ngân sách'); }}
            onDeleteBudget={(id) => { storage.deleteBudget(id); reload(); showToast('Đã xóa ngân sách'); }}
            onSaveRecurring={(rules) => { storage.saveRecurringRules(rules); setRecurringRules(rules); }}
            onAddTransaction={handleAddTx}
            onToast={showToast}
          />
        )}

        {screen === 'profile' && (
          <ProfileScreen
            settings={settings}
            categories={categories}
            accounts={accounts}
            transactions={transactions}
            isDark={isDark}
            onUpdateSettings={(s) => { storage.saveSettings(s); setSettings(s); }}
            onToggleTheme={toggleTheme}
            onExportBackup={handleExportBackup}
            onGetBackupJson={() => storage.exportBackup()}
            onImportBackup={handleImportBackup}
            onResetData={() => { storage.resetToDefault(); reload(); showToast('Đã đặt lại dữ liệu'); }}
            onLockAppNow={() => setIsLocked(true)}
            onToast={showToast}
            {...categoryActions}
          />
        )}
      </main>

      <FloatingDock current={screen} pendingCount={pendingCount} onSelect={setScreen} />

      <AddTransactionModal
        {...categoryActions}
        accounts={accounts}
        categories={categories}
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onAdd={handleAddTx}
      />

      <EditTransactionModal
        {...categoryActions}
        transaction={editTx}
        accounts={accounts}
        categories={categories}
        isOpen={!!editTx}
        onClose={() => setEditTx(null)}
        onSave={(id, u) => { storage.editTransaction(id, u); reload(); showToast('Đã lưu thay đổi'); }}
        onDelete={(id) => { storage.deleteTransaction(id); reload(); showToast('Đã xóa giao dịch'); }}
      />

      {toast && (
        <div className="lg-toast-wrap">
          <div className="lg-toast lg-enter" role="status">
            <CheckCircle2 size={15} style={{ color: 'var(--income)' }} />
            <span>{toast}</span>
          </div>
        </div>
      )}

      <ConfirmationHost />
    </div>
  );
};
