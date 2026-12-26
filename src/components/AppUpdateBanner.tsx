import React, { useState } from 'react';
import { AppUpdateInfo, OtaDownloadState } from '../services/updateManager';
import { ArrowDownToLine, CheckCircle2, Download, X } from 'lucide-react';

interface AppUpdateBannerProps {
  updateInfo: AppUpdateInfo | null;
  otaState: OtaDownloadState;
  onOpenOtaModal: () => void;
  onInstallNow: () => void;
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({
  updateInfo,
  otaState,
  onOpenOtaModal,
  onInstallNow,
}) => {
  const [isDismissed, setIsDismissed] = useState(false);

  const isDownloading = otaState.status === 'downloading';
  const isReady = otaState.status === 'ready';
  const hasUpdate = Boolean(updateInfo?.isUpdateAvailable);

  if (!isDownloading && !isReady && (!hasUpdate || isDismissed)) {
    return null;
  }

  const versionLabel = otaState.version || updateInfo?.latestVersion || '';

  const toneColor = isReady ? 'var(--income)' : 'var(--accent)';

  return (
    <div className="mb-3">
      <div
        className="sm-paper-card p-3 text-xs flex items-center justify-between gap-2.5"
        style={{
          borderColor: `color-mix(in srgb, ${toneColor} 34%, transparent)`,
        }}
      >
        <button
          type="button"
          onClick={onOpenOtaModal}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
        >
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border"
            style={{
              background: `color-mix(in srgb, ${toneColor} 13%, transparent)`,
              borderColor: `color-mix(in srgb, ${toneColor} 28%, transparent)`,
              color: toneColor,
            }}
          >
            {isReady ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : isDownloading ? (
              <Download className="w-4 h-4 animate-bounce" />
            ) : (
              <ArrowDownToLine className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-bold text-[var(--fg)] truncate flex items-center gap-1.5">
              <span className="sm-seal-dot" style={{ background: toneColor }} aria-hidden="true" />
              <span className="truncate">
                {isReady
                  ? `Đã tải sẵn LTMsav v${versionLabel}`
                  : isDownloading
                    ? `Đang tải v${versionLabel} · ${otaState.percent}%`
                    : `Đã có phiên bản mới v${versionLabel}`}
              </span>
            </div>
            {isDownloading ? (
              <div className="fg-ota-track mt-1.5">
                <div
                  className="fg-ota-progress"
                  style={{ width: `${Math.max(4, otaState.percent)}%` }}
                />
              </div>
            ) : (
              <p className="text-[11px] text-[var(--fg-muted)] truncate mt-0.5">
                {isReady
                  ? 'Chạm "Cài đặt ngay" hoặc để cài đặt sau'
                  : 'Chạm để xem "Có gì mới" & tải ngay trong app'}
              </p>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {isReady ? (
            <button
              type="button"
              onClick={onInstallNow}
              className="px-3 py-1.5 font-bold rounded-full text-[11.5px] active:scale-95 whitespace-nowrap shadow-sm border"
              style={{
                background: 'color-mix(in srgb, var(--income) 16%, transparent)',
                borderColor: 'color-mix(in srgb, var(--income) 40%, transparent)',
                color: 'var(--income)',
              }}
            >
              Cài đặt ngay
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenOtaModal}
              className="px-3 py-1.5 font-bold rounded-full text-[11.5px] active:scale-95 whitespace-nowrap shadow-sm"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              {isDownloading ? 'Chi tiết' : 'Xem & Tải'}
            </button>
          )}
          {!isDownloading && !isReady && (
            <button
              type="button"
              onClick={() => setIsDismissed(true)}
              className="p-1 rounded-full text-[var(--fg-muted)] hover:text-[var(--fg)]"
              aria-label="Ẩn thông báo cập nhật"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
