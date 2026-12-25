import type {
  Account,
  AiChatResponse,
  AiChatTurn,
  AiIntentMode,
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
import {
  agenticAssistantPrompt,
  buildDraftFeedbackMessage,
  fold,
  isAiQuery,
  localDay,
  nonPostingReason,
  normalizeAiResponse,
  parseVietnameseFinancialCommand,
  personalFinancePrompt,
  transactionExtractionPrompt,
} from './aiFinancial';
import { buildFinancialContextSnapshot } from './aiContext';
import { classifyAiIntent } from './aiIntentRouter';
import { executeFinanceTool, LiveFinanceStore, LTMSAV_GEMINI_TOOLS } from './aiTools';

export { parseVietnameseFinancialCommand } from './aiFinancial';

/**
 * Instant, deterministic offline personal-finance Q&A powered by live local app data.
 * Gives accurate Vietnamese answers even when offline or without a Gemini API key.
 */
export function answerPersonalFinanceOffline(
  message: string,
  store: LiveFinanceStore,
  now = new Date()
): string {
  const s = fold(message);
  const fmt = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;
  const activeAccounts = store.accounts.filter(a => !a.deletedAt);

  if (/\b(hu tiet kiem|muc tieu tiet kiem|quy du phong)\b/.test(s)) {
    const goals = store.savingsGoals || [];
    if (goals.length === 0) return 'Bạn chưa tạo **hũ tiết kiệm** nào. Vào **Kế hoạch → Tiết kiệm** để thêm mục tiêu nhé.';
    const lines = goals.map(g => {
      const pct = Math.min(100, Math.round((g.currentAmount / Math.max(1, g.targetAmount)) * 100));
      return `- **${g.name}**: ${fmt(g.currentAmount)} / ${fmt(g.targetAmount)} (**${pct}%**)`;
    });
    return `**Tiến độ hũ tiết kiệm hiện tại:**\n${lines.join('\n')}`;
  }

  if (/\b(du bao|thieu hut|am tien|30 ngay)\b/.test(s)) {
    const res = executeFinanceTool('get_cashflow_forecast', {}, store, now).response as any;
    return `**Dự báo dòng tiền 30 ngày tới:**\n- Số dư khả dụng hiện tại: **${fmt(res.startBalanceVnd || 0)}**\n- Số dư thấp nhất dự kiến: **${fmt(res.minBalanceVnd || 0)}**\n- Số dư sau 30 ngày: **${fmt(res.endBalanceVnd || 0)}**\n- Cảnh báo thiếu hụt: **${res.alertsCount || 0} ngày**`;
  }

  if (/\b(ngan sach|han muc|vuot)\b/.test(s)) {
    const res = executeFinanceTool('get_budgets_and_alerts', {}, store, now).response as any;
    const list = Array.isArray(res.budgets) ? res.budgets : [];
    if (list.length === 0) return 'Bạn chưa thiết lập **ngân sách tháng**. Vào **Kế hoạch → Ngân sách** để bắt đầu.';
    return `**Tình trạng ngân sách tháng:**\n${list.map((b: any) => `- **${b.category}**: ${fmt(b.spentVnd)} / ${fmt(b.limitVnd)} (**${b.usagePercent}%**)`).join('\n')}`;
  }

  if (/\b(no|vay|the tin dung|tra gop)\b/.test(s)) {
    const res = executeFinanceTool('get_debts_and_cards', {}, store, now).response as any;
    const debts = Array.isArray(res.debtsAndLoans) ? res.debtsAndLoans : [];
    const cards = Array.isArray(res.creditCards) ? res.creditCards : [];
    const parts: string[] = [];
    if (debts.length) parts.push(`**Khoản nợ & cho vay (${debts.length}):**\n${debts.map((d: any) => `- ${d.type === 'loan' ? 'Cho vay' : 'Nợ'} **${d.title}**: ${fmt(d.remainingAmountVnd)}`).join('\n')}`);
    if (cards.length) parts.push(`**Thẻ tín dụng (${cards.length}):**\n${cards.map((c: any) => `- **${c.name}**: đã dùng ${fmt(c.usedVnd)} / ${fmt(c.limitVnd)} (**${c.utilizationPercent}%**)`).join('\n')}`);
    return parts.length ? parts.join('\n\n') : 'Hiện bạn **không có khoản nợ hay thẻ tín dụng** nào đang mở.';
  }

  if (/\b(chi bao nhieu|tieu bao nhieu|da chi|chi tieu|thu bao nhieu|da thu|thu nhap|bao cao|thong ke|thang du)\b/.test(s)) {
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const q = executeFinanceTool('query_transactions', { startDate: `${ym}-01`, endDate: `${ym}-31` }, store, now).response as any;
    const top = Array.isArray(q.categoryBreakdown) && q.categoryBreakdown.length > 0
      ? `\n- Chi nhiều nhất: ${q.categoryBreakdown.slice(0, 3).map((c: any) => `**${c.category}** (${fmt(c.amountVnd)})`).join(', ')}`
      : '';
    return `**Tổng kết thu chi tháng ${now.getMonth() + 1}/${now.getFullYear()}:**\n- Thu vào: **+${fmt(q.totalIncomeVnd || 0)}**\n- Chi ra: **−${fmt(q.totalExpenseVnd || 0)}**\n- Chênh lệch: **${fmt((q.totalIncomeVnd || 0) - (q.totalExpenseVnd || 0))}**${top}`;
  }

  // Default: balance & wallet overview
  const total = activeAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);
  const lines = activeAccounts.slice(0, 6).map(a => `- **${a.name}**: ${fmt(a.balance || 0)}`);
  return `**Tổng số dư các ví hiện tại: ${fmt(total)}**\n${lines.length ? lines.join('\n') : '(Chưa có ví nào được tạo)'}`;
}

