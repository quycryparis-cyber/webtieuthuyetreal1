package com.maihaidang.binovelstudio;

import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BiBackground")
public class BiBackgroundPlugin extends Plugin {
    @PluginMethod
    public void startService(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, BiBackgroundService.class).setAction(BiBackgroundService.ACTION_START);
        intent.putExtra("title", call.getString("title", "Bi Novel Studio"));
        intent.putExtra("body", call.getString("body", "Đang chạy tác vụ nền..."));
        intent.putExtra("progress", call.getInt("progress", 0));
        intent.putExtra("max", call.getInt("max", 100));
        intent.putExtra("indeterminate", call.getBoolean("indeterminate", false));
        ContextCompat.startForegroundService(ctx, intent);
        if (getActivity() != null && getBridge() != null && getBridge().getWebView() != null) {
            getActivity().runOnUiThread(() -> getBridge().getWebView().resumeTimers());
        }
        call.resolve(new JSObject().put("ok", true).put("running", true));
    }

    @PluginMethod
    public void updateProgress(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, BiBackgroundService.class).setAction(BiBackgroundService.ACTION_UPDATE);
        intent.putExtra("title", call.getString("title", "Bi Novel Studio"));
        intent.putExtra("body", call.getString("body", ""));
        intent.putExtra("progress", call.getInt("progress", 0));
        intent.putExtra("max", call.getInt("max", 100));
        ctx.startService(intent);
        call.resolve(new JSObject().put("ok", true));
    }

    @PluginMethod
    public void stopService(PluginCall call) {
        Context ctx = getContext();
        ctx.startService(new Intent(ctx, BiBackgroundService.class).setAction(BiBackgroundService.ACTION_STOP));
        call.resolve(new JSObject().put("ok", true).put("running", false));
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(new JSObject().put("running", BiBackgroundService.isRunning));
    }
}
