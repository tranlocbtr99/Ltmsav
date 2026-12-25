import React, { useState } from 'react';
import {
  BellRing,
  Check,
  X,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  RefreshCw,
  Bug,
  Trash2,
  Scale,
  MessageSquareText,
  ChevronDown,
  ChevronUp,
  ArrowLeftRight,
  Settings,
} from 'lucide-react';
import {
  Account,
  BankCaptureStatus,
  BankDebugLogEntry,
  Category,
  PendingBankApproveOptions,
  PendingBankTx,
} from '../types';
import { GlassButton, GlassPanel, formatVnd } from '../ui/glass';
import { IllustratedEmptyState } from '../ui/Artwork';

interface PendingInboxPanelProps {
  items: PendingBankTx[];
  accounts: Account[];
  categories: Category[];
  captureEnabled: boolean;
  includeSms: boolean;
  status: BankCaptureStatus | null;
  debugLog: BankDebugLogEntry[];
  onToggleCapture: () => void;
  onToggleIncludeSms: () => void;
  onOpenSettings: () => void;
  onSyncNow: () => void;
  onRefreshDebug: () => void;
  onClearDebug: () => void;
  onApprove: (item: PendingBankTx, opts: PendingBankApproveOptions) => void;
  onIgnore: (id: string) => void;
  onClearResolved: () => void;
}

