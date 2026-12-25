package com.ltmsav.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;

/**
 * Local reminder BroadcastReceiver for LTMsav v7.0.
 * Delivers daily logging, credit card statement/payment due, and installment reminders offline.
 */
public class ReminderReceiver extends BroadcastReceiver {
    public static final String CHANNEL_ID = "ltmsav_reminders";
    public static final String EXTRA_ID = "reminder_id";
    public static final String EXTRA_TITLE = "reminder_title";
    public static final String EXTRA_BODY = "reminder_body";
    public static final String EXTRA_REPEAT_DAILY = "reminder_repeat_daily";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        int id = intent.getIntExtra(EXTRA_ID, 1001);
        String title = intent.getStringExtra(EXTRA_TITLE);
        String body = intent.getStringExtra(EXTRA_BODY);
        boolean repeatDaily = intent.getBooleanExtra(EXTRA_REPEAT_DAILY, false);
        if (title == null || title.trim().isEmpty()) title = "LTMsav";
        if (body == null || body.trim().isEmpty()) body = "Nhắc nhở tài chính từ LTMsav.";

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                        CHANNEL_ID,
                        "Nhắc nhở LTMsav",
                        NotificationManager.IMPORTANCE_DEFAULT
                );
                channel.setDescription("Nhắc ghi chép thu chi, chốt sao kê thẻ tín dụng và kỳ trả góp.");
                nm.createNotificationChannel(channel);
            }

            Intent launchIntent = new Intent(context, MainActivity.class);
            launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent contentPi = PendingIntent.getActivity(context, id, launchIntent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                    .setSmallIcon(context.getApplicationInfo().icon)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                    .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                    .setContentIntent(contentPi)
                    .setAutoCancel(true);

            try {
                nm.notify(id, builder.build());
            } catch (SecurityException ignored) {
                // POST_NOTIFICATIONS denied on Android 13+
            }
        }

        if (repeatDaily) {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am != null) {
                long nextTrigger = System.currentTimeMillis() + 24L * 60L * 60L * 1000L;
                Intent nextIntent = new Intent(context, ReminderReceiver.class);
                nextIntent.putExtra(EXTRA_ID, id);
                nextIntent.putExtra(EXTRA_TITLE, title);
                nextIntent.putExtra(EXTRA_BODY, body);
                nextIntent.putExtra(EXTRA_REPEAT_DAILY, true);
                int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    piFlags |= PendingIntent.FLAG_IMMUTABLE;
                }
                PendingIntent pi = PendingIntent.getBroadcast(context, id, nextIntent, piFlags);
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextTrigger, pi);
                    } else {
                        am.set(AlarmManager.RTC_WAKEUP, nextTrigger, pi);
                    }
                } catch (Exception ignored) {
                    // Best-effort daily reschedule
                }
            }
        }
    }
}
