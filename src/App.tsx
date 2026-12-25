import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { storage } from './services/storage';
import {
  Account,
  AppSettings,
  BankCaptureStatus,
  BankDebugLogEntry,
  Budget,
  Category,
  DebtOrLoan,
  InvestmentHolding,
  LocalReminderConfig,
  PendingBankApproveOptions,
  PendingBankTx,
  RecurringRule,
  SavingsGoal,
  SavingsPetState,
  Transaction,
} from './types';
import { DEFAULT_SAVINGS_PET } from './services/petEngine';
import {
  clearBankDebugLog,
  clearPendingSharedImage,
  exportNativeJsonBackup,
  getBankCaptureStatus,
  getBankDebugLog,
  getPendingSharedImage,
  openBankNotificationSettings,
  pullPendingBankNotifications,
  syncBankCaptureConfig,
  syncBankIncludeSms,
  syncSystemBarsTheme,
} from './services/bankCaptureBridge';
import { syncAllReminders } from './services/reminderManager';
import { generateCashflowForecast } from './services/forecastEngine';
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
import { OtaUpdateModal } from './components/OtaUpdateModal';
import {
  AppUpdateInfo,
  IDLE_OTA_STATE,
  OtaDownloadState,
  checkAppUpdate,
  getCachedOtaState,
  startOtaDownload,
  triggerOtaInstall,
} from './services/updateManager';
import { cancelNativeOtaDownload } from './services/bankCaptureBridge';
import { runAutoSyncCycle } from './services/autoSync';
import release from '../release.json';

