package com.ltmsav.app;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;

/**
 * Play-safe NotificationListenerService for LTMsav v7.0.
 * Reads ONLY push notifications from whitelisted Vietnamese banking & e-wallet apps
 * (plus optional SMS messaging apps via NotificationListenerService — no READ_SMS, no AccessibilityService).
 * Stores items in a local bounded queue and keeps a 20-item debug ring buffer on-device.
 */
public class BankNotificationListenerService extends NotificationListenerService {
    public static final String PREFS_NAME = "ltmsav_bank_capture";
    public static final String KEY_QUEUE = "pending_notifications_json";
    public static final String KEY_ENABLED = "capture_enabled";
    public static final String KEY_INCLUDE_SMS = "include_sms";
    public static final String KEY_WHITELIST = "package_whitelist";
    public static final String KEY_DEBUG_LOG = "debug_log_json";
    public static final String KEY_CONNECTED = "listener_connected";
    public static final String KEY_CONNECTED_AT = "listener_connected_at";
    public static final String KEY_SHARED_IMAGE_B64 = "pending_shared_image_b64";
    public static final String KEY_SHARED_IMAGE_MIME = "pending_shared_image_mime";
    public static final String KEY_SHARED_IMAGE_AT = "pending_shared_image_at";

    private static final int MAX_QUEUE = 100;
    private static final int MAX_DEBUG_LOG = 20;

    public static final Set<String> DEFAULT_PACKAGES = new HashSet<>(Arrays.asList(
            "com.VCB", "com.vietinbank.ipay", "com.vnpay.bidv", "com.vnpay.Agribank3g",
            "com.mbmobile", "vn.com.techcombank.bb.app", "com.vnpay.vpbankonline",
            "com.tpb.mb.gprsandroid", "mobile.acb.com.vn", "com.sacombank.ewallet",
            "com.vnpay.sacombank", "com.vnpay.hdbank", "com.vib.myvib2",
            "vn.shb.mbanking", "vn.com.ocb.awe", "vn.com.msb.smartBanking",
            "com.vnpay.EximBankOmni", "vn.com.lpb.lienviet24h", "vn.com.seabank.mb1",
            "xyz.be.cake", "io.lifestyle.plus", "vn.tnex.consumer",
            "com.shinhan.global.vn.bank", "com.namabank.openbanking",
            "com.mservice.momotransfer", "vn.com.vng.zalopay",
            "com.beeasy.toppay", "com.vnpay.vnpayapp",
            "com.bplus.vtpay", "com.vnpt.vnptpay"
    ));

    public static final Set<String> SMS_PACKAGES = new HashSet<>(Arrays.asList(
            "com.google.android.apps.messaging",
            "com.samsung.android.messaging",
            "com.android.mms"
    ));

    private static String nowIsoUtc(long timeMs) {
        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        iso.setTimeZone(TimeZone.getTimeZone("UTC"));
        return iso.format(new Date(timeMs));
    }

    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putBoolean(KEY_CONNECTED, true)
                .putString(KEY_CONNECTED_AT, nowIsoUtc(System.currentTimeMillis()))
                .apply();
    }

    @Override
    public void onListenerDisconnected() {
        super.onListenerDisconnected();
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_CONNECTED, false).apply();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                requestRebind(new ComponentName(this, BankNotificationListenerService.class));
            } catch (Exception ignored) {
                // Best-effort rebind on OEMs that aggressively unbind listeners
            }
        }
    }

    private void appendDebugLog(SharedPreferences prefs, String pkg, String title, String text, String receivedAt, boolean queued) {
        try {
            String raw = prefs.getString(KEY_DEBUG_LOG, "[]");
            JSONArray arr = new JSONArray(raw);
            JSONObject item = new JSONObject();
            item.put("packageName", pkg);
            item.put("title", title.length() > 120 ? title.substring(0, 120) : title);
            item.put("text", text.length() > 240 ? text.substring(0, 240) : text);
            item.put("receivedAt", receivedAt);
            item.put("queued", queued);

            JSONArray next = new JSONArray();
            next.put(item);
            for (int i = 0; i < arr.length() && i < MAX_DEBUG_LOG - 1; i++) {
                next.put(arr.get(i));
            }
            prefs.edit().putString(KEY_DEBUG_LOG, next.toString()).apply();
        } catch (Exception ignored) {
            // Never crash notification listener service
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_ENABLED, false)) return;

        String pkg = sbn.getPackageName();
        if (pkg == null) return;

        Set<String> storedWhitelist = prefs.getStringSet(KEY_WHITELIST, null);
        Set<String> effectiveWhitelist = new HashSet<>(DEFAULT_PACKAGES);
        if (storedWhitelist != null && !storedWhitelist.isEmpty()) {
            effectiveWhitelist = new HashSet<>(storedWhitelist);
        }
        boolean isBankApp = effectiveWhitelist.contains(pkg);
        boolean includeSms = prefs.getBoolean(KEY_INCLUDE_SMS, true);
        boolean isSmsApp = includeSms && SMS_PACKAGES.contains(pkg);
        if (!isBankApp && !isSmsApp) return;

        Notification notification = sbn.getNotification();
        if (notification == null || (notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;

        Bundle extras = notification.extras;
        if (extras == null) return;
        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (textCs == null || textCs.length() == 0) {
            textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
        }
        String title = titleCs != null ? titleCs.toString().trim() : "";
        String text = textCs != null ? textCs.toString().trim() : "";
        if (text.isEmpty() && title.isEmpty()) return;

        String receivedAt = nowIsoUtc(sbn.getPostTime());

        // For SMS apps, avoid logging/queuing unrelated personal messages unless they resemble bank alerts
        if (isSmsApp && !isBankApp) {
            String combined = (title + " " + text).toLowerCase(Locale.ROOT);
            boolean looksLikeBank = combined.contains("vnd") || combined.contains("sd:") || combined.contains("so du")
                    || combined.contains("số dư") || combined.contains("tk ") || combined.contains("gd:")
                    || combined.contains("vietcombank") || combined.contains("mbbank") || combined.contains("techcombank")
                    || combined.contains("bidv") || combined.contains("vietinbank") || combined.contains("acb")
                    || combined.contains("vpbank") || combined.contains("tpbank") || combined.contains("sacombank")
                    || combined.contains("agribank") || combined.contains("momo") || combined.contains("zalopay");
            if (!looksLikeBank) return;
        }

        try {
            JSONObject entry = new JSONObject();
            entry.put("packageName", pkg);
            entry.put("title", title);
            entry.put("text", text);
            entry.put("receivedAt", receivedAt);

            String raw = prefs.getString(KEY_QUEUE, "[]");
            JSONArray arr = new JSONArray(raw);
            JSONArray next = new JSONArray();
            next.put(entry);
            for (int i = 0; i < arr.length() && i < MAX_QUEUE - 1; i++) {
                next.put(arr.get(i));
            }
            prefs.edit().putString(KEY_QUEUE, next.toString()).apply();
            appendDebugLog(prefs, pkg, title, text, receivedAt, true);
        } catch (Exception ignored) {
            appendDebugLog(prefs, pkg, title, text, receivedAt, false);
        }
    }
}