const GEMINI_MODEL = 'gemini-flash-lite-latest';
const MAX_HISTORY_TURNS = 12;
const MAX_TOOL_ROUNDS = 4;

export interface AiAdditionalContext {
  debts?: DebtOrLoan[];
  budgets?: Budget[];
  transactions?: Transaction[];
  investments?: InvestmentHolding[];
  recurringRules?: RecurringRule[];
  savingsGoals?: SavingsGoal[];
  history?: AiChatTurn[];
  previousUsedFinancialContext?: boolean;
}

interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args?: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

async function requestJson(
  url: string,
  body: unknown,
  timeout: number,
  extraHeaders?: Record<string, string>
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(extraHeaders || {}) },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`AI service status ${response.status}`);
    }
    const text = await response.text();
    if (text.length > 200000) {
      throw new Error('AI response too large');
    }
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

function extractGeminiParts(raw: unknown): GeminiPart[] {
  const parts = (raw as any)?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts) ? parts : [];
}

function extractGeminiText(raw: unknown): string {
  return extractGeminiParts(raw)
    .map(part => (typeof part.text === 'string' ? part.text : ''))
    .join('')
    .trim();
}

function extractFunctionCalls(raw: unknown): { name: string; args: Record<string, unknown> }[] {
  return extractGeminiParts(raw)
    .filter(p => p && p.functionCall && typeof p.functionCall.name === 'string')
    .map(p => ({
      name: p.functionCall!.name,
      args: (p.functionCall!.args && typeof p.functionCall!.args === 'object' ? p.functionCall!.args : {}) as Record<string, unknown>,
    }));
}

function parseTransactionResponse(
  raw: unknown,
  normalize: (v: unknown) => AiChatResponse
): AiChatResponse | null {
  const text = extractGeminiText(raw);
  if (!text) return null;
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object') {
      return {
        ...normalize(parsed),
        mode: 'transaction_command',
        usedFinancialContext: false,
      };
    }
  } catch {
    return null;
  }
  return null;
}

function validateHttpUrl(rawUrl: string): string {
  const base = new URL(rawUrl);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error('Invalid server URL');
  }
  return base.href.replace(/\/+$/, '');
}

function buildConversationMessages(history: AiChatTurn[] | undefined, currentMessage: string): AiChatTurn[] {
  const trimmed = (history || [])
    .filter(t => (t.role === 'user' || t.role === 'model') && t.text && t.text.trim().length > 0)
    .slice(-MAX_HISTORY_TURNS)
    .map(t => ({ role: t.role, text: t.text.trim().slice(0, 3000) }));
  return [...trimmed, { role: 'user', text: currentMessage }];
}

