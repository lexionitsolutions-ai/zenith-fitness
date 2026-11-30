package com.zenithfitness.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.provider.Settings;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

final class StepStore {
    private static final Object LOCK = new Object();
    private final SharedPreferences prefs;
    StepStore(Context context) { prefs = context.getSharedPreferences("zenith_steps", Context.MODE_PRIVATE); }
    static String day(long millis) {
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        format.setTimeZone(TimeZone.getTimeZone("Asia/Kolkata"));
        return format.format(new Date(millis));
    }
    synchronized void configure(String memberId, String origin) {
      synchronized (LOCK) {
        if (!memberId.equals(prefs.getString("member", ""))) prefs.edit().clear().commit();
        prefs.edit().putString("member", memberId).putString("origin", origin).putBoolean("enabled", true).commit();
      }
    }
    void stop() { synchronized (LOCK) { prefs.edit().clear().commit(); } }
    boolean enabled() { return prefs.getBoolean("enabled", false); }
    String origin() { return prefs.getString("origin", ""); }
    String member() { return prefs.getString("member", ""); }
    int steps() { return prefs.getInt("day:" + day(System.currentTimeMillis()), 0); }
    long lastSyncedAt() { return prefs.getLong("lastSyncedAt", 0); }
    void synced(long at) { prefs.edit().putLong("lastSyncedAt", at).apply(); }

    synchronized void record(Context context, long counter, long eventNanos) {
      synchronized (LOCK) {
        if (!enabled()) return;
        int boot = Settings.Global.getInt(context.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
        long previous = prefs.getLong("counter", -1);
        long previousEvent = prefs.getLong("eventNanos", -1);
        if (boot == prefs.getInt("boot", -2) && eventNanos <= previousEvent) return;
        long eventMillis = System.currentTimeMillis() - (SystemClock.elapsedRealtimeNanos() - eventNanos) / 1_000_000;
        String date = day(eventMillis);
        long delta = previous >= 0 && boot == prefs.getInt("boot", -2) && date.equals(prefs.getString("counterDay", "")) ? Math.max(0, counter - previous) : 0;
        // A cumulative sensor cannot split an unobserved gap across midnight.
        // Baseline that gap rather than credit yesterday's steps to today.
        // The first sensor reading is a baseline, never all steps since boot.
        int total = (int) Math.min(150000, prefs.getInt("day:" + date, 0) + delta);
        SharedPreferences.Editor edit = prefs.edit().putLong("counter", counter).putLong("eventNanos", eventNanos)
            .putInt("boot", boot).putString("counterDay", date).putInt("day:" + date, total);
        String oldest = day(System.currentTimeMillis() - 6L * 86400000);
        for (String key : prefs.getAll().keySet()) {
            if (key.startsWith("day:") && key.substring(4).compareTo(oldest) < 0) edit.remove(key);
            if (key.startsWith("uploaded:") && key.substring(9).compareTo(oldest) < 0) edit.remove(key);
        }
        edit.commit();
      }
    }

    synchronized JSONObject payload(boolean forceToday) throws Exception {
      synchronized (LOCK) {
        JSONArray readings = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 6; i >= 0; i--) {
            String date = day(now - i * 86400000L);
            int steps = prefs.getInt("day:" + date, 0);
            if ((i == 0 && forceToday) || (prefs.contains("day:" + date) && prefs.getInt("uploaded:" + date, -1) != steps)) {
                readings.put(new JSONObject().put("businessDate", date).put("steps", steps));
            }
        }
        if (readings.length() == 0) return null;
        return new JSONObject().put("memberId", member()).put("readings", readings);
      }
    }

    void acknowledge(JSONObject payload) throws Exception {
      synchronized (LOCK) {
        if (!payload.getString("memberId").equals(member())) return;
        SharedPreferences.Editor edit = prefs.edit();
        JSONArray readings = payload.getJSONArray("readings");
        for (int i = 0; i < readings.length(); i++) {
            JSONObject reading = readings.getJSONObject(i);
            edit.putInt("uploaded:" + reading.getString("businessDate"), reading.getInt("steps"));
        }
        edit.putLong("lastSyncedAt", System.currentTimeMillis()).commit();
      }
    }
}
