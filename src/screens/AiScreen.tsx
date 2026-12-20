import React, { useMemo, useState } from 'react';
import { Send, Sparkles, Check, X, ShoppingBag } from 'lucide-react';
import { Account, AiParsedCommand, AppSettings, Budget, Category, DebtOrLoan, InvestmentHolding, RecurringRule, Transaction } from '../types';
import { processAiMessage } from '../services/aiParser';
import { simulatePurchase } from '../services/simulationEngine';
import { GlassButton, GlassPanel, GlassTabs, formatVnd } from '../ui/glass';

interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  commands?: AiParsedCommand[];
}

interface AiScreenProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  debts: DebtOrLoan[];
  budgets: Budget[];
  investments?: InvestmentHolding[];
  recurringRules: RecurringRule[];
  settings: AppSettings;
  onAddTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  onToast: (msg: string) => void;
}

const QUICK_PROMPTS = [
  'Ăn trưa 45k bằng tiền mặt',
  'Cafe 35k từ MB bank',
  'Nhận lương 8tr vào MB bank',
  'Tháng này tôi chi bao nhiêu?',
];

export const AiScreen: React.FC<AiScreenProps> = ({
  transactions,
  accounts,
  categories,
  debts,
  budgets,
  settings,
  onAddTransaction,
  onToast,
}) => {
  const [sub, setSub] = useState<'chat' | 'sim'>('chat');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<AiMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Xin chào! Nhắn tự nhiên để ghi nhanh thu chi (VD: "Ăn sáng 35k tiền mặt") hoặc hỏi tình hình tài chính của bạn.',
    },
  ]);

  // Purchase simulator state
  const [itemName, setItemName] = useState('Điện thoại mới');
  const [priceStr, setPriceStr] = useState('15000000');
  const [downStr, setDownStr] = useState('3000000');
  const [months, setMonths] = useState(6);
  const [rateStr, setRateStr] = useState('0');

  const liquidCash = useMemo(
    () => accounts.filter(a => !a.deletedAt && a.type !== 'savings' && a.balance > 0).reduce((s, a) => s + a.balance, 0),
    [accounts]
  );

  const monthlySurplus = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let inc = 0;
    let exp = 0;
    for (const tx of transactions) {
      if (tx.deletedAt || !tx.date.startsWith(ym)) continue;
      if (tx.type === 'income') inc += tx.amount;
      else if (tx.type === 'expense') exp += tx.amount;
    }
    return Math.max(0, inc - exp);
  }, [transactions]);

  const simResult = useMemo(() => {
    const price = Number(priceStr.replace(/[^\d]/g, '')) || 0;
    const down = Number(downStr.replace(/[^\d]/g, '')) || 0;
    const rate = Number(rateStr.replace(',', '.')) || 0;
    if (price <= 0) return null;
    return simulatePurchase(itemName || 'Món đồ', price, liquidCash, monthlySurplus, months, down, rate);
  }, [itemName, priceStr, downStr, months, rateStr, liquidCash, monthlySurplus]);

  const sendMessage = async (textRaw?: string) => {
    const text = (textRaw ?? input).trim();
    if (!text || busy) return;
    setInput('');
    const userMsg: AiMessage = { id: `u_${Date.now()}`, role: 'user', text };
    setMessages(prev => [...prev, userMsg]);
    setBusy(true);
    try {
      const res = await processAiMessage(text, accounts, categories, settings, {
        debts,
        budgets,
        transactions,
      });
      const replyText = res.answer || res.clarification_question || res.analysis || 'Đã phân tích yêu cầu của bạn.';
      setMessages(prev => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: replyText,
          commands: res.commands && res.commands.length > 0 ? res.commands : undefined,
        },
      ]);
    } catch {
      setMessages(prev => [
        ...prev,
        { id: `e_${Date.now()}`, role: 'assistant', text: 'Không kết nối được AI lúc này. Hãy thử lại sau.' },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const confirmCommand = (msgId: string, cmdIdx: number, cmd: AiParsedCommand) => {
    const acc =
      accounts.find(a => a.id === cmd.account_id) ||
      accounts.find(a => a.name.toLowerCase() === (cmd.account || '').toLowerCase()) ||
      accounts[0];
    const cat =
      categories.find(c => c.id === cmd.category_id) ||
      categories.find(c => c.name.toLowerCase() === (cmd.category || '').toLowerCase()) ||
      categories.find(c => c.type === (cmd.kind === 'income' ? 'income' : 'expense')) ||
      categories[0];

    if (!acc || !cat || !cmd.amount || cmd.amount <= 0) {
      onToast('Thiếu số tiền hoặc tài khoản hợp lệ.');
      return;
    }

    const targetAcc =
      cmd.kind === 'transfer'
        ? accounts.find(a => a.id === cmd.account_to_id) ||
          accounts.find(a => a.name.toLowerCase() === (cmd.account_to || '').toLowerCase())
        : undefined;

    if (cmd.kind === 'transfer' && (!targetAcc || targetAcc.id === acc.id)) {
      onToast('Thiếu hoặc trùng tài khoản đích cho giao dịch chuyển khoản.');
      return;
    }

    try {
      onAddTransaction({
        type: cmd.kind,
        amount: cmd.amount,
        accountId: acc.id,
        targetAccountId: targetAcc?.id,
        categoryId: cat.id,
        date: cmd.date || new Date().toISOString().slice(0, 10),
        description: cmd.description || textFallback(cmd),
        note: cmd.note || undefined,
        person: cmd.person || undefined,
      });

      setMessages(prev =>
        prev.map(m =>
          m.id === msgId ? { ...m, commands: m.commands?.filter((_, idx) => idx !== cmdIdx) } : m
        )
      );
    } catch (err: any) {
      onToast(err?.message || 'Không thể ghi giao dịch này.');
    }
  };

  const dismissCommand = (msgId: string, cmdIdx: number) => {
    setMessages(prev =>
      prev.map(m =>
        m.id === msgId ? { ...m, commands: m.commands?.filter((_, idx) => idx !== cmdIdx) } : m
      )
    );
  };

  return (
    <div className="space-y-4 lg-enter">
      <div className="flex items-center justify-between pt-1">
        <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--fg)]">Trợ lý AI</h1>
        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--glass-control)] border border-[var(--glass-border)] text-[var(--fg-muted)]">
          {settings.geminiApiKey ? 'Gemini API' : 'Offline AI'}
        </span>
      </div>

      <GlassTabs
        ariaLabel="Chế độ AI"
        value={sub}
        onChange={setSub}
        options={[
          { value: 'chat', label: 'Trò chuyện' },
          { value: 'sim', label: 'Mô phỏng mua sắm' },
        ]}
      />

      {sub === 'chat' ? (
        <div className="space-y-3">
          {/* Quick prompt chips */}
          <div className="lg-carousel">
            {QUICK_PROMPTS.map(q => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="lg-btn lg-btn-sm lg-btn-clear shrink-0 text-[12px]"
              >
                <Sparkles size={13} style={{ color: 'var(--accent)' }} /> {q}
              </button>
            ))}
          </div>

          {/* Chat Feed */}
          <div className="space-y-2.5">
            {messages.map(m => (
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} gap-2`}>
                <div
                  className={`max-w-[88%] px-4 py-3 rounded-[22px] text-[13.5px] leading-relaxed ${
                    m.role === 'user'
                      ? 'lg-btn-primary text-white'
                      : 'lg-glass text-[var(--fg)]'
                  }`}
                >
                  {m.text}
                </div>

                {m.commands && m.commands.length > 0 && (
                  <div className="w-full space-y-2">
                    {m.commands.map((cmd, idx) => (
                      <GlassPanel key={idx} padded className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-bold text-[var(--fg)] truncate">
                              {cmd.description || cmd.category || 'Giao dịch nháp'}
                            </div>
                            <div className="text-[11.5px] text-[var(--fg-muted)]">
                              {cmd.account || 'Chưa rõ ví'} · {cmd.category || 'Khác'} · {cmd.date}
                            </div>
                          </div>
                          <div
                            className="text-[15px] font-extrabold tabular-nums shrink-0"
                            style={{ color: cmd.kind === 'income' ? 'var(--income)' : 'var(--expense)' }}
                          >
                            {cmd.kind === 'income' ? '+' : '−'}{formatVnd(cmd.amount)}
                          </div>
                        </div>
                        <div className="flex gap-2 justify-end">
                          <GlassButton size="sm" onClick={() => dismissCommand(m.id, idx)}>
                            <X size={14} /> Hủy
                          </GlassButton>
                          <GlassButton size="sm" variant="primary" onClick={() => confirmCommand(m.id, idx, cmd)}>
                            <Check size={14} /> Xác nhận ghi
                          </GlassButton>
                        </div>
                      </GlassPanel>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Glass Composer */}
          <form
            onSubmit={e => { e.preventDefault(); void sendMessage(); }}
            className="flex items-center gap-2 pt-1"
          >
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Nhắn thu chi hoặc hỏi trợ lý..."
              className="lg-input flex-1"
              style={{ borderRadius: 999 }}
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Gửi"
              className="lg-orb lg-orb-primary shrink-0"
              style={{ width: 44, height: 44 }}
            >
              <Send size={17} />
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-3">
          <GlassPanel padded className="space-y-3">
            <div className="flex items-center gap-2">
              <ShoppingBag size={17} style={{ color: 'var(--accent)' }} />
              <h2 className="text-[15px] font-bold text-[var(--fg)]">Mô phỏng mua sắm 4 kịch bản</h2>
            </div>
            <input value={itemName} onChange={e => setItemName(e.target.value)} placeholder="Tên món đồ" className="lg-input" />
            <div className="grid grid-cols-2 gap-2">
              <input value={priceStr} onChange={e => setPriceStr(e.target.value)} inputMode="numeric" placeholder="Giá mua (VND)" className="lg-input" />
              <input value={downStr} onChange={e => setDownStr(e.target.value)} inputMode="numeric" placeholder="Trả trước (VND)" className="lg-input" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={months} onChange={e => setMonths(Number(e.target.value))} className="lg-input">
                {[3, 6, 9, 12, 18, 24].map(m => <option key={m} value={m}>Trả góp {m} tháng</option>)}
              </select>
              <input value={rateStr} onChange={e => setRateStr(e.target.value)} inputMode="decimal" placeholder="Lãi suất %/năm" className="lg-input" />
            </div>
          </GlassPanel>

          {simResult && (
            <div className="space-y-2.5">
              <GlassPanel padded>
                <p className="text-[12.5px] font-semibold text-[var(--accent)]">Khuyến nghị AI</p>
                <p className="text-[13px] text-[var(--fg)] mt-1 leading-relaxed">{simResult.recommendation}</p>
              </GlassPanel>
              {simResult.options.map(opt => (
                <GlassPanel key={opt.type} padded className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-bold text-[var(--fg)]">{opt.optionName}</span>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${opt.isAffordable ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'}`}>
                      {opt.isAffordable ? 'Khả thi' : 'Rủi ro cao'}
                    </span>
                  </div>
                  <div className="text-[12.5px] text-[var(--fg-muted)] tabular-nums">
                    Trả ngay: {formatVnd(opt.immediatePayment)}
                    {opt.monthlyPayment > 0 ? ` · Góp: ${formatVnd(opt.monthlyPayment)}/tháng` : ''}
                  </div>
                  <p className="text-[12px] text-[var(--fg-muted)]">{opt.riskSummary}</p>
                </GlassPanel>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

function textFallback(cmd: AiParsedCommand): string {
  return cmd.kind === 'income' ? 'Khoản thu' : cmd.kind === 'transfer' ? 'Chuyển khoản' : 'Khoản chi';
}
