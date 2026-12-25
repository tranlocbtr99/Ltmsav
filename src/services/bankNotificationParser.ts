import { Account, Category, PendingBankTx, Transaction } from '../types';

export const VN_BANK_PACKAGES: Readonly<Record<string, string>> = {
  'com.VCB': 'Vietcombank',
  'com.vietinbank.ipay': 'VietinBank',
  'com.vnpay.bidv': 'BIDV',
  'com.vnpay.Agribank3g': 'Agribank',
  'com.mbmobile': 'MB Bank',
  'vn.com.techcombank.bb.app': 'Techcombank',
  'com.vnpay.vpbankonline': 'VPBank',
  'com.tpb.mb.gprsandroid': 'TPBank',
  'mobile.acb.com.vn': 'ACB',
  'com.sacombank.ewallet': 'Sacombank',
  'com.vnpay.sacombank': 'Sacombank',
  'com.vnpay.hdbank': 'HDBank',
  'com.vib.myvib2': 'VIB',
  'vn.shb.mbanking': 'SHB',
  'vn.com.ocb.awe': 'OCB',
  'vn.com.msb.smartBanking': 'MSB',
  'com.vnpay.EximBankOmni': 'EximBank',
  'vn.com.lpb.lienviet24h': 'LPBank',
  'vn.com.seabank.mb1': 'SeABank',
  'xyz.be.cake': 'Cake by VPBank',
  'io.lifestyle.plus': 'Timo',
  'vn.tnex.consumer': 'TNEX',
  'com.shinhan.global.vn.bank': 'Shinhan Bank',
  'com.namabank.openbanking': 'Nam A Bank',
  'com.mservice.momotransfer': 'MoMo',
  'vn.com.vng.zalopay': 'ZaloPay',
  'com.beeasy.toppay': 'ShopeePay',
  'com.vnpay.vnpayapp': 'VNPAY',
  'com.bplus.vtpay': 'Viettel Money',
  'com.vnpt.vnptpay': 'VNPT Money',
};

export const SMS_APP_PACKAGES = new Set([
  'com.google.android.apps.messaging',
  'com.samsung.android.messaging',
  'com.android.mms',
]);

const SMS_SENDER_RULES: [RegExp, string][] = [
  [/\b(vietcombank|vcb)\b/i, 'Vietcombank'],
  [/\b(vietinbank|ipay)\b/i, 'VietinBank'],
  [/\bbidv\b/i, 'BIDV'],
  [/\bagribank\b/i, 'Agribank'],
  [/\b(mbbank|mb bank|mb)\b/i, 'MB Bank'],
  [/\b(techcombank|tcb)\b/i, 'Techcombank'],
  [/\bvpbank\b/i, 'VPBank'],
  [/\btpbank\b/i, 'TPBank'],
  [/\bacb\b/i, 'ACB'],
  [/\bsacombank\b/i, 'Sacombank'],
  [/\bhdbank\b/i, 'HDBank'],
  [/\bvib\b/i, 'VIB'],
  [/\bshb\b/i, 'SHB'],
  [/\bocb\b/i, 'OCB'],
  [/\bmsb\b/i, 'MSB'],
  [/\beximbank\b/i, 'EximBank'],
  [/\b(lpbank|lienviet)\b/i, 'LPBank'],
  [/\bseabank\b/i, 'SeABank'],
  [/\bcake\b/i, 'Cake by VPBank'],
  [/\btimo\b/i, 'Timo'],
  [/\btnex\b/i, 'TNEX'],
  [/\bshinhan\b/i, 'Shinhan Bank'],
  [/\bmomo\b/i, 'MoMo'],
  [/\bzalopay\b/i, 'ZaloPay'],
  [/\bshopeepay\b/i, 'ShopeePay'],
  [/\bvnpay\b/i, 'VNPAY'],
  [/\b(viettel money|viettelpay)\b/i, 'Viettel Money'],
];

