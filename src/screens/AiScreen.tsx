import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Sparkles,
  Check,
  X,
  ShoppingBag,
  SquarePen,
  Copy,
  Lock,
  Mic,
  MicOff,
  Camera,
} from 'lucide-react';
import {
  Account,
  AiChatTurn,
  AiParsedCommand,
  AppSettings,
  Budget,
  Category,
  DebtOrLoan,
  InvestmentHolding,
  RecurringRule,
  SavingsGoal,
  Transaction,
} from '../types';
import { processAiMessage } from '../services/aiParser';
import { refreshRemoteAiConfig } from '../services/aiRemoteConfig';
import { simulatePurchase } from '../services/simulationEngine';
import { compressImageFileToBase64, scanReceiptImage } from '../services/receiptScanner';
import { isVoiceSupported, startVoiceRecognition } from '../services/voiceInput';
import { GlassButton, GlassPanel, GlassTabs, formatVnd } from '../ui/glass';
import { AiMascotHeader } from '../ui/Artwork';
import { MarkdownText } from '../ui/MarkdownText';
import { AiDraftCard } from '../components/AiDraftCard';

const CHAT_STORAGE_KEY = 'ltmsav_ai_chat_history';
const MAX_SAVED_MESSAGES = 30;

interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  commands?: AiParsedCommand[];
  usedFinancialContext?: boolean;
}

const WELCOME_MESSAGE: AiMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Xin chào! Mình là trợ lý AI của **LTMsav**.\n\nBạn có thể trò chuyện tự nhiên về mọi chủ đề giống Gemini. Mình **chỉ sử dụng dữ liệu tài chính cá nhân** khi bạn hỏi trực tiếp về ví, chi tiêu, ngân sách hoặc nợ của bạn — hoặc ghi nhanh giao dịch (VD: *"Ăn trưa 45k tiền mặt"*).',
};

function loadSavedMessages(): AiMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [WELCOME_MESSAGE];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(-MAX_SAVED_MESSAGES);
    }
  } catch {
    /* ignore corrupted cache */
  }
  return [WELCOME_MESSAGE];
}

interface AiScreenProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  debts: DebtOrLoan[];
  budgets: Budget[];
  investments?: InvestmentHolding[];
  recurringRules: RecurringRule[];
  savingsGoals?: SavingsGoal[];
  settings: AppSettings;
  incomingReceipt?: { imageBase64: string; mimeType: string } | null;
  onConsumeIncomingReceipt?: () => void;
  onAddTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  onToast: (msg: string) => void;
}

const QUICK_PROMPTS = [
  'Hôm nay nên nấu món gì nhanh gọn?',
  'Lãi suất kép hoạt động thế nào?',
  'Tháng này tôi chi bao nhiêu?',
  'Ăn trưa 45k bằng tiền mặt',
];

