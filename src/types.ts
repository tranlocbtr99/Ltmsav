export type AccountType = 'cash' | 'bank' | 'wallet' | 'savings' | 'credit';

export interface SyncMeta {
  revision?: number;
  updatedAt?: string;
  deletedAt?: string;
}

export interface Account extends SyncMeta {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  currency: string;
  iconName: string;
  color: string;

  // Chi tiết tài sản ngân hàng / ví / tiết kiệm / thẻ tín dụng
  bankName?: string;
  accountNumber?: string;
  accountHolder?: string;
  branch?: string;

  // Sổ tiết kiệm
  interestRate?: number;
  termMonths?: number;
  depositDate?: string;
  maturityDate?: string;

  // Thẻ tín dụng
  creditLimit?: number;
  statementDay?: number;
  paymentDueDay?: number;
}

export type CategoryType = 'expense' | 'income' | 'lend';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  iconName: string;
  color: string;
  isDefault?: boolean;
}

export type TransactionType = 'expense' | 'income' | 'transfer' | 'lend' | 'debt_repay';

export interface Transaction extends SyncMeta {
  id: string;
  type: TransactionType;
  amount: number;
  accountId: string;
  targetAccountId?: string;
  categoryId: string;
  date: string;
  description: string;
  note?: string;
  person?: string;
  createdAt: string;
  updatedAt?: string;
  recurringOccurrenceId?: string;
}

export interface Budget extends SyncMeta {
  id: string;
  categoryId: string;
  monthlyLimit: number;
  rolloverEnabled?: boolean;
  rolloverCarryVnd?: number;
  templateType?: 'custom' | '50_30_20';
}

export type DebtCategory = 
  | 'credit_card'       // Thẻ tín dụng
  | 'installment'       // Trả góp mua hàng / tiêu dùng
  | 'bank_loan'         // Vay ngân hàng
  | 'personal_debt'     // Vay mượn cá nhân / người thân
  | 'other';

export interface DebtPaymentRecord {
  id: string;
  date: string;
  amount: number;
  principalPaid: number;
  interestPaid: number;
  note?: string;
}

export interface DebtOrLoan extends SyncMeta {
  id: string;
  type: 'loan' | 'debt'; // 'loan' = Cho người khác vay (Tài sản); 'debt' = Khoản nợ phải trả (Nghĩa vụ nợ)
  linkedAccountId?: string; // Nguồn chuẩn duy nhất khi liên kết thẻ tín dụng Account(type:'credit')
  paymentHistory?: DebtPaymentRecord[];
  person: string; // Tên người mượn (khi loan) hoặc Bên cho vay / Người liên quan (khi debt)
  amount: number; // Tổng số tiền vay ban đầu hoặc Giá trị món hàng
  remainingAmount: number; // Dư nợ còn lại cần trả hoặc Số tiền chưa thu hồi được
  accountId: string;
  dueDate?: string; // Ngày hẹn trả / Ngày đáo hạn
  note?: string;
  status: 'active' | 'settled';
  createdAt: string;

  // Chi tiết đặc tính khoản nợ (cho type === 'debt')
  debtCategory?: DebtCategory;
  lenderName?: string; // Tên ngân hàng / Tổ chức cho vay / Công ty tài chính
  interestRate?: number; // Lãi suất %/năm
  termMonths?: number; // Thời hạn vay (tháng)
  isInstallment?: boolean; // Có hình thức trả góp định kỳ không

  // Chi tiết Thẻ tín dụng
  creditLimit?: number; // Hạn mức thẻ tín dụng
  cardNumberLast4?: string; // 4 số cuối thẻ
  statementDay?: number; // Ngày chốt sao kê hàng tháng (1 - 31)
  paymentDueDay?: number; // Ngày đến hạn thanh toán sao kê (1 - 31)

  // Chi tiết Mua trả góp
  itemName?: string; // Tên sản phẩm trả góp (VD: iPhone, Xe máy...)
  downPayment?: number; // Tiền trả trước
  totalInstallments?: number; // Tổng số kỳ trả góp (tháng)
  paidInstallments?: number; // Số kỳ đã thanh toán
  monthlyInstallmentAmount?: number; // Tiền đóng định kỳ hàng tháng
  monthlyPaymentDay?: number; // Ngày đóng tiền cố định hàng tháng (1 - 31)
}

export interface AuditLog {
  id: string;
  timestamp: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'ADJUST_BALANCE';
  targetType: 'TRANSACTION' | 'ACCOUNT' | 'BUDGET';
  targetId: string;
  summary: string;
  details?: Record<string, any>;
}

export type InvestmentAssetClass = 'stock' | 'bond' | 'etf' | 'gold';
export type InvestmentUnit = 'share' | 'bond' | 'chi' | 'luong' | 'oz';

export interface InvestmentLot {
  id: string;
  side: 'buy' | 'sell' | 'dividend';
  quantity: number;
  priceVnd: number;
  feeVnd?: number;
  date: string;
  note?: string;
}

export interface InvestmentHolding extends SyncMeta {
  id: string;
  name: string;
  assetClass: InvestmentAssetClass;
  symbol: string; // FPT, VCB, SJC_1L, RING_9999, XAU_USD, ...
  unit: InvestmentUnit;
  quantity: number;
  avgCostVnd: number; // Weighted average cost per unit
  realizedPnlVnd?: number;
  manualPriceVnd?: number;
  lastMarketPriceVnd?: number;
  lastMarketUpdatedAt?: string;
  lots?: InvestmentLot[];
  note?: string;
}

