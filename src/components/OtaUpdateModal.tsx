import React from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  Clock,
  Sparkles,
  Download,
  X,
  AlertTriangle,
  PackageCheck,
} from 'lucide-react';
import { APP_CHANGELOG } from '../data/changelog';
import { AppUpdateInfo, OtaDownloadState, formatBytesMb } from '../services/updateManager';
import { GlassButton, Sheet } from '../ui/glass';

interface OtaUpdateModalProps {
  open: boolean;
  whatsNewOnly?: boolean;
  currentVersion: string;
  updateInfo: AppUpdateInfo | null;
  otaState: OtaDownloadState;
  onClose: () => void;
  onStartDownload: () => void;
  onCancelDownload: () => void;
  onInstallNow: () => void;
  onInstallLater: () => void;
}

export const OtaUpdateModal: React.FC<OtaUpdateModalProps> = ({
  open,
  whatsNewOnly = false,
  currentVersion,
  updateInfo,
  otaState,
  onClose,
  onStartDownload,
  onCancelDownload,
  onInstallNow,
  onInstallLater,
}) => {
  const showUpdateFlow =
    !whatsNewOnly && (Boolean(updateInfo?.isUpdateAvailable) || otaState.status === 'downloading' || otaState.status === 'ready');
  const targetVersion = otaState.version || updateInfo?.latestVersion || currentVersion;
  const totalBytes = otaState.totalBytes || updateInfo?.assetSize || 0;

  return (
    <Sheet
      open={open}
      title={showUpdateFlow ? `Cập nhật LTMsav v${targetVersion}` : 'Có gì mới trên LTMsav'}
      onClose={onClose}
    >
      <div className="space-y-3.5">
        {showUpdateFlow ? (
          <>
            {/* Version transition pill */}
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)] text-[13px]">
              <div className="flex items-center gap-2 font-bold tabular-nums min-w-0">
                <span className="sm-seal sm-seal-gold" aria-hidden="true">新</span>
                <span className="text-[var(--fg-muted)]">v{currentVersion}</span>
                <span className="text-[var(--fg-faint)]">→</span>
                <span style={{ color: 'var(--accent)' }}>v{targetVersion}</span>
              </div>
              {totalBytes > 0 && (
                <span className="sm-badge tabular-nums shrink-0">
                  {formatBytesMb(totalBytes)}
                </span>
              )}
            </div>

            {/* Download Progress State */}
            {otaState.status === 'downloading' && (
              <div className="rounded-2xl p-3.5 bg-[var(--glass-well)] border border-[var(--glass-border-outer)] space-y-2.5">
                <div className="flex items-center justify-between text-[12.5px] font-bold">
                  <span className="inline-flex items-center gap-1.5 text-[var(--fg)]">
                    <Download size={14} style={{ color: 'var(--accent)' }} className="animate-bounce" />
                    Đang tải gói cập nhật...
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--accent)' }}>
                    {otaState.percent}%
                  </span>
                </div>
                <div className="fg-ota-track">
                  <div
                    className="fg-ota-progress"
                    style={{ width: `${Math.max(4, otaState.percent)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--fg-muted)] tabular-nums">
                  <span>
                    {formatBytesMb(otaState.downloadedBytes)} / {formatBytesMb(totalBytes)}
                  </span>
                  <button
                    type="button"
                    onClick={onCancelDownload}
                    className="inline-flex items-center gap-1 font-bold text-[var(--expense)]"
                  >
                    <X size={12} /> Hủy tải
                  </button>
                </div>
              </div>
            )}

            {/* Downloaded & Ready State */}
            {otaState.status === 'ready' && (
              <div
                className="rounded-2xl p-3.5 border space-y-2"
                style={{
                  background: 'color-mix(in srgb, var(--income) 11%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--income) 32%, transparent)',
                }}
              >
                <div className="flex items-center gap-2 text-[13px] font-extrabold" style={{ color: 'var(--income)' }}>
                  <PackageCheck size={17} />
                  <span>Đã tải xong LTMsav v{targetVersion}!</span>
                </div>
                <p className="text-[12px] text-[var(--fg-muted)] leading-relaxed">
                  Gói cài đặt đã được lưu an toàn trên máy. Bạn có thể cài đè ngay (giữ nguyên toàn bộ dữ liệu) hoặc để cài đặt sau.
                </p>
              </div>
            )}

            {/* Error State */}
            {otaState.status === 'error' && (
              <div
                className="rounded-2xl p-3 border flex items-start gap-2 text-[12px]"
                style={{
                  background: 'color-mix(in srgb, var(--expense) 10%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--expense) 30%, transparent)',
                  color: 'var(--expense)',
                }}
              >
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{otaState.error || 'Tải cập nhật thất bại. Vui lòng thử lại.'}</span>
              </div>
            )}

            <div className="sm-divider" aria-hidden="true" />

            {/* What's New Preview */}
            <div className="space-y-1.5">
              <p className="text-[12px] font-bold uppercase tracking-wider text-[var(--fg-muted)] inline-flex items-center gap-1.5">
                <Sparkles size={12} style={{ color: 'var(--accent)' }} /> Có gì mới
              </p>
              <div className="px-3.5 py-3 rounded-2xl bg-[var(--glass-well)] border border-[var(--glass-border-outer)] text-[12.5px] text-[var(--fg)] whitespace-pre-line max-h-48 overflow-y-auto leading-relaxed">
                {updateInfo?.releaseNotes ||
                  APP_CHANGELOG.find(c => c.version === targetVersion)?.highlights.map(h => `• ${h}`).join('\n') ||
                  'Cải tiến hiệu năng, giao diện và sửa lỗi.'}
              </div>
            </div>

            {/* Action Buttons */}
            {otaState.status === 'ready' ? (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <GlassButton onClick={onInstallLater} className="w-full">
                  <Clock size={15} /> Để cài đặt sau
                </GlassButton>
                <GlassButton variant="primary" onClick={onInstallNow} className="w-full">
                  <CheckCircle2 size={15} /> Cài đặt ngay
                </GlassButton>
              </div>
            ) : otaState.status === 'downloading' ? (
              <GlassButton onClick={onClose} className="w-full">
                Thu gọn (tải nền trong app)
              </GlassButton>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <GlassButton onClick={onClose} className="w-full">
                  Để sau
                </GlassButton>
                <GlassButton variant="primary" onClick={onStartDownload} className="w-full">
                  <ArrowDownToLine size={15} /> Tải về ngay
                </GlassButton>
              </div>
            )}
          </>
        ) : (
          /* Always-available What's New Changelog History */
          <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-0.5">
            {APP_CHANGELOG.map((entry, idx) => (
              <div
                key={entry.version}
                className="rounded-2xl p-3.5 bg-[var(--glass-well)] border border-[var(--glass-border-outer)] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-extrabold text-[var(--fg)] tabular-nums">
                      v{entry.version}
                    </span>
                    {idx === 0 && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                        style={{
                          background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
                          color: 'var(--accent-fg)',
                        }}
                      >
                        Mới nhất
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-[var(--fg-muted)] tabular-nums">
                    {entry.date}
                  </span>
                </div>
                <p className="text-[12.5px] font-bold text-[var(--fg)]">{entry.title}</p>
                <ul className="space-y-1 text-[12px] text-[var(--fg-muted)] leading-relaxed list-disc pl-4">
                  {entry.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            ))}
            <GlassButton variant="primary" className="w-full" onClick={onClose}>
              Đã hiểu
            </GlassButton>
          </div>
        )}
      </div>
    </Sheet>
  );
};
