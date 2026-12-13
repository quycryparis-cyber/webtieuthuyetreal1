package com.maihaidang.binovelstudio;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.os.*;
import androidx.core.app.NotificationCompat;

public class BiBackgroundService extends Service {
    public static final String CHANNEL_ID = "bi_novel_bg_channel";
    public static final int NOTIF_ID = 55237;
    public static final String ACTION_START = "com.maihaidang.binovelstudio.BG_START";
    public static final String ACTION_UPDATE = "com.maihaidang.binovelstudio.BG_UPDATE";
    public static final String ACTION_STOP = "com.maihaidang.binovelstudio.BG_STOP";
    public static volatile boolean isRunning = false;
    private PowerManager.WakeLock wakeLock;

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Bi Novel Background Tasks", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            releaseWakeLock();
            isRunning = false;
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        Notification notif = buildNotification(
            title != null ? title : "Bi Novel Studio",
            body != null ? body : "Đang xử lý tác vụ nền...",
            intent.getIntExtra("progress", 0),
            intent.getIntExtra("max", 100),
            intent.getBooleanExtra("indeterminate", false)
        );
        if (!isRunning || ACTION_START.equals(intent.getAction())) {
            acquireWakeLock();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                int fgsType = ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC | ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
                startForeground(NOTIF_ID, notif, fgsType);
            } else {
                startForeground(NOTIF_ID, notif);
            }
            isRunning = true;
        } else {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIF_ID, notif);
        }
        return START_NOT_STICKY;
    }

    private Notification buildNotification(String title, String body, int progress, int max, boolean indet) {
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent contentPi = launch != null ? PendingIntent.getActivity(this, 0, launch, piFlags) : null;
        PendingIntent stopPi = PendingIntent.getService(this, 1, new Intent(this, BiBackgroundService.class).setAction(ACTION_STOP), piFlags);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title).setContentText(body).setSmallIcon(android.R.drawable.stat_sys_download)
            .setOngoing(true).setOnlyAlertOnce(true).setSilent(true).setPriority(NotificationCompat.PRIORITY_LOW)
            .setProgress(max, progress, indet).setContentIntent(contentPi)
            .addAction(android.R.drawable.ic_media_pause, "Dừng", stopPi).build();
    }

    private void acquireWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) return;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "BiNovelStudio::BgTaskWakeLock");
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire(60L * 60L * 1000L);
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try { wakeLock.release(); } catch (Exception ignored) {}
        }
        wakeLock = null;
    }

    @Override
    public void onDestroy() { releaseWakeLock(); isRunning = false; super.onDestroy(); }
    @Override
    public IBinder onBind(Intent intent) { return null; }
}