export type PendingBankTxStatus = 'pending' | 'approved' | 'merged' | 'ignored';

export interface PendingBankTx {
  id: string;
  dedupHash: string;
  packageName: string;
  bankLabel: string;
  type: 'expense' | 'income';
  amount: number;
  balanceAfter?: number;
  description: string;
  rawTitle: string;
  rawText: string;
  receivedAt: string; // ISO string
  status: PendingBankTxStatus;
  matchedAccountId?: string;
  suggestedCategoryId?: string;
  possibleDuplicateTxId?: string;
}

export interface SavingsGoal extends SyncMeta {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: string; // YYYY-MM-DD
  color: string;
  iconName: string;
  linkedAccountId?: string;
  note?: string;
  createdAt: string;
}

export type SavingsPetSpecies = 'mochi-fox' | 'cloud-dragon';

export interface SavingsPetFeedLog {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  goalId?: string;
  createdAt: string;
}

export interface SavingsPetState {
  name: string;
  species: SavingsPetSpecies;
  dailyMinFeedVnd: number;
  reminderEnabled: boolean;
  reminderTime: string; // HH:mm
  lastFedDate?: string; // YYYY-MM-DD
  lastFedAt?: string; // ISO
  todayFedVnd: number;
  todayFedDate?: string; // YYYY-MM-DD
  totalFedVnd: number;
  streakDays: number;
  petTaps: number;
  feedHistory: SavingsPetFeedLog[];
  updatedAt?: string;
}

export interface BankDebugLogEntry {
  packageName: string;
  title: string;
  text: string;
  receivedAt: string;
  queued: boolean;
}

export interface BankCaptureStatus {
  permissionGranted: boolean;
  listenerConnected: boolean;
  connectedAt?: string;
  enabled: boolean;
  includeSms: boolean;
  queueCount: number;
}

export interface LocalReminderConfig {
  dailyEnabled: boolean;
  dailyTime: string; // HH:mm e.g. "21:00"
  creditDueEnabled: boolean;
  installmentDueEnabled: boolean;
}

export interface PendingBankApproveOptions {
  accountId: string;
  categoryId: string;
  syncBalance: boolean;
  type?: 'expense' | 'income';
}

export interface CloudAccountProfile {
  id: number;
  username: string;
  nickname: string;
  email?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  hasRecoveryPin?: boolean;
  lastBackupAt?: string | null;
  lastBackupSizeBytes?: number | null;
}

export interface AppSettings {
  currency: string;
  allowNegativeBalance: boolean;
  autoConfirmAi: boolean;
  securityEnabled: boolean;
  pinCode: string;
  biometricEnabled: boolean;
  theme: 'dark' | 'light' | 'system';
  visualTheme?: 'auto' | 'glacier' | 'obsidian-gold' | 'emerald-prestige' | 'aurora-violet';
  autoBackupOnUpdate?: boolean;
  storagePersistent?: boolean;
  lastBackupDate?: string;
  customServerUrl?: string;
  geminiApiKey?: string;
  aiUseProxy?: boolean;
  aiRedactPii?: boolean;
  cloudApiBaseUrl?: string;
  cloudToken?: string;
  cloudBackupE2eEnabled?: boolean;
  bankCaptureEnabled?: boolean;
  bankIncludeSms?: boolean;
  bankPackageWhitelist?: string[];
  reminders?: LocalReminderConfig;
  userProfile?: {
    displayName?: string;
    universityOrJob?: string;
    monthlyAllowance?: number;
    incomeDayOfMonth?: number;
    partTimeIncome?: number;
    financialGoal?: string;
    targetGoalAmount?: number;
  };
}

export interface AiParsedCommand {
  /** Transient draft bindings, never stored as financial schema fields. */
  account_id?: string;
  account_to_id?: string;
  category_id?: string;
  kind: 'expense' | 'income' | 'transfer' | 'lend' | 'debt_repay';
  amount: number;
  currency: string;
  account: string;
  account_to?: string | null;
  category: string;
  date: string;
  description: string;
  note?: string | null;
  person?: string | null;
}

export type AiIntentMode = 'general_chat' | 'personal_finance' | 'transaction_command';

export interface AiChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AiChatResponse {
  intent: string;
  mode?: AiIntentMode;
  usedFinancialContext?: boolean;
  needs_confirmation: boolean;
  clarification_question?: string | null;
  clarification_options?: string[];
  analysis: string;
  answer?: string | null;
  commands?: AiParsedCommand[];
}

/** Optional scheduling fields preserve compatibility with monthly rules from schema 6. */
export interface RecurringRule {
  id: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  accountId: string;
  categoryId: string;
  day: number;
  startMonth: string;
  lastApplied?: string;
  frequency?: 'monthly' | 'weekly';
  daysOfMonth?: number[];
  daysOfWeek?: number[];
  time?: string;
  startDate?: string;
}
export interface CategoryActions {
  onCreateCategory?: (category: Omit<Category, 'id'>) => Category;
  onUpdateCategory?: (id: string, name: string) => void;
  onDeleteCategory?: (id: string) => void;
}
