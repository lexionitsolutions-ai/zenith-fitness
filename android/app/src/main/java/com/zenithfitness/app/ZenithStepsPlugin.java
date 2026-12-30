package com.zenithfitness.app;

import android.Manifest;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.net.URI;

@CapacitorPlugin(name = "ZenithSteps", permissions = {
    @Permission(alias = "activity", strings = { Manifest.permission.ACTIVITY_RECOGNITION })
})
public class ZenithStepsPlugin extends Plugin {
    private StepStore store() { return new StepStore(getContext()); }
    private boolean available() {
        return ((SensorManager) getContext().getSystemService(android.content.Context.SENSOR_SERVICE)).getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null;
    }
    private JSObject state() {
        StepStore saved = store();
        JSObject result = new JSObject();
        result.put("available", available()); result.put("enabled", saved.enabled());
        result.put("permitted", StepTrackingService.permitted(getContext()));
        result.put("steps", saved.steps()); result.put("businessDate", StepStore.day(System.currentTimeMillis()));
        result.put("lastSyncedAt", saved.lastSyncedAt());
        result.put("memberId", saved.member());
        return result;
    }
    @PluginMethod public void getState(PluginCall call) { call.resolve(state()); }
    @PluginMethod public void start(PluginCall call) {
        if (!available()) { call.reject("This phone has no step counter sensor."); return; }
        if (Build.VERSION.SDK_INT >= 29 && getPermissionState("activity") != PermissionState.GRANTED) {
            if (Boolean.TRUE.equals(call.getBoolean("requestPermission", false))) requestPermissionForAlias("activity", call, "activityPermission");
            else call.resolve(state());
            return;
        }
        begin(call);
    }
    @PermissionCallback private void activityPermission(PluginCall call) {
        if (getPermissionState("activity") == PermissionState.GRANTED) begin(call);
        else call.reject("Allow Physical activity in Android settings to count steps.");
    }
    private void begin(PluginCall call) {
        String member = call.getString("memberId", "");
        if (!member.matches("[0-9a-fA-F-]{36}")) { call.reject("Member login required."); return; }
        try {
            // The endpoint comes from the packaged Capacitor configuration,
            // never from request data or a user-provided URL.
            URI server = new URI(getBridge().getServerUrl());
            if (!"https".equals(server.getScheme()) || server.getHost() == null) throw new Exception("HTTPS server required");
            String origin = "https://" + server.getRawAuthority();
            store().configure(member, origin);
            getContext().startService(new Intent(getContext(), StepTrackingService.class));
            call.resolve(state());
        } catch (Exception error) { call.reject("Could not start the step counter. Reopen Zenith and try again."); }
    }
    @PluginMethod public void stop(PluginCall call) {
        store().stop();
        getContext().stopService(new Intent(getContext(), StepTrackingService.class));
        call.resolve();
    }
    @Override protected void handleOnPause() {
        getContext().stopService(new Intent(getContext(), StepTrackingService.class));
    }
    @Override protected void handleOnResume() {
        if (store().enabled() && available() && StepTrackingService.permitted(getContext())) {
            getContext().startService(new Intent(getContext(), StepTrackingService.class));
        }
    }
    private byte[] image(PluginCall call) throws Exception {
        String base64 = call.getString("base64", "");
        if (base64.length() > 16000000) throw new Exception("Image too large");
        byte[] data = Base64.decode(base64, Base64.DEFAULT);
        if (data.length < 8 || data[0] != (byte) 137 || data[1] != 80 || data[2] != 78 || data[3] != 71) throw new Exception("PNG image required");
        return data;
    }
    @PluginMethod public void saveDietPdf(PluginCall call) {
        byte[] bytes;
        try {
            bytes = dietPdf(call);
        } catch (Exception error) {
            call.reject("Invalid PDF.");
            return;
        }
        if (Build.VERSION.SDK_INT >= 29) {
            android.content.ContentResolver resolver = getContext().getContentResolver();
            Uri uri = null;
            try {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, "Zenith-Diet-Plan.pdf");
                values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                values.put(MediaStore.Downloads.IS_PENDING, 1);
                uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) throw new java.io.IOException("Downloads unavailable");
                writePdf(uri, bytes);
                values.clear();
                values.put(MediaStore.Downloads.IS_PENDING, 0);
                if (resolver.update(uri, values, null, null) != 1)
                    throw new java.io.IOException("Could not publish PDF");
                JSObject response = new JSObject();
                response.put("downloads", true);
                call.resolve(response);
                return;
            } catch (Exception error) {
                if (uri != null) {
                    try { resolver.delete(uri, null, null); }
                    catch (RuntimeException ignored) { /* Pending entries expire automatically. */ }
                }
            }
        }
        Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/pdf")
            .putExtra(Intent.EXTRA_TITLE, "Zenith-Diet-Plan.pdf");
        try {
            startActivityForResult(call, picker, "writeDietPdf");
        } catch (RuntimeException error) {
            call.reject("No PDF save location available.");
        }
    }

    private byte[] dietPdf(PluginCall call) throws Exception {
        String encoded = call.getString("base64", "");
        if (encoded.length() > 16000000) throw new Exception("PDF too large");
        byte[] bytes = Base64.decode(encoded, Base64.DEFAULT);
        if (bytes.length < 5 || !new String(bytes, 0, 5, java.nio.charset.StandardCharsets.US_ASCII).equals("%PDF-"))
            throw new Exception("Invalid document");
        return bytes;
    }

    private void writePdf(Uri target, byte[] bytes) throws java.io.IOException {
        try (OutputStream out = getContext().getContentResolver().openOutputStream(target, "w")) {
            if (out == null) throw new java.io.IOException("No storage available");
            out.write(bytes);
        }
    }

    @com.getcapacitor.annotation.ActivityCallback
    private void writeDietPdf(PluginCall call, androidx.activity.result.ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != android.app.Activity.RESULT_OK || result.getData() == null) {
            call.resolve();
            return;
        }
        try {
            Uri target = result.getData().getData();
            if (target == null) throw new Exception("No location selected");
            writePdf(target, dietPdf(call));
            call.resolve();
        } catch (Exception error) { call.reject("Unable to save the PDF."); }
    }

    @PluginMethod public void shareStory(PluginCall call) {
        try {
            File directory = new File(getContext().getCacheDir(), "zenith-stories");
            if (!directory.exists() && !directory.mkdirs()) throw new Exception("Storage unavailable");
            File file = new File(directory, "zenith-step-achievement.png");
            try (FileOutputStream output = new FileOutputStream(file)) { output.write(image(call)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent share = new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            share.setClipData(ClipData.newRawUri("Zenith step achievement", uri));
            getActivity().startActivity(Intent.createChooser(share, "Share your Zenith achievement"));
            call.resolve();
        } catch (Exception error) { call.reject("Couldn't share this image. Try saving it first."); }
    }
    @PluginMethod public void saveStory(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) { call.reject("Use Share to save the image on this Android version."); return; }
        Uri uri = null;
        try {
            byte[] data = image(call);
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.DISPLAY_NAME, "Zenith-steps-" + System.currentTimeMillis() + ".png");
            values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
            values.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Zenith");
            values.put(MediaStore.Images.Media.IS_PENDING, 1);
            uri = getContext().getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new Exception("Storage unavailable");
            try (OutputStream output = getContext().getContentResolver().openOutputStream(uri)) {
                if (output == null) throw new Exception("Storage unavailable");
                output.write(data);
            }
            values.clear(); values.put(MediaStore.Images.Media.IS_PENDING, 0);
            getContext().getContentResolver().update(uri, values, null, null);
            call.resolve();
        } catch (Exception error) {
            if (uri != null) getContext().getContentResolver().delete(uri, null, null);
            call.reject("Couldn't save this image. Check your available storage.");
        }
    }
}