export const App: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [screen, setScreen] = useState<ScreenId>('home');
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('history');
  const [planSub, setPlanSub] = useState<'budgets' | 'goals' | 'recurring' | 'forecast'>('budgets');
  const [ledgerAccountId, setLedgerAccountId] = useState<string>('all');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [debts, setDebts] = useState<DebtOrLoan[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [investments, setInvestments] = useState<InvestmentHolding[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [savingsPet, setSavingsPet] = useState<SavingsPetState>(DEFAULT_SAVINGS_PET);
  const [pendingBankTxs, setPendingBankTxs] = useState<PendingBankTx[]>([]);
  const [bankStatus, setBankStatus] = useState<BankCaptureStatus | null>(null);
  const [bankDebugLog, setBankDebugLog] = useState<BankDebugLogEntry[]>([]);
  const [incomingReceipt, setIncomingReceipt] = useState<{ imageBase64: string; mimeType: string } | null>(null);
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
  const [otaState, setOtaState] = useState<OtaDownloadState>(IDLE_OTA_STATE);
  const [otaModalOpen, setOtaModalOpen] = useState(false);
  const [whatsNewOnly, setWhatsNewOnly] = useState(false);
  const otaCancelRef = React.useRef<(() => void) | null>(null);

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
    setSavingsGoals(storage.getSavingsGoals());
    setSavingsPet(storage.getSavingsPet());
    setPendingBankTxs(storage.getPendingBankTxs());
    setSettings(storage.getSettings());
  };

  const handleStartOtaDownload = async (infoOverride?: AppUpdateInfo) => {
    const target = infoOverride || updateInfo;
    if (!target) return;
    if (otaState.status === 'downloading') return;
    otaCancelRef.current?.();
    const cancelFn = await startOtaDownload(target, (next) => {
      setOtaState(next);
      if (next.status === 'ready') {
        showToast(`Đã tải xong LTMsav v${next.version}!`);
      } else if (next.status === 'error') {
        showToast(next.error || 'Tải cập nhật thất bại.');
      }
    });
    otaCancelRef.current = cancelFn;
  };

  const handleCancelOtaDownload = async () => {
    otaCancelRef.current?.();
    otaCancelRef.current = null;
    await cancelNativeOtaDownload();
    setOtaState(IDLE_OTA_STATE);
    showToast('Đã hủy tải bản cập nhật.');
  };

  const handleInstallOtaNow = async () => {
    const res = await triggerOtaInstall(updateInfo?.downloadUrl);
    if (res.message) showToast(res.message);
  };

  const handleFeedPet = (amount: number, goalId?: string) => {
    try {
      const { pet } = storage.feedSavingsPet(amount, goalId);
      setSavingsPet(pet);
      setSavingsGoals(storage.getSavingsGoals());
      showToast(`${pet.name} đã ăn +${new Intl.NumberFormat('vi-VN').format(amount)}₫ tiết kiệm!`);
    } catch (err: any) {
      showToast(err?.message || 'Không thể cho linh thú ăn.');
    }
  };

  const handleTapPet = () => {
    const next = storage.saveSavingsPet({
      ...savingsPet,
      petTaps: (savingsPet.petTaps || 0) + 1,
    });
    setSavingsPet(next);
  };

  const handleSavePetConfig = async (nextPet: SavingsPetState) => {
    const saved = storage.saveSavingsPet(nextPet);
    setSavingsPet(saved);
    await syncAllReminders(settings.reminders || { dailyEnabled: false, dailyTime: '21:00', creditDueEnabled: true, installmentDueEnabled: true }, accounts, debts, saved);
  };

  const refreshBankDiagnostics = async () => {
    const [st, log] = await Promise.all([getBankCaptureStatus(), getBankDebugLog()]);
    setBankStatus(st);
    setBankDebugLog(log);
  };

  useEffect(() => {
    reload();
    void getCachedOtaState(release.versionName).then(cached => {
      if (cached) setOtaState(cached);
    });
    checkAppUpdate(release.versionName).then(info => {
      if (info?.isUpdateAvailable) setUpdateInfo(info);
    });
  }, []);

  // Sync CSS dark class, visualTheme attribute, meta theme-color, AND native Android status/nav bar icon colors
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      const vtheme =
        settings.visualTheme && settings.visualTheme !== 'auto'
          ? settings.visualTheme
          : dark
            ? 'obsidian-gold'
            : 'glacier';
      setIsDark(dark);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.setAttribute('data-vtheme', vtheme);
      const themeColor =
        vtheme === 'emerald-prestige'
          ? dark
            ? '#0b1412'
            : '#edf4f1'
          : vtheme === 'aurora-violet'
            ? dark
              ? '#120e17'
              : '#f3eff6'
            : vtheme === 'obsidian-gold'
              ? dark
                ? '#0b0e13'
                : '#f2ede3'
              : dark
                ? '#0e1318'
                : '#f4f1ea';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor);
      void syncSystemBarsTheme(dark);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings.theme, settings.visualTheme]);

  // Always sync BankCapture config & check pending notifications / shared receipt on mount & foreground
  useEffect(() => {
    let cancelled = false;
    let inFlight = false;

    const syncAndPull = async () => {
      if (inFlight || cancelled) return;
      inFlight = true;
      try {
        const curSettings = storage.getSettings();
        const includeSms = curSettings.bankIncludeSms !== false;
        await syncBankCaptureConfig(!!curSettings.bankCaptureEnabled, curSettings.bankPackageWhitelist, includeSms);
        const st = await getBankCaptureStatus();
        if (!cancelled) setBankStatus(st);

        if (curSettings.bankCaptureEnabled) {
          const added = await pullPendingBankNotifications(
            storage.getAccounts(),
            storage.getCategories(),
            storage.getTransactions()
          );
          if (!cancelled && added.length > 0) {
            setPendingBankTxs(storage.getPendingBankTxs());
            showToast(`Phát hiện ${added.length} biến động mới`);
          }
        }

        const shared = await getPendingSharedImage();
        if (!cancelled && shared?.imageBase64) {
          await clearPendingSharedImage();
          setIncomingReceipt({ imageBase64: shared.imageBase64, mimeType: shared.mimeType || 'image/jpeg' });
          setScreen('ai');
          showToast('Đã nhận ảnh biên lai để quét bằng AI');
        }
      } finally {
        inFlight = false;
      }
    };

    void syncAndPull();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void syncAndPull();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [settings.bankCaptureEnabled, settings.bankIncludeSms]);

  // Automatic non-destructive 2-way cloud sync across multiple devices (debounced 2.5s + on foreground).
  useEffect(() => {
    const cloudToken = settings.cloudToken || '';
    if (!cloudToken || !isOnline || settings.cloudBackupE2eEnabled) return;

    let cancelled = false;
    const syncOnce = async () => {
      const res = await runAutoSyncCycle({
        baseUrl: settings.cloudApiBaseUrl,
        token: cloudToken,
        schemaVersion: 9,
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

  const handleApprovePending = (item: PendingBankTx, opts?: PendingBankApproveOptions) => {
    const accountId = opts?.accountId || item.matchedAccountId || accounts[0]?.id;
    const effType = opts?.type || item.type;
    const categoryId = opts?.categoryId || item.suggestedCategoryId || categories.find(c => c.type === effType)?.id || categories[0]?.id;
    if (!accountId || !categoryId) {
      showToast('Hãy tạo ít nhất 1 ví trước khi duyệt.');
      return;
    }
    try {
      storage.addTransaction({
        type: effType,
        amount: item.amount,
        accountId,
        categoryId,
        date: item.receivedAt.slice(0, 10),
        description: item.description,
        note: `Tự động từ ${item.bankLabel}`,
      });
      if (opts?.syncBalance && typeof item.balanceAfter === 'number' && item.balanceAfter > 0) {
        storage.adjustAccountBalance(accountId, item.balanceAfter, `Khớp số dư từ thông báo ${item.bankLabel}`);
      }
      storage.updatePendingBankTxStatus(item.id, 'approved');
      reload();
      showToast(
        opts?.syncBalance && item.balanceAfter
          ? `Đã duyệt & khớp số dư ${item.balanceAfter.toLocaleString('vi-VN')}₫`
          : `Đã duyệt: ${item.description}`
      );
    } catch (err: any) {
      showToast(err?.message || 'Không thể duyệt giao dịch này.');
    }
  };

  const handleSaveReminders = async (config: LocalReminderConfig) => {
    const next: AppSettings = { ...settings, reminders: config };
    storage.saveSettings(next);
    setSettings(next);
    const res = await syncAllReminders(config, accounts, debts, savingsPet);
    if (!res.permissionGranted && (config.dailyEnabled || config.creditDueEnabled || config.installmentDueEnabled)) {
      showToast('Chưa cấp quyền thông báo để hiển thị nhắc nhở.');
    } else if (Capacitor.isNativePlatform()) {
      showToast(`Đã đồng bộ ${res.scheduledCount} nhắc nhở cục bộ.`);
    } else {
      showToast('Đã lưu cài đặt nhắc nhở (kích hoạt lịch nền trên Android APK).');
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
  const liquidBalanceForForecast = accounts
    .filter(a => !a.deletedAt && a.type !== 'savings' && a.balance > 0)
    .reduce((s, a) => s + a.balance, 0);
  const homeForecast = generateCashflowForecast(liquidBalanceForForecast, settings.userProfile || {}, recurringRules, debts, 30);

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
        <AppUpdateBanner
          updateInfo={updateInfo}
          otaState={otaState}
          onOpenOtaModal={() => { setWhatsNewOnly(false); setOtaModalOpen(true); }}
          onInstallNow={() => { void handleInstallOtaNow(); }}
        />

        {screen === 'home' && (
          <HomeScreen
            accounts={accounts}
            categories={categories}
            transactions={transactions}
            investments={investments}
            savingsGoals={savingsGoals}
            savingsPet={savingsPet}
            pendingBankCount={pendingCount}
            forecastMinBalance={homeForecast.minBalance}
            forecastAlertCount={homeForecast.alerts.length}
            forecastSeries={homeForecast.dailyForecasts.map(d => d.projectedBalance)}
            assetsHidden={assetsHidden}
            onToggleHidden={toggleHidden}
            onOpenAdd={() => setIsAddOpen(true)}
            onSelectTx={setEditTx}
            onNavigate={setScreen}
            onOpenPending={() => { setLedgerTab('pending'); setScreen('ledger'); }}
            onOpenPet={() => { setPlanSub('goals'); setScreen('plan'); }}
            onQuickFeedPet={(amt) => handleFeedPet(amt)}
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
            includeSms={settings.bankIncludeSms !== false}
            bankStatus={bankStatus}
            bankDebugLog={bankDebugLog}
            onToggleCapture={async () => {
              const next = { ...settings, bankCaptureEnabled: !settings.bankCaptureEnabled };
              storage.saveSettings(next);
              setSettings(next);
              await syncBankCaptureConfig(!!next.bankCaptureEnabled, next.bankPackageWhitelist, next.bankIncludeSms !== false);
              await refreshBankDiagnostics();
              showToast(next.bankCaptureEnabled ? 'Đã bật tự động bắt' : 'Đã tắt tự động bắt');
            }}
            onToggleIncludeSms={async () => {
              const nextSms = !(settings.bankIncludeSms !== false);
              const next = { ...settings, bankIncludeSms: nextSms };
              storage.saveSettings(next);
              setSettings(next);
              await syncBankIncludeSms(nextSms);
              await refreshBankDiagnostics();
              showToast(nextSms ? 'Đã bật bắt thông báo SMS ngân hàng' : 'Chỉ bắt thông báo từ app ngân hàng');
            }}
            onOpenNotifSettings={() => { void openBankNotificationSettings().catch(() => showToast('Chỉ hỗ trợ trên Android.')); }}
            onSyncBank={async () => {
              const added = await pullPendingBankNotifications(accounts, categories, transactions);
              await refreshBankDiagnostics();
              reload();
              showToast(added.length > 0 ? `Phát hiện ${added.length} biến động mới` : 'Không có thông báo mới');
            }}
            onRefreshDebug={() => { void refreshBankDiagnostics(); }}
            onClearDebug={async () => {
              await clearBankDebugLog();
              setBankDebugLog([]);
              showToast('Đã xóa nhật ký thô cục bộ.');
            }}
            onApprovePending={handleApprovePending}
            onIgnorePending={(id) => { storage.updatePendingBankTxStatus(id, 'ignored'); reload(); }}
            onClearResolved={() => { storage.clearResolvedPendingBankTxs(); reload(); }}
            onRestoreTx={(id) => {
              try {
                storage.restoreTransaction(id);
                reload();
                showToast('Đã khôi phục giao dịch');
              } catch (err: any) {
                showToast(err?.message || 'Không thể khôi phục giao dịch.');
              }
            }}
            onPermanentDeleteTx={(id) => { storage.permanentlyDeleteTransaction(id); reload(); showToast('Đã xóa vĩnh viễn'); }}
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
            savingsGoals={savingsGoals}
            settings={settings}
            incomingReceipt={incomingReceipt}
            onConsumeIncomingReceipt={() => setIncomingReceipt(null)}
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
            activeSub={planSub}
            onSubChange={setPlanSub}
            accounts={accounts}
            categories={categories}
            transactions={transactions}
            budgets={budgets}
            debts={debts}
            recurringRules={recurringRules}
            savingsGoals={savingsGoals}
            savingsPet={savingsPet}
            settings={settings}
            onSetBudget={(catId, limit) => { storage.setBudget(catId, limit); reload(); showToast('Đã cập nhật ngân sách'); }}
            onDeleteBudget={(id) => { storage.deleteBudget(id); reload(); showToast('Đã xóa ngân sách'); }}
            onSaveRecurring={(rules) => { storage.saveRecurringRules(rules); setRecurringRules(rules); }}
            onUpsertGoal={(g) => { storage.upsertSavingsGoal(g); reload(); showToast(`Đã lưu hũ: ${g.name}`); }}
            onDepositGoal={(id, amt) => { storage.depositSavingsGoal(id, amt); reload(); showToast('Đã góp vào hũ tiết kiệm'); }}
            onDeleteGoal={(id) => { storage.deleteSavingsGoal(id); reload(); showToast('Đã xóa hũ tiết kiệm'); }}
            onFeedPet={handleFeedPet}
            onTapPet={handleTapPet}
            onSavePetConfig={(p) => { void handleSavePetConfig(p); }}
            onSaveReminders={(cfg) => { void handleSaveReminders(cfg); }}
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
            otaState={otaState}
            onOpenOtaModal={(info) => {
              if (info) setUpdateInfo(info);
              setWhatsNewOnly(false);
              setOtaModalOpen(true);
            }}
            onOpenWhatsNew={() => {
              setWhatsNewOnly(true);
              setOtaModalOpen(true);
            }}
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
        onDelete={(id) => { storage.softDeleteTransaction(id); reload(); showToast('Đã chuyển vào thùng rác (có thể hoàn tác)'); }}
      />

      {toast && (() => {
        const isAlertToast = /không thể|thất bại|chưa cấp quyền|chỉ hỗ trợ|không có/i.test(toast);
        return (
          <div className="lg-toast-wrap">
            <div className="lg-toast lg-enter" role="status">
              <span
                className={`sm-seal shrink-0 ${isAlertToast ? '' : 'sm-seal-jade'}`}
                aria-hidden="true"
              >
                {isAlertToast ? <AlertCircle size={13} /> : <CheckCircle2 size={13} />}
              </span>
              <span className="leading-snug">{toast}</span>
            </div>
          </div>
        );
      })()}

      <OtaUpdateModal
        open={otaModalOpen}
        whatsNewOnly={whatsNewOnly}
        currentVersion={release.versionName}
        updateInfo={updateInfo}
        otaState={otaState}
        onClose={() => setOtaModalOpen(false)}
        onStartDownload={() => { void handleStartOtaDownload(); }}
        onCancelDownload={() => { void handleCancelOtaDownload(); }}
        onInstallNow={() => { void handleInstallOtaNow(); }}
        onInstallLater={() => {
          setOtaModalOpen(false);
          showToast('Đã lưu bản cập nhật — bạn có thể cài đặt bất cứ lúc nào!');
        }}
      />

      <ConfirmationHost />
    </div>
  );
};
