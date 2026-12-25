import { Capacitor } from '@capacitor/core';
import {
  clearNativeDownloadedOta,
  getNativeDownloadedOta,
  installNativeDownloadedOta,
  startNativeOtaDownload,
  subscribeNativeOtaProgress,
} from './bankCaptureBridge';

export interface AppUpdateInfo {
  isUpdateAvailable: boolean;
  latestVersion: string;
  currentVersion: string;
  releaseNotes: string;
  downloadUrl?: string;
  publishedAt?: string;
  assetSize?: number;
  tagName?: string;
}

export interface OtaDownloadState {
  status: 'idle' | 'downloading' | 'ready' | 'error';
  version: string;
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  filePath?: string;
  error?: string;
}

export const IDLE_OTA_STATE: OtaDownloadState = {
  status: 'idle',
  version: '',
  percent: 0,
  downloadedBytes: 0,
  totalBytes: 0,
};

const WEB_OTA_CACHE_KEY = 'ltmsav_ota_ready_v1';

export function formatBytesMb(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '—';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * So sánh 2 chuỗi phiên bản semver (hỗ trợ cả 3 hoặc 4 đoạn như 1.0.0.3 vs 1.0.0.2).
 * Trả về: > 0 nếu v1 > v2, < 0 nếu v1 < v2, = 0 nếu bằng nhau.
 */
export function compareSemver(v1: string, v2: string): number {
  const clean1 = v1.replace(/^v/i, '').trim();
  const clean2 = v2.replace(/^v/i, '').trim();
  const p1 = clean1.split('.').map(n => parseInt(n, 10) || 0);
  const p2 = clean2.split('.').map(n => parseInt(n, 10) || 0);

  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    const num1 = p1[i] || 0;
    const num2 = p2[i] || 0;
    if (num1 > num2) return 1;
    if (num1 < num2) return -1;
  }
  return 0;
}

export async function checkAppUpdate(currentVersion: string): Promise<AppUpdateInfo> {
  const repo = 'tranlocbtr99/Ltmsav';
  const url = `https://api.github.com/repos/${repo}/releases/latest`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);

    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/vnd.github.v3+json' },
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      return {
        isUpdateAvailable: false,
        latestVersion: currentVersion,
        currentVersion,
        releaseNotes: 'Không thể kiểm tra cập nhật lúc này.',
      };
    }

    const data = await res.json();
    const tagName = data.tag_name || data.name || currentVersion;
    const latestVersion = String(tagName).replace(/^v/i, '');
    const releaseNotes = data.body || 'Phiên bản mới với nhiều cải tiến và sửa lỗi.';

    let downloadUrl = data.html_url;
    let assetSize: number | undefined;
    if (Array.isArray(data.assets) && data.assets.length > 0) {
      const apkAsset = data.assets.find((a: any) => a.name && a.name.endsWith('.apk'));
      if (apkAsset && apkAsset.browser_download_url) {
        downloadUrl = apkAsset.browser_download_url;
        if (typeof apkAsset.size === 'number') assetSize = apkAsset.size;
      }
    }

    return {
      isUpdateAvailable: compareSemver(latestVersion, currentVersion) > 0,
      latestVersion,
      currentVersion,
      releaseNotes,
      downloadUrl,
      publishedAt: data.published_at,
      assetSize,
      tagName,
    };
  } catch {
    return {
      isUpdateAvailable: false,
      latestVersion: currentVersion,
      currentVersion,
      releaseNotes: 'Không có kết nối mạng hoặc server không phản hồi.',
    };
  }
}

