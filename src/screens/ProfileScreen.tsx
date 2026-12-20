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
} from 'lucide-react';
import { AppSettings, Category, CategoryActions } from '../types';
import { CloudProfileSection } from '../components/CloudProfileSection';
import { CategoryManager } from '../components/CategoryManager';
import { GlassButton, GlassPanel, Row, SectionLabel, Sheet } from '../ui/glass';
import release from '../../release.json';

interface ProfileScreenProps extends CategoryActions {
  settings: AppSettings;
  categories: Category[];
  isDark: boolean;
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
  isDark,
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

  const [geminiKey, setGeminiKey] = useState(settings.geminiApiKey || '');
  const [serverUrl, setServerUrl] = useState(settings.customServerUrl || '');
  const [pinInput, setPinInput] = useState(settings.pinCode || '');
  const [biometricEnabled, setBiometricEnabled] = useState(!!settings.biometricEnabled);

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

      {/* HyperTheme VN-style Glass Identity Card */}
      <GlassPanel padded className="flex items-center gap-3.5">
        <img
          src="/logo.png"
          alt="LTMsav"
          className="w-13 h-13 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-control)] p-1.5"
        />
        <div className="min-w-0 flex-1">
          <div className="text-[18px] font-bold text-[var(--fg)] truncate">
            {settings.userProfile?.displayName || 'LTMsav Personal'}
          </div>
          <div className="text-[12px] text-[var(--fg-muted)]">
            v{release.versionName} · Offline-first · Schema v8
          </div>
        </div>
      </GlassPanel>

      {/* LTMsav Cloud (D1 1-latest-backup + E2E AES-GCM-256) */}
      <CloudProfileSection
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        onGetBackupJson={onGetBackupJson}
        onRestoreBackupJson={onImportBackup}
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
        <GlassPanel divided>
          <Row
            onClick={onToggleTheme}
            icon={isDark ? <Sun size={18} style={{ color: 'var(--warning)' }} /> : <Moon size={18} style={{ color: 'var(--accent-2)' }} />}
            title="Giao diện Liquid Glass"
            subtitle={isDark ? 'Chế độ tối (Dark Glass)' : 'Chế độ sáng (Clear Light Glass)'}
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
