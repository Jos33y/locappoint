package com.locappoint.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 1.0.8: our own plugin, registered before the bridge starts.
        registerPlugin(LocaDevicePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