export async function getCachedOtaState(currentVersion: string): Promise<OtaDownloadState | null> {
  if (Capacitor.isNativePlatform()) {
    const native = await getNativeDownloadedOta();
    if (!native?.version) return null;
    if (compareSemver(native.version, currentVersion) <= 0) {
      await clearNativeDownloadedOta();
      return null;
    }
    return {
      status: 'ready',
      version: native.version,
      percent: 100,
      downloadedBytes: native.fileSize || 0,
      totalBytes: native.fileSize || 0,
      filePath: native.filePath,
    };
  }

  try {
    const raw = localStorage.getItem(WEB_OTA_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OtaDownloadState;
    if (!parsed.version || compareSemver(parsed.version, currentVersion) <= 0) {
      localStorage.removeItem(WEB_OTA_CACHE_KEY);
      return null;
    }
    return { ...parsed, status: 'ready', percent: 100 };
  } catch {
    return null;
  }
}

export async function startOtaDownload(
  info: AppUpdateInfo,
  onProgress: (state: OtaDownloadState) => void
): Promise<() => void> {
  const url = info.downloadUrl || '';
  const version = info.latestVersion;

  if (!url) {
    onProgress({
      status: 'error',
      version,
      percent: 0,
      downloadedBytes: 0,
      totalBytes: info.assetSize || 0,
      error: 'Không tìm thấy đường dẫn tải APK.',
    });
    return () => {};
  }

  if (Capacitor.isNativePlatform()) {
    const unsub = await subscribeNativeOtaProgress((data) => {
      if (data.status === 'cancelled') {
        onProgress({ ...IDLE_OTA_STATE });
        unsub?.();
        return;
      }
      onProgress({
        status: data.status,
        version: data.version || version,
        percent: data.percent || 0,
        downloadedBytes: data.downloadedBytes || 0,
        totalBytes: data.totalBytes || info.assetSize || 0,
        filePath: data.filePath,
        error: data.error,
      });
      if (data.status === 'ready' || data.status === 'error') {
        unsub?.();
      }
    });

    try {
      onProgress({
        status: 'downloading',
        version,
        percent: 0,
        downloadedBytes: 0,
        totalBytes: info.assetSize || 0,
      });
      await startNativeOtaDownload(url, version);
    } catch (err: any) {
      unsub?.();
      onProgress({
        status: 'error',
        version,
        percent: 0,
        downloadedBytes: 0,
        totalBytes: info.assetSize || 0,
        error: err?.message || 'Không thể bắt đầu tải cập nhật.',
      });
    }
    return () => {
      unsub?.();
    };
  }

  // Web/PWA fallback: attempt streaming fetch or open download directly
  const abortCtrl = new AbortController();
  onProgress({
    status: 'downloading',
    version,
    percent: 15,
    downloadedBytes: 0,
    totalBytes: info.assetSize || 0,
  });

  try {
    const res = await fetch(url, { signal: abortCtrl.signal });
    if (!res.ok || !res.body) throw new Error('CORS or stream unavailable');
    const total = Number(res.headers.get('content-length')) || info.assetSize || 0;
    const reader = res.body.getReader();
    const chunks: BlobPart[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        const pct = total > 0 ? Math.min(99, Math.round((loaded * 100) / total)) : 50;
        onProgress({
          status: 'downloading',
          version,
          percent: pct,
          downloadedBytes: loaded,
          totalBytes: total,
        });
      }
    }

    const blob = new Blob(chunks, { type: 'application/vnd.android.package-archive' });
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = `LTMsav_${version}.apk`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(objUrl), 4000);

    const readyState: OtaDownloadState = {
      status: 'ready',
      version,
      percent: 100,
      downloadedBytes: loaded,
      totalBytes: total || loaded,
    };
    localStorage.setItem(WEB_OTA_CACHE_KEY, JSON.stringify(readyState));
    onProgress(readyState);
  } catch {
    if (abortCtrl.signal.aborted) {
      onProgress({ ...IDLE_OTA_STATE });
      return () => {};
    }
    window.open(url, '_blank');
    const readyState: OtaDownloadState = {
      status: 'ready',
      version,
      percent: 100,
      downloadedBytes: info.assetSize || 0,
      totalBytes: info.assetSize || 0,
    };
    onProgress(readyState);
  }

  return () => {
    abortCtrl.abort();
  };
}

export async function triggerOtaInstall(
  downloadUrl?: string
): Promise<{ started: boolean; needsPermission?: boolean; message?: string }> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await installNativeDownloadedOta();
      if (res.needsUnknownSourcesPermission) {
        return {
          started: false,
          needsPermission: true,
          message: 'Hãy bật "Cho phép từ nguồn này" cho LTMsav rồi bấm Cài đặt ngay lần nữa.',
        };
      }
      return { started: !!res.started };
    } catch (err: any) {
      return {
        started: false,
        message: err?.message || 'Không thể mở trình cài đặt APK.',
      };
    }
  }
  if (downloadUrl) {
    window.open(downloadUrl, '_blank');
    return { started: true, message: 'Đang mở tệp APK để cài đặt.' };
  }
  return { started: false, message: 'Chỉ hỗ trợ cài đặt trực tiếp trên Android APK.' };
}
