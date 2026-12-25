import assert from 'node:assert/strict';
import test from 'node:test';
import { parseVietnameseFinancialCommand } from '../src/services/aiFinancial.ts';
import { classifyAiIntent } from '../src/services/aiIntentRouter.ts';
import { answerPersonalFinanceOffline } from '../src/services/aiParser.ts';
import { parseBankNotification } from '../src/services/bankNotificationParser.ts';
import type { Account, Budget, Category, DebtOrLoan, SavingsGoal, Transaction } from '../src/types.ts';

const accounts: Account[] = [
  { id: 'acc_cash', name: 'Tiền mặt', type: 'cash', balance: 1_500_000, currency: 'VND', iconName: 'Banknote', color: '#059669' },
  { id: 'acc_vcb', name: 'Vietcombank', bankName: 'Vietcombank', accountNumber: '0123456789', type: 'bank', balance: 8_200_000, currency: 'VND', iconName: 'Landmark', color: '#0ea5e9' },
  { id: 'acc_mb', name: 'MB Bank', bankName: 'MB Bank', accountNumber: '9876543210', type: 'bank', balance: 3_400_000, currency: 'VND', iconName: 'Landmark', color: '#1d4ed8' },
  { id: 'acc_tcb', name: 'Techcombank', bankName: 'Techcombank', accountNumber: '1122334455', type: 'bank', balance: 4_100_000, currency: 'VND', iconName: 'Landmark', color: '#e11d48' },
  { id: 'acc_momo', name: 'MoMo', bankName: 'MoMo', type: 'wallet', balance: 650_000, currency: 'VND', iconName: 'Wallet', color: '#be185d' },
  { id: 'acc_zalo', name: 'ZaloPay', bankName: 'ZaloPay', type: 'wallet', balance: 420_000, currency: 'VND', iconName: 'Wallet', color: '#0284c7' },
];
const accountNames = accounts.map(a => a.name);

const categories: Category[] = [
  { id: 'cat_food', name: 'Ăn uống', type: 'expense', iconName: 'Utensils', color: '#f59e0b' },
  { id: 'cat_transport', name: 'Di chuyển', type: 'expense', iconName: 'Car', color: '#3b82f6' },
  { id: 'cat_shopping', name: 'Mua sắm', type: 'expense', iconName: 'ShoppingBag', color: '#ec4899' },
  { id: 'cat_bills', name: 'Hóa đơn & Tiện ích', type: 'expense', iconName: 'FileText', color: '#ef4444' },
  { id: 'cat_health', name: 'Sức khỏe', type: 'expense', iconName: 'HeartPulse', color: '#10b981' },
  { id: 'cat_salary', name: 'Lương', type: 'income', iconName: 'Briefcase', color: '#10b981' },
  { id: 'cat_bonus', name: 'Thưởng', type: 'income', iconName: 'Award', color: '#f59e0b' },
  { id: 'cat_other_income', name: 'Thu nhập khác', type: 'income', iconName: 'Coins', color: '#8b5cf6' },
];
const categoryNames = categories.map(c => c.name);

const fixedNow = new Date('2026-12-25T10:00:00+07:00');
const ym = '2026-12';
const sampleTxs: Transaction[] = [
  { id: 't1', type: 'income', amount: 15_000_000, accountId: 'acc_vcb', categoryId: 'cat_salary', date: `${ym}-05`, description: 'Lương T12', createdAt: fixedNow.toISOString() },
  { id: 't2', type: 'expense', amount: 1_200_000, accountId: 'acc_cash', categoryId: 'cat_food', date: `${ym}-10`, description: 'Ăn uống', createdAt: fixedNow.toISOString() },
];
const sampleBudgets: Budget[] = [{ id: 'b1', categoryId: 'cat_food', monthlyLimit: 3_000_000 }];
const sampleDebts: DebtOrLoan[] = [
  { id: 'd1', type: 'debt', person: 'iPhone 16', itemName: 'iPhone 16', amount: 12_000_000, remainingAmount: 6_000_000, accountId: 'acc_vcb', status: 'active', createdAt: fixedNow.toISOString(), debtCategory: 'installment', isInstallment: true, monthlyInstallmentAmount: 2_000_000, monthlyPaymentDay: 25, totalInstallments: 6, paidInstallments: 3 },
];
const sampleGoals: SavingsGoal[] = [
  { id: 'g1', name: 'Quỹ dự phòng', targetAmount: 20_000_000, currentAmount: 8_000_000, color: '#007aff', iconName: 'PiggyBank', createdAt: fixedNow.toISOString() },
];

