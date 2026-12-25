package com.ltmsav.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

public class MainActivity extends BridgeActivity {
    private static final int MAX_SHARED_IMAGE_DIM = 1024;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeBiometricPlugin.class);
        registerPlugin(NativeGoogleAuthPlugin.class);
        registerPlugin(BankCapturePlugin.class);
        super.onCreate(savedInstanceState);
        handleShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (!Intent.ACTION_SEND.equals(action) || type == null || !type.startsWith("image/")) {
            return;
        }
        Uri imageUri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (imageUri == null) return;

        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            try (InputStream is = getContentResolver().openInputStream(imageUri)) {
                if (is == null) return;
                BitmapFactory.decodeStream(is, null, bounds);
            }

            int sampleSize = 1;
            int maxSide = Math.max(bounds.outWidth, bounds.outHeight);
            while (maxSide / sampleSize > MAX_SHARED_IMAGE_DIM) {
                sampleSize *= 2;
            }

            BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
            decodeOpts.inSampleSize = sampleSize;
            Bitmap bitmap;
            try (InputStream is = getContentResolver().openInputStream(imageUri)) {
                if (is == null) return;
                bitmap = BitmapFactory.decodeStream(is, null, decodeOpts);
            }
            if (bitmap == null) return;

            int w = bitmap.getWidth();
            int h = bitmap.getHeight();
            if (Math.max(w, h) > MAX_SHARED_IMAGE_DIM) {
                float scale = (float) MAX_SHARED_IMAGE_DIM / (float) Math.max(w, h);
                bitmap = Bitmap.createScaledBitmap(bitmap, Math.round(w * scale), Math.round(h * scale), true);
            }

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 80, out);
            String b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);

            SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
            iso.setTimeZone(TimeZone.getTimeZone("UTC"));

            SharedPreferences prefs = getSharedPreferences(BankNotificationListenerService.PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit()
                    .putString(BankNotificationListenerService.KEY_SHARED_IMAGE_B64, b64)
                    .putString(BankNotificationListenerService.KEY_SHARED_IMAGE_MIME, "image/jpeg")
                    .putString(BankNotificationListenerService.KEY_SHARED_IMAGE_AT, iso.format(new Date()))
                    .apply();
            bitmap.recycle();
        } catch (Exception ignored) {
            // Never crash app startup on malformed share intent
        }
    }
}
