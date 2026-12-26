import { validRecurringRule } from './recurrence';
import release from '../../release.json';
import { Account, Category, Transaction, Budget, DebtOrLoan, AuditLog, AppSettings, RecurringRule, InvestmentHolding, PendingBankTx, SavingsGoal, SavingsPetState } from '../types';
import { DEFAULT_SAVINGS_PET, applyPetFeed } from './petEngine';

const SCHEMA_VERSION = 9;

const STORAGE_KEYS = {
  SCHEMA_VERSION: 'ltmsav_schema_version',
  ACCOUNTS: 'ltmsav_accounts_v1',
  CATEGORIES: 'ltmsav_categories_v1',
  TRANSACTIONS: 'ltmsav_transactions_v1',
  BUDGETS: 'ltmsav_budgets_v1',
  DEBTS: 'ltmsav_debts_v1',
  AUDIT_LOGS: 'ltmsav_audit_logs_v1',
  SETTINGS: 'ltmsav_settings_v1',
  SNAPSHOTS: 'ltmsav_auto_snapshots_v1',
  RECURRING: 'ltmsav_recurring_rules_v1',
  INVESTMENTS: 'ltmsav_investments_v1',
  PENDING_BANK_TX: 'ltmsav_pending_bank_tx_v1',
  SAVINGS_GOALS: 'ltmsav_savings_goals_v1',
  SAVINGS_PET: 'ltmsav_savings_pet_v1',
};

// Initial default data seed — empty for new users
const DEFAULT_ACCOUNTS: Account[] = [];

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_food', name: 'Ăn uống', type: 'expense', iconName: 'Utensils', color: '#F59E0B', isDefault: true },
  { id: 'cat_transport', name: 'Di chuyển', type: 'expense', iconName: 'Car', color: '#3B82F6', isDefault: true },
  { id: 'cat_shopping', name: 'Mua sắm', type: 'expense', iconName: 'ShoppingBag', color: '#EC4899', isDefault: true },
  { id: 'cat_bills', name: 'Hóa đơn & Tiện ích', type: 'expense', iconName: 'FileText', color: '#EF4444', isDefault: true },
  { id: 'cat_housing', name: 'Nhà cửa', type: 'expense', iconName: 'Home', color: '#8B5CF6', isDefault: true },
  { id: 'cat_entertainment', name: 'Giải trí', type: 'expense', iconName: 'Tv', color: '#06B6D4', isDefault: true },
  { id: 'cat_health', name: 'Sức khỏe', type: 'expense', iconName: 'HeartPulse', color: '#10B981', isDefault: true },
  { id: 'cat_education', name: 'Giáo dục', type: 'expense', iconName: 'GraduationCap', color: '#6366F1', isDefault: true },
  { id: 'cat_salary', name: 'Lương', type: 'income', iconName: 'Briefcase', color: '#10B981', isDefault: true },
  { id: 'cat_bonus', name: 'Thưởng', type: 'income', iconName: 'Award', color: '#F59E0B', isDefault: true },
  { id: 'cat_investment', name: 'Đầu tư & Sinh lời', type: 'income', iconName: 'TrendingUp', color: '#06B6D4', isDefault: true },
  { id: 'cat_other_income', name: 'Thu nhập khác', type: 'income', iconName: 'Coins', color: '#8B5CF6', isDefault: true },
];

const DEFAULT_BUDGETS: Budget[] = [];

const DEFAULT_DEBTS: DebtOrLoan[] = [];

const DEFAULT_SETTINGS: AppSettings = {
  currency: '₫',
  allowNegativeBalance: false,
  autoConfirmAi: false,
  securityEnabled: false,
  pinCode: '',
  biometricEnabled: false,
  theme: 'dark',
  autoBackupOnUpdate: true,
  geminiApiKey: '',
  customServerUrl: '',
};

function getInitialTransactions(): Transaction[] {
  return [];
}

class StorageManager {
  constructor() {
    this.recoverPendingWrite();
    this.runDataMigration();
    this.requestPersistentStorage();
  }

