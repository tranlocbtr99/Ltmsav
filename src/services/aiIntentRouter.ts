import type { AiIntentMode } from '../types';
import { fold, mentionedAccounts, moneyValues, stripFoodModifiers } from './aiFinancial';

/**
 * General financial/knowledge questions that should stay in general_chat
 * and NEVER trigger injecting the user's private financial data.
 */
const GENERAL_KNOWLEDGE_PATTERN =
  /\b(la gi|hoat dong nhu the nao|hoat dong the nao|co nghia la gi|dinh nghia|giai thich|phan biet|so sanh giua|cong thuc tinh|cach tinh|nguyen ly|tai sao gia vang|tai sao chung khoan|tai sao co lam phat|the gioi)\b/;

/**
 * Pronouns or time frames indicating the user is asking about THEIR own data.
 */
const PERSONAL_OWNER_PATTERN =
  /\b(cua toi|cua minh|toi|minh|em|anh|chi|thang nay|tuan nay|hom nay|nam nay|thang truoc|tuan truoc|quy nay)\b/;

/**
 * Personal finance nouns/metrics.
 */
const PERSONAL_FINANCE_TERM_PATTERN =
  /\b(so du|con bao nhieu|con lai bao nhieu|da chi|chi bao nhieu|tieu bao nhieu|chi gi|mua gi|chi tieu|da thu|thu bao nhieu|thu nhap|tong tien|tong tai san|tai san rong|tai san|no ngan|no cua|dang no|khoan no|no bao nhieu|cho vay|ai no|ngan sach|han muc|the tin dung|sap den han|dao han|vi cua|tai khoan|tiet kiem|hu tiet kiem|muc tieu tiet kiem|quy du phong|du bao dong tien|du bao 30 ngay|thieu hut|am tien|tra gop|danh muc dau tu|co phieu|trai phieu|vang cua|danh muc|bao cao chi tieu|thong ke chi tieu|dong tien|thang du|co nen mua|du tien mua|kha nang mua|tinh hinh tai chinh|suc khoe tai chinh|canh bao chi tieu|ke hoach tra no|tra no|so lieu|du lieu|trong app|doi chieu|khop so|sai so|lech so|tinh lai)\b/;

/**
 * Strong standalone phrases that unambiguously query personal finance data.
 */
const EXPLICIT_PERSONAL_QUERY_PATTERN =
  /\b(tinh hinh tai chinh|suc khoe tai chinh|canh bao chi tieu|bao cao chi tieu|thong ke chi tieu|tong tai san|tai san rong|so du|ngan sach|han muc the|the tin dung|vuot ngan sach|so sanh chi tieu|chi tieu thang|thu nhap thang|da chi bao nhieu|chi bao nhieu|tieu bao nhieu|da thu bao nhieu|thu bao nhieu|toi con bao nhieu|minh con bao nhieu|ke hoach tra no|co nen mua|so lieu trong app|du lieu trong app|trong app kia|kiem tra lai|xem lai so lieu|xem lai vi|xem lai tai khoan|hu tiet kiem|muc tieu tiet kiem|du bao dong tien|du bao 30 ngay)\b/;

/**
 * Short conversational follow-ups that stay in personal_finance when the previous turn used financial context.
 */
const FINANCE_FOLLOWUP_PATTERN =
  /\b(trong app|so lieu|du lieu|hien tai|xem lai|kiem tra|tinh lai|con vi|vi kia|con lai|thang truoc|thang nay|chi tiet|cu the|vi sao|tai sao|sai roi|nham roi|khong dung|khop|lech)\b/;

/**
 * Verbs/nouns that suggest a quick transaction posting command.
 */
const TRANSACTION_VERB_PATTERN =
  /\b(an|uong|cafe|ca phe|com|pho|bun|tra sua|banh|xang|do xang|grab|taxi|gui xe|sua xe|mua|chi|tru|tra tien|thanh toan|dong tien|tieu|thu|thu vao|cong|them|nhan|luong|thuong|hoan tien|cashback|ban do|ban hang|me cho|bo cho|ba cho|khach chuyen|tien lai|co tuc|loi nhuan|chuyen|rut|nap|gui|gui tiet kiem|cho .+ (?:vay|muon)|tra no|thanh toan no|tien dien|tien nuoc|tien nha|wifi|internet|thuoc|hoc phi|shopee|lazada|xi|lit|chai|canh)\b/;

