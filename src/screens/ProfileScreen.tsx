import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Upload,
  Lock,
  Sparkles,
  Sun,
  Moon,
  Tag,
  RotateCcw,
  ShieldCheck,
  ChevronRight,
  Fingerprint,
  ArrowDownToLine,
  Heart,
  Info,
  Copy,
  Check,
  Mail,
} from 'lucide-react';
import { Account, AppSettings, Category, CategoryActions, Transaction } from '../types';
import { CloudProfileSection } from '../components/CloudProfileSection';
import { ShareBalanceSection } from '../components/ShareBalanceSection';
import { CategoryManager } from '../components/CategoryManager';
import { checkAppUpdate, AppUpdateInfo, OtaDownloadState } from '../services/updateManager';
import { GlassButton, GlassPanel, Row, SectionLabel, Sheet } from '../ui/glass';
import { MemberPassportCard } from '../ui/Artwork';

const THEME_GALLERY: {
  id: NonNullable<AppSettings['visualTheme']>;
  name: string;
  desc: string;
  bg: string;
  dot: string;
  fg: string;
  muted: string;
  border: string;
}[] = [
  {
    id: 'glacier',
    name: 'Thủy Mặc Bạch Vân',
    desc: 'Giấy Tuyên ngà ấm · Lam sơn thủy',
    bg: 'linear-gradient(135deg, #f4f1ea 0%, #e7e1d4 58%, #d1dde0 100%)',
    dot: '#235a6e',
    fg: '#181c22',
    muted: '#4a5463',
    border: 'rgba(24, 28, 34, 0.14)',
  },
  {
    id: 'obsidian-gold',
    name: 'Huyền Mặc Hoàng Kim',
    desc: 'Mực đêm huyền bí · Vàng kim cổ',
    bg: 'linear-gradient(135deg, #0b0e13 0%, #171c24 58%, #352915 100%)',
    dot: '#d4a853',
    fg: '#f2ede2',
    muted: '#b5bdc9',
    border: 'rgba(212, 168, 83, 0.34)',
  },
  {
    id: 'emerald-prestige',
    name: 'Thanh Ngọc Sơn Thủy',
    desc: 'Ngọc bích thanh nhã · Sương núi',
    bg: 'linear-gradient(135deg, #0d2420 0%, #19433b 58%, #2e6d61 100%)',
    dot: '#6cc4ae',
    fg: '#eef6f3',
    muted: '#bfd8d1',
    border: 'rgba(108, 196, 174, 0.34)',
  },
  {
    id: 'aurora-violet',
    name: 'Yên Hà Mặc Vận',
    desc: 'Ráng chiều tử đằng · Anh đào',
    bg: 'linear-gradient(135deg, #1b1323 0%, #3a2645 58%, #6d4158 100%)',
    dot: '#e3a2b8',
    fg: '#f7f1f5',
    muted: '#d6c3cf',
    border: 'rgba(227, 162, 184, 0.34)',
  },
];
import release from '../../release.json';

interface ProfileScreenProps extends CategoryActions {
  settings: AppSettings;
  categories: Category[];
  accounts: Account[];
  transactions: Transaction[];
  isDark: boolean;
  otaState?: OtaDownloadState;
  onOpenOtaModal?: (info?: AppUpdateInfo) => void;
  onOpenWhatsNew?: () => void;
  onUpdateSettings: (s: AppSettings) => void;
  onToggleTheme: () => void;
  onExportBackup: () => void;
  onGetBackupJson: () => string;
  onImportBackup: (json: string) => { success: boolean; message: string };
  onResetData: () => void;
  onLockAppNow: () => void;
  onToast: (msg: string) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  settings,
  categories,
  accounts,
  transactions,
  isDark,
  otaState,
  onOpenOtaModal,
  onOpenWhatsNew,
  onUpdateSettings,
  onToggleTheme,
  onExportBackup,
  onGetBackupJson,
  onImportBackup,
  onResetData,
  onLockAppNow,
  onToast,
  ...categoryActions
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [aiSheet, setAiSheet] = useState(false);
  const [catSheet, setCatSheet] = useState(false);
  const [pinSheet, setPinSheet] = useState(false);
  const [supportSheet, setSupportSheet] = useState(false);
  const [supportCopied, setSupportCopied] = useState(false);
  const [otaChecking, setOtaChecking] = useState(false);
  const [otaStatus, setOtaStatus] = useState('');
  const [otaInfo, setOtaInfo] = useState<AppUpdateInfo | null>(null);
  const [otaSheet, setOtaSheet] = useState(false);