export const PendingInboxPanel: React.FC<PendingInboxPanelProps> = ({
  items,
  accounts,
  categories,
  captureEnabled,
  includeSms,
  status,
  debugLog,
  onToggleCapture,
  onToggleIncludeSms,
  onOpenSettings,
  onSyncNow,
  onRefreshDebug,
  onClearDebug,
  onApprove,
  onIgnore,
  onClearResolved,
}) => {
  const activeAccounts = accounts.filter(a => !a.deletedAt);
  const pending = items.filter(i => i.status === 'pending');

  const [selectedAccounts, setSelectedAccounts] = useState<Record<string, string>>({});
  const [selectedCategories, setSelectedCategories] = useState<Record<string, string>>({});
  const [selectedTypes, setSelectedTypes] = useState<Record<string, 'expense' | 'income'>>({});
  const [stampedMap, setStampedMap] = useState<Record<string, 'approved' | 'ignored'>>({});
  const [debugOpen, setDebugOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(() => Boolean(status && !status.permissionGranted));

  const permGranted = status?.permissionGranted ?? false;
  const connected = status?.listenerConnected ?? false;

  const statusBadge = !status
    ? { label: 'Chỉ chạy đầy đủ trên Android APK', color: 'var(--fg-muted)', bg: 'var(--glass-well)', icon: ShieldAlert }
    : !permGranted
      ? { label: 'Chưa cấp quyền đọc thông báo', color: 'var(--expense)', bg: 'color-mix(in srgb, var(--expense) 13%, transparent)', icon: ShieldAlert }
      : connected
        ? { label: 'Đã cấp quyền & đang lắng nghe', color: 'var(--income)', bg: 'color-mix(in srgb, var(--income) 13%, transparent)', icon: ShieldCheck }
        : { label: 'Đã cấp quyền · chờ kết nối lại', color: 'var(--warning)', bg: 'color-mix(in srgb, var(--warning) 13%, transparent)', icon: ShieldAlert };

  const StatusIcon = statusBadge.icon;

  const resolveType = (item: PendingBankTx): 'expense' | 'income' =>
    selectedTypes[item.id] || item.type;

  const resolveAccountId = (item: PendingBankTx) =>
    selectedAccounts[item.id] || item.matchedAccountId || activeAccounts[0]?.id || '';

  const resolveCategoryId = (item: PendingBankTx) => {
    const effType = resolveType(item);
    const chosen = selectedCategories[item.id];
    if (chosen && categories.some(c => c.id === chosen && c.type === effType)) return chosen;
    if (item.suggestedCategoryId && categories.some(c => c.id === item.suggestedCategoryId && c.type === effType)) {
      return item.suggestedCategoryId;
    }
    return categories.find(c => c.type === effType)?.id || categories[0]?.id || '';
  };

  const toggleDirection = (item: PendingBankTx) => {
    const nextType: 'expense' | 'income' = resolveType(item) === 'income' ? 'expense' : 'income';
    setSelectedTypes(prev => ({ ...prev, [item.id]: nextType }));
    const matchingCat = categories.find(c => c.type === nextType)?.id;
    if (matchingCat) {
      setSelectedCategories(prev => ({ ...prev, [item.id]: matchingCat }));
    }
  };

  const triggerApprove = (item: PendingBankTx, syncBalance: boolean) => {
    const accountId = resolveAccountId(item);
    const categoryId = resolveCategoryId(item);
    const type = resolveType(item);
    setStampedMap(prev => ({ ...prev, [item.id]: 'approved' }));
    window.setTimeout(() => {
      onApprove(item, { accountId, categoryId, syncBalance, type });
    }, 180);
  };

  const triggerIgnore = (id: string) => {
    setStampedMap(prev => ({ ...prev, [id]: 'ignored' }));
    window.setTimeout(() => {
      onIgnore(id);
    }, 160);
  };

  return (
    <div className="space-y-3">
      {/* Compact 1-Row Control & Permission Status Bar (keeps ticket above the fold) */}
      <GlassPanel padded className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
              style={{ background: statusBadge.bg, color: statusBadge.color }}
              title={statusBadge.label}
            >
              <StatusIcon className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[13.5px] font-bold text-[var(--fg)] truncate leading-tight flex items-center gap-1.5">
                <span className="sm-seal-dot" style={{ background: statusBadge.color }} aria-hidden="true" />
                <span className="truncate">Chờ duyệt ({pending.length})</span>
              </h3>
              <p className="text-[10.5px] font-medium truncate" style={{ color: statusBadge.color }}>
                {statusBadge.label}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <GlassButton size="sm" onClick={onSyncNow} aria-label="Quét ngay">
              <RefreshCw className="w-3.5 h-3.5" /> Quét
            </GlassButton>
            <button
              type="button"
              onClick={() => setControlsOpen(v => !v)}
              aria-expanded={controlsOpen}
              aria-label="Mở rộng cài đặt bắt thông báo"
              className="w-9 h-9 rounded-full bg-[var(--glass-well)] border border-[var(--glass-border-outer)] text-[var(--fg)] inline-flex items-center justify-center fg-press"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {(controlsOpen || (status && !permGranted)) && (
          <div className="space-y-2.5 pt-2 border-t border-[var(--glass-border-outer)]">
            <p className="text-[11.5px] text-[var(--fg-muted)] leading-relaxed">
              Chỉ đọc thông báo đẩy từ app ngân hàng/ví VN (không xin quyền <code>READ_SMS</code> hay Trợ năng). Xử lý 100% cục bộ trên máy.
            </p>

            <div className="flex flex-wrap gap-2">
              <GlassButton
                size="sm"
                variant={captureEnabled ? 'primary' : 'clear'}
                onClick={onToggleCapture}
              >
                {captureEnabled ? 'Đang bật tự động bắt' : 'Bật tự động bắt'}
              </GlassButton>
              <GlassButton
                size="sm"
                variant={includeSms ? 'primary' : 'clear'}
                onClick={onToggleIncludeSms}
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                {includeSms ? 'Bắt cả SMS NH' : 'Chỉ app NH'}
              </GlassButton>
              <GlassButton size="sm" onClick={onOpenSettings}>
                <ShieldCheck className="w-3.5 h-3.5" /> Quyền thông báo
              </GlassButton>
              {items.length > pending.length && (
                <GlassButton size="sm" onClick={onClearResolved}>
                  Dọn đã xử lý
                </GlassButton>
              )}
            </div>

            {status && !permGranted && (
              <div
                className="rounded-2xl p-3 text-[11.5px] leading-relaxed space-y-1 border"
                style={{
                  background: 'color-mix(in srgb, var(--warning) 10%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--warning) 30%, transparent)',
                  color: 'var(--fg)',
                }}
              >
                <p className="font-bold">Hướng dẫn bật quyền trên Android 13+ / Xiaomi / Oppo / Samsung:</p>
                <p className="text-[var(--fg-muted)]">
                  1. Nếu bị mờ nút bật: vào <strong>Cài đặt → Ứng dụng → LTMsav → dấu ⋮ → Cho phép cài đặt bị hạn chế</strong>.<br />
                  2. Quay lại bấm <strong>Quyền thông báo</strong> → bật <strong>LTMsav Bank Alert Reader</strong>.<br />
                  3. Đặt Pin LTMsav thành <strong>Không hạn chế</strong> để máy không tắt dịch vụ nền.
                </p>
              </div>
            )}
          </div>
        )}
      </GlassPanel>

      {/* ExpenseInbox Perforated Paper Ticket Queue */}
      {pending.length === 0 ? (
        <IllustratedEmptyState
          imageSrc="/art/empty-glass-vault.jpg"
          title="Không có biến động chờ duyệt"
          description="Khi có thông báo +/- hoặc nhận/thanh toán từ ngân hàng, phiếu duyệt có thể đổi Thu/Chi & khớp số dư sẽ hiện ở đây."
        />
      ) : (
        <div className="space-y-3">
          {pending.map(item => {
            const effType = resolveType(item);
            const isIncome = effType === 'income';
            const accId = resolveAccountId(item);
            const catId = resolveCategoryId(item);
            const matchedAcc = activeAccounts.find(a => a.id === accId);
            const filteredCats = categories.filter(c => c.type === effType);
            const catOptions = filteredCats.length > 0 ? filteredCats : categories;
            const stamp = stampedMap[item.id];
            const hasBalanceDiff =
              typeof item.balanceAfter === 'number' &&
              item.balanceAfter > 0 &&
              (!matchedAcc || matchedAcc.balance !== item.balanceAfter);

            return (
              <div
                key={item.id}
                className="fg-paper-ticket"
                data-stamped={Boolean(stamp) || undefined}
              >
                <div className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[13.5px] font-bold text-[var(--fg)]">{item.bankLabel}</span>
                        <button
                          type="button"
                          onClick={() => toggleDirection(item)}
                          aria-label={`Đổi loại Thu hoặc Chi cho ${item.bankLabel}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold fg-press border"
                          style={{
                            color: isIncome ? 'var(--income)' : 'var(--expense)',
                            borderColor: isIncome
                              ? 'color-mix(in srgb, var(--income) 34%, transparent)'
                              : 'color-mix(in srgb, var(--expense) 34%, transparent)',
                            background: isIncome
                              ? 'color-mix(in srgb, var(--income) 12%, transparent)'
                              : 'color-mix(in srgb, var(--expense) 12%, transparent)',
                          }}
                        >
                          <ArrowLeftRight className="w-2.5 h-2.5" />
                          {isIncome ? 'Thu vào' : 'Chi ra'}
                        </button>
                        {item.possibleDuplicateTxId && (
                          <span
                            className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                            style={{
                              background: 'color-mix(in srgb, var(--warning) 14%, transparent)',
                              color: 'var(--warning)',
                            }}
                          >
                            <AlertTriangle className="w-3 h-3" /> Có thể trùng
                          </span>
                        )}
                        {stamp && (
                          <span
                            className="fg-seal"
                            style={{ color: stamp === 'approved' ? 'var(--income)' : 'var(--expense)' }}
                          >
                            {stamp === 'approved' ? 'Đã duyệt' : 'Bỏ qua'}
                          </span>
                        )}
                      </div>
                      <p className="text-[12.5px] text-[var(--fg)] mt-1 leading-snug">{item.description}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        {typeof item.balanceAfter === 'number' && item.balanceAfter > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums bg-[var(--glass-control)] border border-[var(--glass-border-outer)] text-[var(--accent)]">
                            <Scale className="w-3 h-3" /> Số dư sau GD: {formatVnd(item.balanceAfter)}
                          </span>
                        )}
                        <span className="text-[10.5px] text-[var(--fg-muted)] tabular-nums">
                          {new Date(item.receivedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}
                        </span>
                      </div>
                    </div>
                    <span
                      className="text-[16.5px] font-extrabold tabular-nums shrink-0"
                      style={{ color: isIncome ? 'var(--income)' : 'var(--expense)' }}
                    >
                      {isIncome ? '+' : '−'}{formatVnd(item.amount)}
                    </span>
                  </div>

                  {/* Inline Wallet & Category Pickers */}
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Chọn ví ghi nhận"
                      value={accId}
                      onChange={e => setSelectedAccounts(prev => ({ ...prev, [item.id]: e.target.value }))}
                      className="lg-input text-[12px]"
                      style={{ height: 36, paddingTop: 0, paddingBottom: 0 }}
                    >
                      {activeAccounts.length === 0 && <option value="">Chưa có ví</option>}
                      {activeAccounts.map(a => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Chọn danh mục"
                      value={catId}
                      onChange={e => setSelectedCategories(prev => ({ ...prev, [item.id]: e.target.value }))}
                      className="lg-input text-[12px]"
                      style={{ height: 36, paddingTop: 0, paddingBottom: 0 }}
                    >
                      {catOptions.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Perforated stub footer */}
                <div className="fg-paper-stub px-4 py-2.5 flex flex-wrap gap-2 justify-end">
                  <GlassButton size="sm" onClick={() => triggerIgnore(item.id)}>
                    <X className="w-3.5 h-3.5" /> Bỏ qua
                  </GlassButton>
                  <GlassButton size="sm" variant={hasBalanceDiff ? 'clear' : 'primary'} onClick={() => triggerApprove(item, false)}>
                    <Check className="w-3.5 h-3.5" /> Duyệt ghi sổ
                  </GlassButton>
                  {hasBalanceDiff && (
                    <GlassButton size="sm" variant="primary" onClick={() => triggerApprove(item, true)}>
                      <Scale className="w-3.5 h-3.5" /> Duyệt & Khớp số dư
                    </GlassButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Collapsible On-Device Debug Log */}
      <GlassPanel padded className="space-y-2.5">
        <button
          type="button"
          onClick={() => {
            const next = !debugOpen;
            setDebugOpen(next);
            if (next) onRefreshDebug();
          }}
          className="w-full flex items-center justify-between gap-2 text-left"
        >
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--fg-muted)]">
            <Bug className="w-3.5 h-3.5" /> Nhật ký thô cục bộ (Debug · {debugLog.length})
          </span>
          {debugOpen ? <ChevronUp size={15} className="text-[var(--fg-muted)]" /> : <ChevronDown size={15} className="text-[var(--fg-muted)]" />}
        </button>

        {debugOpen && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--fg-muted)]">Chỉ lưu tối đa 20 mẫu gần nhất trên máy này.</span>
              <div className="flex gap-1.5">
                <GlassButton size="sm" onClick={onRefreshDebug}>
                  <RefreshCw className="w-3 h-3" />
                </GlassButton>
                <GlassButton size="sm" onClick={onClearDebug}>
                  <Trash2 className="w-3 h-3" />
                </GlassButton>
              </div>
            </div>
            {debugLog.length === 0 ? (
              <p className="text-[12px] text-[var(--fg-muted)] py-2">
                Chưa ghi nhận thông báo nào từ các app ngân hàng/SMS đã chọn.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {debugLog.map((entry, idx) => (
                  <div
                    key={`${entry.receivedAt}-${idx}`}
                    className="rounded-xl p-2.5 text-[11px] bg-[var(--glass-well)] space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold text-[var(--fg)]">
                      <span className="truncate">{entry.packageName}</span>
                      <span style={{ color: entry.queued ? 'var(--income)' : 'var(--warning)' }}>
                        {entry.queued ? 'Đã vào hàng đợi' : 'Bỏ qua'}
                      </span>
                    </div>
                    {entry.title && <p className="font-semibold text-[var(--fg)]">{entry.title}</p>}
                    <p className="text-[var(--fg-muted)] break-words">{entry.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </GlassPanel>
    </div>
  );
};