/**
 * Signals that the message is a question or hypothetical rather than a posted command.
 */
const QUESTION_OR_HYPOTHETICAL_PATTERN =
  /\?|(\b(bao nhieu|la gi|nhu the nao|the nao|tai sao|vi sao|co nen|co du|duoc khong|khong nhi|goi y|tu van|phan tich|so sanh|gia su|neu|du dinh|se |sap |muon mua|muon an|muon uong|muon chi|muon di|dinh mua|dinh di|tinh mua|tinh chi|khong|chua|dung|huy|nhac toi|sua lai|doi lai|thay vi)\b)/;

/**
 * Pure, deterministic 3-mode router (0ms, zero extra tokens, privacy-by-default).
 *
 * - `general_chat`: normal Gemini-like chat; NO personal financial data sent.
 * - `personal_finance`: user asks about their own finances; attach snapshot.
 * - `transaction_command`: user is posting an expense/income/transfer/lend draft.
 */
export function classifyAiIntent(
  message: string,
  accountNames: string[] = [],
  previousUsedFinancialContext = false
): AiIntentMode {
  const raw = (message || '').trim();
  if (!raw) return 'general_chat';

  const s = fold(raw);
  const sCheck = stripFoodModifiers(s);
  const values = moneyValues(raw);
  const mentions = mentionedAccounts(raw, accountNames);
  const isQuestionOrHypothetical = QUESTION_OR_HYPOTHETICAL_PATTERN.test(sCheck);

  // 1. Explicit personal finance advisory / query phrases always go to personal_finance
  //    (unless it's clearly a pure textbook definition without personal owner context).
  const hasOwner = PERSONAL_OWNER_PATTERN.test(s);
  const hasFinanceTerm = PERSONAL_FINANCE_TERM_PATTERN.test(s);
  const hasExplicitPersonalQuery = EXPLICIT_PERSONAL_QUERY_PATTERN.test(s);
  const isGeneralKnowledge = GENERAL_KNOWLEDGE_PATTERN.test(s) && !hasOwner && mentions.length === 0;

  if (isGeneralKnowledge) {
    return 'general_chat';
  }

  // 2. Quick transaction command MUST be checked BEFORE personal_finance,
  //    so statements mentioning account names containing finance nouns (e.g.
  //    "Chi 6tr250 tiền tiết kiệm ngân hàng để mua điện thoại" or
  //    "Thu 111006 vào tài khoản tiết kiệm ngân hàng") always become
  //    real draft cards instead of conversational text.
  if (values.length >= 1 && !isQuestionOrHypothetical) {
    if (TRANSACTION_VERB_PATTERN.test(s)) {
      return 'transaction_command';
    }
    // Shorthand with explicit money + wallet + direction preposition (e.g. "111.006 vào Tiết kiệm ngân hàng")
    if (mentions.length >= 1 && /\b(vao|tu|bang|qua|sang|den|ve)\b/.test(s)) {
      return 'transaction_command';
    }
  }

  // Also catch explicit account transfers with money.
  if (
    !isQuestionOrHypothetical &&
    /\b(chuyen|rut|nap|gui)\b/.test(s) &&
    mentions.length >= 2 &&
    values.length >= 1
  ) {
    return 'transaction_command';
  }

  // Questions mentioning a real user account name + finance question (or asking balance/status)
  if (mentions.length > 0 && (isQuestionOrHypothetical || hasFinanceTerm)) {
    return 'personal_finance';
  }

  // 3. Personal finance query: explicit standalone phrase, owner + finance term,
  //    or follow-up referencing app numbers right after a personal finance turn.
  if (
    hasExplicitPersonalQuery ||
    (hasOwner && hasFinanceTerm) ||
    (previousUsedFinancialContext && FINANCE_FOLLOWUP_PATTERN.test(s))
  ) {
    return 'personal_finance';
  }

  // 4. Default: completely natural Gemini-style general chat (NO financial data sent!)
  return 'general_chat';
}
