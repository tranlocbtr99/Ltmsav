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
  'com.mservice.momotransfer': 'MoMo',
  'vn.com.vng.zalopay': 'ZaloPay',
};

const IGNORE_PATTERNS = /\b(otp|mã xác thực|ma xac thuc|mã đăng nhập|khuyến mãi|khuyen mai|voucher|ưu đãi|uu dai|cashback program|quảng cáo|giảm giá)\b/i;

const SIGNED_AMOUNT_RE = /(?:^|[\s(:;,])([+\-\u2212])\s*(\d{1,3}(?:[.,]\d{3})+|\d+)\s*(vnd|vnđ|đ|d\b)?(?![\d/\-:])/gi;
const BALANCE_RE = /(?:sd|số dư|so du|bal(?:ance)?|còn lại|con lai)[:\s]*([+\-]?\s*\d{1,3}(?:[.,]\d{3})+|\d+)\s*(?:vnd|vnđ|đ)?/i;

function extractSignedAmount(text: string): { sign: string; amount: number } | null {
  let best: { sign: string; amount: number; score: number } | null = null;
  for (const m of text.matchAll(SIGNED_AMOUNT_RE)) {
    const sign = m[1];
    const rawDigits = m[2];
    const currency = m[3];
    const amount = parseVndDigits(rawDigits);
    if (amount <= 0) continue;
    const hasCurrency = Boolean(currency);
    const hasSeparator = /[.,]/.test(rawDigits);
    const score = (hasCurrency ? 2 : 0) + (hasSeparator ? 1 : 0);
    if (!best || score > best.score) {
      best = { sign, amount, score };
    }
  }
  return best ? { sign: best.sign, amount: best.amount } : null;
}

function parseVndDigits(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  const n = Number(digits);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

export function computeDedupHash(packageName: string, amount: number, receivedAtIso: string, text: string): string {
  const ts = Date.parse(receivedAtIso) || 0;
  const bucket120s = Math.floor(ts / 120_000);
  const norm = text.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 80);
  const input = `${packageName}|${amount}|${bucket120s}|${norm}`;
  // Deterministic FNV-1a 32-bit hash (pure TS, works identically on browser & Node)
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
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
          [/lãi|cổ tức|co tuc|đầu tư/, 'cat_investment'],
        ]
      : [
          [/grab|be |xanh sm|taxi|xăng|xang|gửi xe|gui xe/, 'cat_transport'],
          [/cà phê|cafe|coffee|trà sữa|tra sua|ăn|an uong|cơm|phở|bún|nhà hàng|highlands|starbucks/, 'cat_food'],
          [/điện|dien|nước|nuoc|internet|wifi|viettel|vnpt|fpt telecom|hóa đơn/, 'cat_bills'],
          [/shopee|lazada|tiki|tiktok shop|mua sắm|siêu thị|winmart|bách hóa|bhx/, 'cat_shopping'],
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
  if (!combined || IGNORE_PATTERNS.test(combined)) return null;

  const bankLabel = VN_BANK_PACKAGES[input.packageName] || input.title || 'Ngân hàng';

  // Must match an explicit signed transaction amount (+/-) to avoid false positives
  const amtMatch = extractSignedAmount(combined);
  if (!amtMatch) return null;

  const { sign, amount } = amtMatch;

  const type: 'expense' | 'income' = sign === '+' ? 'income' : 'expense';
  const balMatch = BALANCE_RE.exec(combined);
  const balanceAfter = balMatch ? parseVndDigits(balMatch[1]) : undefined;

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