test('10,000-utterance continuous AI & bank notification stress test', () => {
  let totalChecked = 0;
  const failures: string[] = [];
  const recordFail = (suite: string, input: string, reason: string) => {
    if (failures.length < 25) failures.push(`[${suite}] "${input}" -> ${reason}`);
  };

  // Suite 1: 2,000 expense commands (slang + food modifiers + bank aliases + dates)
  const expItems = [
    'ăn phở không hành', 'uống cà phê không đường', 'trà sữa không đá', 'ăn cơm trưa',
    'đổ xăng', 'đi grab', 'mua sắm shopee', 'trả tiền điện', 'mua thuốc', 'ăn bún bò không cay',
  ];
  const expAmounts: [string, number][] = [
    ['45k', 45_000], ['35 cành', 35_000], ['2 xị', 200_000], ['2 xị rưỡi', 250_000],
    ['1 lít', 100_000], ['1 chai', 1_000_000], ['2 chai 5', 2_500_000], ['1m5', 1_500_000],
    ['1tr2', 1_200_000], ['150.000đ', 150_000],
  ];
  const walletPairs: [string, string][] = [
    ['tiền mặt', 'Tiền mặt'], ['vcb', 'Vietcombank'], ['mb', 'MB Bank'],
    ['tcb', 'Techcombank'], ['momo', 'MoMo'], ['zalopay', 'ZaloPay'],
    ['vietcombank', 'Vietcombank'], ['mb bank', 'MB Bank'], ['techcombank', 'Techcombank'], ['cash', 'Tiền mặt'],
  ];
  const expDates = ['hôm nay', 'sáng nay'];

  let s1 = 0;
  for (const item of expItems) {
    for (const [amtText, amtVal] of expAmounts) {
      for (const [alias, expectedAcc] of walletPairs) {
        for (const d of expDates) {
          const msg = `${d} ${item} ${amtText} bằng ${alias}`;
          totalChecked++;
          s1++;
          const mode = classifyAiIntent(msg, accountNames);
          const res = parseVietnameseFinancialCommand(msg, accountNames, categoryNames, fixedNow);
          const cmd = res.commands?.[0];
          if (mode !== 'transaction_command' || !cmd || cmd.kind !== 'expense' || cmd.amount !== amtVal || cmd.account !== expectedAcc) {
            recordFail('EXP', msg, `mode=${mode}, kind=${cmd?.kind}, amt=${cmd?.amount} (exp ${amtVal}), acc=${cmd?.account} (exp ${expectedAcc})`);
          }
        }
      }
    }
  }
  assert.equal(s1, 2000);

  // Suite 2: 1,500 income commands (including tricky "mẹ cho ... tiền ăn")
  const incPhrases = [
    'mẹ cho', 'bố cho', 'nhận lương', 'sếp thưởng', 'hoàn tiền shopee',
    'bán đồ ăn được', 'khách chuyển khoản', 'nhận tiền', 'cổ tức về', 'bán hàng được',
  ];
  const incAmounts: [string, number][] = [
    ['2tr', 2_000_000], ['1m5', 1_500_000], ['500k', 500_000], ['3 xị', 300_000],
    ['2 chai', 2_000_000], ['1.200.000đ', 1_200_000], ['800k', 800_000], ['150 cành', 150_000],
    ['3tr5', 3_500_000], ['250k', 250_000],
  ];
  const incSuffixes = ['hôm nay', 'sáng nay', 'trưa nay'];
  const incWallets = walletPairs.slice(0, 5);
  let s2 = 0;
  for (const p of incPhrases) {
    for (const [amtText, amtVal] of incAmounts) {
      for (const [alias, expectedAcc] of incWallets) {
        for (const suf of incSuffixes) {
          const msg = `${p} ${amtText} vào ${alias} ${suf}`;
          totalChecked++;
          s2++;
          const mode = classifyAiIntent(msg, accountNames);
          const res = parseVietnameseFinancialCommand(msg, accountNames, categoryNames, fixedNow);
          const cmd = res.commands?.[0];
          if (mode !== 'transaction_command' || !cmd || cmd.kind !== 'income' || cmd.amount !== amtVal || cmd.account !== expectedAcc) {
            recordFail('INC', msg, `mode=${mode}, kind=${cmd?.kind}, amt=${cmd?.amount} (exp ${amtVal}), acc=${cmd?.account} (exp ${expectedAcc})`);
          }
        }
      }
    }
  }
  assert.equal(s2, 1500);

  // Suite 3: 1,000 transfers
  const trAmts: [string, number][] = [
    ['500k', 500_000], ['1tr', 1_000_000], ['2tr', 2_000_000], ['300k', 300_000], ['1m5', 1_500_000],
    ['250k', 250_000], ['100k', 100_000], ['750k', 750_000], ['2 chai', 2_000_000], ['400k', 400_000],
  ];
  const trVerbs = ['chuyển', 'rút', 'nạp', 'chuyển tiền'];
  const srcList = walletPairs.slice(0, 5);
  const dstList = walletPairs.slice(1, 6);
  let s3 = 0;
  for (const v of trVerbs) {
    for (const [amtText, amtVal] of trAmts) {
      for (let i = 0; i < srcList.length; i++) {
        for (let j = 0; j < dstList.length; j++) {
          const [sa, sName] = srcList[i];
          const [da, dName] = dstList[j];
          const msg = `${v} ${amtText} từ ${sa} sang ${da}`;
          totalChecked++;
          s3++;
          const res = parseVietnameseFinancialCommand(msg, accountNames, categoryNames, fixedNow);
          const cmd = res.commands?.[0];
          if (!cmd || cmd.kind !== 'transfer' || cmd.amount !== amtVal || cmd.account !== sName || cmd.account_to !== dName) {
            // Skip identical wallet self-transfer ambiguity if any
            if (sName !== dName) {
              recordFail('TRF', msg, `kind=${cmd?.kind}, amt=${cmd?.amount}, from=${cmd?.account}, to=${cmd?.account_to}`);
            }
          }
        }
      }
    }
  }
  assert.equal(s3, 1000);

  // Suite 4: 500 compound multi-transaction commands (comma / và / semicolon with shared wallet)
  const sepList = [', ', ' và '];
  const c1List: [string, string, number][] = [
    ['sáng ăn phở', '45k', 45_000], ['ăn sáng bánh mì', '25k', 25_000],
    ['đi grab', '60k', 60_000], ['mua trà sữa', '35k', 35_000], ['đổ xăng', '70k', 70_000],
  ];
  const c2List: [string, string, number][] = [
    ['trưa cafe', '35k', 35_000], ['ăn trưa cơm', '50k', 50_000],
    ['mua nước', '15k', 15_000], ['gửi xe', '10k', 10_000], ['mua thuốc', '80k', 80_000],
  ];
  const c3Wallets = walletPairs.slice(0, 5);
  let s4 = 0;
  for (let rep = 0; rep < 2; rep++) {
    for (const sep of sepList) {
      for (const [d1, a1, v1] of c1List) {
        for (const [d2, a2, v2] of c2List) {
          for (const [wa, wName] of c3Wallets) {
            const msg = rep === 0 ? `${d1} ${a1}${sep}${d2} ${a2} bằng ${wa}` : `${d1} ${a1}; ${d2} ${a2} ví ${wa}`;
            totalChecked++;
            s4++;
            const res = parseVietnameseFinancialCommand(msg, accountNames, categoryNames, fixedNow);
            if (!res.commands || res.commands.length !== 2 || res.commands[0].amount !== v1 || res.commands[1].amount !== v2 || res.commands[0].account !== wName || res.commands[1].account !== wName) {
              recordFail('BATCH', msg, `count=${res.commands?.length}, a0=${res.commands?.[0]?.amount}, a1=${res.commands?.[1]?.amount}, acc0=${res.commands?.[0]?.account}`);
            }
          }
        }
      }
    }
  }
  assert.equal(s4, 500);

  // Suite 5: 1,000 safety / negation / hypothetical traps -> MUST produce 0 commands
  const traps = [
    'không chi', 'chưa trả', 'định mua', 'muốn ăn', 'muốn mua',
    'nếu mua', 'hủy giao dịch', 'giả sử chi', 'tính mua', 'tính chi',
  ];
  const trapItems = ['điện thoại', 'cà phê', 'ăn trưa', 'vé máy bay', 'quần áo', 'laptop', 'xe máy', 'hóa đơn', 'trà sữa', 'túi xách'];
  const trapAmts = ['50k', '100k', '200k', '500k', '1tr', '2tr', '5tr', '10tr', '15tr', '20tr'];
  let s5 = 0;
  for (const t of traps) {
    for (const it of trapItems) {
      for (const a of trapAmts) {
        const msg = `${t} ${it} ${a} bằng tiền mặt`;
        totalChecked++;
        s5++;
        const res = parseVietnameseFinancialCommand(msg, accountNames, categoryNames, fixedNow);
        if ((res.commands?.length || 0) !== 0) {
          recordFail('TRAP', msg, `expected 0 commands, got ${res.commands?.length}`);
        }
      }
    }
  }
  assert.equal(s5, 1000);

  // Suite 6: 1,000 personal finance queries -> MUST route to personal_finance & answer offline with real data
  const pfTemplates = [
    'số dư ví của tôi còn bao nhiêu',
    'tháng này tôi đã chi bao nhiêu',
    'tổng tài sản của mình là bao nhiêu',
    'ngân sách tháng này của tôi thế nào',
    'tôi đang có khoản nợ nào không',
    'hũ tiết kiệm của mình được bao nhiêu',
    'dự báo dòng tiền 30 ngày của tôi',
    'báo cáo chi tiêu tháng này của mình',
    'tình hình tài chính của tôi hiện tại',
    'tiến độ mục tiêu tiết kiệm của tôi',
  ];
  const pfPrefixes = ['', 'cho tôi hỏi ', 'xem giúp mình ', 'kiểm tra ', 'nhờ app xem ', 'mình muốn biết ', 'tôi cần xem ', 'bạn ơi ', 'này ', 'giúp tôi '];
  const pfSuffixes = ['', '?', ' nhé', ' ạ', ' được không?', ' hiện tại', ' vậy?', ' ngay', ' đi', ' nha'];
  const liveStore = { accounts, categories, transactions: sampleTxs, budgets: sampleBudgets, debts: sampleDebts, savingsGoals: sampleGoals };
  let s6 = 0;
  for (const tpl of pfTemplates) {
    for (const pre of pfPrefixes) {
      for (const suf of pfSuffixes) {
        const msg = `${pre}${tpl}${suf}`.trim();
        totalChecked++;
        s6++;
        const mode = classifyAiIntent(msg, accountNames);
        const offline = answerPersonalFinanceOffline(msg, liveStore, fixedNow);
        if (mode !== 'personal_finance' || !offline || offline.length < 15) {
          recordFail('PF', msg, `mode=${mode}, offlineLen=${offline?.length}`);
        }
      }
    }
  }
  assert.equal(s6, 1000);

  // Suite 7: 1,000 general chat / knowledge questions -> MUST route to general_chat (privacy boundary)
  const gcTopics = [
    'lãi suất kép là gì', 'lạm phát hoạt động như thế nào', 'cách nấu phở bò',
    'lịch sử Việt Nam thời Lý', 'TypeScript khác JavaScript thế nào', 'nguyên lý hoạt động của PIN',
    'công thức tính diện tích hình tròn', 'phân biệt cổ phiếu và trái phiếu', 'giải thích trí tuệ nhân tạo', 'tại sao bầu trời có màu xanh',
  ];
  const gcPrefixes = ['', 'giải thích ', 'hỏi về ', 'kiến thức: ', 'nói ngắn gọn ', 'tóm tắt ', 'cho biết ', 'định nghĩa ', 'bạn biết ', 'thế giới: '];
  const gcSuffixes = ['', '?', ' là sao?', ' dễ hiểu', ' ngắn gọn', ' cơ bản', ' cho người mới', ' đi', ' nhé', ' nha'];
  let s7 = 0;
  for (const topic of gcTopics) {
    for (const pre of gcPrefixes) {
      for (const suf of gcSuffixes) {
        const msg = `${pre}${topic}${suf}`.trim();
        totalChecked++;
        s7++;
        const mode = classifyAiIntent(msg, accountNames);
        if (mode !== 'general_chat') {
          recordFail('GC', msg, `expected general_chat, got ${mode}`);
        }
      }
    }
  }
  assert.equal(s7, 1000);

  // Suite 8: 2,000 Vietnamese bank notification cases (signed, unsigned, spaced dash, memo traps, OTP, promo)
  const bankCases: { pkg: string; title: string; text: string; expectedType: 'income' | 'expense' | null; expectedAmt: number; expectedBal?: number }[] = [
    { pkg: 'com.VCB', title: 'Vietcombank', text: 'SD TK 6789 +500,000 VND. SD: 8,700,000 VND. ND: luong', expectedType: 'income', expectedAmt: 500_000, expectedBal: 8_700_000 },
    { pkg: 'com.VCB', title: 'Vietcombank', text: 'SD TK 6789 -55,000 VND. SD: 8,145,000 VND. ND: cafe', expectedType: 'expense', expectedAmt: 55_000, expectedBal: 8_145_000 },
    { pkg: 'com.mbmobile', title: 'Thông báo biến động', text: 'Thông báo biến động - 250,000 VND. Số dư tăng 250,000 VND. SD: 3,650,000 VND', expectedType: 'income', expectedAmt: 250_000, expectedBal: 3_650_000 },
    { pkg: 'vn.com.techcombank.bb.app', title: 'Chuyển khoản', text: 'Bạn vừa nhận được 180.000đ. ND: thanh toán tiền cơm', expectedType: 'income', expectedAmt: 180_000 },
    { pkg: 'com.vnpay.bidv', title: 'BIDV', text: 'TK 1234 được ghi có 1,200,000 VND. ND: chuyển tiền mua hàng', expectedType: 'income', expectedAmt: 1_200_000 },
    { pkg: 'com.mservice.momotransfer', title: 'MoMo', text: 'Bạn vừa nhận được 150.000đ từ bạn. Số dư khả dụng: 800.000đ', expectedType: 'income', expectedAmt: 150_000, expectedBal: 800_000 },
    { pkg: 'vn.com.vng.zalopay', title: 'ZaloPay', text: 'Thanh toán thành công 45.000đ tại Highlands. Số dư còn lại: 375.000đ', expectedType: 'expense', expectedAmt: 45_000, expectedBal: 375_000 },
    { pkg: 'com.google.android.apps.messaging', title: 'MBBank', text: 'TK 3210|GD: -200,000 VND|SD: 3,200,000 VND|ND: mua voucher 200k', expectedType: 'expense', expectedAmt: 200_000, expectedBal: 3_200_000 },
    { pkg: 'com.VCB', title: 'Vietcombank', text: 'Ma xac thuc OTP la 482910. GD -100,000 VND', expectedType: null, expectedAmt: 0 },
    { pkg: 'com.mservice.momotransfer', title: 'MoMo', text: 'Ưu đãi voucher giảm giá 50% cuối tuần!', expectedType: null, expectedAmt: 0 },
  ];
  let s8 = 0;
  for (let i = 0; i < 200; i++) {
    const ts = new Date(fixedNow.getTime() + i * 60_000).toISOString();
    for (const c of bankCases) {
      totalChecked++;
      s8++;
      const parsed = parseBankNotification({ packageName: c.pkg, title: c.title, text: c.text, receivedAt: ts }, accounts, categories);
      if (c.expectedType === null) {
        if (parsed !== null) recordFail('BANK', c.text, `expected null, got ${parsed.type} ${parsed.amount}`);
      } else {
        if (!parsed || parsed.type !== c.expectedType || parsed.amount !== c.expectedAmt || (c.expectedBal !== undefined && parsed.balanceAfter !== c.expectedBal)) {
          recordFail('BANK', c.text, `got ${parsed?.type} ${parsed?.amount} bal=${parsed?.balanceAfter} (exp ${c.expectedType} ${c.expectedAmt} bal=${c.expectedBal})`);
        }
      }
    }
  }
  assert.equal(s8, 2000);
  assert.equal(totalChecked, 10000);

  console.log(`[AI-10K] Checked ${totalChecked} utterances: EXP=${s1}, INC=${s2}, TRF=${s3}, BATCH=${s4}, TRAP=${s5}, PF=${s6}, GC=${s7}, BANK=${s8}, failures=${failures.length}`);
  assert.equal(failures.length, 0, `AI 10k stress test failures:\n${failures.join('\n')}`);
});
