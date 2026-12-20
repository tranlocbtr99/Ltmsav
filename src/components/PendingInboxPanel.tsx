import React from 'react';
import { BellRing, Check, X, ShieldCheck, AlertTriangle, RefreshCw } from 'lucide-react';
import { Account, Category, PendingBankTx } from '../types';
import { EmptyState, GlassButton, GlassPanel, formatVnd } from '../ui/glass';

interface PendingInboxPanelProps {
  items: PendingBankTx[];
  accounts: Account[];
  categories: Category[];
  captureEnabled: boolean;
  onToggleCapture: () => void;
  onOpenSettings: () => void;
  onSyncNow: () => void;
  onApprove: (item: PendingBankTx) => void;
  onIgnore: (id: string) => void;
  onClearResolved: () => void;
}

export const PendingInboxPanel: React.FC<PendingInboxPanelProps> = ({
  items,
  accounts,
  categories,
  captureEnabled,
  onToggleCapture,
  onOpenSettings,
  onSyncNow,
  onApprove,
  onIgnore,
  onClearResolved,
}) => {
  const pending = items.filter(i => i.status === 'pending');

  return (
    <div className="space-y-3">
      <GlassPanel padded className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BellRing className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h3 className="text-[14px] font-bold text-[var(--fg)] truncate">
              Biến động chờ duyệt ({pending.length})
            </h3>
          </div>
          <GlassButton size="sm" onClick={onSyncNow}>
            <RefreshCw className="w-3.5 h-3.5" /> Quét
          </GlassButton>
        </div>
        <p className="text-[12px] text-[var(--fg-muted)] leading-relaxed">
          Chỉ đọc thông báo đẩy của các app ngân hàng/ví VN đã chọn (không cần quyền SMS hay Trợ năng). Bạn bấm Duyệt mới ghi vào sổ cái.
        </p>
        <div className="flex flex-wrap gap-2">
          <GlassButton
            size="sm"
            variant={captureEnabled ? 'primary' : 'clear'}
            onClick={onToggleCapture}
          >
            {captureEnabled ? 'Đang bật tự động bắt' : 'Bật tự động bắt'}
          </GlassButton>
          <GlassButton size="sm" onClick={onOpenSettings}>
            <ShieldCheck className="w-3.5 h-3.5" /> Quyền thông báo
          </GlassButton>
          {items.length > pending.length && (
            <GlassButton size="sm" onClick={onClearResolved}>
              Dọn mục đã xử lý
            </GlassButton>
          )}
        </div>
      </GlassPanel>

      {pending.length === 0 ? (
        <EmptyState
          icon={<BellRing size={20} />}
          title="Không có biến động chờ duyệt"
          description="Khi có thông báo từ ứng dụng ngân hàng, giao dịch sẽ xuất hiện tại đây."
        />
      ) : (
        <GlassPanel divided>
          {pending.map(item => {
            const acc = accounts.find(a => a.id === item.matchedAccountId);
            const cat = categories.find(c => c.id === item.suggestedCategoryId);
            const isIncome = item.type === 'income';
            return (
              <div key={item.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[13px] font-bold text-[var(--fg)]">{item.bankLabel}</span>
                      {item.possibleDuplicateTxId && (
                        <span
                          className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                          style={{ background: 'rgba(217, 119, 6, 0.14)', color: 'var(--warning)' }}
                        >
                          <AlertTriangle className="w-3 h-3" /> Có thể trùng
                        </span>
                      )}
                    </div>
                    <p className="text-[12.5px] text-[var(--fg)] truncate mt-0.5">{item.description}</p>
                    <p className="text-[11.5px] text-[var(--fg-muted)] truncate mt-0.5">
                      Ví gợi ý: {acc?.name || 'Chọn ví'} · DM: {cat?.name || 'Khác'}
                    </p>
                  </div>
                  <span
                    className="text-[14.5px] font-extrabold tabular-nums shrink-0"
                    style={{ color: isIncome ? 'var(--income)' : 'var(--expense)' }}
                  >
                    {isIncome ? '+' : '−'}{formatVnd(item.amount)}
                  </span>
                </div>
                <div className="flex gap-2 justify-end">
                  <GlassButton size="sm" onClick={() => onIgnore(item.id)}>
                    <X className="w-3.5 h-3.5" /> Bỏ qua
                  </GlassButton>
                  <GlassButton size="sm" variant="primary" onClick={() => onApprove(item)}>
                    <Check className="w-3.5 h-3.5" /> Duyệt ghi sổ
                  </GlassButton>
                </div>
              </div>
            );
          })}
        </GlassPanel>
      )}
    </div>
  );
};
