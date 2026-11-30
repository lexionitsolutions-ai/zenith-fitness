package com.zenithfitness.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.webkit.CookieManager;
import androidx.core.content.ContextCompat;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class StepTrackingService extends Service implements SensorEventListener {
    private static final String CHANNEL = "zenith_steps";
    private static final int NOTIFICATION = 8000;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService network = Executors.newSingleThreadExecutor();
    private SensorManager sensors;
    private StepStore store;
    private boolean registered;
    private boolean syncing;
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (store.enabled()) { updateNotification(); sync(); handler.postDelayed(this, 30000); }
        }
    };

    static boolean permitted(android.content.Context context) {
        return Build.VERSION.SDK_INT < 29 || ContextCompat.checkSelfPermission(context, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onCreate() {
        super.onCreate();
        store = new StepStore(this);
        sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Daily step counter", NotificationManager.IMPORTANCE_LOW));
        }
    }

    private Notification notification() {
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        return builder.setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("Zenith step counter")
            .setContentText(String.format(java.util.Locale.US, "%,d steps today · Counting every day", store.steps()))
            .setContentIntent(pending).setOngoing(true).setOnlyAlertOnce(true).build();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (!store.enabled() || !permitted(this)) { stopSelf(); return START_NOT_STICKY; }
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIFICATION, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH);
            else startForeground(NOTIFICATION, notification());
            Sensor counter = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
            if (counter == null) { stopSelf(); return START_NOT_STICKY; }
            if (!registered) registered = sensors.registerListener(this, counter, SensorManager.SENSOR_DELAY_NORMAL, 0);
            if (!registered) { stopSelf(); return START_NOT_STICKY; }
            handler.removeCallbacks(tick); handler.post(tick);
            return START_STICKY;
        } catch (SecurityException error) { stopSelf(); return START_NOT_STICKY; }
    }

    private void updateNotification() {
        getSystemService(NotificationManager.class).notify(NOTIFICATION, notification());
    }

    private void sync() {
        if (syncing || store.origin().isEmpty()) return;
        final String origin = store.origin();
        final String member = store.member();
        final String cookie = CookieManager.getInstance().getCookie(origin);
        if (cookie == null || !cookie.contains("zenith_session=")) return;
        try {
            final org.json.JSONObject readings = store.payload(System.currentTimeMillis() - store.lastSyncedAt() > 300000);
            if (readings == null) return;
            final byte[] payload = readings.toString().getBytes(StandardCharsets.UTF_8);
            syncing = true;
            network.execute(() -> {
                HttpURLConnection connection = null;
                try {
                    connection = (HttpURLConnection) new URL(origin + "/api/member/steps").openConnection();
                    connection.setInstanceFollowRedirects(false);
                    connection.setConnectTimeout(10000); connection.setReadTimeout(10000);
                    connection.setRequestMethod("POST"); connection.setDoOutput(true);
                    connection.setRequestProperty("Content-Type", "application/json");
                    connection.setRequestProperty("Cookie", cookie);
                    try (java.io.OutputStream output = connection.getOutputStream()) { output.write(payload); }
                    int status = connection.getResponseCode();
                    if (status == 200 && member.equals(store.member())) store.acknowledge(readings);
                    // Expired/changed sessions need a fresh foreground login. Keep
                    // counting offline, but never transfer readings to another user.
                } catch (Exception ignored) { /* Persisted totals retry on the next tick. */ }
                finally {
                    if (connection != null) connection.disconnect();
                    handler.post(() -> syncing = false);
                }
            });
        } catch (Exception ignored) { /* Retry retained readings. */ }
    }

    @Override public void onSensorChanged(SensorEvent event) { store.record(this, (long) event.values[0], event.timestamp); }
    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (sensors != null) sensors.unregisterListener(this);
        network.shutdownNow();
        super.onDestroy();
    }
}
