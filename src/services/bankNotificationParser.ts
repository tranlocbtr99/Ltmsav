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

// Match ONLY attached signs (+500,000 / -55,000 / −55.000) or signs directly after ":", "(", "[", ";", "|"
// Do NOT match spaced punctuation dashes like "Thông báo biến động - 500,000 VND" or "MBBank - 500.000đ"
const SIGNED_AMOUNT_RE = /(?:(?:^|[\s(:;\[,|])([+\-\u2212])(\d{1,3}(?:[.,]\d{3})+|\d+)|([:;(\[|])\s*([+\-\u2212])\s+(\d{1,3}(?:[.,]\d{3})+|\d+))\s*(vnd|vnđ|đ|d\b)?(?![\d/\-:])/gi;

const BALANCE_RE = /(?:sd|số dư khả dụng|so du kha dung|số dư|so du|bal(?:ance)?|còn lại|con lai)[:\s]*([+\-]?\s*\d{1,3}(?:[.,]\d{3})+|\d+)\s*(?:vnd|vnđ|đ)?/i;

const INCOME_VERBS_RE = /(?:nhận được|nhan duoc|nhận tiền|nhan tien|đã nhận|da nhan|vừa nhận|vua nhan|tiền về|tien ve|chuyển đến|chuyen den|chuyển khoản đến|chuyen khoan den|chuyển tiền đến|chuyen tien den|chuyển tiền cho bạn|chuyen tien cho ban|được cộng|duoc cong|cộng tiền|cong tien|ghi có|ghi co|số dư tăng|so du tang|tài khoản tăng|tai khoan tang|tk tăng|tăng thêm|tang them|nạp tiền thành công|nap tien thanh cong|nạp thành công|nap thanh cong|hoàn tiền|hoan tien|\bcredit\b)/i;

const EXPENSE_VERBS_RE = /(?:bị trừ|bi tru|trừ tiền|tru tien|ghi nợ|ghi no|số dư giảm|so du giam|tài khoản giảm|tai khoan giam|tk giảm|giảm đi|giam di|thanh toán thành công|thanh toan thanh cong|đã thanh toán|da thanh toan|thanh toán tại|thanh toan tai|thanh toán cho|thanh toan cho|chuyển tiền thành công|chuyen tien thanh cong|chuyển khoản thành công|chuyen khoan thanh cong|chuyển đi|chuyen di|chuyển khoản đi|chuyen khoan di|đã chuyển|da chuyen|rút tiền|rut tien|chi tiêu|chi tieu|giao dịch thẻ|giao dich the|đã trả|da tra|\bdebit\b)/i;

const UNSIGNED_AMOUNT_RE = /(\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(vnd|vnđ|đ|d\b)?(?![\d/\-:])/gi;

function parseVndDigits(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  const n = Number(digits);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function stripMemo(text: string): string {
  const parts = text.split(/(?:^|[\s|,.;])(?:nd|nội dung|noi dung|ref|memo|diễn giải|dien giai)\s*[:\-]/i);
  return (parts[0] || text).trim();
}

function extractSignedAmount(text: string): { sign: '+' | '-'; amount: number } | null {
  let best: { sign: '+' | '-'; amount: number; score: number } | null = null;
  for (const m of text.matchAll(SIGNED_AMOUNT_RE)) {
    const rawSign = m[1] || m[4];
    const rawDigits = m[2] || m[5];
    const currency = m[6];
    if (!rawSign || !rawDigits) continue;
    const sign: '+' | '-' = rawSign === '+' ? '+' : '-';

    // Skip balance values that might carry a sign
    const startIdx = m.index ?? 0;
    const prefix = text.slice(Math.max(0, startIdx - 20), startIdx).toLowerCase();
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

function detectDirectionFromVerbs(headerAndBody: string): 'expense' | 'income' | null {
  const hasIncome = INCOME_VERBS_RE.test(headerAndBody);
  const hasExpense = EXPENSE_VERBS_RE.test(headerAndBody);
  if (hasIncome && !hasExpense) return 'income';
  if (hasExpense && !hasIncome) return 'expense';
  if (hasIncome && hasExpense) {
    // Explicit strong income indicator beats ambiguous wording in headers
    const incIdx = headerAndBody.search(INCOME_VERBS_RE);
    const expIdx = headerAndBody.search(EXPENSE_VERBS_RE);
    return incIdx >= 0 && incIdx <= expIdx ? 'income' : 'expense';
  }
  return null;
}

function extractUnsignedAmountAndDirection(
  headerAndBody: string,
  balanceRawIndex: number | null
): { type: 'expense' | 'income'; amount: number } | null {
  const type = detectDirectionFromVerbs(headerAndBody);
  if (!type) return null;

  let best: { amount: number; score: number } | null = null;
  for (const m of headerAndBody.matchAll(UNSIGNED_AMOUNT_RE)) {
    const idx = m.index ?? 0;
    // Skip digits inside the matched balance segment
    if (balanceRawIndex !== null && idx >= balanceRawIndex) continue;

    const prefix = headerAndBody.slice(Math.max(0, idx - 18), idx).toLowerCase();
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
  const last4 = active.find(a => a.accountNumber && a.accountNumber.length >= 4 && lowText.includes(a.accountNumber.slice(-4)));
  if (last4) return last4.id;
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

  const headerAndBody = stripMemo(combined);
  const balMatch = BALANCE_RE.exec(combined);
  const balanceRawIndexInHeader = balMatch && headerAndBody.includes(balMatch[0])
    ? headerAndBody.indexOf(balMatch[0])
    : null;
  const balanceAfter = balMatch ? parseVndDigits(balMatch[1]) : undefined;

  // 1. Prefer attached signed amount (+/-) inside headerAndBody (never tricked by memo text)
  let type: 'expense' | 'income' | null = null;
  let amount = 0;
  const signedMatch = extractSignedAmount(headerAndBody);
  const verbDirection = detectDirectionFromVerbs(headerAndBody);

  if (signedMatch) {
    // If bank text explicitly has a strong income verb and no attached minus sign, honor income
    if (verbDirection === 'income' && signedMatch.sign !== '-') {
      type = 'income';
    } else if (verbDirection === 'income' && signedMatch.sign === '-') {
      // Defensive: attached minus only wins if NOT a stray separator; regex already excluded spaced dashes,
      // but explicit "Số dư tăng" / "ghi có" in header still takes precedence over ambiguous hyphen.
      type = /(?:số dư tăng|so du tang|tài khoản tăng|tai khoan tang|tk tăng|ghi có|ghi co|được cộng|duoc cong|cộng tiền|cong tien)/i.test(headerAndBody)
        ? 'income'
        : 'expense';
    } else {
      type = signedMatch.sign === '+' ? 'income' : 'expense';
    }
    amount = signedMatch.amount;
  } else {
    // 2. Fallback to Vietnamese transaction verbs (MoMo, ZaloPay, TCB, VPBank, SMS alerts...)
    const unsignedMatch = extractUnsignedAmountAndDirection(headerAndBody, balanceRawIndexInHeader);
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
