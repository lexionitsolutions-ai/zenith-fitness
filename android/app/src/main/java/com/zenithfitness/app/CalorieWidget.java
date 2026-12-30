package com.zenithfitness.app;
import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import org.json.JSONObject;

public class CalorieWidget extends AppWidgetProvider {
    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        new CalorieWidget().onUpdate(context, manager, manager.getAppWidgetIds(new ComponentName(context, CalorieWidget.class)));
    }
    private PendingIntent open(Context c) {
        Intent i = new Intent(c, MainActivity.class).setAction("com.zenithfitness.app.MEAL")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    @Override public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        JSONObject data = new JSONObject();
        try { data = new JSONObject(c.getSharedPreferences("zenith_widget",0).getString("data","{}")); }
        catch (Exception ignored) {}
        boolean active = data.has("calories") && StepStore.day(System.currentTimeMillis()).equals(data.optString("calorieDate"));
        int kcal = active ? data.optInt("calories") : 0;
        int goal = active ? data.optInt("calorieTarget") : 0;
        RemoteViews view = new RemoteViews(c.getPackageName(), R.layout.calorie_widget);
        view.setTextViewText(R.id.calorie_value, active ? kcal+" kcal" : "-- kcal");
        view.setProgressBar(R.id.calorie_progress,Math.max(1,goal),goal>0?Math.min(kcal,goal):0,false);
        String hint = !active ? "Open Zenith to refresh" : data.optBoolean("caloriesPending") ? "Estimates pending" :
            goal==0 ? "Logged today" : Math.abs(goal-kcal)+(goal>=kcal?" left":" over")+" / "+goal+" kcal";
        view.setTextViewText(R.id.calorie_remaining,hint);
        view.setOnClickPendingIntent(R.id.calorie_root,open(c));
        view.setOnClickPendingIntent(R.id.calorie_meal,open(c));
        org.json.JSONArray grams = active ? data.optJSONArray("macroGrams") : null;
        int[] fields = {R.id.macro_0, R.id.macro_1, R.id.macro_2, R.id.macro_3};
        String[] labels = {"P", "C", "Fat", "Fibre"};
        String[] names = {"Protein", "Carbs", "Fat", "Fibre"};
        for (int i = 0; i < fields.length; i++) {
            String amount = grams == null ? "" : grams.optString(i, "");
            view.setViewVisibility(fields[i], amount.isEmpty() ? android.view.View.GONE : android.view.View.VISIBLE);
            view.setTextViewText(fields[i], labels[i] + " " + amount + "g");
            view.setContentDescription(fields[i], names[i] + " " + amount + " grams");
        }
        if (active && data.optBoolean("macrosPartial")) {
            view.setTextViewText(R.id.calorie_remaining, hint + " (partial)");
        }
        for(int id:ids) manager.updateAppWidget(id,view);
    }
}
