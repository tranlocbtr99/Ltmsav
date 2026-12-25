import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyAiIntent } from '../src/services/aiIntentRouter';
import { processAiMessage, parseVietnameseFinancialCommand } from '../src/services/aiParser';
import { buildDraftFeedbackMessage } from '../src/services/aiFinancial';
import { cleanLatexMath } from '../src/ui/MarkdownText';

const accounts = [
  { id: 'vcb', name: 'Vietcombank', type: 'bank' as const, balance: 12345678, currency: 'VND', iconName: 'Landmark', color: '#000' },
  { id: 'cash', name: 'Tiền mặt', type: 'cash' as const, balance: 555000, currency: 'VND', iconName: 'Wallet', color: '#000' },
];
const categories = [
  { id: 'food', name: 'Ăn uống', type: 'expense' as const, iconName: 'Utensils', color: '#000' },
  { id: 'salary', name: 'Lương', type: 'income' as const, iconName: 'Banknote', color: '#000' },
];

test('classifyAiIntent routes general questions and textbook finance to general_chat', () => {
  const names = accounts.map(a => a.name);
  const cases = [
    'Xin chào',
    'Giải thích Docker là gì?',
    'Hôm nay nên nấu món gì nhanh gọn?',
    'Viết giúp tôi email xin nghỉ phép',
    'Lãi suất kép hoạt động thế nào?',
    'Phân biệt cổ phiếu và trái phiếu',
    'Tại sao giá vàng thế giới tăng?',
  ];
  for (const q of cases) {
    assert.equal(classifyAiIntent(q, names), 'general_chat', `Expected general_chat for: "${q}"`);
  }
});

test('classifyAiIntent routes personal finance questions to personal_finance', () => {
  const names = accounts.map(a => a.name);
  const cases = [
    'Tháng này tôi chi bao nhiêu?',
    'Vietcombank còn bao nhiêu tiền?',
    'Tài sản ròng của tôi là bao nhiêu?',
    'Tôi có vượt ngân sách ăn uống chưa?',
    'Tình hình tài chính của tôi thế nào?',
    'Tôi có nên mua laptop 20tr không?',
    'Thẻ tín dụng sắp đến hạn chưa?',
  ];
  for (const q of cases) {
    assert.equal(classifyAiIntent(q, names), 'personal_finance', `Expected personal_finance for: "${q}"`);
  }
});

test('classifyAiIntent routes explicit money commands to transaction_command', () => {
  const names = accounts.map(a => a.name);
  const cases = [
    'Ăn trưa 45k bằng tiền mặt',
    'Cafe 35k từ Vietcombank',
    'Nhận lương 15tr vào Vietcombank',
    'Chuyển 2tr từ Vietcombank sang Tiền mặt',
  ];
  for (const q of cases) {
    assert.equal(classifyAiIntent(q, names), 'transaction_command', `Expected transaction_command for: "${q}"`);
  }
});

test('general_chat does NOT leak financial data to provider and forwards multi-turn history', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });

  let capturedBody: any = null;
  globalThis.fetch = async (_url, init) => {
    capturedBody = JSON.parse(String(init?.body || '{}'));
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Docker là nền tảng container.' }] } }] }),
      { status: 200 }
    );
  };

  const res = await processAiMessage(
    'Cho tôi 1 ví dụ cụ thể',
    accounts,
    categories,
    { cloudApiBaseUrl: 'https://ltmsav-api.example.com', cloudToken: 'tok', aiUseProxy: true } as any,
    {
      history: [
        { role: 'user', text: 'Docker là gì?' },
        { role: 'model', text: 'Docker giúp đóng gói ứng dụng.' },
      ],
    }
  );

  assert.equal(res.mode, 'general_chat');
  assert.equal(res.usedFinancialContext, false);
  assert.equal(capturedBody.context, undefined);
  assert.equal(JSON.stringify(capturedBody).includes('12345678'), false);
  assert.equal(JSON.stringify(capturedBody).includes('555000'), false);
  assert.equal(capturedBody.messages.length, 3);
  assert.equal(capturedBody.messages[0].text, 'Docker là gì?');
});