// Always ignore OTP / authentication codes
const HARD_IGNORE_RE = /\b(otp|mã xác thực|ma xac thuc|mã đăng nhập|ma dang nhap|verification code|smart otp|passcode)\b/i;
// Promotional words only ignored if there is NO explicit transaction sign/balance/verb
const PROMO_IGNORE_RE = /\b(khuyến mãi|khuyen mai|voucher|ưu đãi|uu dai|cashback program|quảng cáo|giảm giá|giam gia)\b/i;

const SIGNED_AMOUNT_RE = /(?:^|[\s(:;,])([+\-\u2212])\s*(\d{1,3}(?:[.,]\d{3})+|\d+)\s*(vnd|vnđ|đ|d\b)?(?![\d/\-:])/gi;
const BALANCE_RE = /(?:sd|số dư khả dụng|so du kha dung|số dư|so du|bal(?:ance)?|còn lại|con lai)[:\s]*([+\-]?\s*\d{1,3}(?:[.,]\d{3})+|\d+)\s*(?:vnd|vnđ|đ)?/i;

const INCOME_VERBS_RE = /(?:nhận được|nhan duoc|nhận tiền|nhan tien|được cộng|duoc cong|cộng tiền|ghi có|ghi co|nạp tiền thành công|nap tien thanh cong|nạp thành công|nap thanh cong|hoàn tiền|hoan tien|chuyển đến|chuyen den|tài khoản tăng|tai khoan tang|tk tăng|\btăng\b)/i;
const EXPENSE_VERBS_RE = /(?:thanh toán|thanh toan|chuyển tiền|chuyen tien|chuyển khoản|chuyen khoan|bị trừ|bi tru|trừ tiền|tru tien|ghi nợ|ghi no|rút tiền|rut tien|tài khoản giảm|tai khoan giam|tk giảm|\bgiảm\b|chi tiêu|mua hàng|giao dịch thẻ|đã trả|da tra)/i;

const UNSIGNED_AMOUNT_RE = /(\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(vnd|vnđ|đ|d\b)?(?![\d/\-:])/gi;

function parseVndDigits(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  const n = Number(digits);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function extractSignedAmount(text: string): { sign: '+' | '-'; amount: number } | null {
  let best: { sign: '+' | '-'; amount: number; score: number } | null = null;
  for (const m of text.matchAll(SIGNED_AMOUNT_RE)) {
    const sign: '+' | '-' = m[1] === '+' ? '+' : '-';
    const rawDigits = m[2];
    const currency = m[3];
    // Skip balance values that might carry a sign
    const startIdx = m.index ?? 0;
    const prefix = text.slice(Math.max(0, startIdx - 14), startIdx).toLowerCase();
    if (/(?:sd|số dư|so du|bal|còn lại|con lai)[:\s]*$/.test(prefix)) continue;

    const amount = parseVndDigits(rawDigits);
    if (amount <= 0) continue;
    const hasCurrency = Boolean(currency);
    const hasSeparator = /[.,]/.test(rawDigits);
    // Avoid picking tiny reference numbers or years without currency/separators
    if (!hasCurrency && !hasSeparator && amount < 1000) continue;
    const score = (hasCurrency ? 2 : 0) + (hasSeparator ? 1 : 0);
    if (!best || score > best.score) {
      best = { sign, amount, score };
    }
  }
  return best ? { sign: best.sign, amount: best.amount } : null;
}

function extractUnsignedAmountAndDirection(text: string, balanceRawIndex: number | null): { type: 'expense' | 'income'; amount: number } | null {
  const hasIncome = INCOME_VERBS_RE.test(text);
  const hasExpense = EXPENSE_VERBS_RE.test(text);
  if (!hasIncome && !hasExpense) return null;

  // Prefer income when explicitly stated "nhận được" / "được cộng" / "ghi có" / "hoàn tiền"
  // unless an explicit expense phrase occurs before it
  let type: 'expense' | 'income';
  if (hasIncome && !hasExpense) type = 'income';
  else if (hasExpense && !hasIncome) type = 'expense';
  else {
    const incIdx = text.search(INCOME_VERBS_RE);
    const expIdx = text.search(EXPENSE_VERBS_RE);
    type = incIdx >= 0 && incIdx < expIdx ? 'income' : 'expense';
  }

  let best: { amount: number; score: number } | null = null;
  for (const m of text.matchAll(UNSIGNED_AMOUNT_RE)) {
    const idx = m.index ?? 0;
    // Skip digits inside the matched balance segment
    if (balanceRawIndex !== null && idx >= balanceRawIndex) continue;

    const prefix = text.slice(Math.max(0, idx - 18), idx).toLowerCase();
    // Skip account numbers, reference numbers, card digits, dates/times, balance prefixes
    if (/(?:tk|tài khoản|tai khoan|số tk|so tk|ref|mã gd|ma gd|ft|sd|số dư|so du|bal|còn lại|con lai|lúc|luc|thẻ|the)[\s.:#*xX]*$/.test(prefix)) {
      continue;
    }

    const rawDigits = m[1];
    const currency = m[2];
    const amount = parseVndDigits(rawDigits);
    if (amount < 1000) continue;
    // Avoid picking 4-digit years like 2025/2026 without currency or separator
    const hasCurrency = Boolean(currency);
    const hasSeparator = /[.,]/.test(rawDigits);
    if (!hasCurrency && !hasSeparator && amount >= 1900 && amount <= 2100) continue;
    if (!hasCurrency && !hasSeparator && rawDigits.length >= 9) continue; // Likely phone/account/ref ID

    const score = (hasCurrency ? 3 : 0) + (hasSeparator ? 2 : 0) + (amount >= 1000 ? 1 : 0);
    if (!best || score > best.score) {
      best = { amount, score };
    }
  }
  return best ? { type, amount: best.amount } : null;
}

export function computeDedupHash(packageName: string, amount: number, receivedAtIso: string, text: string): string {
  const ts = Date.parse(receivedAtIso) || 0;
  const bucket120s = Math.floor(ts / 120_000);
  const norm = text.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 80);
  const input = `${packageName}|${amount}|${bucket120s}|${norm}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function resolveBankLabel(packageName: string, title: string, combined: string): string {
  if (VN_BANK_PACKAGES[packageName]) return VN_BANK_PACKAGES[packageName];
  if (SMS_APP_PACKAGES.has(packageName) || !packageName) {
    for (const [re, label] of SMS_SENDER_RULES) {
      if (re.test(title) || re.test(combined)) return label;
    }
  }
  return title || 'Ngân hàng';
}

function suggestAccount(bankLabel: string, rawText: string, accounts: Account[]): string | undefined {
  const lowBank = bankLabel.toLowerCase();
  const lowText = rawText.toLowerCase();
  const active = accounts.filter(a => !a.deletedAt);
  // 1. Match last 4 digits of account number if present
  const last4 = active.find(a => a.accountNumber && a.accountNumber.length >= 4 && lowText.includes(a.accountNumber.slice(-4)));
  if (last4) return last4.id;
  // 2. Match bank name or account name
  return active.find(
    a => (a.bankName && a.bankName.toLowerCase().includes(lowBank)) || a.name.toLowerCase().includes(lowBank)
  )?.id;
}

function suggestCategory(type: 'expense' | 'income', text: string, categories: Category[]): string | undefined {
  const low = text.toLowerCase();
  const rules: [RegExp, string][] =
    type === 'income'
      ? [
          [/lương|luong|salary/, 'cat_salary'],
          [/thưởng|thuong|bonus/, 'cat_bonus'],
          [/lãi|cổ tức|co tuc|đầu tư|hoàn tiền|hoan tien/, 'cat_investment'],
        ]
      : [
          [/grab|be |xanh sm|taxi|xăng|xang|gửi xe|gui xe/, 'cat_transport'],
          [/cà phê|cafe|coffee|trà sữa|tra sua|ăn|an uong|cơm|phở|bún|nhà hàng|highlands|starbucks/, 'cat_food'],
          [/điện|dien|nước|nuoc|internet|wifi|viettel|vnpt|fpt telecom|hóa đơn/, 'cat_bills'],
          [/shopee|lazada|tiki|tiktok shop|mua sắm|siêu thị|winmart|bách hóa|bhx|voucher/, 'cat_shopping'],
          [/thuốc|bệnh viện|khám|phòng khám|nhà thuốc|long châu/, 'cat_health'],
          [/tiền nhà|tien nha|thuê phòng|thue phong|chung cư/, 'cat_housing'],
          [/netflix|spotify|phim|cgv|rạp|game/, 'cat_entertainment'],
        ];

  for (const [re, preferredId] of rules) {
    if (re.test(low) && categories.some(c => c.id === preferredId && c.type === type)) {
      return preferredId;
    }
  }
  return categories.find(c => c.type === type)?.id;
}

export interface RawBankNotificationInput {
  packageName: string;
  title: string;
  text: string;
  receivedAt: string; // ISO string
}

export function parseBankNotification(
  input: RawBankNotificationInput,
  accounts: Account[],
  categories: Category[],
  existingTx: Transaction[] = []
): PendingBankTx | null {
  const combined = `${input.title || ''} ${input.text || ''}`.trim();
  if (!combined || HARD_IGNORE_RE.test(combined)) return null;

  const balMatch = BALANCE_RE.exec(combined);
  const balanceRawIndex = balMatch ? balMatch.index : null;
  const balanceAfter = balMatch ? parseVndDigits(balMatch[1]) : undefined;

  // 1. Prefer explicit signed amount (+/-)
  let type: 'expense' | 'income' | null = null;
  let amount = 0;
  const signedMatch = extractSignedAmount(combined);
  if (signedMatch) {
    type = signedMatch.sign === '+' ? 'income' : 'expense';
    amount = signedMatch.amount;
  } else {
    // 2. Fallback to Vietnamese transaction verbs (MoMo, ZaloPay, TCB, VPBank, SMS alerts...)
    const unsignedMatch = extractUnsignedAmountAndDirection(combined, balanceRawIndex);
    if (unsignedMatch) {
      type = unsignedMatch.type;
      amount = unsignedMatch.amount;
    }
  }

  // Only treat promotional words as non-transaction if there is NO concrete transaction & NO balance
  if (!type || amount <= 0) return null;
  if (PROMO_IGNORE_RE.test(combined) && !signedMatch && !balanceAfter) return null;

  const bankLabel = resolveBankLabel(input.packageName, input.title || '', combined);
  const dedupHash = computeDedupHash(input.packageName, amount, input.receivedAt, combined);
  const ts = Date.parse(input.receivedAt) || Date.now();
  const possibleDup = existingTx.find(tx => {
    if (tx.deletedAt || tx.amount !== amount || tx.type !== type) return false;
    const txTs = Date.parse(tx.createdAt || tx.date) || 0;
    return Math.abs(txTs - ts) <= 120_000;
  });

  // Extract clean description (trim noisy "ND:" prefix if present)
  const ndMatch = /(?:nd|nội dung|noi dung|ref|memo)[:\s]+(.+)/i.exec(input.text || '');
  const description = (ndMatch ? ndMatch[1] : input.text || input.title).trim().slice(0, 120);

  return {
    id: `pbt_${dedupHash}`,
    dedupHash,
    packageName: input.packageName,
    bankLabel,
    type,
    amount,
    balanceAfter: balanceAfter && balanceAfter > 0 ? balanceAfter : undefined,
    description: description || `${bankLabel} ${type === 'income' ? '+' : '-'}${amount}`,
    rawTitle: input.title || '',
    rawText: input.text || '',
    receivedAt: input.receivedAt,
    status: 'pending',
    matchedAccountId: suggestAccount(bankLabel, combined, accounts),
    suggestedCategoryId: suggestCategory(type, combined, categories),
    possibleDuplicateTxId: possibleDup?.id,
  };
}
