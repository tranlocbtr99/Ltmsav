package com.ltmsav.app;

import android.content.ComponentName;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

@CapacitorPlugin(name = "BankCapture")
public class BankCapturePlugin extends Plugin {
    @PluginMethod
    public void isPermissionGranted(PluginCall call) {
        String flat = Settings.Secure.getString(getContext().getContentResolver(), "enabled_notification_listeners");
        String myService = new ComponentName(getContext(), BankNotificationListenerService.class).flattenToString();
        boolean granted = flat != null && flat.contains(myService);
        JSObject ret = new JSObject();
        ret.put("granted", granted);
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