test('personal_finance attaches financial snapshot and honors aiRedactPii', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });

  let capturedBody: any = null;
  globalThis.fetch = async (_url, init) => {
    capturedBody = JSON.parse(String(init?.body || '{}'));
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Tổng tiền khả dụng của bạn là 12.900.678 ₫.' }] } }] }),
      { status: 200 }
    );
  };

  const res = await processAiMessage(
    'Tháng này tôi còn bao nhiêu tiền?',
    accounts,
    categories,
    { cloudApiBaseUrl: 'https://ltmsav-api.example.com', cloudToken: 'tok', aiUseProxy: true, aiRedactPii: true } as any,
    { transactions: [], budgets: [], debts: [] }
  );

  assert.equal(res.mode, 'personal_finance');
  assert.equal(res.usedFinancialContext, true);
  assert.ok(capturedBody.context);
  assert.equal(capturedBody.context.accounts[0].name, 'Tài khoản #1');
  assert.equal(capturedBody.context.liquidCashVnd, 12900678);
});

test('overlapping account names resolve to exact or longest wallet match', () => {
  const realNames = ['Tiết kiệm tiền mặt', 'Tiền mặt', 'Ngân hàng', 'Tiết kiệm ngân hàng', 'MB bank'];
  const cats = ['Ăn uống', 'Lương'];

  const r1 = parseVietnameseFinancialCommand('45k ăn tối bằng tiền mặt', realNames, cats);
  assert.equal(r1.commands?.[0].account, 'Tiền mặt');
  assert.equal(r1.commands?.[0].amount, 45000);
  assert.equal(r1.clarification_question, null);

  const r2 = parseVietnameseFinancialCommand('Chuyển 500k từ Tiền mặt sang Tiết kiệm tiền mặt', realNames, cats);
  assert.equal(r2.commands?.[0].kind, 'transfer');
  assert.equal(r2.commands?.[0].account, 'Tiền mặt');
  assert.equal(r2.commands?.[0].account_to, 'Tiết kiệm tiền mặt');

  const r3 = parseVietnameseFinancialCommand('Chi 120k bằng MB bank', realNames, cats);
  assert.equal(r3.commands?.[0].account, 'MB bank');
  assert.equal(r3.commands?.[0].amount, 120000);

  const cmdText = 'Chi 6tr250 tiền tiết kiệm ngân hàng để mua điện thoại';
  assert.equal(classifyAiIntent(cmdText, realNames), 'transaction_command');
  const r4 = parseVietnameseFinancialCommand(cmdText, realNames, cats);
  assert.equal(r4.commands?.[0].kind, 'expense');
  assert.equal(r4.commands?.[0].amount, 6250000);
  assert.equal(r4.commands?.[0].account, 'Tiết kiệm ngân hàng');
  assert.equal(r4.clarification_question, null);

  const inc1 = 'Thu 111006 vào tài khoản tiết kiệm ngân hàng';
  assert.equal(classifyAiIntent(inc1, realNames), 'transaction_command');
  const r5 = parseVietnameseFinancialCommand(inc1, realNames, cats);
  assert.equal(r5.commands?.[0].kind, 'income');
  assert.equal(r5.commands?.[0].amount, 111006);
  assert.equal(r5.commands?.[0].account, 'Tiết kiệm ngân hàng');

  const inc2 = '111.006 vào Tiết kiệm ngân hàng';
  assert.equal(classifyAiIntent(inc2, realNames), 'transaction_command');
  const r6 = parseVietnameseFinancialCommand(inc2, realNames, cats);
  assert.equal(r6.commands?.[0].kind, 'income');
  assert.equal(r6.commands?.[0].amount, 111006);
  assert.equal(r6.commands?.[0].account, 'Tiết kiệm ngân hàng');
});

