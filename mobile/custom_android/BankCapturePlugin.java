package com.ltmsav.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.Window;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

@CapacitorPlugin(
        name = "BankCapture",
        permissions = {
                @Permission(
                        alias = "notifications",
                        strings = { Manifest.permission.POST_NOTIFICATIONS }
                )
        }
)
public class BankCapturePlugin extends Plugin {
    private static final String OTA_PREFS = "ltmsav_ota_prefs";
    private static final String KEY_OTA_VERSION = "version";
    private static final String KEY_OTA_PATH = "filePath";
    private static final String KEY_OTA_SIZE = "fileSize";
    private static final String KEY_OTA_AT = "downloadedAt";
    private static final String ALLOWED_OTA_PREFIX = "https://github.com/tranlocbtr99/Ltmsav/";
    private volatile boolean otaCancelRequested = false;

    private boolean hasNotificationAccess() {
        String flat = Settings.Secure.getString(getContext().getContentResolver(), "enabled_notification_listeners");
        String myService = new ComponentName(getContext(), BankNotificationListenerService.class).flattenToString();
        return flat != null && flat.contains(myService);
    }

    @PluginMethod
    public void isPermissionGranted(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasNotificationAccess());
        call.resolve(ret);
    }

    @PluginMethod
    public void getServiceStatus(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        int queueCount = 0;
        try {
            queueCount = new JSONArray(prefs.getString(BankNotificationListenerService.KEY_QUEUE, "[]")).length();
        } catch (Exception ignored) {}

        JSObject ret = new JSObject();
        ret.put("permissionGranted", hasNotificationAccess());
        ret.put("listenerConnected", prefs.getBoolean(BankNotificationListenerService.KEY_CONNECTED, false));
        ret.put("connectedAt", prefs.getString(BankNotificationListenerService.KEY_CONNECTED_AT, ""));
        ret.put("enabled", prefs.getBoolean(BankNotificationListenerService.KEY_ENABLED, false));
        ret.put("includeSms", prefs.getBoolean(BankNotificationListenerService.KEY_INCLUDE_SMS, true));
        ret.put("queueCount", queueCount);
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationAccessSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(BankNotificationListenerService.KEY_ENABLED, enabled).apply();
        call.resolve();
    }

    @PluginMethod
    public void setIncludeSms(PluginCall call) {
        boolean includeSms = call.getBoolean("includeSms", true);
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(BankNotificationListenerService.KEY_INCLUDE_SMS, includeSms).apply();
        call.resolve();
    }

    @PluginMethod
    public void setWhitelist(PluginCall call) {
        JSArray arr = call.getArray("packages", new JSArray());
        Set<String> set = new HashSet<>();
        try {
            for (int i = 0; i < arr.length(); i++) {
                String p = arr.getString(i);
                if (p != null && !p.trim().isEmpty()) set.add(p.trim());
            }
        } catch (Exception ignored) {}
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putStringSet(BankNotificationListenerService.KEY_WHITELIST, set).apply();
        call.resolve();
    }

    @PluginMethod
    public void drainPendingNotifications(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(BankNotificationListenerService.KEY_QUEUE, "[]");
        prefs.edit().putString(BankNotificationListenerService.KEY_QUEUE, "[]").apply();
        JSObject ret = new JSObject();
        try {
            ret.put("items", new JSArray(new JSONArray(raw).toString()));
        } catch (Exception e) {
            ret.put("items", new JSArray());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getDebugLog(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(BankNotificationListenerService.KEY_DEBUG_LOG, "[]");
        JSObject ret = new JSObject();
        try {
            ret.put("items", new JSArray(new JSONArray(raw).toString()));
        } catch (Exception e) {
            ret.put("items", new JSArray());
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void clearDebugLog(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(BankNotificationListenerService.KEY_DEBUG_LOG, "[]").apply();
        call.resolve();
    }

    @PluginMethod
    public void getPendingSharedImage(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        String b64 = prefs.getString(BankNotificationListenerService.KEY_SHARED_IMAGE_B64, null);
        JSObject ret = new JSObject();
        if (b64 == null || b64.isEmpty()) {
            ret.put("imageBase64", JSObject.NULL);
        } else {
            ret.put("imageBase64", b64);
            ret.put("mimeType", prefs.getString(BankNotificationListenerService.KEY_SHARED_IMAGE_MIME, "image/jpeg"));
            ret.put("receivedAt", prefs.getString(BankNotificationListenerService.KEY_SHARED_IMAGE_AT, ""));
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void clearPendingSharedImage(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(BankNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .remove(BankNotificationListenerService.KEY_SHARED_IMAGE_B64)
                .remove(BankNotificationListenerService.KEY_SHARED_IMAGE_MIME)
                .remove(BankNotificationListenerService.KEY_SHARED_IMAGE_AT)
                .apply();
        call.resolve();
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject ret = new JSObject();
            ret.put("granted", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
            call.resolve(ret);
            return;
        }
        if (getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleReminder(PluginCall call) {
        int id = call.getInt("id", 1001);
        String title = call.getString("title", "LTMsav");
        String body = call.getString("body", "Nhắc nhở từ LTMsav");
        Double triggerDouble = call.getDouble("triggerAtMillis");
        boolean repeatDaily = call.getBoolean("repeatDaily", false);
        if (triggerDouble == null || triggerDouble <= 0) {
            call.reject("Invalid triggerAtMillis");
            return;
        }
        long triggerAtMillis = triggerDouble.longValue();

        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            call.reject("AlarmManager unavailable");
            return;
        }

        Intent intent = new Intent(getContext(), ReminderReceiver.class);
        intent.putExtra(ReminderReceiver.EXTRA_ID, id);
        intent.putExtra(ReminderReceiver.EXTRA_TITLE, title);
        intent.putExtra(ReminderReceiver.EXTRA_BODY, body);
        intent.putExtra(ReminderReceiver.EXTRA_REPEAT_DAILY, repeatDaily);

        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getBroadcast(getContext(), id, intent, piFlags);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            }
            JSObject ret = new JSObject();
            ret.put("scheduled", true);
            ret.put("id", id);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to schedule reminder: " + e.getMessage());
        }
    }

    @PluginMethod
    public void cancelReminder(PluginCall call) {
        int id = call.getInt("id", 1001);
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            Intent intent = new Intent(getContext(), ReminderReceiver.class);
            int piFlags = PendingIntent.FLAG_NO_CREATE;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(getContext(), id, intent, piFlags);
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        }
        call.resolve();
    }

    /**
     * Native JSON backup exporter for Android WebView (fixes silent <a download> failure).
     * Saves directly to Downloads/LTMsav/ on Android 10+ via MediaStore, and opens Share sheet as option.
     */
    @PluginMethod
    public void exportJsonBackup(PluginCall call) {
        String filename = call.getString("filename", "LTMsav_Backup.json");
        String content = call.getString("content", "");
        boolean share = call.getBoolean("share", false);
        if (content == null || content.isEmpty()) {
            call.reject("Empty backup content");
            return;
        }
        try {
            byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
            String savedPath = "";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/LTMsav");
                Uri uri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("Failed to create backup file in Downloads/LTMsav");
                    return;
                }
                try (OutputStream os = getContext().getContentResolver().openOutputStream(uri)) {
                    if (os == null) {
                        call.reject("Failed to open output stream for backup file");
                        return;
                    }
                    os.write(bytes);
                    os.flush();
                }
                savedPath = "Download/LTMsav/" + filename;
                if (share) {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("application/json");
                    send.putExtra(Intent.EXTRA_STREAM, uri);
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    Intent chooser = Intent.createChooser(send, "Lưu / Chia sẻ sao lưu LTMsav");
                    chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(chooser);
                }
            } else {
                File dir = new File(getContext().getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS), "LTMsav");
                if (!dir.exists()) dir.mkdirs();
                File f = new File(dir, filename);
                try (FileOutputStream fos = new FileOutputStream(f)) {
                    fos.write(bytes);
                    fos.flush();
                }
                savedPath = f.getAbsolutePath();
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("path", savedPath);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Export failed: " + e.getMessage());
        }
    }

    /**
     * Sync Android status bar & navigation bar icon contrast with app Light/Dark mode.
     */
    @PluginMethod
    public void setSystemBarsTheme(PluginCall call) {
        boolean isDark = call.getBoolean("isDark", false);
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            if (window != null) {
                WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(window, window.getDecorView());
                ctrl.setAppearanceLightStatusBars(!isDark);
                ctrl.setAppearanceLightNavigationBars(!isDark);
            }
            call.resolve();
        });
    }

    private void emitOtaProgress(String status, String version, int percent, long downloadedBytes, long totalBytes, String filePath, String error) {
        JSObject data = new JSObject();
        data.put("status", status);
        data.put("version", version);
        data.put("percent", percent);
        data.put("downloadedBytes", downloadedBytes);
        data.put("totalBytes", totalBytes);
        if (filePath != null && !filePath.isEmpty()) data.put("filePath", filePath);
        if (error != null && !error.isEmpty()) data.put("error", error);
        notifyListeners("otaDownloadProgress", data);
    }

    @PluginMethod
    public void downloadOtaApk(PluginCall call) {
        String urlStr = call.getString("url", "");
        String version = call.getString("version", "").replaceAll("[^0-9A-Za-z._-]", "");
        if (urlStr == null || !urlStr.startsWith(ALLOWED_OTA_PREFIX)) {
            call.reject("URL cập nhật không hợp lệ.");
            return;
        }
        if (version.isEmpty()) {
            call.reject("Thiếu số phiên bản cập nhật.");
            return;
        }

        otaCancelRequested = false;
        JSObject started = new JSObject();
        started.put("started", true);
        call.resolve(started);

        new Thread(() -> {
            File otaDir = new File(getContext().getCacheDir(), "ota");
            if (!otaDir.exists()) otaDir.mkdirs();
            File partFile = new File(otaDir, "LTMsav_" + version + ".apk.part");
            File finalFile = new File(otaDir, "LTMsav_" + version + ".apk");
            if (partFile.exists()) partFile.delete();

            HttpURLConnection conn = null;
            try {
                String currentUrl = urlStr;
                int responseCode = -1;
                for (int hop = 0; hop < 6; hop++) {
                    URL u = new URL(currentUrl);
                    conn = (HttpURLConnection) u.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "LTMsav-Updater");
                    responseCode = conn.getResponseCode();
                    if (responseCode == HttpURLConnection.HTTP_MOVED_PERM
                            || responseCode == HttpURLConnection.HTTP_MOVED_TEMP
                            || responseCode == HttpURLConnection.HTTP_SEE_OTHER
                            || responseCode == 307
                            || responseCode == 308) {
                        String nextLoc = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (nextLoc == null || nextLoc.isEmpty()) {
                            throw new Exception("Redirect thiếu Location header");
                        }
                        currentUrl = new URL(u, nextLoc).toString();
                        continue;
                    }
                    break;
                }

                if (responseCode != HttpURLConnection.HTTP_OK) {
                    throw new Exception("Máy chủ trả về HTTP " + responseCode);
                }

                long totalBytes = Math.max(0L, (long) conn.getContentLength());
                long downloadedBytes = 0;
                long lastEmitMs = 0;
                byte[] buffer = new byte[16384];

                emitOtaProgress("downloading", version, 0, 0, Math.max(0, totalBytes), null, null);

                try (InputStream is = conn.getInputStream(); FileOutputStream fos = new FileOutputStream(partFile)) {
                    int n;
                    while ((n = is.read(buffer)) != -1) {
                        if (otaCancelRequested) {
                            fos.close();
                            partFile.delete();
                            emitOtaProgress("cancelled", version, 0, downloadedBytes, Math.max(0, totalBytes), null, null);
                            return;
                        }
                        fos.write(buffer, 0, n);
                        downloadedBytes += n;
                        long now = System.currentTimeMillis();
                        if (now - lastEmitMs >= 150) {
                            lastEmitMs = now;
                            int pct = totalBytes > 0 ? (int) Math.min(99, (downloadedBytes * 100L) / totalBytes) : 0;
                            emitOtaProgress("downloading", version, pct, downloadedBytes, Math.max(0, totalBytes), null, null);
                        }
                    }
                    fos.flush();
                }

                if (downloadedBytes < 100_000L) {
                    partFile.delete();
                    throw new Exception("Tệp APK tải về quá nhỏ hoặc bị lỗi.");
                }
                if (finalFile.exists()) finalFile.delete();
                if (!partFile.renameTo(finalFile)) {
                    throw new Exception("Không thể lưu tệp APK vào bộ nhớ đệm.");
                }

                // Clean older OTA APK files
                File[] oldFiles = otaDir.listFiles();
                if (oldFiles != null) {
                    for (File f : oldFiles) {
                        if (!f.getAbsolutePath().equals(finalFile.getAbsolutePath())) {
                            f.delete();
                        }
                    }
                }

                SharedPreferences prefs = getContext().getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE);
                prefs.edit()
                        .putString(KEY_OTA_VERSION, version)
                        .putString(KEY_OTA_PATH, finalFile.getAbsolutePath())
                        .putLong(KEY_OTA_SIZE, finalFile.length())
                        .putString(KEY_OTA_AT, String.valueOf(System.currentTimeMillis()))
                        .apply();

                emitOtaProgress("ready", version, 100, finalFile.length(), finalFile.length(), finalFile.getAbsolutePath(), null);
            } catch (Exception e) {
                if (partFile.exists()) partFile.delete();
                emitOtaProgress("error", version, 0, 0, 0, null, e.getMessage() != null ? e.getMessage() : "Tải cập nhật thất bại");
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @PluginMethod
    public void cancelOtaDownload(PluginCall call) {
        otaCancelRequested = true;
        call.resolve();
    }

    @PluginMethod
    public void getDownloadedOta(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE);
        String version = prefs.getString(KEY_OTA_VERSION, null);
        String path = prefs.getString(KEY_OTA_PATH, null);
        long size = prefs.getLong(KEY_OTA_SIZE, 0);
        String at = prefs.getString(KEY_OTA_AT, "");
        JSObject ret = new JSObject();
        if (version != null && path != null) {
            File f = new File(path);
            if (f.exists() && f.length() > 100_000L) {
                ret.put("version", version);
                ret.put("filePath", path);
                ret.put("fileSize", f.length() > 0 ? f.length() : size);
                ret.put("downloadedAt", at);
                call.resolve(ret);
                return;
            }
        }
        ret.put("version", JSObject.NULL);
        call.resolve(ret);
    }

    @PluginMethod
    public void installDownloadedOta(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE);
        String path = prefs.getString(KEY_OTA_PATH, null);
        if (path == null) {
            call.reject("Chưa có tệp APK đã tải về.");
            return;
        }
        File apkFile = new File(path);
        if (!apkFile.exists() || apkFile.length() < 100_000L) {
            call.reject("Tệp APK đã bị xóa hoặc không hợp lệ. Vui lòng tải lại.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getContext().getPackageManager().canRequestPackageInstalls()) {
            Intent permIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
            );
            permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(permIntent);
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("needsUnknownSourcesPermission", true);
            call.resolve(ret);
            return;
        }

        try {
            Uri apkUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    apkFile
            );
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(installIntent);

            JSObject ret = new JSObject();
            ret.put("started", true);
            ret.put("needsUnknownSourcesPermission", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Không thể mở trình cài đặt Android: " + e.getMessage());
        }
    }

    @PluginMethod
    public void clearDownloadedOta(PluginCall call) {
        File otaDir = new File(getContext().getCacheDir(), "ota");
        if (otaDir.exists()) {
            File[] files = otaDir.listFiles();
            if (files != null) {
                for (File f : files) f.delete();
            }
        }
        getContext().getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        call.resolve();
    }
}
