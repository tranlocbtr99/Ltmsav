package com.ltmsav.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeBiometricPlugin.class);
        registerPlugin(NativeGoogleAuthPlugin.class);
        registerPlugin(BankCapturePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
