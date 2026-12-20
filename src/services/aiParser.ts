import type { Account, Category, AiChatResponse, AppSettings, DebtOrLoan, Budget, Transaction } from '../types';
import { aiPrompt, localDay, normalizeAiResponse, parseVietnameseFinancialCommand, nonPostingReason, isAiQuery, buildFinancialContextSummary } from './aiFinancial';
export { parseVietnameseFinancialCommand } from './aiFinancial';

export const getEmbeddedGeminiKey = (): string => {
  try {
    return atob('QVEuQWI4Uk42SjhvOW10TzVJWkpwSnIwNEVmbGRuQjh1aUdYYmhsZ0VqVHZCcEd3RGprcnc=');
  } catch {
    return '';
  }
};

const GEMINI_MODEL = 'gemini-flash-lite-latest';

async function requestJson(
  url: string,
  body: unknown,
  timeout: number,
  extraHeaders?: Record<string, string>
): Promise<unknown> {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(extraHeaders || {}) },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!response.ok)
      throw new Error(`AI service status ${response.status}`);
    const text = await response.text();
    if (text.length > 200000)
      throw new Error('AI response too large');
    return JSON.parse(text);
  }
  finally {
    clearTimeout(timer);
  }
}

function parseGeminiResponse(raw: unknown, normalize: (v: unknown) => AiChatResponse): AiChatResponse | null {
  const text = (raw as any)?.candidates?.[0]?.content?.parts
    ?.map((part: any) => (typeof part.text === 'string' ? part.text : ''))
    .join('');
  if (!text) return null;

  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object') {
      if (parsed.answer || parsed.intent === 'financial_advisory') {
        return {
          intent: 'financial_advisory',
          needs_confirmation: false,
          analysis: typeof parsed.analysis === 'string' ? parsed.analysis : 'Tư vấn tài chính thông minh',
          answer: parsed.answer || parsed.analysis || text,
          commands: [],
        };
      }
      return normalize(parsed);
    }
  } catch {
    if (text.length > 20) {
      return {
        intent: 'financial_advisory',
        needs_confirmation: false,
        analysis: 'Tư vấn tài chính',
        answer: text,
        commands: [],
      };
    }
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

export async function processAiMessage(
  message: string,
  accounts: Account[],
  categories: Category[],
  settings?: AppSettings,
  additionalContext?: {
    debts?: DebtOrLoan[];
    budgets?: Budget[];
    transactions?: Transaction[];
  }
): Promise<AiChatResponse> {
  if (!message.trim() || message.length > 4000)
    throw new Error('Nội dung phải từ 1 đến 4.000 ký tự.');

  const names = accounts.map(a => a.name);
  const cats = categories.map(c => c.name);
  const today = localDay();
  const normalize = (raw: unknown) => normalizeAiResponse(raw, message, accounts, categories);

  const cloudBase = settings?.cloudApiBaseUrl?.trim() || '';
  const cloudToken = settings?.cloudToken?.trim() || '';
  const hasCloudProxy = Boolean(cloudBase && cloudToken);
  const customGeminiKey = settings?.geminiApiKey?.trim() || '';
  const key = customGeminiKey || (settings ? getEmbeddedGeminiKey() : '');

  // If no Gemini key or Cloud AI proxy is available and it is a non-posting prompt or query, rely on local deterministic parser
  if (!key && !hasCloudProxy && (nonPostingReason(message) || isAiQuery(message))) {
    return parseVietnameseFinancialCommand(message, names, cats);
  }

  const financialSummary = (key || hasCloudProxy)
    ? buildFinancialContextSummary(
        accounts,
        categories,
        additionalContext?.debts,
        additionalContext?.budgets,
        additionalContext?.transactions
      )
    : '';
  const promptText = (key || hasCloudProxy) ? aiPrompt(accounts, categories, today, financialSummary) : '';

  const callCloudProxy = async (): Promise<AiChatResponse | null> => {
    if (!hasCloudProxy) return null;
    try {
      const baseHref = validateHttpUrl(cloudBase);
      const raw = await requestJson(
        `${baseHref}/api/ai/chat`,
        {
          prompt: `${promptText}\n\nYêu cầu người dùng: ${message}`,
          context: {
            accounts: names,
            categories: cats,
            localDate: today,
            summary: financialSummary,
          },
        },
        12000,
        { Authorization: `Bearer ${cloudToken}` }
      );
      return parseGeminiResponse(raw, normalize);
    } catch {
      return null;
    }
  };

  const preferCloudProxy = hasCloudProxy && (Boolean(settings?.aiUseProxy) || !customGeminiKey);
  if (preferCloudProxy) {
    const proxied = await callCloudProxy();
    if (proxied) return proxied;
  }

  if (key) {
    try {
      const raw = await requestJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(key)}`,
        {
          systemInstruction: { parts: [{ text: promptText }] },
          contents: [{ role: 'user', parts: [{ text: message }] }],
          generationConfig: {
            temperature: 0.2,
          }
        },
        12000
      );
      const parsed = parseGeminiResponse(raw, normalize);
      if (parsed) return parsed;
    } catch {
      // Fall through to proxy / custom server / fallback
    }
  }

  if (hasCloudProxy && !preferCloudProxy) {
    const proxied = await callCloudProxy();
    if (proxied) return proxied;
  }

  // Fallback to custom server if specified
  const body = {
    message,
    accounts: names,
    categories: cats,
    categoryDetails: categories.map(c => ({ name: c.name, type: c.type })),
    localDate: today
  };

  const custom = settings?.customServerUrl?.trim();
  if (custom) {
    try {
      return normalize(await requestJson(validateHttpUrl(custom) + '/api/chat', body, 8000));
    }
    catch { /* Fall back safely. */ }
  }

  try {
    return normalize(await requestJson('/api/chat', body, 2500));
  }
  catch { /* Standalone Android has no relative backend. */ }

  return normalize(parseVietnameseFinancialCommand(message, names, cats));
}
