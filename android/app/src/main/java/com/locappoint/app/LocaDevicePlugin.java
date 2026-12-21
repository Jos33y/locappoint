package com.locappoint.app;

import android.content.Intent;
import android.content.pm.InstallSourceInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// 1.0.8: what the web app needs to know about this phone. Where the app was installed from (Google Play
// updates it itself, so the website's update notice stays quiet), who made the phone (Tecno, Infinix and
// itel stop apps in the background to save battery), and a way into the app's own settings page.
@CapacitorPlugin(name = "LocaDevice")
public class LocaDevicePlugin extends Plugin {

    @PluginMethod
    public void info(PluginCall call) {
        JSObject out = new JSObject();
        String from = null;
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                InstallSourceInfo source = pm.getInstallSourceInfo(pkg);
                from = source.getInstallingPackageName();
            } else {
                from = pm.getInstallerPackageName(pkg);
            }
        } catch (Exception ignored) {
            // Unknown source: treated as the website.
        }
        out.put("installer", from == null ? "" : from);
        out.put("maker", Build.MANUFACTURER == null ? "" : Build.MANUFACTURER);
        out.put("brand", Build.BRAND == null ? "" : Build.BRAND);
        call.resolve(out);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open the app's settings", e);
        }
    }
}