  const [geminiKey, setGeminiKey] = useState(settings.geminiApiKey || '');
  const [serverUrl, setServerUrl] = useState(settings.customServerUrl || '');
  const [pinInput, setPinInput] = useState(settings.pinCode || '');
  const [biometricEnabled, setBiometricEnabled] = useState(!!settings.biometricEnabled);

  const handleCheckOta = async () => {
    if (otaChecking) return;
    try {
      setOtaChecking(true);
      setOtaStatus('Đang kiểm tra phiên bản mới...');
      const info = await checkAppUpdate(release.versionName);
      setOtaInfo(info);
      if (info.isUpdateAvailable) {
        setOtaStatus(`Đã có bản mới v${info.latestVersion}!`);
        if (onOpenOtaModal) onOpenOtaModal(info);
        else setOtaSheet(true);
      } else {
        setOtaStatus(`Bạn đang dùng phiên bản mới nhất (v${release.versionName})`);
        onToast('Bạn đang dùng phiên bản mới nhất.');
      }
    } catch {
      setOtaStatus('Không thể kết nối máy chủ cập nhật.');
      onToast('Không thể kết nối máy chủ cập nhật.');
    } finally {
      setOtaChecking(false);
    }
  };

  const handleCopyBankAccount = () => {
    navigator.clipboard?.writeText('4444444790');
    setSupportCopied(true);
    onToast('Đã sao chép số tài khoản 4444444790');
    setTimeout(() => setSupportCopied(false), 1800);
  };

