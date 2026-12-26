import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Share2, Copy, Check, RefreshCw, Trash2, ChevronDown, Users } from 'lucide-react';
import { Account, AppSettings, Transaction } from '../types';
import {
  DEFAULT_CLOUD_API_BASE_URL,
  SharedBalanceItem,
  SharedBalanceSnapshot,
  cloudClient,
} from '../services/cloudClient';
import { GlassButton, GlassPanel, formatVnd } from '../ui/glass';

interface ShareBalanceSectionProps {
  settings: AppSettings;
  accounts: Account[];
  transactions: Transaction[];
  onToast: (msg: string) => void;
}

export const ShareBalanceSection: React.FC<ShareBalanceSectionProps> = ({
  settings,
  accounts,
  transactions,
  onToast,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<SharedBalanceItem[]>([]);
  const [sharedWithMe, setSharedWithMe] = useState<SharedBalanceItem[]>([]);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Create form state
  const [label, setLabel] = useState('Số dư gia đình');
  const [targetUser, setTargetUser] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showTotal, setShowTotal] = useState(true);
  const [showCashflow, setShowCashflow] = useState(false);
  const [expiresInDays, setExpiresInDays] = useState<number>(7);

  const token = settings.cloudToken || '';
  const activeBase = (settings.cloudApiBaseUrl || DEFAULT_CLOUD_API_BASE_URL).trim().replace(/\/+$/, '');
  const activeAccounts = useMemo(() => accounts.filter(a => !a.deletedAt), [accounts]);

  useEffect(() => {
    if (selectedIds.length === 0 && activeAccounts.length > 0) {
      setSelectedIds(activeAccounts.map(a => a.id));
    }
  }, [activeAccounts, selectedIds.length]);

  const buildSnapshot = useCallback((): SharedBalanceSnapshot => {
    const picked = activeAccounts.filter(a => selectedIds.includes(a.id));
    const totalBalance = picked.reduce((s, a) => s + a.balance, 0);
    const ym = new Date().toISOString().slice(0, 7);
    let inc = 0;
    let exp = 0;
    for (const tx of transactions) {
      if (tx.deletedAt || !tx.date.startsWith(ym)) continue;
      if (tx.type === 'income') inc += tx.amount;
      else if (tx.type === 'expense') exp += tx.amount;
    }
    return {
      showTotal,
      totalBalance: Math.round(totalBalance),
      showCashflow,
      thisMonthIncome: Math.round(inc),
      thisMonthExpense: Math.round(exp),
      accounts: picked.map(a => ({ id: a.id, name: a.name, type: a.type, balance: a.balance })),
    };
  }, [activeAccounts, selectedIds, showTotal, showCashflow, transactions]);

  const loadShares = useCallback(async () => {
    if (!token) return;
    try {
      const res = await cloudClient.listShares(activeBase, token);
      setMine(res.mine || []);
      setSharedWithMe(res.sharedWithMe || []);
    } catch {
      /* silent offline */
    }
  }, [activeBase, token]);

  useEffect(() => {
    if (expanded && token) void loadShares();
  }, [expanded, token, loadShares]);

  const handleCreate = async () => {
    if (!token) {
      onToast('Hãy đăng nhập LTMsav Cloud trước khi chia sẻ số dư.');
      return;
    }
    if (selectedIds.length === 0) {
      onToast('Chọn ít nhất 1 ví để chia sẻ.');
      return;
    }
    setBusy(true);
    try {
      const created = await cloudClient.createShare(activeBase, token, {
        label: label.trim() || 'Chia sẻ số dư',
        targetUsername: targetUser.trim() || undefined,
        snapshot: buildSnapshot(),
        expiresInDays: expiresInDays > 0 ? expiresInDays : null,
      });
      setTargetUser('');
      await loadShares();
      navigator.clipboard?.writeText(created.shareUrl);
      onToast('Đã tạo & sao chép liên kết chia sẻ số dư!');
    } catch (err: any) {
      onToast(err?.message || 'Không thể tạo liên kết chia sẻ.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshShare = async (item: SharedBalanceItem) => {
    setBusy(true);
    try {
      const pickedIds = (item.snapshot?.accounts || []).map(a => a.id);
      const matched = activeAccounts.filter(a => pickedIds.includes(a.id));
      const snapAccounts = (matched.length > 0 ? matched : activeAccounts).map(a => ({
        id: a.id,
        name: a.name,
        type: a.type,
        balance: a.balance,
      }));
      const ym = new Date().toISOString().slice(0, 7);
      let inc = 0;
      let exp = 0;
      for (const tx of transactions) {
        if (tx.deletedAt || !tx.date.startsWith(ym)) continue;
        if (tx.type === 'income') inc += tx.amount;
        else if (tx.type === 'expense') exp += tx.amount;
      }
      await cloudClient.updateShare(activeBase, token, item.token, {
        showTotal: item.snapshot?.showTotal !== false,
        totalBalance: Math.round(snapAccounts.reduce((s, a) => s + a.balance, 0)),
        showCashflow: item.snapshot?.showCashflow,
        thisMonthIncome: Math.round(inc),
        thisMonthExpense: Math.round(exp),
        accounts: snapAccounts,
      });
      await loadShares();
      onToast('Đã cập nhật số dư mới nhất cho liên kết chia sẻ.');
    } catch (err: any) {
      onToast(err?.message || 'Cập nhật thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (shareToken: string) => {
    setBusy(true);
    try {
      await cloudClient.deleteShare(activeBase, token, shareToken);
      setMine(prev => prev.filter(x => x.token !== shareToken));
      onToast('Đã thu hồi liên kết chia sẻ.');
    } catch (err: any) {
      onToast(err?.message || 'Thu hồi thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const toggleAcc = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const copyLink = (shareToken: string, url: string) => {
    navigator.clipboard?.writeText(url);
    setCopiedToken(shareToken);
    onToast('Đã sao chép liên kết chia sẻ!');
    setTimeout(() => setCopiedToken(prev => (prev === shareToken ? null : prev)), 1600);
  };

  return (
    <GlassPanel>
      <button
        type="button"
        onClick={() => setExpanded(v => !v)}
        aria-expanded={expanded}
        className="lg-row"
      >
        <div
          className="w-9 h-9 rounded-2xl bg-[var(--glass-well)] flex items-center justify-center shrink-0"
          style={{ color: 'var(--income)' }}
        >
          <Share2 size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-semibold text-[var(--fg)] truncate flex items-center gap-1.5">
            <span className="sm-seal-dot" style={{ background: token ? 'var(--income)' : 'var(--accent-2)' }} aria-hidden="true" />
            <span className="truncate">Chia sẻ số dư (Chỉ xem)</span>
          </div>
          <div className="text-[12px] text-[var(--fg-muted)] truncate mt-0.5">
            {token
              ? `${mine.length} liên kết đang bật · ${sharedWithMe.length} được chia sẻ`
              : 'Đăng nhập LTMsav Cloud để tạo link chia sẻ'}
          </div>
        </div>
        <ChevronDown
          size={16}
          className={`shrink-0 text-[var(--fg-muted)] transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-[var(--glass-border-outer)] space-y-3">
          {!token ? (
            <p className="text-[12.5px] text-[var(--fg-muted)]">
              Vui lòng đăng nhập <strong>Tài khoản LTMsav Cloud</strong> ở trên để tạo liên kết chia sẻ số dư hoặc xem số dư người khác chia sẻ cho bạn.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <input
                  value={label}
                  onChange={e => setLabel(e.target.value)}
                  placeholder="Tên nhóm chia sẻ (VD: Gia đình, Vợ/Chồng)"
                  className="lg-input"
                />
                <input
                  value={targetUser}
                  onChange={e => setTargetUser(e.target.value)}
                  placeholder="@username người nhận (tùy chọn — để trống = ai có link đều xem)"
                  className="lg-input"
                />
                <div className="flex flex-wrap gap-1.5">
                  {activeAccounts.map(a => {
                    const checked = selectedIds.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => toggleAcc(a.id)}
                        className={`text-[11.5px] px-2.5 py-1 rounded-full border transition ${
                          checked
                            ? 'border-transparent font-semibold'
                            : 'bg-[var(--glass-well)] text-[var(--fg-muted)] border-[var(--glass-border-outer)]'
                        }`}
                        style={
                          checked
                            ? { background: 'var(--accent)', color: 'var(--accent-fg)' }
                            : undefined
                        }
                      >
                        {a.name}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--fg)] pt-0.5">
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={showTotal} onChange={e => setShowTotal(e.target.checked)} className="accent-[var(--accent)]" />
                    Tổng số dư
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={showCashflow} onChange={e => setShowCashflow(e.target.checked)} className="accent-[var(--accent)]" />
                    Thu/Chi tháng
                  </label>
                  <select
                    value={expiresInDays}
                    onChange={e => setExpiresInDays(Number(e.target.value))}
                    className="lg-input py-1 px-2 text-[11.5px]"
                    style={{ width: 'auto' }}
                  >
                    <option value={1}>1 ngày</option>
                    <option value={7}>7 ngày</option>
                    <option value={30}>30 ngày</option>
                    <option value={0}>Không hết hạn</option>
                  </select>
                </div>
                <GlassButton variant="primary" disabled={busy} onClick={() => void handleCreate()} className="w-full">
                  <Share2 size={14} /> Tạo liên kết chia sẻ số dư
                </GlassButton>
              </div>

              {mine.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[var(--glass-border-outer)]">
                  <div className="text-[11.5px] font-semibold text-[var(--fg-muted)] uppercase">Đang chia sẻ</div>
                  {mine.map(item => (
                    <div
                      key={item.token}
                      className="p-3 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-[var(--fg)] truncate">{item.label}</div>
                          <div className="text-[11px] text-[var(--fg-muted)] truncate">
                            {item.targetUsername ? `Gửi tới @${item.targetUsername} · ` : 'Liên kết công khai · '}
                            {formatVnd(item.snapshot?.totalBalance || 0)}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <GlassButton size="sm" onClick={() => copyLink(item.token, item.shareUrl)}>
                          {copiedToken === item.token ? <Check size={13} /> : <Copy size={13} />}
                          {copiedToken === item.token ? 'Đã chép' : 'Sao chép'}
                        </GlassButton>
                        <GlassButton size="sm" disabled={busy} onClick={() => void handleRefreshShare(item)}>
                          <RefreshCw size={13} /> Cập nhật
                        </GlassButton>
                        <GlassButton size="sm" variant="danger" disabled={busy} onClick={() => void handleRevoke(item.token)}>
                          <Trash2 size={13} /> Thu hồi
                        </GlassButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {sharedWithMe.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[var(--glass-border-outer)]">
                  <div className="text-[11.5px] font-semibold text-[var(--fg-muted)] uppercase inline-flex items-center gap-1">
                    <Users size={12} /> Được chia sẻ với bạn
                  </div>
                  {sharedWithMe.map(item => (
                    <div
                      key={item.token}
                      onClick={() => window.open(item.shareUrl, '_blank')}
                      className="p-3 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[var(--fg)] truncate">{item.label}</div>
                        <div className="text-[11px] text-[var(--fg-muted)]">Từ {item.ownerName}</div>
                      </div>
                      <div className="text-[14px] font-extrabold text-[var(--income)] tabular-nums">
                        {formatVnd(item.snapshot?.totalBalance || 0)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </GlassPanel>
  );
};
