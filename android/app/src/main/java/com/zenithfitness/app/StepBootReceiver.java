package com.zenithfitness.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

public class StepBootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()) && new StepStore(context).enabled() && StepTrackingService.permitted(context)) {
            try { ContextCompat.startForegroundService(context, new Intent(context, StepTrackingService.class)); }
            catch (RuntimeException ignored) { /* Restart when the user next opens Zenith. */ }
        }
    }
}
