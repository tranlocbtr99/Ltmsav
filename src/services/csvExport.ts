import { Account, Category, Transaction } from '../types';

function escapeCsvCell(value: string | number | undefined | null): string {
  const s = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

const TYPE_LABELS: Record<Transaction['type'], string> = {
  expense: 'Chi tiêu',
  income: 'Thu nhập',
  transfer: 'Chuyển khoản',
  lend: 'Cho vay',
  debt_repay: 'Trả nợ',
};

/**
 * Generates a UTF-8 BOM CSV string compatible with Microsoft Excel (Vietnamese accents intact).
 */
export function buildTransactionsCsv(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[]
): string {
  const accMap = new Map(accounts.map(a => [a.id, a.name]));
  const catMap = new Map(categories.map(c => [c.id, c.name]));

  const header = ['Ngày', 'Loại', 'Số tiền (VND)', 'Ví nguồn', 'Ví đích', 'Danh mục', 'Mô tả', 'Người liên quan', 'Ghi chú'];
  const rows = transactions
    .filter(tx => !tx.deletedAt)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(tx => [
      tx.date,
      TYPE_LABELS[tx.type] || tx.type,
      tx.amount,
      accMap.get(tx.accountId) || '',
      tx.targetAccountId ? (accMap.get(tx.targetAccountId) || '') : '',
      catMap.get(tx.categoryId) || '',
      tx.description || '',
      tx.person || '',
      tx.note || '',
    ]);

  const lines = [header, ...rows].map(row => row.map(escapeCsvCell).join(','));
  return '\uFEFF' + lines.join('\r\n');
}
