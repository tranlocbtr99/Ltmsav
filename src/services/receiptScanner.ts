import { Account, AiChatResponse, Category } from '../types';
import { localDay } from './aiFinancial';
import { DEFAULT_CLOUD_API_BASE_URL } from './cloudClient';

export interface CompressedImage {
  imageBase64: string;
  mimeType: string;
}

export async function compressImageFileToBase64(
  file: File,
  maxDim = 1024,
  quality = 0.8
): Promise<CompressedImage> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Ảnh không hợp lệ.'));
    el.src = dataUrl;
  });

  let { width, height } = img;
  if (Math.max(width, height) > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không thể xử lý ảnh trên thiết bị này.');
  ctx.drawImage(img, 0, 0, width, height);

  const outUrl = canvas.toDataURL('image/jpeg', quality);
  const comma = outUrl.indexOf(',');
  return {
    imageBase64: comma >= 0 ? outUrl.slice(comma + 1) : outUrl,
    mimeType: 'image/jpeg',
  };
}

export interface ScanReceiptInput {
  imageBase64: string;
  mimeType: string;
  accounts: Account[];
  categories: Category[];
  cloudApiBaseUrl?: string;
  cloudToken?: string;
  localDate?: string;
}

export async function scanReceiptImage(input: ScanReceiptInput): Promise<AiChatResponse> {
  const baseUrl = (input.cloudApiBaseUrl || DEFAULT_CLOUD_API_BASE_URL).trim().replace(/\/+$/, '');
  const activeAccounts = input.accounts.filter(a => !a.deletedAt).map(a => a.name);
  const categoryNames = input.categories.map(c => c.name);
  const categoryDetails = input.categories.map(c => ({ name: c.name, type: c.type }));

  const payload = {
    imageBase64: input.imageBase64,
    mimeType: input.mimeType || 'image/jpeg',
    accounts: activeAccounts,
    categories: categoryNames,
    categoryDetails,
    localDate: input.localDate || localDay(),
  };

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (input.cloudToken?.trim()) {
    headers.Authorization = `Bearer ${input.cloudToken.trim()}`;
  }

  // Primary: Cloudflare Worker backend; Fallback: local Express dev server
  const endpoints = input.cloudToken?.trim()
    ? [`${baseUrl}/api/ai/scan-receipt`]
    : [`/api/scan-receipt`, `${baseUrl}/api/ai/scan-receipt`];

  let lastError = 'Không thể quét hóa đơn lúc này.';
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data && typeof data === 'object') {
        return {
          intent: data.intent || 'transaction_command',
          mode: 'transaction_command',
          needs_confirmation: true,
          analysis: data.analysis || 'Đã trích xuất thông tin từ ảnh hóa đơn / biên lai.',
          answer: data.answer || data.analysis || 'Hãy kiểm tra lại giao dịch trước khi lưu.',
          commands: Array.isArray(data.commands) ? data.commands : [],
          clarification_question: data.clarification_question || null,
        };
      }
      lastError = data?.error || `Lỗi máy chủ (${res.status}).`;
    } catch {
      lastError = 'Không kết nối được máy chủ quét hóa đơn.';
    }
  }

  return {
    intent: 'general_chat',
    mode: 'general_chat',
    needs_confirmation: false,
    analysis: lastError,
    answer: lastError,
    commands: [],
  };
}