export const AiScreen: React.FC<AiScreenProps> = ({
  transactions,
  accounts,
  categories,
  debts,
  budgets,
  investments,
  recurringRules,
  savingsGoals,
  settings,
  incomingReceipt,
  onConsumeIncomingReceipt,
  onAddTransaction,
  onToast,
}) => {
  const [sub, setSub] = useState<'chat' | 'sim'>('chat');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>(loadSavedMessages);
  const endRef = useRef<HTMLDivElement>(null);
  const voiceRef = useRef<{ stop: () => void } | null>(null);
  const receiptInputRef = useRef<HTMLInputElement>(null);

  // Purchase simulator state
  const [itemName, setItemName] = useState('Điện thoại mới');
  const [priceStr, setPriceStr] = useState('15000000');
  const [downStr, setDownStr] = useState('3000000');
  const [months, setMonths] = useState(6);
  const [rateStr, setRateStr] = useState('0');

  useEffect(() => {
    try {
      const toSave = messages.slice(-MAX_SAVED_MESSAGES).map(m => ({
        id: m.id,
        role: m.role,
        text: m.text,
        usedFinancialContext: m.usedFinancialContext,
      }));
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      /* ignore quota errors */
    }
  }, [messages]);

  useEffect(() => {
    void refreshRemoteAiConfig(settings.cloudApiBaseUrl);
  }, [settings.cloudApiBaseUrl]);

  const runReceiptScan = async (imageBase64: string, mimeType: string, label = '📷 Quét ảnh hóa đơn / biên lai') => {
    if (busy) return;
    setSub('chat');
    setBusy(true);
    setMessages(prev => [...prev, { id: `u_${Date.now()}`, role: 'user', text: label }]);
    try {
      const res = await scanReceiptImage({
        imageBase64,
        mimeType,
        accounts,
        categories,
        cloudApiBaseUrl: settings.cloudApiBaseUrl,
        cloudToken: settings.cloudToken,
      });
      setMessages(prev => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.answer || res.analysis || 'Đã xử lý ảnh hóa đơn.',
          commands: res.commands || [],
        },
      ]);
    } catch {
      onToast('Không thể quét hóa đơn lúc này.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (incomingReceipt?.imageBase64) {
      const { imageBase64, mimeType } = incomingReceipt;
      onConsumeIncomingReceipt?.();
      void runReceiptScan(imageBase64, mimeType || 'image/jpeg', '📲 Ảnh biên lai được chia sẻ vào LTMsav');
    }
  }, [incomingReceipt]);

  useEffect(() => () => { voiceRef.current?.stop(); }, []);

  const toggleVoice = () => {
    if (listening) {
      voiceRef.current?.stop();
      setListening(false);
      return;
    }
    if (!isVoiceSupported()) {
      onToast('Thiết bị chưa hỗ trợ nhận diện giọng nói vi-VN.');
      return;
    }
    setListening(true);
    const handle = startVoiceRecognition({
      lang: 'vi-VN',
      onInterim: (t) => setInput(t),
      onFinal: (t) => {
        setInput(t);
        setListening(false);
      },
      onError: (msg) => {
        setListening(false);
        onToast(msg);
      },
      onEnd: () => setListening(false),
    });
    if (!handle) setListening(false);
    voiceRef.current = handle;
  };

  const handleReceiptPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { imageBase64, mimeType } = await compressImageFileToBase64(file);
      await runReceiptScan(imageBase64, mimeType, `📷 Quét hóa đơn: ${file.name}`);
    } catch (err: any) {
      onToast(err?.message || 'Không đọc được ảnh hóa đơn.');
    }
  };

  useEffect(() => {
    if (sub === 'chat') {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, busy, sub]);

  const providerBadge = useMemo(() => {
    const hasCloud = Boolean(settings.cloudApiBaseUrl?.trim() && settings.cloudToken?.trim());
    const hasKey = Boolean(settings.geminiApiKey?.trim());
    if (hasCloud && (settings.aiUseProxy || !hasKey)) return 'Cloud AI';
    if (hasKey) return 'Gemini API';
    return 'Offline AI';
  }, [settings.cloudApiBaseUrl, settings.cloudToken, settings.geminiApiKey, settings.aiUseProxy]);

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

  const startNewChat = () => {
    setMessages([WELCOME_MESSAGE]);
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    onToast('Đã bắt đầu cuộc trò chuyện mới.');
  };

  const copyMessage = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    onToast('Đã sao chép câu trả lời.');
    setTimeout(() => setCopiedId(prev => (prev === id ? null : prev)), 1500);
  };

  const sendMessage = async (textRaw?: string) => {
    const text = (textRaw ?? input).trim();
    if (!text || busy) return;
    setInput('');

    // If there is a pending draft card and the user types "Đồng ý" / "OK" / "Hủy",
    // execute the REAL action immediately instead of letting Gemini chat reply.
    const folded = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/[!.?,]+$/g, '')
      .trim();
    const pendingMsg = [...messages].reverse().find(m => m.commands && m.commands.length > 0);
    if (pendingMsg?.commands && pendingMsg.commands.length === 1) {
      const isConfirm = /^(dong y|dong y ghi|ok|okay|co|ghi di|ghi lai|xac nhan|luu di|luu lai|chot)$/.test(folded);
      const isCancel = /^(huy|khong|bo qua|thoi|khong ghi)$/.test(folded);
      if (isConfirm) {
        const userMsg: AiMessage = { id: `u_${Date.now()}`, role: 'user', text };
        setMessages(prev => [...prev, userMsg]);
        const cmd = pendingMsg.commands[0];
        const saved = confirmCommand(pendingMsg.id, 0, cmd);
        if (saved) {
          const amtText = formatVnd(cmd.amount);
          const accName =
            accounts.find(a => a.id === cmd.account_id)?.name || cmd.account || 'ví đã chọn';
          setMessages(prev => [
            ...prev,
            {
              id: `a_${Date.now()}`,
              role: 'assistant',
              text:
                cmd.kind === 'income'
                  ? `✅ Đã ghi nhận khoản thu **+${amtText}** vào ví *${accName}*!`
                  : `✅ Đã ghi nhận giao dịch **${cmd.kind === 'transfer' ? '' : '−'}${amtText}** trên ví *${accName}*!`,
            },
          ]);
        }
        return;
      }
      if (isCancel) {
        const userMsg: AiMessage = { id: `u_${Date.now()}`, role: 'user', text };
        dismissCommand(pendingMsg.id, 0);
        setMessages(prev => [
          ...prev,
          userMsg,
          { id: `a_${Date.now()}`, role: 'assistant', text: 'Đã hủy bản nháp giao dịch. Chưa có thay đổi nào được ghi.' },
        ]);
        return;
      }
    }

    // Build clean multi-turn history (exclude welcome banner & draft cards).
    const history: AiChatTurn[] = messages
      .filter(m => m.id !== 'welcome' && !m.commands?.length)
      .slice(-12)
      .map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        text: m.text,
      }));

    const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant' && m.id !== 'welcome');
    const previousUsedFinancialContext = Boolean(lastAssistant?.usedFinancialContext);

    const userMsg: AiMessage = { id: `u_${Date.now()}`, role: 'user', text };
    setMessages(prev => [...prev, userMsg]);
    setBusy(true);

    try {
      const res = await processAiMessage(text, accounts, categories, settings, {
        debts,
        budgets,
        transactions,
        investments,
        recurringRules,
        savingsGoals,
        history,
        previousUsedFinancialContext,
      });
      const replyText = res.answer || res.clarification_question || res.analysis || 'Đã xử lý yêu cầu của bạn.';
      setMessages(prev => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: replyText,
          usedFinancialContext: Boolean(res.usedFinancialContext),
          commands: res.commands && res.commands.length > 0 ? res.commands : undefined,
        },
      ]);
    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          text: 'Không kết nối được AI lúc này. Hãy kiểm tra mạng hoặc thử lại sau.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const confirmCommand = (msgId: string, cmdIdx: number, cmd: AiParsedCommand): boolean => {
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
      return false;
    }

    const targetAcc =
      cmd.kind === 'transfer'
        ? accounts.find(a => a.id === cmd.account_to_id) ||
          accounts.find(a => a.name.toLowerCase() === (cmd.account_to || '').toLowerCase())
        : undefined;

    if (cmd.kind === 'transfer' && (!targetAcc || targetAcc.id === acc.id)) {
      onToast('Thiếu hoặc trùng tài khoản đích cho giao dịch chuyển khoản.');
      return false;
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
      return true;
    } catch (err: any) {
      onToast(err?.message || 'Không thể ghi giao dịch này.');
      return false;
    }
  };

  const updateCommand = (msgId: string, cmdIdx: number, nextCmd: AiParsedCommand) => {
    setMessages(prev =>
      prev.map(m =>
        m.id === msgId
          ? {
              ...m,
              commands: m.commands?.map((c, idx) => (idx === cmdIdx ? nextCmd : c)),
            }
          : m
      )
    );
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
      <div className="flex items-center justify-between pt-1 gap-2">
        <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--fg)]">Trợ lý AI</h1>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--glass-control)] border border-[var(--glass-border)] text-[var(--fg-muted)]">
            {providerBadge}
          </span>
          {sub === 'chat' && (
            <button
              type="button"
              onClick={startNewChat}
              title="Cuộc trò chuyện mới"
              aria-label="Cuộc trò chuyện mới"
              className="lg-orb"
              style={{ width: 32, height: 32 }}
            >
              <SquarePen size={14} />
            </button>
          )}
        </div>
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
          {/* AI Studio Mascot Hero */}
          <AiMascotHeader providerBadge={providerBadge} />

          {/* 2x2 AI Command Studio Tiles on Fresh Conversation */}
          {messages.length <= 1 && (
            <div className="fg-cmd-grid">
              <button
                type="button"
                onClick={() => receiptInputRef.current?.click()}
                className="fg-cmd-tile fg-press"
              >
                <span
                  className="w-8 h-8 rounded-xl inline-flex items-center justify-center mb-1.5"
                  style={{
                    background: 'color-mix(in srgb, var(--accent) 14%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--accent) 26%, transparent)',
                    color: 'var(--accent)',
                  }}
                >
                  <Camera size={16} />
                </span>
                <p className="text-[12.5px] font-extrabold text-[var(--fg)] leading-tight">Quét hóa đơn</p>
                <p className="text-[11px] text-[var(--fg-muted)] mt-0.5 leading-snug">Đọc ảnh biên lai &amp; CK</p>
              </button>
              <button
                type="button"
                onClick={() => void sendMessage('Phân tích chi tiêu tháng này của tôi')}
                className="fg-cmd-tile fg-press"
              >
                <span
                  className="w-8 h-8 rounded-xl inline-flex items-center justify-center mb-1.5"
                  style={{
                    background: 'color-mix(in srgb, var(--income) 14%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--income) 26%, transparent)',
                    color: 'var(--income)',
                  }}
                >
                  <Sparkles size={16} />
                </span>
                <p className="text-[12.5px] font-extrabold text-[var(--fg)] leading-tight">Phân tích tháng</p>
                <p className="text-[11px] text-[var(--fg-muted)] mt-0.5 leading-snug">Thu/chi &amp; tiết kiệm</p>
              </button>
              <button
                type="button"
                onClick={() => void sendMessage('Dự báo dòng tiền 30 ngày tới của tôi thế nào?')}
                className="fg-cmd-tile fg-press"
              >
                <span
                  className="w-8 h-8 rounded-xl inline-flex items-center justify-center mb-1.5"
                  style={{
                    background: 'color-mix(in srgb, var(--accent-2) 16%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--accent-2) 28%, transparent)',
                    color: 'var(--accent-2)',
                  }}
                >
                  <ShoppingBag size={16} />
                </span>
                <p className="text-[12.5px] font-extrabold text-[var(--fg)] leading-tight">Dự báo 30 ngày</p>
                <p className="text-[11px] text-[var(--fg-muted)] mt-0.5 leading-snug">Trả góp &amp; đáo hạn thẻ</p>
              </button>
              <button
                type="button"
                onClick={toggleVoice}
                className="fg-cmd-tile fg-press"
              >
                <span
                  className="w-8 h-8 rounded-xl inline-flex items-center justify-center mb-1.5"
                  style={{
                    background: 'color-mix(in srgb, var(--expense) 14%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--expense) 26%, transparent)',
                    color: 'var(--expense)',
                  }}
                >
                  <Mic size={16} />
                </span>
                <p className="text-[12.5px] font-extrabold text-[var(--fg)] leading-tight">Nói ghi nhanh</p>
                <p className="text-[11px] text-[var(--fg-muted)] mt-0.5 leading-snug">Giọng nói tiếng Việt</p>
              </button>
            </div>
          )}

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
              <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} gap-1.5`}>
                <div
                  className={`max-w-[90%] px-4 py-3 rounded-[22px] text-[13.5px] leading-relaxed ${
                    m.role === 'user' ? 'lg-btn-primary' : 'lg-glass text-[var(--fg)]'
                  }`}
                >
                  {m.role === 'assistant' ? (
                    <MarkdownText text={m.text} />
                  ) : (
                    <span className="whitespace-pre-wrap">{m.text}</span>
                  )}
                </div>

                {m.role === 'assistant' && m.id !== 'welcome' && (
                  <div className="flex items-center gap-2 px-1">
                    {m.usedFinancialContext && (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[var(--glass-surface-strong)] border border-[var(--glass-border-outer)] text-[var(--accent)]">
                        <Lock size={10} /> Đã tham chiếu dữ liệu tài chính
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => copyMessage(m.id, m.text)}
                      className="inline-flex items-center gap-1 text-[10.5px] text-[var(--fg-muted)] hover:text-[var(--fg)] transition"
                    >
                      {copiedId === m.id ? <Check size={11} /> : <Copy size={11} />}
                      <span>{copiedId === m.id ? 'Đã chép' : 'Sao chép'}</span>
                    </button>
                  </div>
                )}

                {m.commands && m.commands.length > 0 && (
                  <div className="w-full space-y-2">
                    {m.commands.map((cmd, idx) => (
                      <AiDraftCard
                        key={idx}
                        command={cmd}
                        accounts={accounts}
                        categories={categories}
                        onUpdate={next => updateCommand(m.id, idx, next)}
                        onConfirm={finalCmd => confirmCommand(m.id, idx, finalCmd)}
                        onDismiss={() => dismissCommand(m.id, idx)}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}

            {busy && (
              <div className="flex items-start">
                <div className="lg-glass px-4 py-3 rounded-[22px] inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse [animation-delay:150ms]" />
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse [animation-delay:300ms]" />
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {listening && (
            <div
              className="flex items-center justify-between gap-3 px-4 py-2 rounded-full text-[12px] font-bold"
              style={{
                background: 'color-mix(in srgb, var(--expense) 11%, var(--glass-surface-strong))',
                border: '1px solid color-mix(in srgb, var(--expense) 32%, transparent)',
                color: 'var(--expense)',
              }}
            >
              <div className="flex items-center gap-2.5">
                <div className="fg-voice-wave" aria-hidden="true">
                  <span /><span /><span /><span /><span />
                </div>
                <span>Đang nghe giọng nói tiếng Việt...</span>
              </div>
              <button type="button" onClick={toggleVoice} className="underline text-[11.5px]">Dừng</button>
            </div>
          )}

          {/* Glass Composer + VoiceAtlas Mic + Receipt Scan */}
          <form
            onSubmit={e => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-1.5 pt-1 pb-6"
          >
            <input
              ref={receiptInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleReceiptPick}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => receiptInputRef.current?.click()}
              aria-label="Quét hóa đơn hoặc ảnh chuyển khoản"
              title="Quét hóa đơn / biên lai"
              className="lg-orb shrink-0 fg-press"
              style={{ width: 42, height: 42 }}
            >
              <Camera size={17} />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={toggleVoice}
              data-listening={listening || undefined}
              aria-label={listening ? 'Dừng ghi giọng nói' : 'Nhập bằng giọng nói tiếng Việt'}
              title="Nhập giọng nói (vi-VN)"
              className="lg-orb fg-voice-btn shrink-0 fg-press"
              style={{ width: 42, height: 42 }}
            >
              {listening ? <MicOff size={17} /> : <Mic size={17} />}
            </button>
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={listening ? 'Đang nghe tiếng Việt...' : 'Hỏi, nói hoặc quét hóa đơn...'}
              className="lg-input flex-1 min-w-0"
              style={{ borderRadius: 999 }}
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Gửi"
              className="lg-orb lg-orb-primary shrink-0 fg-press"
              style={{ width: 42, height: 42 }}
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
                {[3, 6, 9, 12, 18, 24].map(m => (
                  <option key={m} value={m}>
                    Trả góp {m} tháng
                  </option>
                ))}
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
                    <span
                      className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0"
                      style={{
                        background: `color-mix(in srgb, ${opt.isAffordable ? 'var(--income)' : 'var(--expense)'} 14%, transparent)`,
                        border: `1px solid color-mix(in srgb, ${opt.isAffordable ? 'var(--income)' : 'var(--expense)'} 28%, transparent)`,
                        color: opt.isAffordable ? 'var(--income)' : 'var(--expense)',
                      }}
                    >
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
