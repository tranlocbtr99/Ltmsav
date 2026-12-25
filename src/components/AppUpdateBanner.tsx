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

  return (
    <div className="mb-3">
      <div
        className="p-3 rounded-2xl text-white shadow-lg text-xs flex items-center justify-between gap-2.5"
        style={{
          background: isReady
            ? 'linear-gradient(135deg, #047857, #059669)'
            : 'linear-gradient(135deg, var(--accent), var(--accent-2))',
        }}
      >
        <button
          type="button"
          onClick={onOpenOtaModal}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
        >
          <div className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
            {isReady ? (
              <CheckCircle2 className="w-4 h-4 text-white" />
            ) : isDownloading ? (
              <Download className="w-4 h-4 text-white animate-bounce" />
            ) : (
              <ArrowDownToLine className="w-4 h-4 text-white" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-bold truncate">
              {isReady
                ? `Đã tải sẵn LTMsav v${versionLabel}`
                : isDownloading
                  ? `Đang tải v${versionLabel} · ${otaState.percent}%`
                  : `Đã có phiên bản mới v${versionLabel}`}
            </div>
            {isDownloading ? (
              <div className="h-1.5 rounded-full bg-white/25 overflow-hidden mt-1">
                <div
                  className="h-full rounded-full bg-white transition-all duration-150"
                  style={{ width: `${Math.max(4, otaState.percent)}%` }}
                />
              </div>
            ) : (
              <p className="text-[11px] text-white/85 truncate mt-0.5">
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
              className="px-3 py-1.5 bg-white text-emerald-700 font-bold rounded-xl text-[11.5px] active:scale-95 whitespace-nowrap shadow-sm"
            >
              Cài đặt ngay
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenOtaModal}
              className="px-3 py-1.5 bg-white text-blue-700 font-bold rounded-xl text-[11.5px] active:scale-95 whitespace-nowrap shadow-sm"
            >
              {isDownloading ? 'Chi tiết' : 'Xem & Tải'}
            </button>
          )}
          {!isDownloading && !isReady && (
            <button
              type="button"
              onClick={() => setIsDismissed(true)}
              className="p-1 rounded-full text-white/75 hover:text-white"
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