export async function processAiMessage(
  message: string,
  accounts: Account[],
  categories: Category[],
  settings?: AppSettings,
  additionalContext?: AiAdditionalContext
): Promise<AiChatResponse> {
  if (!message.trim() || message.length > 4000) {
    throw new Error('Nội dung phải từ 1 đến 4.000 ký tự.');
  }

  const names = accounts.map(a => a.name);
  const cats = categories.map(c => c.name);
  const today = localDay();
  const normalize = (raw: unknown) => normalizeAiResponse(raw, message, accounts, categories);

  const cloudBase = settings?.cloudApiBaseUrl?.trim() || '';
  const cloudToken = settings?.cloudToken?.trim() || '';
  const hasCloudProxy = Boolean(cloudBase && cloudToken);
  const key = settings?.geminiApiKey?.trim() || '';

  // Determine the 3-way intent mode BEFORE touching any personal financial data.
  const mode: AiIntentMode = classifyAiIntent(
    message,
    names,
    Boolean(additionalContext?.previousUsedFinancialContext)
  );

  // Offline / no-provider safety boundary for queries and non-posting prompts.
  if (!key && !hasCloudProxy && (nonPostingReason(message) || isAiQuery(message))) {
    return {
      ...parseVietnameseFinancialCommand(message, names, cats),
      mode,
      usedFinancialContext: false,
    };
  }

  const enrichDraftResponse = (resp: AiChatResponse, usedCtx = false): AiChatResponse => {
    if (resp.commands && resp.commands.length === 1) {
      const fb = buildDraftFeedbackMessage(
        resp.commands[0],
        accounts,
        categories,
        additionalContext?.budgets,
        additionalContext?.transactions
      );
      return {
        ...resp,
        answer: fb.text,
        analysis: fb.text,
        mode: 'transaction_command',
        usedFinancialContext: usedCtx,
      };
    }
    return {
      ...resp,
      mode: 'transaction_command',
      usedFinancialContext: usedCtx,
    };
  };

  const preferCloudProxy = hasCloudProxy && (Boolean(settings?.aiUseProxy) || !key);

  // Helper to send one Gemini request via Cloud Proxy or Direct API
  const callGeminiOnce = async (
    provider: 'proxy' | 'direct',
    params: {
      systemInstruction: string;
      contents: GeminiContent[];
      messages?: AiChatTurn[];
      context?: unknown;
      tools?: unknown[];
      temperature: number;
    }
  ): Promise<unknown | null> => {
    if (provider === 'proxy') {
      if (!hasCloudProxy) return null;
      try {
        const baseHref = validateHttpUrl(cloudBase);
        const payload: Record<string, unknown> = {
          systemInstruction: params.systemInstruction,
          temperature: params.temperature,
        };
        if (params.messages) payload.messages = params.messages;
        else payload.contents = params.contents;
        if (params.tools) payload.tools = params.tools;
        if (params.context) payload.context = params.context;
        return await requestJson(
          `${baseHref}/api/ai/chat`,
          payload,
          15000,
          { Authorization: `Bearer ${cloudToken}` }
        );
      } catch {
        return null;
      }
    }

    if (!key) return null;
    try {
      const gemBody: Record<string, unknown> = {
        systemInstruction: { parts: [{ text: params.systemInstruction }] },
        contents: params.contents,
        generationConfig: { temperature: params.temperature },
      };
      if (params.tools) gemBody.tools = params.tools;
      return await requestJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(key)}`,
        gemBody,
        15000
      );
    } catch {
      return null;
    }
  };

  const providers: ('proxy' | 'direct')[] = preferCloudProxy
    ? ['proxy', 'direct']
    : ['direct', 'proxy'];

  // === PATH A: Conversational Agentic Loop (general_chat & personal_finance) ===
  if (mode !== 'transaction_command') {
    const initialUsedContext = mode === 'personal_finance';
    const initialSnapshot =
      initialUsedContext && (key || hasCloudProxy)
        ? buildFinancialContextSnapshot({
            accounts,
            categories,
            transactions: additionalContext?.transactions || [],
            budgets: additionalContext?.budgets || [],
            debts: additionalContext?.debts || [],
            investments: additionalContext?.investments,
            recurringRules: additionalContext?.recurringRules,
            redactPii: settings?.aiRedactPii,
          })
        : undefined;

    const systemInstruction = initialUsedContext
      ? `${personalFinancePrompt(today, JSON.stringify(initialSnapshot || {}))}\n\nBạn cũng có thể gọi các công cụ trực tiếp (\`query_transactions\`, \`get_budgets_and_alerts\`, \`get_debts_and_cards\`, \`get_investments\`, \`propose_transaction\`) nếu cần tra cứu sâu hơn hoặc tạo bản nháp giao dịch.`
      : agenticAssistantPrompt(today);

    const temperature = initialUsedContext ? 0.4 : 0.7;
    const baseMessages = buildConversationMessages(additionalContext?.history, message);

    const liveStore = {
      accounts,
      categories,
      transactions: additionalContext?.transactions || [],
      budgets: additionalContext?.budgets || [],
      debts: additionalContext?.debts || [],
      investments: additionalContext?.investments,
      recurringRules: additionalContext?.recurringRules,
      savingsGoals: additionalContext?.savingsGoals,
      redactPii: settings?.aiRedactPii,
    };

    for (const provider of providers) {
      if (provider === 'proxy' && !hasCloudProxy) continue;
      if (provider === 'direct' && !key) continue;

      let contents: GeminiContent[] = baseMessages.map(t => ({
        role: t.role,
        parts: [{ text: t.text }],
      }));
      let usedFinancialContext = initialUsedContext;
      let proposedCommand: AiParsedCommand | undefined;
      let finalAnswer = '';

      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const raw = await callGeminiOnce(provider, {
          systemInstruction,
          contents,
          // Preserve simple `messages` on round 0 for proxy compatibility when no tool loop has started yet
          messages: round === 0 ? baseMessages : undefined,
          context: round === 0 && initialUsedContext ? initialSnapshot : undefined,
          tools: LTMSAV_GEMINI_TOOLS,
          temperature,
        });
        if (!raw) break;

        const calls = extractFunctionCalls(raw);
        const text = extractGeminiText(raw);

        if (calls.length === 0) {
          finalAnswer = text;
          break;
        }

        // Append model's tool call turn
        const modelParts = extractGeminiParts(raw);
        contents = [...contents, { role: 'model', parts: modelParts }];

        // Execute every tool locally on live app state
        const responseParts: GeminiPart[] = [];
        for (const call of calls) {
          const exec = executeFinanceTool(call.name, call.args, liveStore);
          if (exec.usedFinancialData) usedFinancialContext = true;
          if (exec.proposedCommand) proposedCommand = exec.proposedCommand;
          responseParts.push({
            functionResponse: {
              name: call.name,
              response: exec.response,
            },
          });
        }
        contents = [...contents, { role: 'user', parts: responseParts }];

        // If Gemini proposed a transaction draft, immediately return the safe confirmation card
        if (proposedCommand) {
          return enrichDraftResponse(
            {
              intent: `create_${proposedCommand.kind}`,
              needs_confirmation: true,
              analysis: '',
              commands: [proposedCommand],
            },
            usedFinancialContext
          );
        }
      }

      if (finalAnswer) {
        const resolvedMode: AiIntentMode = usedFinancialContext ? 'personal_finance' : 'general_chat';
        return {
          intent: resolvedMode,
          mode: resolvedMode,
          usedFinancialContext,
          needs_confirmation: false,
          analysis: usedFinancialContext ? 'Trả lời dựa trên dữ liệu tài chính trực tiếp' : 'Trò chuyện tự nhiên',
          answer: finalAnswer,
          commands: [],
        };
      }
    }

    // Offline fallback: still answer personal_finance questions accurately from local data!
    if (mode === 'personal_finance') {
      return {
        intent: 'personal_finance',
        mode: 'personal_finance',
        usedFinancialContext: true,
        needs_confirmation: false,
        analysis: 'Trả lời trực tiếp từ dữ liệu cục bộ (Offline AI)',
        answer: answerPersonalFinanceOffline(message, liveStore),
        commands: [],
      };
    }

    // No conversational provider available
    return {
      intent: mode,
      mode,
      usedFinancialContext: false,
      needs_confirmation: false,
      analysis: 'Chưa kết nối AI',
      answer:
        !key && !hasCloudProxy
          ? 'Bạn chưa kết nối AI. Hãy đăng nhập **LTMsav Cloud** hoặc nhập **Gemini API Key** tại **Hồ sơ → Cấu hình Gemini AI** để trò chuyện tự nhiên như Gemini.'
          : 'Không kết nối được máy chủ AI lúc này. Hãy thử lại sau ít phút.',
      commands: [],
    };
  }

  // === PATH B: Explicit Transaction Command (strict JSON draft safety) ===
  const txPrompt = transactionExtractionPrompt(accounts, categories, today);
  const txContents: GeminiContent[] = [{ role: 'user', parts: [{ text: message }] }];

  for (const provider of providers) {
    const raw = await callGeminiOnce(provider, {
      systemInstruction: txPrompt,
      contents: txContents,
      messages: [{ role: 'user', text: message }],
      temperature: 0.1,
    });
    if (!raw) continue;
    const parsed = parseTransactionResponse(raw, normalize);
    if (parsed) return enrichDraftResponse(parsed, false);
  }

  // Transaction command fallback chain (custom server -> relative /api/chat -> deterministic offline parser)
  const body = {
    message,
    accounts: names,
    categories: cats,
    categoryDetails: categories.map(c => ({ name: c.name, type: c.type })),
    localDate: today,
  };

  const custom = settings?.customServerUrl?.trim();
  if (custom) {
    try {
      return enrichDraftResponse(normalize(await requestJson(validateHttpUrl(custom) + '/api/chat', body, 8000)));
    } catch {
      /* Fall back safely. */
    }
  }

  try {
    return enrichDraftResponse(normalize(await requestJson('/api/chat', body, 2500)));
  } catch {
    /* Standalone Android has no relative backend. */
  }

  return enrichDraftResponse(normalize(parseVietnameseFinancialCommand(message, names, cats)));
}
