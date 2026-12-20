import React, { useEffect, useState } from 'react';
import { CloudUpload, CloudDownload, Lock, LogOut, Trash2, UserRound, ChevronDown } from 'lucide-react';
import { AppSettings, CloudAccountProfile } from '../types';
import { CloudBackupMeta, cloudClient } from '../services/cloudClient';
import { GlassButton, GlassPanel, GlassTabs } from '../ui/glass';
import release from '../../release.json';

interface CloudProfileSectionProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onGetBackupJson: () => string;
  onRestoreBackupJson: (json: string) => { success: boolean; message: string };
  onToast?: (msg: string) => void;
}

export const CloudProfileSection: React.FC<CloudProfileSectionProps> = ({
  settings,
  onUpdateSettings,
  onGetBackupJson,
  onRestoreBackupJson,
  onToast,
}) => {
  const [apiBase, setApiBase] = useState(settings.cloudApiBaseUrl || '');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [user, setUser] = useState<CloudAccountProfile | null>(null);
  const [meta, setMeta] = useState<CloudBackupMeta | null>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const token = settings.cloudToken || '';

  useEffect(() => {
    if (!settings.cloudApiBaseUrl || !token) {
      setUser(null);
      setMeta(null);
      return;
    }
    cloudClient.getMe(settings.cloudApiBaseUrl, token)
      .then(async res => {
        setUser(res.user);
        setExpanded(true);
        const m = await cloudClient.getBackupMeta(settings.cloudApiBaseUrl!, token);
        setMeta(m);
      })
      .catch(() => {
        setUser(null);
        setMeta(null);
      });
  }, [settings.cloudApiBaseUrl, token]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const base = apiBase.trim().replace(/\/+$/, '');
    if (!base) {
      onToast?.('Nhập URL Backend Cloudflare Worker trước.');
      return;
    }
    setBusy(true);
    try {
      const res =
        mode === 'login'
          ? await cloudClient.login(base, { username: username.trim(), password, deviceName: 'LTMsav Android' })
          : await cloudClient.register(base, { username: username.trim(), nickname: nickname.trim() || username.trim(), password });
      onUpdateSettings({ ...settings, cloudApiBaseUrl: base, cloudToken: res.token });
      setUser(res.user);
      setPassword('');
      onToast?.(mode === 'login' ? 'Đăng nhập LTMsav Cloud thành công!' : 'Tạo tài khoản LTMsav thành công!');
    } catch (err: any) {
      onToast?.(err?.message || 'Đăng nhập thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    if (settings.cloudApiBaseUrl && token) {
      try { await cloudClient.logout(settings.cloudApiBaseUrl, token); } catch {}
    }
    onUpdateSettings({ ...settings, cloudToken: '' });
    setUser(null);
    setMeta(null);
  };

  const handleUpload = async () => {
    if (!settings.cloudApiBaseUrl || !token) return;
    if (settings.cloudBackupE2eEnabled && passphrase.length < 4) {
      onToast?.('Nhập mật khẩu mã hóa E2E (tối thiểu 4 ký tự) trước khi sao lưu.');
      return;
    }
    setBusy(true);
    try {
      const json = onGetBackupJson();
      const res = await cloudClient.uploadBackup(
        settings.cloudApiBaseUrl,
        token,
        json,
        { schemaVersion: 8, appVersion: release.versionName },
        settings.cloudBackupE2eEnabled ? passphrase : undefined
      );
      setMeta(res);
      onToast?.('Đã sao lưu Cloud (tự động xóa bản cũ).');
    } catch (err: any) {
      onToast?.(err?.message || 'Sao lưu Cloud thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    if (!settings.cloudApiBaseUrl || !token) return;
    setBusy(true);
    try {
      const json = await cloudClient.downloadBackup(
        settings.cloudApiBaseUrl,
        token,
        meta?.isEncrypted ? passphrase : undefined
      );
      const res = onRestoreBackupJson(json);
      onToast?.(res.message);
    } catch (err: any) {
      onToast?.(err?.message || 'Khôi phục thất bại.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBackup = async () => {
    if (!settings.cloudApiBaseUrl || !token) return;
    setBusy(true);
    try {
      await cloudClient.deleteBackup(settings.cloudApiBaseUrl, token);
      setMeta({ exists: false });
      onToast?.('Đã xóa bản sao lưu trên Cloud.');
    } catch (err: any) {
      onToast?.(err?.message || 'Xóa backup thất bại.');
    } finally {
      setBusy(false);
    }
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
          style={{ color: 'var(--accent)' }}
        >
          <UserRound size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-semibold text-[var(--fg)] truncate">
            Tài khoản LTMsav Cloud
          </div>
          <div className="text-[12px] text-[var(--fg-muted)] truncate mt-0.5">
            {user ? `@${user.username}` : 'Chưa đăng nhập · E2E AES-GCM-256'}
          </div>
        </div>
        <ChevronDown
          size={16}
          className={`shrink-0 text-[var(--fg-muted)] transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-[var(--glass-border-outer)] space-y-3">
          {!user ? (
            <form onSubmit={handleAuth} className="space-y-2.5">
              <p className="text-[12px] text-[var(--fg-muted)] leading-relaxed">
                Đăng nhập bằng tài khoản LTMsav riêng (không phụ thuộc Google). Mỗi lần sao lưu sẽ <strong className="text-[var(--fg)]">tự động xóa bản cũ</strong>, chỉ giữ 1 bản mới nhất.
              </p>
              <input
                value={apiBase}
                onChange={e => setApiBase(e.target.value)}
                placeholder="URL Worker (VD: https://ltmsav-api.xxx.workers.dev)"
                className="lg-input"
              />
              <GlassTabs<'login' | 'register'>
                ariaLabel="Chế độ tài khoản Cloud"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'login', label: 'Đăng nhập' },
                  { value: 'register', label: 'Đăng ký' },
                ]}
              />
              <input
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="Tên đăng nhập"
                className="lg-input"
              />
              {mode === 'register' && (
                <input
                  value={nickname}
                  onChange={e => setNickname(e.target.value)}
                  placeholder="Tên hiển thị"
                  className="lg-input"
                />
              )}
              <input
                value={password}
                onChange={e => setPassword(e.target.value)}
                type="password"
                placeholder="Mật khẩu"
                className="lg-input"
              />
              <GlassButton type="submit" variant="primary" disabled={busy} className="w-full">
                {mode === 'login' ? 'Đăng nhập LTMsav Cloud' : 'Tạo tài khoản LTMsav Cloud'}
              </GlassButton>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-[var(--fg)] truncate">{user.nickname}</p>
                  <p className="text-[12px] text-[var(--fg-muted)] truncate">@{user.username}</p>
                </div>
                <GlassButton size="sm" onClick={handleLogout}>
                  <LogOut size={14} /> Đăng xuất
                </GlassButton>
              </div>

              <label className="flex items-center justify-between gap-2 text-[12.5px] text-[var(--fg)]">
                <span className="inline-flex items-center gap-1.5">
                  <Lock size={14} style={{ color: 'var(--income)' }} />
                  Mã hóa E2E AES-GCM-256 phía máy
                </span>
                <input
                  type="checkbox"
                  checked={!!settings.cloudBackupE2eEnabled}
                  onChange={e => onUpdateSettings({ ...settings, cloudBackupE2eEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
              </label>

              {(settings.cloudBackupE2eEnabled || meta?.isEncrypted) && (
                <input
                  type="password"
                  value={passphrase}
                  onChange={e => setPassphrase(e.target.value)}
                  placeholder="Mật khẩu mã hóa E2E (chỉ bạn giữ)"
                  className="lg-input"
                />
              )}

              <p className="text-[11.5px] text-[var(--fg-muted)]">
                {meta?.exists
                  ? `Bản mới nhất: ${meta.updatedAt} · ${Math.round((meta.sizeBytes || 0) / 1024 * 10) / 10} KB${meta.isEncrypted ? ' · Đã mã hóa E2E' : ''}`
                  : 'Chưa có bản sao lưu nào trên Cloud.'}
              </p>

              <div className="flex flex-wrap gap-2">
                <GlassButton size="sm" variant="primary" disabled={busy} onClick={handleUpload}>
                  <CloudUpload size={14} /> Sao lưu ngay
                </GlassButton>
                {meta?.exists && (
                  <>
                    <GlassButton size="sm" disabled={busy} onClick={handleRestore}>
                      <CloudDownload size={14} /> Khôi phục
                    </GlassButton>
                    <GlassButton size="sm" variant="danger" disabled={busy} onClick={handleDeleteBackup}>
                      <Trash2 size={14} /> Xóa
                    </GlassButton>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </GlassPanel>
  );
};