test('buildDraftFeedbackMessage warns on large expenses and congratulates on income', () => {
  const richAccounts = [
    { id: 'sav', name: 'Tiết kiệm ngân hàng', type: 'savings' as const, balance: 8000000, currency: 'VND', iconName: 'PiggyBank', color: '#000' },
    { id: 'mb', name: 'MB bank', type: 'bank' as const, balance: 2000000, currency: 'VND', iconName: 'Landmark', color: '#000' },
  ];
  const exp = buildDraftFeedbackMessage(
    { kind: 'expense', amount: 6250000, currency: 'VND', account: 'Tiết kiệm ngân hàng', account_id: 'sav', category: 'Mua sắm', date: '2026-12-20', description: 'Mua điện thoại' },
    richAccounts,
    categories
  );
  assert.equal(exp.isWarning, true);
  assert.equal(exp.isIncome, false);
  assert.match(exp.text, /78%/);
  assert.match(exp.text, /Đồng ý ghi/);

  const inc = buildDraftFeedbackMessage(
    { kind: 'income', amount: 15000000, currency: 'VND', account: 'MB bank', account_id: 'mb', category: 'Lương', date: '2026-12-20', description: 'Lương tháng 12' },
    richAccounts,
    categories
  );
  assert.equal(inc.isWarning, false);
  assert.equal(inc.isIncome, true);
  assert.match(inc.text, /Chúc mừng/);
  assert.match(inc.text, /17\.000\.000/);
  assert.match(inc.text, /Đồng ý ghi/);
});

test('app data follow-ups stay in personal_finance and cleanLatexMath strips raw LaTeX', () => {
  const realNames = ['Tiết kiệm ngân hàng', 'Ngân hàng', 'Tiền mặt'];
  assert.equal(classifyAiIntent('Hiện tại số liệu trong app kìa', realNames, false), 'personal_finance');
  assert.equal(classifyAiIntent('Xem lại đi sai rồi', realNames, true), 'personal_finance');
  assert.equal(classifyAiIntent('Xin chào bạn', realNames, true), 'general_chat');

  const raw = '$$\\text{2.107.628 đ} - \\text{1.750.000 đ} = \\mathbf{357.628\\ đ}$$';
  assert.equal(cleanLatexMath(raw), '2.107.628 đ - 1.750.000 đ = **357.628 đ**');
});

test('agentic Gemini tool loop extracts live transactions on demand without sending data upfront', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });

  const calls: any[] = [];
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body || '{}'));
    calls.push(body);
    if (calls.length === 1) {
      // Round 1: Gemini asks to call query_transactions
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [{ functionCall: { name: 'query_transactions', args: { categoryName: 'Ăn uống' } } }],
              },
            },
          ],
        }),
        { status: 200 }
      );
    }
    // Round 2: Gemini receives functionResponse and produces final answer
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              role: 'model',
              parts: [{ text: 'Bạn đã chi **120.000 ₫** cho Ăn uống.' }],
            },
          },
        ],
      }),
      { status: 200 }
    );
  };

  const res = await processAiMessage(
    'Hôm qua ăn gì hết bao nhiêu?',
    accounts,
    categories,
    { geminiApiKey: 'test-key' } as any,
    {
      transactions: [
        {
          id: 'tx1',
          type: 'expense',
          amount: 120000,
          accountId: 'cash',
          categoryId: 'food',
          date: '2026-12-19',
          description: 'Bún bò Huế',
          createdAt: '2026-12-19T12:00:00Z',
        },
      ],
    }
  );

  assert.equal(calls.length, 2);
  // Round 1 had NO financial data leaked upfront, only tool declarations!
  assert.equal(JSON.stringify(calls[0]).includes('Bún bò Huế'), false);
  assert.ok(Array.isArray(calls[0].tools) && calls[0].tools.length > 0);
  // Round 2 sent the live tool execution result back to Gemini!
  assert.equal(JSON.stringify(calls[1]).includes('Bún bò Huế'), true);
  assert.equal(res.usedFinancialContext, true);
  assert.equal(res.mode, 'personal_finance');
  assert.match(res.answer || '', /120\.000/);
});
