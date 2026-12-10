package com.nikram.central;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;

/** Foreground service that loops the alarm sound and vibration until the user stops it (max 5 min). */
public class AlarmService extends Service {

    static final String CHANNEL_ID = "alarme";
    static final String ACTION_STOP = "com.nikram.central.ALARM_STOP";
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_BODY = "body";
    private static final int NOTIFICATION_ID = 4242;
    private static final long MAX_RING_MS = 5 * 60 * 1000L;

    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable autoStop = this::stopSelf;

    public static void start(Context ctx, String title, String body) {
        Intent i = new Intent(ctx, AlarmService.class);
        i.putExtra(EXTRA_TITLE, title == null ? "Urgente" : title);
        i.putExtra(EXTRA_BODY, body == null ? "" : body);
        try {
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i);
        } catch (Exception e) {
            // Android refused a background start: fall back to a full-screen notification that opens the alarm screen.
            NotificationManager nm = (NotificationManager) ctx.getSystemService(NOTIFICATION_SERVICE);
            ensureChannel(nm);
            nm.notify(NOTIFICATION_ID, buildNotification(ctx, i.getStringExtra(EXTRA_TITLE), i.getStringExtra(EXTRA_BODY)));
        }
    }

    public static void stop(Context ctx) {
        ctx.stopService(new Intent(ctx, AlarmService.class));
        NotificationManager nm = (NotificationManager) ctx.getSystemService(NOTIFICATION_SERVICE);
        nm.cancel(NOTIFICATION_ID);
    }

    static void ensureChannel(NotificationManager nm) {
        if (Build.VERSION.SDK_INT < 26 || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Alarmes urgentes", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Alertas urgentes dos bots com alarme ligado");
        ch.setSound(null, null); // the service plays the sound itself, on the alarm stream
        ch.enableVibration(false);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    static Notification buildNotification(Context ctx, String title, String body) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        Intent screen = new Intent(ctx, AlarmActivity.class)
            .putExtra(EXTRA_TITLE, title).putExtra(EXTRA_BODY, body)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        PendingIntent full = PendingIntent.getActivity(ctx, 1, screen, flags);
        PendingIntent stop = PendingIntent.getService(ctx, 2, new Intent(ctx, AlarmService.class).setAction(ACTION_STOP), flags);
        return new NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setFullScreenIntent(full, true)
            .setContentIntent(full)
            .addAction(0, "Parar alarme", stop)
            .build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        String title = intent != null ? intent.getStringExtra(EXTRA_TITLE) : "Urgente";
        String body = intent != null ? intent.getStringExtra(EXTRA_BODY) : "";
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        ensureChannel(nm);
        Notification n = buildNotification(this, title, body);
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(NOTIFICATION_ID, n);
        ring();
        handler.removeCallbacks(autoStop);
        handler.postDelayed(autoStop, MAX_RING_MS);
        return START_NOT_STICKY;
    }

    private void ring() {
        if (player == null) {
            try {
                Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (uri == null) uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                player = new MediaPlayer();
                player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
                player.setDataSource(this, uri);
                player.setLooping(true);
                player.prepare();
                player.start();
            } catch (Exception e) {
                player = null;
            }
        }
        if (vibrator == null) {
            vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            long[] pattern = {0, 800, 400, 800, 400};
            if (vibrator != null) {
                if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                else vibrator.vibrate(pattern, 0);
            }
        }
        if (wakeLock == null) {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "central:alarm");
            wakeLock.acquire(MAX_RING_MS + 10_000L);
        }
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(autoStop);
        if (player != null) { try { player.stop(); } catch (Exception ignored) { } player.release(); player = null; }
        if (vibrator != null) { vibrator.cancel(); vibrator = null; }
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
