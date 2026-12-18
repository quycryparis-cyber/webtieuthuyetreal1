package com.maihaidang.binovelstudio;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.view.Window;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.List;

/**
 * Cầu nối Quyền Hệ Điều Hành Android Gốc & Khung Màn Hình Chuẩn (v247):
 *  1. Tự động bật WindowCompat.setDecorFitsSystemWindows(window, true) + thanh trạng thái #09090B
 *     để thanh đồng hồ/pin Android 12–15 không che lấp Header và Cổng kết nối.
 *  2. Gắn mã định danh User-Agent "BiNovelStudioAPK/247 BNS_FITS_WINDOWS_1" để Web nhận diện tức thì.
 *  3. Mở rộng BridgeWebChromeClient xử lý xin quyền Android thật cho Vị trí (GPS), Máy ảnh (ĐăngScammer)
 *     và Micro (Giọng Đăng) ngay khi trang web yêu cầu.
 */
@CapacitorPlugin(
    name = "BiNativePermissions",
    permissions = {
        @Permission(
            strings = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            },
            alias = "location"
        ),
        @Permission(
            strings = { Manifest.permission.CAMERA },
            alias = "camera"
        ),
        @Permission(
            strings = { Manifest.permission.RECORD_AUDIO },
            alias = "microphone"
        )
    }
)
public class BiNativePermissionsBridge extends Plugin {
    private static final int REQ_WEBVIEW_GEO = 7247;
    private static final int REQ_WEBVIEW_MEDIA = 7248;

    @Override
    public void load() {
        super.load();
        final Activity activity = getActivity();
        final Bridge bridge = getBridge();
        if (activity == null || bridge == null) return;

        activity.runOnUiThread(() -> {
            try {
                Window window = activity.getWindow();
                if (window != null) {
                    WindowCompat.setDecorFitsSystemWindows(window, true);
                    window.setStatusBarColor(Color.parseColor("#09090B"));
                    window.setNavigationBarColor(Color.parseColor("#09090B"));
                }
            } catch (Exception ignored) {}

            try {
                WebView webView = bridge.getWebView();
                if (webView != null) {
                    WebSettings settings = webView.getSettings();
                    settings.setGeolocationEnabled(true);
                    settings.setDomStorageEnabled(true);
                    settings.setDatabaseEnabled(true);
                    settings.setMediaPlaybackRequiresUserGesture(false);
                    String curUa = settings.getUserAgentString();
                    if (curUa != null && !curUa.contains("BiNovelStudioAPK/")) {
                        settings.setUserAgentString(curUa + " BiNovelStudioAPK/247 BNS_FITS_WINDOWS_1");
                    }

                    webView.setWebChromeClient(new BridgeWebChromeClient(bridge) {
                        @Override
                        public void onGeolocationPermissionsShowPrompt(
                            final String origin,
                            final GeolocationPermissions.Callback callback
                        ) {
                            Context ctx = bridge.getContext();
                            boolean hasFine = ContextCompat.checkSelfPermission(
                                ctx, Manifest.permission.ACCESS_FINE_LOCATION
                            ) == PackageManager.PERMISSION_GRANTED;
                            boolean hasCoarse = ContextCompat.checkSelfPermission(
                                ctx, Manifest.permission.ACCESS_COARSE_LOCATION
                            ) == PackageManager.PERMISSION_GRANTED;
                            if (hasFine || hasCoarse) {
                                callback.invoke(origin, true, false);
                                return;
                            }
                            Activity act = bridge.getActivity();
                            if (act != null) {
                                ActivityCompat.requestPermissions(
                                    act,
                                    new String[] {
                                        Manifest.permission.ACCESS_FINE_LOCATION,
                                        Manifest.permission.ACCESS_COARSE_LOCATION
                                    },
                                    REQ_WEBVIEW_GEO
                                );
                                webView.postDelayed(() -> {
                                    boolean grantedNow =
                                        ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                                        ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                                    callback.invoke(origin, grantedNow, false);
                                }, 1800);
                            } else {
                                super.onGeolocationPermissionsShowPrompt(origin, callback);
                            }
                        }

                        @Override
                        public void onPermissionRequest(final PermissionRequest request) {
                            Context ctx = bridge.getContext();
                            String[] resources = request.getResources();
                            List<String> missingOsPerms = new ArrayList<>();
                            if (resources != null) {
                                for (String res : resources) {
                                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) {
                                        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                                            missingOsPerms.add(Manifest.permission.CAMERA);
                                        }
                                    } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                                        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                                            missingOsPerms.add(Manifest.permission.RECORD_AUDIO);
                                        }
                                    }
                                }
                            }
                            if (missingOsPerms.isEmpty()) {
                                request.grant(resources);
                                return;
                            }
                            Activity act = bridge.getActivity();
                            if (act != null) {
                                ActivityCompat.requestPermissions(
                                    act,
                                    missingOsPerms.toArray(new String[0]),
                                    REQ_WEBVIEW_MEDIA
                                );
                                webView.postDelayed(() -> {
                                    boolean allGranted = true;
                                    for (String p : missingOsPerms) {
                                        if (ContextCompat.checkSelfPermission(ctx, p) != PackageManager.PERMISSION_GRANTED) {
                                            allGranted = false;
                                            break;
                                        }
                                    }
                                    if (allGranted) {
                                        request.grant(resources);
                                    } else {
                                        request.deny();
                                    }
                                }, 1800);
                            } else {
                                super.onPermissionRequest(request);
                            }
                        }
                    });
                }
            } catch (Exception ignored) {}
        });
    }

    @PluginMethod
    public void requestRuntimePermission(PluginCall call) {
        String type = call.getString("type", "location");
        String alias = "location";
        if ("camera".equalsIgnoreCase(type)) alias = "camera";
        else if ("microphone".equalsIgnoreCase(type) || "audio".equalsIgnoreCase(type)) alias = "microphone";

        if (getPermissionState(alias) == PermissionState.GRANTED) {
            call.resolve(new JSObject().put("ok", true).put("granted", true).put("alias", alias));
            return;
        }
        call.getData().put("_targetAlias", alias);
        requestPermissionForAlias(alias, call, "onRuntimePermCallback");
    }

    @PermissionCallback
    private void onRuntimePermCallback(PluginCall call) {
        if (call == null) return;
        String alias = call.getData().optString("_targetAlias", "location");
        boolean granted = getPermissionState(alias) == PermissionState.GRANTED;
        call.resolve(new JSObject().put("ok", true).put("granted", granted).put("alias", alias));
    }
}
