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
import java.io.OutputStream;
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
}
