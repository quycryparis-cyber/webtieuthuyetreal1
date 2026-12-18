#!/usr/bin/env node
/**
 * ============================================================================
 * 🤖 PATCH ANDROID NATIVE FOREGROUND SERVICE INTO CAPACITOR PROJECT (v237)
 * (scripts/patch-android-bg-service.mjs)
 * ============================================================================
 * Tích hợp 0 phụ thuộc npm bên thứ 3 vào `android/` sinh động trong CI:
 *   1. Chép `BiBackgroundService.java` & `BiBackgroundPlugin.java` vào gói Java.
 *   2. Đăng ký `registerPlugin(BiBackgroundPlugin.class)` trong `MainActivity.java`.
 *   3. Bổ sung quyền Android 12–15 (`FOREGROUND_SERVICE`, `DATA_SYNC`,
 *      `MEDIA_PLAYBACK`, `POST_NOTIFICATIONS`, `WAKE_LOCK`) và thẻ `<service>`.
 * ============================================================================
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ANDROID_ROOT = path.resolve(process.argv[2] || path.join(ROOT, 'android'));
const JAVA_PKG_DIR = path.join(ANDROID_ROOT, 'app', 'src', 'main', 'java', 'com', 'maihaidang', 'binovelstudio');
const MANIFEST_PATH = path.join(ANDROID_ROOT, 'app', 'src', 'main', 'AndroidManifest.xml');
const SRC_DIR = path.join(__dirname, 'android-native');

if (!fs.existsSync(ANDROID_ROOT)) {
  console.error(`[patch-android-bg] Missing android directory: ${ANDROID_ROOT}`);
  process.exit(1);
}

fs.mkdirSync(JAVA_PKG_DIR, { recursive: true });
for (const file of [
  'BiBackgroundService.java',
  'BiBackgroundPlugin.java',
  'BiRealFolderPlugin.java',
  'BiNativePermissionsBridge.java',
]) {
  const src = path.join(SRC_DIR, file);
  const dst = path.join(JAVA_PKG_DIR, file);
  if (!fs.existsSync(src)) {
    console.error(`[patch-android-bg] Missing source Java file: ${src}`);
    process.exit(1);
  }
  fs.copyFileSync(src, dst);
}

// Ensure androidx.documentfile dependency exists in android/app/build.gradle for BiRealFolderPlugin
const appGradlePath = path.join(ANDROID_ROOT, 'app', 'build.gradle');
if (fs.existsSync(appGradlePath)) {
  let gradleText = fs.readFileSync(appGradlePath, 'utf8');
  if (!gradleText.includes('androidx.documentfile:documentfile')) {
    gradleText = gradleText.replace(
      /dependencies\s*\{/,
      'dependencies {\n    implementation "androidx.documentfile:documentfile:1.0.1"'
    );
    fs.writeFileSync(appGradlePath, gradleText, 'utf8');
  }
}

// Register BiBackgroundPlugin + BiRealFolderPlugin + BiNativePermissionsBridge in MainActivity.java
const mainActPath = path.join(JAVA_PKG_DIR, 'MainActivity.java');
if (fs.existsSync(mainActPath)) {
  let java = fs.readFileSync(mainActPath, 'utf8');
  if (!java.includes('import android.os.Bundle;')) {
    java = java.replace(
      /import com\.getcapacitor\.BridgeActivity;/,
      'import android.os.Bundle;\nimport com.getcapacitor.BridgeActivity;'
    );
  }
  const regLines = [
    'registerPlugin(BiBackgroundPlugin.class);',
    'registerPlugin(BiRealFolderPlugin.class);',
    'registerPlugin(BiNativePermissionsBridge.class);',
  ];
  if (!java.includes('onCreate(Bundle savedInstanceState)')) {
    java = java.replace(
      /public class MainActivity extends BridgeActivity\s*\{/,
      `public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(Bundle savedInstanceState) {\n        ${regLines.join('\n        ')}\n        super.onCreate(savedInstanceState);\n    }`
    );
  } else {
    for (const rl of regLines) {
      if (!java.includes(rl)) {
        java = java.replace(/super\.onCreate\(savedInstanceState\);/, `${rl}\n        super.onCreate(savedInstanceState);`);
      }
    }
  }
  fs.writeFileSync(mainActPath, java, 'utf8');
}

// Patch AndroidManifest.xml with Foreground Service permissions + <service> declaration
if (!fs.existsSync(MANIFEST_PATH)) {
  console.error(`[patch-android-bg] Missing AndroidManifest.xml: ${MANIFEST_PATH}`);
  process.exit(1);
}

let xml = fs.readFileSync(MANIFEST_PATH, 'utf8');
const requiredPerms = [
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.CAMERA',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
  'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.WAKE_LOCK',
];
let permBlock = '';
for (const p of requiredPerms) {
  if (!xml.includes(p)) {
    permBlock += `    <uses-permission android:name="${p}" />\n`;
  }
}
if (permBlock) {
  xml = xml.replace('<application', `${permBlock}    <application`);
}

if (!xml.includes('BiBackgroundService')) {
  const serviceTag =
    '        <service\n' +
    '            android:name=".BiBackgroundService"\n' +
    '            android:enabled="true"\n' +
    '            android:exported="false"\n' +
    '            android:foregroundServiceType="dataSync|mediaPlayback" />\n';
  xml = xml.replace('</application>', `${serviceTag}    </application>`);
}

fs.writeFileSync(MANIFEST_PATH, xml, 'utf8');
console.log('[patch-android-bg] Patched BiBackgroundService + BiBackgroundPlugin + AndroidManifest.xml (SDK 34 FGS) successfully.');
