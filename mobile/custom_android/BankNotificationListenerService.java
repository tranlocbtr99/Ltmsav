package com.ltmsav.app;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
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
 * Play-safe NotificationListenerService for LTMsav.
 * Reads ONLY push notifications from whitelisted Vietnamese banking & e-wallet apps
 * (no READ_SMS, no AccessibilityService). Stores items in a local bounded queue.
 */
public class BankNotificationListenerService extends NotificationListenerService {
    public static final String PREFS_NAME = "ltmsav_bank_capture";
    public static final String KEY_QUEUE = "pending_notifications_json";
    public static final String KEY_ENABLED = "capture_enabled";
    public static final String KEY_WHITELIST = "package_whitelist";
    private static final int MAX_QUEUE = 100;

    public static final Set<String> DEFAULT_PACKAGES = new HashSet<>(Arrays.asList(
            "com.VCB", "com.vietinbank.ipay", "com.vnpay.bidv", "com.vnpay.Agribank3g",
            "com.mbmobile", "vn.com.techcombank.bb.app", "com.vnpay.vpbankonline",
            "com.tpb.mb.gprsandroid", "mobile.acb.com.vn", "com.sacombank.ewallet",
            "com.vnpay.hdbank", "com.vib.myvib2", "vn.shb.mbanking", "vn.com.ocb.awe",
            "vn.com.msb.smartBanking", "com.vnpay.EximBankOmni", "vn.com.lpb.lienviet24h",
            "vn.com.seabank.mb1", "xyz.be.cake", "io.lifestyle.plus",
            "com.mservice.momotransfer", "vn.com.vng.zalopay"
    ));

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (!prefs.getBoolean(KEY_ENABLED, false)) return;

        String pkg = sbn.getPackageName();
        Set<String> whitelist = prefs.getStringSet(KEY_WHITELIST, DEFAULT_PACKAGES);
        if (pkg == null || whitelist == null || !whitelist.contains(pkg)) return;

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
        if (text.isEmpty()) return;

        try {
            SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
            iso.setTimeZone(TimeZone.getTimeZone("UTC"));

            JSONObject entry = new JSONObject();
            entry.put("packageName", pkg);
            entry.put("title", title);
            entry.put("text", text);
            entry.put("receivedAt", iso.format(new Date(sbn.getPostTime())));

            String raw = prefs.getString(KEY_QUEUE, "[]");
            JSONArray arr = new JSONArray(raw);
            JSONArray next = new JSONArray();
            next.put(entry);
            for (int i = 0; i < arr.length() && i < MAX_QUEUE - 1; i++) {
                next.put(arr.get(i));
            }
            prefs.edit().putString(KEY_QUEUE, next.toString()).apply();
        } catch (Exception ignored) {
            // Never crash notification listener service
        }
    }
}