  useEffect(() => {
    setGeminiKey(settings.geminiApiKey || '');
    setServerUrl(settings.customServerUrl || '');
    setPinInput(settings.pinCode || '');
    setBiometricEnabled(!!settings.biometricEnabled);
  }, [settings.geminiApiKey, settings.customServerUrl, settings.pinCode, settings.biometricEnabled]);

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onImportBackup(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4 lg-enter">
      <div className="pt-1">
        <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--fg)]">Hồ sơ & Cài đặt</h1>
      </div>

      {/* LTMsav Member Passport Identity Card */}
      <MemberPassportCard
        displayName={settings.userProfile?.displayName || 'LTMsav Personal'}
        versionName={release.versionName}
        walletCount={accounts.filter(a => !a.deletedAt).length}
        txCount={transactions.filter(t => !t.deletedAt).length}
        cloudConnected={Boolean(settings.cloudToken)}
      />

      {/* LTMsav Cloud (D1 1-latest-backup + E2E AES-GCM-256) */}
      <CloudProfileSection
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        onGetBackupJson={onGetBackupJson}
        onRestoreBackupJson={onImportBackup}
        onToast={onToast}
      />

      {/* Balance Sharing (Read-only link + @username) */}
      <ShareBalanceSection
        settings={settings}
        accounts={accounts}
        transactions={transactions}
        onToast={onToast}
      />

      {/* Group 1: AI & Data */}
      <div>
        <SectionLabel>Trợ lý & Dữ liệu</SectionLabel>
        <GlassPanel divided>
          <Row
            onClick={() => setAiSheet(true)}
            icon={<Sparkles size={18} style={{ color: 'var(--accent)' }} />}
            title="Cấu hình Gemini AI"
            subtitle={settings.geminiApiKey ? 'Đã nhập API Key riêng' : 'Đang dùng Offline AI / Proxy'}
            trailing={<ChevronRight size={16} className="text-[var(--fg-muted)]" />}
          />
          <Row
            onClick={() => setCatSheet(true)}
            icon={<Tag size={18} style={{ color: 'var(--accent-2)' }} />}
            title="Quản lý danh mục"
            subtitle={`${categories.length} danh mục thu/chi`}
            trailing={<ChevronRight size={16} className="text-[var(--fg-muted)]" />}
          />
          <Row
            onClick={onExportBackup}
            icon={<Download size={18} style={{ color: 'var(--income)' }} />}
            title="Xuất sao lưu JSON"
            subtitle="Lưu vào Download/LTMsav trên Android"
            trailing={<ChevronRight size={16} className="text-[var(--fg-muted)]" />}
          />
          <Row
            onClick={() => fileRef.current?.click()}
            icon={<Upload size={18} style={{ color: 'var(--accent)' }} />}
            title="Khôi phục từ tệp JSON"
            subtitle="Tự tạo bản snapshot an toàn trước khi nhập"
            trailing={<ChevronRight size={16} className="text-[var(--fg-muted)]" />}
          />
        </GlassPanel>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={handleFileImport} />
      </div>

      {/* Group 2: Security & Appearance */}
      <div>
        <SectionLabel>Giao diện & Bảo mật</SectionLabel>
        <GlassPanel padded className="space-y-2.5 mb-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13.5px] font-bold text-[var(--fg)]">Kho giao diện (Theme Studio)</p>
            <button
              type="button"
              onClick={() => onUpdateSettings({ ...settings, visualTheme: 'auto' })}
              className="text-[11px] font-semibold text-[var(--accent)]"
            >
              Tự động
            </button>
          </div>
          <div className="fg-theme-grid" role="group" aria-label="Chọn phong cách giao diện">
            {THEME_GALLERY.map(t => {
              const active = (settings.visualTheme || (isDark ? 'obsidian-gold' : 'glacier')) === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateSettings({ ...settings, visualTheme: t.id })}
                  className="fg-theme-swatch text-left"
                  style={{ background: t.bg, borderColor: active ? 'var(--accent)' : t.border }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{ background: t.dot, border: `1px solid ${t.border}` }}
                      />
                      <span
                        className="w-2 h-2 rounded-sm opacity-80"
                        style={{ background: 'var(--expense)' }}
                        aria-hidden="true"
                      />
                    </span>
                    {active && <Check size={14} style={{ color: t.fg }} />}
                  </div>
                  <p className="text-[12px] font-extrabold mt-2 leading-snug" style={{ color: t.fg }}>{t.name}</p>
                  <p className="text-[10px] mt-0.5 leading-snug" style={{ color: t.muted }}>{t.desc}</p>
                </button>
              );
            })}
          </div>
        </GlassPanel>
        <GlassPanel divided>
          <Row
            onClick={onToggleTheme}
            icon={isDark ? <Sun size={18} style={{ color: 'var(--warning)' }} /> : <Moon size={18} style={{ color: 'var(--accent-2)' }} />}
            title="Chế độ Thủy Mặc"
            subtitle={isDark ? 'Chế độ tối (Huyền Mặc)' : 'Chế độ sáng (Giấy Tuyên)'}
            trailing={<ChevronRight size={16} className="text-[var(--fg-muted)]" />}
          />
          <Row
            onClick={() => setPinSheet(true)}
            icon={<ShieldCheck size={18} style={{ color: 'var(--income)' }} />}
            title="Khóa ứng dụng (PIN / Vân tay)"
            subtitle={settings.securityEnabled ? 'Đang bật bảo vệ' : 'Chưa bật'}
            trailing={<ChevronRight size={16} className="text-[var(--fg-muted)]" />}
          />
          {settings.securityEnabled && (
            <Row
              onClick={onLockAppNow}
              icon={<Lock size={18} style={{ color: 'var(--warning)' }} />}
              title="Khóa ứng dụng ngay"
              trailing={<ChevronRight size={16} className="text-[var(--fg-muted)]" />}
            />
          )}
          <Row
            onClick={() => {
              if (window.confirm('Đặt lại toàn bộ dữ liệu về mặc định? (Bản snapshot tự động sẽ được lưu lại trước)')) {
                onResetData();
              }
            }}
            icon={<RotateCcw size={18} style={{ color: 'var(--expense)' }} />}
            title="Đặt lại dữ liệu mặc định"
            trailing={<ChevronRight size={16} className="text-[var(--fg-muted)]" />}
          />
        </GlassPanel>
      </div>

      {/* Group 3: OTA Update, Donate & Author */}
      <div>
        <SectionLabel>Thông tin & Cập nhật</SectionLabel>
        <GlassPanel divided>
          <Row
            onClick={() => {
              if (otaState?.status === 'ready' || otaState?.status === 'downloading') {
                onOpenOtaModal?.();
              } else {
                void handleCheckOta();
              }
            }}
            icon={<ArrowDownToLine size={18} style={{ color: 'var(--accent)' }} />}
            title="Kiểm tra cập nhật (OTA)"
            subtitle={
              otaState?.status === 'ready'
                ? `Đã tải sẵn v${otaState.version} · Bấm để cài đặt`
                : otaState?.status === 'downloading'
                  ? `Đang tải v${otaState.version} (${otaState.percent}%)...`
                  : otaStatus || `Phiên bản hiện tại v${release.versionName}`
            }
            trailing={
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--glass-control)] border border-[var(--glass-border)] text-[var(--fg-muted)]">
                {otaChecking
                  ? 'Đang check...'
                  : otaState?.status === 'ready'
                    ? 'Cài ngay'
                    : otaState?.status === 'downloading'
                      ? `${otaState.percent}%`
                      : `v${release.versionName}`}
              </span>
            }
          />
          <Row
            onClick={() => onOpenWhatsNew?.()}
            icon={<Sparkles size={18} style={{ color: 'var(--accent-2)' }} />}
            title={`Có gì mới (v${release.versionName})`}
            subtitle="Xem lại lịch sử cập nhật & tính năng mới"
            trailing={<ChevronRight size={16} className="text-[var(--fg-muted)]" />}
          />
          <Row
            onClick={() => {
              setSupportCopied(false);
              setSupportSheet(true);
            }}
            icon={<Heart size={18} style={{ color: 'var(--expense)' }} />}
            title="Ủng hộ tác giả"
            subtitle="Mời tác giả một ly cà phê ☕"
            trailing={<ChevronRight size={16} className="text-[var(--fg-muted)]" />}
          />
          <Row
            onClick={() => {
              window.location.href = 'mailto:tranlocbtr99@gmail.com';
            }}
            icon={<Info size={18} style={{ color: 'var(--income)' }} />}
            title="Tác giả & Bản quyền"
            subtitle="Designed by LocTM · © 2026 LTMsav"
            trailing={<Mail size={16} className="text-[var(--fg-muted)]" />}
          />
        </GlassPanel>
      </div>

      {/* OTA Update Sheet */}
      <Sheet open={otaSheet} title="Cập nhật ứng dụng (OTA)" onClose={() => setOtaSheet(false)}>
        <div className="space-y-3">
          <div className="flex items-center justify-between px-3 py-2.5 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)] text-[13px]">
            <span className="text-[var(--fg-muted)]">Phiên bản mới</span>
            <span className="font-bold text-[var(--accent)]">v{otaInfo?.latestVersion}</span>
          </div>
          <div className="px-3 py-2.5 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)] text-[12.5px] text-[var(--fg)] whitespace-pre-line max-h-48 overflow-y-auto leading-relaxed">
            {otaInfo?.releaseNotes || 'Phiên bản mới với nhiều cải tiến và sửa lỗi.'}
          </div>
          <GlassButton
            variant="primary"
            className="w-full"
            onClick={() => {
              if (otaInfo?.downloadUrl) {
                window.open(otaInfo.downloadUrl, '_blank');
              }
              setOtaSheet(false);
            }}
          >
            <ArrowDownToLine size={16} /> Tải bản cập nhật APK
          </GlassButton>
        </div>
      </Sheet>

      {/* Support Author Sheet */}
      <Sheet open={supportSheet} title="Ủng hộ tác giả" onClose={() => setSupportSheet(false)}>
        <div className="space-y-3">
          <p className="text-[13px] text-[var(--fg-muted)] leading-relaxed">
            Nếu ứng dụng hữu ích, bạn có thể ủng hộ tác giả qua tài khoản dưới đây. Cảm ơn bạn rất nhiều!
          </p>
          <div className="space-y-2">
            <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)]">
              <span className="text-[11px] text-[var(--fg-muted)] block">Ngân hàng</span>
              <span className="text-[13.5px] font-semibold text-[var(--fg)]">Techcombank</span>
            </div>
            <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)]">
              <span className="text-[11px] text-[var(--fg-muted)] block">Chủ tài khoản</span>
              <span className="text-[13.5px] font-semibold text-[var(--fg)]">Tran Minh Loc</span>
            </div>
            <div
              className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl"
              style={{
                background: 'color-mix(in srgb, var(--income) 10%, var(--glass-well))',
                border: '1px solid color-mix(in srgb, var(--income) 28%, transparent)',
              }}
            >
              <div className="min-w-0">
                <span className="text-[11px] font-semibold block" style={{ color: 'var(--income)' }}>Số tài khoản</span>
                <span className="text-[15px] font-extrabold text-[var(--fg)] tabular-nums">4444444790</span>
              </div>
              <GlassButton size="sm" variant="primary" onClick={handleCopyBankAccount}>
                {supportCopied ? <Check size={14} /> : <Copy size={14} />}
                <span>{supportCopied ? 'Đã sao chép' : 'Sao chép'}</span>
              </GlassButton>
            </div>
          </div>
          <p className="text-[11.5px] text-center text-[var(--fg-muted)]">
            Cảm ơn sự ủng hộ của bạn cho LTMsav!
          </p>
        </div>
      </Sheet>

      {/* AI Config Sheet */}
      <Sheet open={aiSheet} title="Cấu hình Gemini AI" onClose={() => setAiSheet(false)}>
        <div className="space-y-3">
          <input
            type="password"
            value={geminiKey}
            onChange={e => setGeminiKey(e.target.value)}
            placeholder="Gemini API Key cá nhân (tùy chọn)"
            className="lg-input"
          />
          <input
            value={serverUrl}
            onChange={e => setServerUrl(e.target.value)}
            placeholder="Custom Server / Worker Proxy URL (tùy chọn)"
            className="lg-input"
          />
          <GlassButton
            variant="primary"
            className="w-full"
            onClick={() => {
              onUpdateSettings({ ...settings, geminiApiKey: geminiKey.trim(), customServerUrl: serverUrl.trim() });
              setAiSheet(false);
              onToast('Đã lưu cấu hình AI.');
            }}
          >
            Lưu cấu hình
          </GlassButton>
        </div>
      </Sheet>

      {/* Category Manager Sheet */}
      <Sheet open={catSheet} title="Quản lý danh mục" onClose={() => setCatSheet(false)}>
        <CategoryManager categories={categories} {...categoryActions} />
      </Sheet>

      {/* Security PIN Sheet */}
      <Sheet open={pinSheet} title="Bảo mật ứng dụng" onClose={() => setPinSheet(false)}>
        <div className="space-y-3">
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pinInput}
            onChange={e => setPinInput(e.target.value.replace(/\D/g, ''))}
            placeholder="Nhập mã PIN (4–6 chữ số)"
            className="lg-input"
          />
          <label className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)] text-[13px] text-[var(--fg)]">
            <span className="inline-flex items-center gap-2 font-medium">
              <Fingerprint size={16} style={{ color: 'var(--accent)' }} />
              Mở khóa bằng vân tay / sinh trắc học
            </span>
            <input
              type="checkbox"
              checked={biometricEnabled}
              onChange={e => setBiometricEnabled(e.target.checked)}
              className="w-4 h-4 accent-[var(--accent)]"
            />
          </label>
          <div className="flex gap-2">
            <GlassButton
              variant="primary"
              className="flex-1"
              onClick={() => {
                if (!/^\d{4,6}$/.test(pinInput)) { onToast('PIN phải gồm 4–6 chữ số.'); return; }
                onUpdateSettings({
                  ...settings,
                  securityEnabled: true,
                  pinCode: pinInput,
                  biometricEnabled,
                });
                setPinSheet(false);
                onToast('Đã lưu cài đặt bảo mật.');
              }}
            >
              {settings.securityEnabled ? 'Lưu bảo mật' : 'Bật khóa PIN'}
            </GlassButton>
            {settings.securityEnabled && (
              <GlassButton
                variant="danger"
                onClick={() => {
                  onUpdateSettings({ ...settings, securityEnabled: false, biometricEnabled: false });
                  setPinSheet(false);
                  onToast('Đã tắt khóa PIN.');
                }}
              >
                Tắt khóa
              </GlassButton>
            )}
          </div>
        </div>
      </Sheet>
    </div>
  );
};
