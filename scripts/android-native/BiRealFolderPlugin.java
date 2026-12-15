package com.maihaidang.binovelstudio;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import androidx.documentfile.provider.DocumentFile;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Native Android SAF Real System Folder Picker (v241).
 * Mở trực tiếp trình chọn/tạo thư mục thật của hệ điều hành Android (ACTION_OPEN_DOCUMENT_TREE),
 * lưu quyền đọc/ghi bền vững và ghi tệp thật hiện rõ trong ứng dụng Tệp / My Files.
 */
@CapacitorPlugin(name = "BiRealFolder")
public class BiRealFolderPlugin extends Plugin {
    private static final String PREFS_NAME = "bi_real_folder_prefs";
    private static final String KEY_TREE_URI = "saved_tree_uri";
    private static final String KEY_FOLDER_NAME = "saved_folder_name";

    @PluginMethod
    public void pickSystemFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION |
            Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION |
            Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
        );
        startActivityForResult(call, intent, "onFolderPicked");
    }

    @ActivityCallback
    private void onFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.resolve(new JSObject().put("ok", false).put("cancelled", true));
            return;
        }
        Uri treeUri = result.getData().getData();
        if (treeUri == null) {
            call.resolve(new JSObject().put("ok", false).put("reason", "NO_URI"));
            return;
        }
        Context ctx = getContext();
        try {
            int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            ctx.getContentResolver().takePersistableUriPermission(treeUri, flags);
        } catch (Exception ignored) {}

        DocumentFile root = DocumentFile.fromTreeUri(ctx, treeUri);
        String folderName = (root != null && root.getName() != null) ? root.getName() : "BiNovelStudio";

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(KEY_TREE_URI, treeUri.toString())
            .putString(KEY_FOLDER_NAME, folderName)
            .apply();

        JSObject out = new JSObject();
        out.put("ok", true);
        out.put("treeUri", treeUri.toString());
        out.put("folderName", folderName);
        call.resolve(out);
    }

    @PluginMethod
    public void getSavedTree(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String uriStr = prefs.getString(KEY_TREE_URI, "");
        String name = prefs.getString(KEY_FOLDER_NAME, "");
        boolean valid = false;
        if (uriStr != null && !uriStr.isEmpty()) {
            try {
                DocumentFile root = DocumentFile.fromTreeUri(ctx, Uri.parse(uriStr));
                valid = (root != null && root.exists() && root.canWrite());
            } catch (Exception ignored) {}
        }
        JSObject out = new JSObject();
        out.put("ok", valid);
        out.put("treeUri", valid ? uriStr : "");
        out.put("folderName", valid ? name : "");
        call.resolve(out);
    }

    @PluginMethod
    public void writeFileToTree(PluginCall call) {
        String uriStr = call.getString("treeUri", "");
        String relPath = call.getString("relativePath", "");
        String content = call.getString("content", "");
        String mime = call.getString("mimeType", "application/json");
        if (uriStr == null || uriStr.isEmpty() || relPath == null || relPath.isEmpty()) {
            call.reject("Thiếu treeUri hoặc relativePath");
            return;
        }
        try {
            Context ctx = getContext();
            DocumentFile cur = DocumentFile.fromTreeUri(ctx, Uri.parse(uriStr));
            if (cur == null || !cur.canWrite()) {
                call.reject("Không có quyền ghi vào thư mục đã chọn");
                return;
            }
            String[] parts = relPath.replace("\\", "/").split("/");
            for (int i = 0; i < parts.length - 1; i++) {
                String seg = parts[i].trim();
                if (seg.isEmpty()) continue;
                DocumentFile next = cur.findFile(seg);
                if (next == null || !next.isDirectory()) {
                    next = cur.createDirectory(seg);
                }
                if (next == null) {
                    call.reject("Không thể tạo thư mục con: " + seg);
                    return;
                }
                cur = next;
            }
            String fileName = parts[parts.length - 1].trim();
            DocumentFile target = cur.findFile(fileName);
            if (target == null) {
                target = cur.createFile(mime, fileName);
            }
            if (target == null) {
                call.reject("Không thể tạo tệp: " + fileName);
                return;
            }
            try (OutputStream os = ctx.getContentResolver().openOutputStream(target.getUri(), "wt")) {
                if (os == null) {
                    call.reject("Không mở được luồng ghi tệp");
                    return;
                }
                os.write(content.getBytes(StandardCharsets.UTF_8));
                os.flush();
            }
            call.resolve(new JSObject().put("ok", true).put("uri", target.getUri().toString()));
        } catch (Exception ex) {
            call.reject("Lỗi ghi tệp thật: " + ex.getMessage());
        }
    }
}
