import type {
  Account,
  AiChatResponse,
  AiChatTurn,
  AiIntentMode,
  AppSettings,
  Budget,
  Category,
  DebtOrLoan,
  InvestmentHolding,
  RecurringRule,
  Transaction,
} from '../types';
import {
  buildDraftFeedbackMessage,
  generalChatPrompt,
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

export { parseVietnameseFinancialCommand } from './aiFinancial';

const GEMINI_MODEL = 'gemini-flash-lite-latest';
const MAX_HISTORY_TURNS = 12;

export interface AiAdditionalContext {
  debts?: DebtOrLoan[];
  budgets?: Budget[];
  transactions?: Transaction[];
  investments?: InvestmentHolding[];
  recurringRules?: RecurringRule[];
  history?: AiChatTurn[];
  previousUsedFinancialContext?: boolean;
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

function extractGeminiText(raw: unknown): string {
  return (
    (raw as any)?.candidates?.[0]?.content?.parts
      ?.map((part: any) => (typeof part.text === 'string' ? part.text : ''))
      .join('')
      .trim() || ''
  );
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

function parseConversationalResponse(
  raw: unknown,
  mode: Exclude<AiIntentMode, 'transaction_command'>,
  usedFinancialContext: boolean
): AiChatResponse | null {
  const text = extractGeminiText(raw);
  if (!text) return null;
  return {
    intent: mode,
    mode,
    usedFinancialContext,
    needs_confirmation: false,
    analysis: mode === 'personal_finance' ? 'Trả lời dựa trên dữ liệu tài chính cá nhân' : 'Trò chuyện tự nhiên',
    answer: text,
    commands: [],
  };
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
  const mode = classifyAiIntent(message, names, Boolean(additionalContext?.previousUsedFinancialContext));

  // Offline / no-provider safety boundary for queries and non-posting prompts.
  if (!key && !hasCloudProxy && (nonPostingReason(message) || isAiQuery(message))) {
    return {
      ...parseVietnameseFinancialCommand(message, names, cats),
      mode,
      usedFinancialContext: false,
    };
  }

  // Only build & send financial context when the user explicitly asks about personal finance.
  const usedFinancialContext = mode === 'personal_finance';
  const financialSnapshot =
    usedFinancialContext && (key || hasCloudProxy)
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

  const systemInstruction =
    mode === 'personal_finance'
      ? personalFinancePrompt(today, JSON.stringify(financialSnapshot || {}))
      : mode === 'transaction_command'
      ? transactionExtractionPrompt(accounts, categories, today)
      : generalChatPrompt(today);

  const temperature =
    mode === 'transaction_command' ? 0.1 : mode === 'personal_finance' ? 0.4 : 0.7;

  const conversationMessages =
    mode === 'transaction_command'
      ? [{ role: 'user' as const, text: message }]
      : buildConversationMessages(additionalContext?.history, message);

  const handleRaw = (raw: unknown): AiChatResponse | null =>
    mode === 'transaction_command'
      ? parseTransactionResponse(raw, normalize)
      : parseConversationalResponse(raw, mode, usedFinancialContext);

  const enrichDraftResponse = (resp: AiChatResponse): AiChatResponse => {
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
        usedFinancialContext: false,
      };
    }
    return {
      ...resp,
      mode: 'transaction_command',
      usedFinancialContext: false,
    };
  };

  const callCloudProxy = async (): Promise<AiChatResponse | null> => {
    if (!hasCloudProxy) return null;
    try {
      const baseHref = validateHttpUrl(cloudBase);
      const payload: Record<string, unknown> = {
        messages: conversationMessages,
        systemInstruction,
        temperature,
      };
      // Privacy boundary: ONLY attach context when in personal_finance mode.
      if (usedFinancialContext && financialSnapshot) {
        payload.context = financialSnapshot;
      }
      const raw = await requestJson(
        `${baseHref}/api/ai/chat`,
        payload,
        15000,
        { Authorization: `Bearer ${cloudToken}` }
      );
      return handleRaw(raw);
    } catch {
      return null;
    }
  };

  const callDirectGemini = async (): Promise<AiChatResponse | null> => {
    if (!key) return null;
    try {
      const raw = await requestJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(key)}`,
        {
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: conversationMessages.map(t => ({
            role: t.role,
            parts: [{ text: t.text }],
          })),
          generationConfig: {
            temperature,
          },
        },
        15000
      );
      return handleRaw(raw);
    } catch {
      return null;
    }
  };

  const preferCloudProxy = hasCloudProxy && (Boolean(settings?.aiUseProxy) || !key);

  if (preferCloudProxy) {
    const proxied = await callCloudProxy();
    if (proxied) return mode === 'transaction_command' ? enrichDraftResponse(proxied) : proxied;
  }

  if (key) {
    const direct = await callDirectGemini();
    if (direct) return mode === 'transaction_command' ? enrichDraftResponse(direct) : direct;
  }

  if (hasCloudProxy && !preferCloudProxy) {
    const proxied = await callCloudProxy();
    if (proxied) return mode === 'transaction_command' ? enrichDraftResponse(proxied) : proxied;
  }

  // Conversational chat with no available Gemini provider gives a helpful setup hint.
  if (mode !== 'transaction_command') {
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