  // --- AUTOMATIC DATA PROTECTION & MIGRATION ENGINE ---
  private runDataMigration(): void {
    try {
      const storedVersion = parseInt(localStorage.getItem(STORAGE_KEYS.SCHEMA_VERSION) || '1', 10);

      // Check legacy finflow keys and migrate seamlessly without data loss
      const legacyKeys = [
        ['finflow_accounts_v1', STORAGE_KEYS.ACCOUNTS],
        ['finflow_categories_v1', STORAGE_KEYS.CATEGORIES],
        ['finflow_transactions_v1', STORAGE_KEYS.TRANSACTIONS],
        ['finflow_budgets_v1', STORAGE_KEYS.BUDGETS],
        ['finflow_debts_v1', STORAGE_KEYS.DEBTS],
        ['finflow_audit_logs_v1', STORAGE_KEYS.AUDIT_LOGS],
        ['finflow_settings_v1', STORAGE_KEYS.SETTINGS],
      ];

      if (storedVersion < SCHEMA_VERSION && !this.createAutomaticSnapshot('Trước khi cập nhật dữ liệu')) {
        throw new Error('Không thể sao lưu dữ liệu trước khi cập nhật.');
      }

      for (const [oldKey, newKey] of legacyKeys) {
        if (!localStorage.getItem(newKey) && localStorage.getItem(oldKey)) {
          const oldData = localStorage.getItem(oldKey);
          if (oldData) {
            localStorage.setItem(newKey, oldData);
          }
        }
      }

      // If version is updated, take an automatic safety snapshot first
      if (storedVersion < SCHEMA_VERSION) {


        // Ensure new settings fields don't get lost in migration
        if (storedVersion < 5) {
          try {
            const rawSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
            if (rawSettings) {
              const s = JSON.parse(rawSettings);
              if (!('geminiApiKey' in s)) s.geminiApiKey = '';
              if (!('customServerUrl' in s)) s.customServerUrl = '';
              localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(s));
            }
          } catch (e) {
            throw e;
          }
        }

        // Historical IDs and PINs may belong to real users. Never remove them.

        localStorage.setItem(STORAGE_KEYS.SCHEMA_VERSION, SCHEMA_VERSION.toString());
      }
    } catch (e) {
      console.warn('Migration check error:', e);
    }
  }

  // Request browser not to evict local data even if disk is low
  public async requestPersistentStorage(): Promise<boolean> {
    try {
      if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
        const isPersisted = await navigator.storage.persisted();
        if (!isPersisted) {
          const granted = await navigator.storage.persist();
          console.log('[LTMsav] Storage persistence granted:', granted);
          return granted;
        }
        return true;
      }
    } catch (e) {
      console.warn('Persistent storage request:', e);
    }
    return false;
  }

  // Auto snapshot before any major operation or app upgrade
  public createAutomaticSnapshot(reason: string): boolean {
    try {
      const snapshots = this.getAutoSnapshots();
      const currentData = {
        timestamp: new Date().toISOString(),
        reason,
        // Preserve exact bytes, unknown future fields, legacy keys and PINs.
        raw: Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!)
          .filter(key => key !== STORAGE_KEYS.SNAPSHOTS)
          .map(key => [key, localStorage.getItem(key)])),
        data: {
          accounts: this.getAccounts(),
          transactions: this.getTransactions(),
          categories: this.getCategories(),
          budgets: this.getBudgets(),
          debts: this.getDebtsAndLoans(),
          settings: this.getSettings(),
        }
      };
      snapshots.unshift(currentData);
      // Keep up to 5 automatic snapshots for safety
      if (snapshots.length > 5) snapshots.pop();
      localStorage.setItem(STORAGE_KEYS.SNAPSHOTS, JSON.stringify(snapshots));
      return true;
    } catch (e) {
      console.warn('Auto snapshot failed:', e);
      return false;
    }
  }

  public getAutoSnapshots(): any[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SNAPSHOTS);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  }

  private get<T>(key: string, defaultValue: T): T {
    try {
      const data = localStorage.getItem(key);
      if (data) return JSON.parse(data);
      const legacyKey = key.replace('ltmsav_', 'finflow_');
      const legacyData = localStorage.getItem(legacyKey);
      return legacyData ? JSON.parse(legacyData) : structuredClone(defaultValue);
    } catch (e) {
      console.warn(`Error reading ${key} from localStorage:`, e);
      throw new Error(`Không thể đọc dữ liệu ${key}. Hãy khôi phục từ bản sao lưu.`, { cause: e });
    }
  }

  private set<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      throw e;
    }
  }

  private recoverPendingWrite(): void {
    const raw = localStorage.getItem('ltmsav_pending_write');
    if (!raw) return;
    const previous = JSON.parse(raw);
    if (!previous || Array.isArray(previous) || typeof previous !== 'object') throw new Error('Nhật ký dữ liệu không hợp lệ.');
    for (const [key, value] of Object.entries(previous)) {
      if (!(Object.values(STORAGE_KEYS) as string[]).includes(key) || (value !== null && typeof value !== 'string')) {
        throw new Error('Nhật ký dữ liệu không hợp lệ.');
      }
    }
    for (const [key, value] of Object.entries(previous)) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value as string);
    }
    localStorage.removeItem('ltmsav_pending_write');
  }

  private atomicWrite(write: () => void): void {
    this.recoverPendingWrite();
    const previous = Object.fromEntries(Object.values(STORAGE_KEYS)
      .filter(key => key !== STORAGE_KEYS.SNAPSHOTS)
      .map(key => [key, localStorage.getItem(key)]));
    localStorage.setItem('ltmsav_pending_write', JSON.stringify(previous));
    try {
      write();
      localStorage.removeItem('ltmsav_pending_write');
    } catch (error) {
      this.recoverPendingWrite();
      throw error;
    }
  }

  private validateBalances(accounts: Account[]): void {
    const previous = this.getAccounts();
    if (!this.getSettings().allowNegativeBalance && accounts.some(account =>
      account.balance < 0 && account.balance < (previous.find(old => old.id === account.id)?.balance ?? 0))) {
      throw new Error('Số dư không đủ để thực hiện giao dịch.');
    }
  }

  private validateTransaction(tx: Omit<Transaction, 'id' | 'createdAt'>, accounts: Account[]): void {
    if (!['income', 'expense', 'transfer', 'lend', 'debt_repay'].includes(tx.type)
      || !Number.isSafeInteger(tx.amount) || tx.amount <= 0) throw new Error('Giao dịch không hợp lệ.');
    if (tx.recurringOccurrenceId !== undefined && (typeof tx.recurringOccurrenceId !== 'string' || tx.recurringOccurrenceId.length > 200 || !/^.+\/\d{4}-\d{2}-\d{2}$/.test(tx.recurringOccurrenceId))) throw new Error('Mã lần định kỳ không hợp lệ.');
    if (!accounts.some(account => account.id === tx.accountId)) throw new Error('Tài khoản nguồn không hợp lệ.');
    if (tx.type === 'transfer' && (tx.accountId === tx.targetAccountId || !accounts.some(account => account.id === tx.targetAccountId))) {
      throw new Error('Tài khoản đích phải khác tài khoản nguồn.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tx.date) || Number.isNaN(Date.parse(tx.date))
      || new Date(tx.date).toISOString().slice(0, 10) !== tx.date) throw new Error('Ngày giao dịch không hợp lệ.');
  }

  // --- Accounts ---
  getAccounts(): Account[] {
    return this.get<Account[]>(STORAGE_KEYS.ACCOUNTS, DEFAULT_ACCOUNTS);
  }

  saveAccounts(accounts: Account[]): void {
    this.set(STORAGE_KEYS.ACCOUNTS, accounts);
  }

  addAccount(account: Omit<Account, 'id'>): Account {
    const accounts = this.getAccounts();
    const newAccount: Account = {
      ...account,
      id: 'acc_' + crypto.randomUUID(),
    };
    accounts.push(newAccount);
    this.saveAccounts(accounts);
    this.addAuditLog('CREATE', 'ACCOUNT', newAccount.id, `Tạo tài khoản nguồn tiền: ${newAccount.name}`);
    return newAccount;
  }

  updateAccount(id: string, updates: Partial<Account>): Account | null {
    const accounts = this.getAccounts();
    const index = accounts.findIndex(a => a.id === id);
    if (index === -1) return null;
    const old = accounts[index];
    accounts[index] = { ...old, ...updates };
    this.saveAccounts(accounts);
    return accounts[index];
  }

  deleteAccount(id: string): boolean {
    const accounts = this.getAccounts();
    const account = accounts.find(a => a.id === id);
    if (!account) return false;
    const hasLinkedTransactions = this.getTransactions().some(
      tx => !tx.deletedAt && (tx.accountId === id || tx.targetAccountId === id)
    );
    if (hasLinkedTransactions) return false;
    const filtered = accounts.filter(a => a.id !== id);
    this.saveAccounts(filtered);
    this.addAuditLog('DELETE', 'ACCOUNT', id, `Xóa tài khoản nguồn tiền: ${account.name}`);
    return true;
  }

  adjustAccountBalance(id: string, newBalance: number, reason: string): boolean {
    const accounts = this.getAccounts();
    const account = accounts.find(a => a.id === id);
    if (!account) return false;
    const oldBalance = account.balance;
    account.balance = newBalance;
    this.saveAccounts(accounts);
    this.addAuditLog('ADJUST_BALANCE', 'ACCOUNT', id, `Điều chỉnh số dư ${account.name} từ ${oldBalance.toLocaleString('vi-VN')}₫ thành ${newBalance.toLocaleString('vi-VN')}₫. Lý do: ${reason}`);
    return true;
  }

  // --- Categories ---
  getCategories(): Category[] {
    return this.get<Category[]>(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORIES);
  }

  saveCategories(categories: Category[]): void {
    this.set(STORAGE_KEYS.CATEGORIES, categories);
  }

  addCategory(cat: Omit<Category, 'id'>): Category {
    const categories = this.getCategories();
    const name = cat.name.trim();
    if (!name || name.length > 80 || !['expense','income','lend'].includes(cat.type)) throw new Error('Danh mục không hợp lệ.');
    const existing = categories.find(c => c.type === cat.type && c.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (existing) return existing;
    const newCategory: Category = {
      ...cat,
      name,
      id: 'cat_' + crypto.randomUUID(),
    };
    categories.push(newCategory);
    this.saveCategories(categories);
    return newCategory;
  }

  updateCategory(id: string, name: string): void {
    const categories = this.getCategories();
    const current = categories.find(c => c.id === id);
    if (!current) throw new Error('Danh mục không còn tồn tại.');
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 80) throw new Error('Tên danh mục phải có 1–80 ký tự.');
    if (categories.some(c => c.id !== id && c.type === current.type && c.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) throw new Error('Tên danh mục đã tồn tại.');
    this.saveCategories(categories.map(c => c.id === id ? {...c, name: trimmed} : c));
  }

  deleteCategory(id: string): boolean {
    if (this.getTransactions().some(tx => tx.categoryId === id) || this.getBudgets().some(b => b.categoryId === id)
      || this.getRecurringRules().some(r => r.categoryId === id)) throw new Error('Danh mục đang được sử dụng trong giao dịch, ngân sách hoặc lịch định kỳ. Hãy đổi danh mục ở những mục đó trước.');
    this.saveCategories(this.getCategories().filter(c => c.id !== id));
    return true;
  }

  getRecurringRules(): RecurringRule[] {
    const rules = this.get<RecurringRule[]>(STORAGE_KEYS.RECURRING, []);
    if (!Array.isArray(rules) || rules.some(rule => !validRecurringRule(rule))) throw new Error('Lịch định kỳ không hợp lệ. Hãy khôi phục bản sao lưu.');
    return rules;
  }

  saveRecurringRules(rules: RecurringRule[]): void {
    if (rules.some(rule => !validRecurringRule(rule)) || new Set(rules.map(rule => rule.id)).size !== rules.length) throw new Error('Lịch định kỳ không hợp lệ.');
    this.set(STORAGE_KEYS.RECURRING, rules);
  }

  // --- Transactions ---
  getTransactions(): Transaction[] {
    return this.get<Transaction[]>(STORAGE_KEYS.TRANSACTIONS, getInitialTransactions());
  }

  saveTransactions(transactions: Transaction[]): void {
    this.set(STORAGE_KEYS.TRANSACTIONS, transactions);
  }

  private applyBalanceChange(accounts: Account[], tx: Transaction, factor: 1 | -1): Account[] {
    const updated = [...accounts];
    const sourceAcc = updated.find(a => a.id === tx.accountId);
    const targetAcc = tx.targetAccountId ? updated.find(a => a.id === tx.targetAccountId) : null;

    if (tx.type === 'expense') {
      if (sourceAcc) sourceAcc.balance -= tx.amount * factor;
    } else if (tx.type === 'income') {
      if (sourceAcc) sourceAcc.balance += tx.amount * factor;
    } else if (tx.type === 'transfer') {
      if (sourceAcc) sourceAcc.balance -= tx.amount * factor;
      if (targetAcc) targetAcc.balance += tx.amount * factor;
    } else if (tx.type === 'lend') {
      if (sourceAcc) sourceAcc.balance -= tx.amount * factor;
    } else if (tx.type === 'debt_repay') {
      if (sourceAcc) sourceAcc.balance -= tx.amount * factor;
    }

    return updated;
  }

  addTransaction(txData: Omit<Transaction, 'id' | 'createdAt'>): Transaction {
    const transactions = this.getTransactions();
    // A durable occurrence ID prevents a retry after a successful write (or a note edit) from charging twice.
    if (txData.recurringOccurrenceId) {
      const existing = transactions.find(tx => tx.recurringOccurrenceId === txData.recurringOccurrenceId);
      if (existing) return existing;
    }
    let accounts = this.getAccounts();

    this.validateTransaction(txData, accounts);
    const newTx: Transaction = {
      ...txData,
      id: 'tx_' + crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };

    accounts = this.applyBalanceChange(accounts, newTx, 1);
    this.validateBalances(accounts);
    transactions.unshift(newTx);
    this.atomicWrite(() => {
      this.saveAccounts(accounts);
      this.saveTransactions(transactions);
    });

    this.addAuditLog('CREATE', 'TRANSACTION', newTx.id, `Ghi giao dịch [${newTx.type}]: ${newTx.description} (${newTx.amount.toLocaleString('vi-VN')}₫)`);
    return newTx;
  }

  editTransaction(id: string, updatedData: Partial<Transaction>): Transaction | null {
    const transactions = this.getTransactions();
    const index = transactions.findIndex(t => t.id === id);
    if (index === -1) return null;

    const oldTx = transactions[index];
    let accounts = this.getAccounts();

    accounts = this.applyBalanceChange(accounts, oldTx, -1);

    const newTx: Transaction = {
      ...oldTx,
      ...updatedData,
      id: oldTx.id,
      createdAt: oldTx.createdAt,
      updatedAt: new Date().toISOString(),
    };

    this.validateTransaction(newTx, accounts);
    accounts = this.applyBalanceChange(accounts, newTx, 1);
    this.validateBalances(accounts);
    transactions[index] = newTx;
    this.atomicWrite(() => {
      this.saveAccounts(accounts);
      this.saveTransactions(transactions);
    });

    this.addAuditLog(
      'UPDATE',
      'TRANSACTION',
      id,
      `Chỉnh sửa giao dịch "${oldTx.description}" (${oldTx.amount.toLocaleString('vi-VN')}₫) thành "${newTx.description}" (${newTx.amount.toLocaleString('vi-VN')}₫)`
    );

    return newTx;
  }

  deleteTransaction(id: string): boolean {
    const transactions = this.getTransactions();
    const tx = transactions.find(t => t.id === id);
    if (!tx) return false;

    let accounts = this.getAccounts();
    accounts = this.applyBalanceChange(accounts, tx, -1);
    const filtered = transactions.filter(t => t.id !== id);
    this.atomicWrite(() => {
      this.saveAccounts(accounts);
      this.saveTransactions(filtered);
    });

    this.addAuditLog('DELETE', 'TRANSACTION', id, `Xóa giao dịch và đảo số dư: ${tx.description} (${tx.amount.toLocaleString('vi-VN')}₫)`);
    return true;
  }

  getDeletedTransactions(): Transaction[] {
    return this.getTransactions()
      .filter(t => Boolean(t.deletedAt))
      .sort((a, b) => String(b.deletedAt || '').localeCompare(String(a.deletedAt || '')));
  }

  softDeleteTransaction(id: string): boolean {
    const transactions = this.getTransactions();
    const index = transactions.findIndex(t => t.id === id);
    if (index === -1) return false;
    const tx = transactions[index];
    if (tx.deletedAt) return true;

    let accounts = this.getAccounts();
    accounts = this.applyBalanceChange(accounts, tx, -1);
    const updatedTx: Transaction = { ...tx, deletedAt: new Date().toISOString() };
    transactions[index] = updatedTx;
    this.atomicWrite(() => {
      this.saveAccounts(accounts);
      this.saveTransactions(transactions);
    });
    this.addAuditLog('DELETE', 'TRANSACTION', id, `Chuyển vào thùng rác: ${tx.description} (${tx.amount.toLocaleString('vi-VN')}₫)`);
    return true;
  }

  restoreTransaction(id: string): boolean {
    const transactions = this.getTransactions();
    const index = transactions.findIndex(t => t.id === id);
    if (index === -1) return false;
    const tx = transactions[index];
    if (!tx.deletedAt) return true;

    let accounts = this.getAccounts();
    const { deletedAt: _removed, ...rest } = tx;
    const restored: Transaction = { ...rest, updatedAt: new Date().toISOString() };
    accounts = this.applyBalanceChange(accounts, restored, 1);
    this.validateBalances(accounts);
    transactions[index] = restored;
    this.atomicWrite(() => {
      this.saveAccounts(accounts);
      this.saveTransactions(transactions);
    });
    this.addAuditLog('UPDATE', 'TRANSACTION', id, `Khôi phục giao dịch từ thùng rác: ${tx.description} (${tx.amount.toLocaleString('vi-VN')}₫)`);
    return true;
  }

  permanentlyDeleteTransaction(id: string): boolean {
    const transactions = this.getTransactions();
    const tx = transactions.find(t => t.id === id);
    if (!tx) return false;
    let accounts = this.getAccounts();
    // If not yet soft-deleted, reverse balance before removal
    if (!tx.deletedAt) {
      accounts = this.applyBalanceChange(accounts, tx, -1);
    }
    const filtered = transactions.filter(t => t.id !== id);
    this.atomicWrite(() => {
      this.saveAccounts(accounts);
      this.saveTransactions(filtered);
    });
    this.addAuditLog('DELETE', 'TRANSACTION', id, `Xóa vĩnh viễn giao dịch: ${tx.description}`);
    return true;
  }

  // --- Budgets ---
  getBudgets(): Budget[] {
    return this.get<Budget[]>(STORAGE_KEYS.BUDGETS, DEFAULT_BUDGETS);
  }

  saveBudgets(budgets: Budget[]): void {
    this.set(STORAGE_KEYS.BUDGETS, budgets);
  }

  setBudget(categoryId: string, monthlyLimit: number): Budget {
    if (!Number.isSafeInteger(monthlyLimit) || monthlyLimit <= 0) throw new Error('Hạn mức ngân sách không hợp lệ.');
    const budgets = this.getBudgets();
    const existing = budgets.find(b => b.categoryId === categoryId);
    if (existing) {
      existing.monthlyLimit = monthlyLimit;
      this.saveBudgets(budgets);
      return existing;
    } else {
      const newBudget: Budget = {
        id: 'b_' + Date.now(),
        categoryId,
        monthlyLimit,
      };
      budgets.push(newBudget);
      this.saveBudgets(budgets);
      return newBudget;
    }
  }

  deleteBudget(id: string): void {
    const budgets = this.getBudgets().filter(b => b.id !== id);
    this.saveBudgets(budgets);
  }

  // --- Debts & Loans ---
  getDebtsAndLoans(): DebtOrLoan[] {
    return this.get<DebtOrLoan[]>(STORAGE_KEYS.DEBTS, DEFAULT_DEBTS);
  }

  saveDebtsAndLoans(items: DebtOrLoan[]): void {
    this.set(STORAGE_KEYS.DEBTS, items);
  }

  addDebtOrLoan(item: Omit<DebtOrLoan, 'id' | 'createdAt' | 'status' | 'remainingAmount'>): DebtOrLoan {
    if (!Number.isSafeInteger(item.amount) || item.amount <= 0 || !this.getAccounts().some(account => account.id === item.accountId)) {
      throw new Error('Số tiền hoặc tài khoản công nợ không hợp lệ.');
    }
    const items = this.getDebtsAndLoans();
    const newItem: DebtOrLoan = {
      ...item,
      id: (item.type === 'loan' ? 'loan_' : 'debt_') + Date.now(),
      remainingAmount: item.amount,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    items.unshift(newItem);
    this.saveDebtsAndLoans(items);
    return newItem;
  }

  recordDebtPayment(id: string, paymentAmount: number): boolean {
    const items = this.getDebtsAndLoans();
    const item = items.find(i => i.id === id);
    if (!item) return false;

    if (!Number.isSafeInteger(paymentAmount) || paymentAmount <= 0 || paymentAmount > item.remainingAmount) {
      throw new Error('Số tiền thanh toán không hợp lệ hoặc vượt quá dư nợ.');
    }
    item.remainingAmount -= paymentAmount;
    if (item.debtCategory === 'installment') {
      item.paidInstallments = (item.paidInstallments || 0) + 1;
      if (item.totalInstallments && item.paidInstallments >= item.totalInstallments) {
        item.remainingAmount = 0;
      }
    }
    if (item.remainingAmount <= 0) {
      item.remainingAmount = 0;
      item.status = 'settled';
    }
    this.saveDebtsAndLoans(items);
    this.addAuditLog('UPDATE', 'ACCOUNT', id, `Thanh toán ${item.type === 'loan' ? 'thu nợ từ' : 'trả nợ cho'} ${item.person}: ${paymentAmount.toLocaleString('vi-VN')}₫`);
    return true;
  }

  deleteDebtOrLoan(id: string): void {
    const items = this.getDebtsAndLoans().filter(i => i.id !== id);
    this.saveDebtsAndLoans(items);
    this.addAuditLog('DELETE', 'ACCOUNT', id, `Xóa bản ghi nợ/cho vay ID ${id}`);
  }

  // --- Audit Logs ---
  getAuditLogs(): AuditLog[] {
    return this.get<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, []);
  }

  addAuditLog(action: AuditLog['action'], targetType: AuditLog['targetType'], targetId: string, summary: string, details?: Record<string, any>): void {
    const logs = this.getAuditLogs();
    const newLog: AuditLog = {
      id: 'log_' + Date.now() + Math.random().toString(36).substring(2, 6),
      timestamp: new Date().toISOString(),
      action,
      targetType,
      targetId,
      summary,
      details,
    };
    logs.unshift(newLog);
    if (logs.length > 200) logs.pop();
    this.set(STORAGE_KEYS.AUDIT_LOGS, logs);
  }

  // --- Settings with Merging (Prevents data loss on new versions) ---
  getSettings(): AppSettings {
    const saved = this.get<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS, {});
    const merged = { ...DEFAULT_SETTINGS, ...saved };
    if (!merged.geminiApiKey?.trim()) {
      merged.geminiApiKey = DEFAULT_SETTINGS.geminiApiKey;
    }
    return merged;
  }

  saveSettings(settings: AppSettings): void {
    this.set(STORAGE_KEYS.SETTINGS, settings);
  }

  // --- Backup & Restore ---
  exportBackup(): string {
    const payload = {
      version: release.versionName,
      schemaVersion: SCHEMA_VERSION,
      app: 'LTMsav',
      exportedAt: new Date().toISOString(),
      data: {
        accounts: this.getAccounts(),
        categories: this.getCategories(),
        transactions: this.getTransactions(),
        budgets: this.getBudgets(),
        debts: this.getDebtsAndLoans(),
        settings: this.getSettings(),
        auditLogs: this.getAuditLogs(),
        recurringRules: JSON.parse(localStorage.getItem(STORAGE_KEYS.RECURRING) || '[]'),
        investments: this.getInvestments(),
        pendingBankTxs: this.getPendingBankTxs(),
        savingsGoals: this.getSavingsGoals(),
        savingsPet: this.getSavingsPet(),
      }
    };
    return JSON.stringify(payload, null, 2);
  }

  importBackup(jsonString: string): { success: boolean; message: string } {
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed.data || !parsed.data.accounts || !parsed.data.transactions) {
        return { success: false, message: 'Tệp sao lưu không đúng định dạng LTMsav.' };
      }
      if (parsed.schemaVersion !== undefined && (!Number.isInteger(parsed.schemaVersion) || parsed.schemaVersion > SCHEMA_VERSION)) {
        throw new Error('Bản sao lưu thuộc phiên bản mới hơn. Hãy cập nhật ứng dụng trước.');
      }
      const data = parsed.data;
      for (const key of ['accounts', 'transactions', 'categories', 'budgets', 'debts', 'auditLogs']) {
        if (data[key] !== undefined && (!Array.isArray(data[key])
          || data[key].some((item: any) => !item || typeof item.id !== 'string' || !item.id)
          || new Set(data[key].map((item: any) => item.id)).size !== data[key].length)) {
          throw new Error('Dữ liệu không hợp lệ hoặc trùng ID: ' + key);
        }
      }
      if (data.recurringRules !== undefined && (!Array.isArray(data.recurringRules) || data.recurringRules.some((rule: unknown) => !validRecurringRule(rule)) || new Set(data.recurringRules.map((rule: RecurringRule) => rule.id)).size !== data.recurringRules.length)) throw new Error('Lịch định kỳ không hợp lệ.');
      if (data.investments !== undefined && (!Array.isArray(data.investments) || data.investments.some((h: any) => !h || typeof h.id !== 'string' || !h.id || typeof h.symbol !== 'string' || !Number.isFinite(h.quantity) || !Number.isFinite(h.avgCostVnd)))) {
        throw new Error('Dữ liệu đầu tư không hợp lệ.');
      }
      if (data.pendingBankTxs !== undefined && !Array.isArray(data.pendingBankTxs)) {
        throw new Error('Hàng đợi biến động ngân hàng không hợp lệ.');
      }
      if (data.savingsGoals !== undefined && (!Array.isArray(data.savingsGoals) || data.savingsGoals.some((g: any) => !g || typeof g.id !== 'string' || !g.id || typeof g.name !== 'string' || !Number.isFinite(g.targetAmount) || g.targetAmount <= 0))) {
        throw new Error('Dữ liệu mục tiêu tiết kiệm không hợp lệ.');
      }
      if (data.accounts.some((account: any) => typeof account.name !== 'string' || !Number.isFinite(account.balance))) {
        throw new Error('Số dư tài khoản không hợp lệ.');
      }
      for (const tx of data.transactions) this.validateTransaction(tx, data.accounts);
      if (data.budgets?.some((budget: any) => !Number.isFinite(budget.monthlyLimit) || budget.monthlyLimit <= 0 || typeof budget.categoryId !== 'string')) {
        throw new Error('Ngân sách không hợp lệ.');
      }
      if (data.debts?.some((debt: any) => !Number.isFinite(debt.amount) || debt.amount <= 0
        || !Number.isFinite(debt.remainingAmount) || debt.remainingAmount < 0 || debt.remainingAmount > debt.amount
        || !['loan', 'debt'].includes(debt.type) || !['active', 'settled'].includes(debt.status) || typeof debt.person !== 'string')) {
        throw new Error('Công nợ không hợp lệ.');
      }
      if (data.categories?.some((category: any) => typeof category.name !== 'string' || !['income', 'expense', 'lend'].includes(category.type))) {
        throw new Error('Danh mục không hợp lệ.');
      }
      if (data.settings !== undefined && (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings))) {
        throw new Error('Cài đặt không hợp lệ.');
      }
      const settings = data.settings;
      if (settings && (['securityEnabled', 'biometricEnabled', 'allowNegativeBalance', 'autoConfirmAi']
        .some(key => settings[key] !== undefined && typeof settings[key] !== 'boolean')
        || (settings.pinCode !== undefined && (typeof settings.pinCode !== 'string' || !/^(|\d{4,6})$/.test(settings.pinCode)))
        || (settings.securityEnabled && !/^\d{4,6}$/.test(settings.pinCode)))) {
        throw new Error('Thiết lập PIN hoặc bảo mật không hợp lệ.');
      }
      if (!this.createAutomaticSnapshot('Sao lưu tự động trước khi khôi phục tệp JSON')) {
        throw new Error('Không thể tạo bản sao an toàn.');
      }
      const currentSettings = this.getSettings();
      this.atomicWrite(() => {
      this.saveAccounts(parsed.data.accounts);
      if (parsed.data.categories) this.saveCategories(parsed.data.categories);
      this.saveTransactions(parsed.data.transactions);
      if (parsed.data.budgets) this.saveBudgets(parsed.data.budgets);
      if (parsed.data.debts) this.saveDebtsAndLoans(parsed.data.debts);
      if (parsed.data.settings) {
        const mergedSettings: AppSettings = { ...DEFAULT_SETTINGS, ...parsed.data.settings };
        if (currentSettings.cloudToken?.trim()) {
          mergedSettings.cloudToken = currentSettings.cloudToken;
        }
        if (currentSettings.cloudApiBaseUrl?.trim()) {
          mergedSettings.cloudApiBaseUrl = currentSettings.cloudApiBaseUrl;
        }
        this.saveSettings(mergedSettings);
      }
      if (parsed.data.auditLogs) this.set(STORAGE_KEYS.AUDIT_LOGS, parsed.data.auditLogs);
      if (parsed.data.recurringRules !== undefined) localStorage.setItem(STORAGE_KEYS.RECURRING, JSON.stringify(parsed.data.recurringRules));
      if (parsed.data.investments !== undefined) this.saveInvestments(parsed.data.investments);
      if (parsed.data.pendingBankTxs !== undefined) this.set(STORAGE_KEYS.PENDING_BANK_TX, parsed.data.pendingBankTxs);
      if (parsed.data.savingsGoals !== undefined) this.saveSavingsGoals(parsed.data.savingsGoals);
      if (parsed.data.savingsPet !== undefined && parsed.data.savingsPet && typeof parsed.data.savingsPet === 'object') {
        this.saveSavingsPet({ ...DEFAULT_SAVINGS_PET, ...parsed.data.savingsPet });
      }
      });
      return { success: true, message: 'Khôi phục toàn bộ dữ liệu thành công!' };
    } catch (e: any) {
      return { success: false, message: 'Lỗi đọc tệp JSON: ' + (e?.message || 'Tệp không hợp lệ') };
    }
  }

  // --- Investments (Stocks / Bonds / ETF / Gold) ---
  getInvestments(): InvestmentHolding[] {
    return this.get<InvestmentHolding[]>(STORAGE_KEYS.INVESTMENTS, []);
  }

  saveInvestments(items: InvestmentHolding[]): void {
    this.set(STORAGE_KEYS.INVESTMENTS, items);
  }

  upsertInvestment(holding: InvestmentHolding): InvestmentHolding {
    const list = this.getInvestments();
    const now = new Date().toISOString();
    const idx = list.findIndex(h => h.id === holding.id);
    const updated: InvestmentHolding = {
      ...holding,
      revision: (idx >= 0 ? (list[idx].revision || 0) : 0) + 1,
      updatedAt: now,
    };
    if (idx >= 0) list[idx] = updated;
    else list.unshift(updated);
    this.saveInvestments(list);
    return updated;
  }

  deleteInvestment(id: string): void {
    const list = this.getInvestments().filter(h => h.id !== id);
    this.saveInvestments(list);
  }

  // --- Pending Bank Notifications Queue ---
  getPendingBankTxs(): PendingBankTx[] {
    return this.get<PendingBankTx[]>(STORAGE_KEYS.PENDING_BANK_TX, []);
  }

  addPendingBankTx(tx: PendingBankTx): boolean {
    const list = this.getPendingBankTxs();
    if (list.some(item => item.dedupHash === tx.dedupHash)) return false;
    list.unshift(tx);
    // Keep at most 150 items so storage stays lean
    this.set(STORAGE_KEYS.PENDING_BANK_TX, list.slice(0, 150));
    return true;
  }

  updatePendingBankTxStatus(id: string, status: PendingBankTx['status']): void {
    const list = this.getPendingBankTxs().map(item => (item.id === id ? { ...item, status } : item));
    this.set(STORAGE_KEYS.PENDING_BANK_TX, list);
  }

  clearResolvedPendingBankTxs(): void {
    const list = this.getPendingBankTxs().filter(item => item.status === 'pending');
    this.set(STORAGE_KEYS.PENDING_BANK_TX, list);
  }

  // --- Savings Goals (Hũ tiết kiệm) ---
  getSavingsGoals(): SavingsGoal[] {
    return this.get<SavingsGoal[]>(STORAGE_KEYS.SAVINGS_GOALS, []);
  }

  saveSavingsGoals(goals: SavingsGoal[]): void {
    this.set(STORAGE_KEYS.SAVINGS_GOALS, goals);
  }

  upsertSavingsGoal(goal: Omit<SavingsGoal, 'id' | 'createdAt'> & { id?: string; createdAt?: string }): SavingsGoal {
    const name = goal.name.trim();
    if (!name || !Number.isSafeInteger(goal.targetAmount) || goal.targetAmount <= 0) {
      throw new Error('Tên hoặc số tiền mục tiêu không hợp lệ.');
    }
    const list = this.getSavingsGoals();
    const now = new Date().toISOString();
    const existingIdx = goal.id ? list.findIndex(g => g.id === goal.id) : -1;
    const saved: SavingsGoal = {
      id: existingIdx >= 0 ? list[existingIdx].id : 'goal_' + crypto.randomUUID(),
      createdAt: existingIdx >= 0 ? list[existingIdx].createdAt : (goal.createdAt || now),
      name,
      targetAmount: goal.targetAmount,
      currentAmount: Math.max(0, Math.round(goal.currentAmount || 0)),
      deadline: goal.deadline,
      color: goal.color || '#007aff',
      iconName: goal.iconName || 'PiggyBank',
      linkedAccountId: goal.linkedAccountId,
      note: goal.note,
      revision: (existingIdx >= 0 ? (list[existingIdx].revision || 0) : 0) + 1,
      updatedAt: now,
    };
    if (existingIdx >= 0) list[existingIdx] = saved;
    else list.unshift(saved);
    this.saveSavingsGoals(list);
    return saved;
  }

  depositSavingsGoal(goalId: string, amount: number): SavingsGoal | null {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new Error('Số tiền góp phải là số nguyên dương.');
    }
    const list = this.getSavingsGoals();
    const idx = list.findIndex(g => g.id === goalId);
    if (idx === -1) return null;
    const now = new Date().toISOString();
    const next: SavingsGoal = {
      ...list[idx],
      currentAmount: Math.max(0, list[idx].currentAmount + amount),
      revision: (list[idx].revision || 0) + 1,
      updatedAt: now,
    };
    list[idx] = next;
    this.saveSavingsGoals(list);
    this.addAuditLog('UPDATE', 'ACCOUNT', goalId, `Góp vào hũ tiết kiệm ${next.name}: +${amount.toLocaleString('vi-VN')}₫`);
    return next;
  }

  deleteSavingsGoal(id: string): void {
    const list = this.getSavingsGoals().filter(g => g.id !== id);
    this.saveSavingsGoals(list);
  }

  // --- Savings Spirit Pet (Linh thú tiết kiệm) ---
  getSavingsPet(): SavingsPetState {
    const saved = this.get<Partial<SavingsPetState>>(STORAGE_KEYS.SAVINGS_PET, {});
    return {
      ...DEFAULT_SAVINGS_PET,
      ...saved,
      feedHistory: Array.isArray(saved.feedHistory) ? saved.feedHistory : [],
    };
  }

  saveSavingsPet(pet: SavingsPetState): SavingsPetState {
    const next: SavingsPetState = {
      ...DEFAULT_SAVINGS_PET,
      ...pet,
      name: (pet.name || 'Mochi').trim().slice(0, 24) || 'Mochi',
      dailyMinFeedVnd: Math.max(1_000, Math.round(pet.dailyMinFeedVnd || 20_000)),
      updatedAt: new Date().toISOString(),
    };
    this.set(STORAGE_KEYS.SAVINGS_PET, next);
    return next;
  }

  feedSavingsPet(amount: number, goalId?: string): { pet: SavingsPetState; goal: SavingsGoal } {
    const safeAmt = Math.round(amount);
    if (!Number.isSafeInteger(safeAmt) || safeAmt <= 0) {
      throw new Error('Số tiền cho linh thú ăn phải lớn hơn 0.');
    }
    const pet = this.getSavingsPet();
    const goals = this.getSavingsGoals();
    let targetGoal = goalId ? goals.find(g => g.id === goalId) : goals[0];
    if (!targetGoal) {
      targetGoal = this.upsertSavingsGoal({
        name: `Quỹ nuôi ${pet.name}`,
        targetAmount: 5_000_000,
        currentAmount: 0,
        color: pet.species === 'cloud-dragon' ? '#0ea5e9' : '#ec4899',
        iconName: 'PiggyBank',
      });
    }
    const updatedGoal = this.depositSavingsGoal(targetGoal.id, safeAmt) || targetGoal;
    const updatedPet = applyPetFeed(pet, safeAmt, updatedGoal.id);
    this.set(STORAGE_KEYS.SAVINGS_PET, updatedPet);
    return { pet: updatedPet, goal: updatedGoal };
  }

  resetToDefault(): void {
    this.createAutomaticSnapshot('Sao lưu tự động trước khi đặt lại mặc định');
    localStorage.removeItem(STORAGE_KEYS.ACCOUNTS);
    localStorage.removeItem(STORAGE_KEYS.CATEGORIES);
    localStorage.removeItem(STORAGE_KEYS.TRANSACTIONS);
    localStorage.removeItem(STORAGE_KEYS.BUDGETS);
    localStorage.removeItem(STORAGE_KEYS.DEBTS);
    localStorage.removeItem(STORAGE_KEYS.AUDIT_LOGS);
    localStorage.removeItem(STORAGE_KEYS.SETTINGS);
    localStorage.removeItem(STORAGE_KEYS.RECURRING);
    localStorage.removeItem(STORAGE_KEYS.INVESTMENTS);
    localStorage.removeItem(STORAGE_KEYS.PENDING_BANK_TX);
    localStorage.removeItem(STORAGE_KEYS.SAVINGS_GOALS);
    localStorage.removeItem(STORAGE_KEYS.SAVINGS_PET);
  }

  // Permanently delete every trace of local data (account erasure, GDPR-style)
  public async deleteAccountAndAllData(): Promise<boolean> {
    try {
      await this.clearCachesAndServiceWorkers();
    } catch (e) {
      console.warn('Cache clearing failed:', e);
    }

    try {
      localStorage.removeItem(STORAGE_KEYS.SCHEMA_VERSION);
      localStorage.removeItem(STORAGE_KEYS.ACCOUNTS);
      localStorage.removeItem(STORAGE_KEYS.CATEGORIES);
      localStorage.removeItem(STORAGE_KEYS.TRANSACTIONS);
      localStorage.removeItem(STORAGE_KEYS.BUDGETS);
      localStorage.removeItem(STORAGE_KEYS.DEBTS);
      localStorage.removeItem(STORAGE_KEYS.AUDIT_LOGS);
      localStorage.removeItem(STORAGE_KEYS.SETTINGS);
      localStorage.removeItem(STORAGE_KEYS.SNAPSHOTS);
      localStorage.removeItem(STORAGE_KEYS.RECURRING);

      const legacyKeys = [
        'finflow_accounts_v1', 'finflow_categories_v1', 'finflow_transactions_v1',
        'finflow_budgets_v1', 'finflow_debts_v1', 'finflow_audit_logs_v1', 'finflow_settings_v1'
      ];
      legacyKeys.forEach(k => localStorage.removeItem(k));

      try {
        if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persisted) {
          await navigator.storage.persisted();
        }
        localStorage.clear();
      } catch (_) {}

      return true;
    } catch (e) {
      console.error('Account deletion failed:', e);
      return false;
    }
  }

  private async clearCachesAndServiceWorkers(): Promise<void> {
    if (typeof window === 'undefined') return;
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map(name => caches.delete(name)));
    }
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(reg => reg.unregister()));
    }
  }
}

export const storage = new StorageManager();
