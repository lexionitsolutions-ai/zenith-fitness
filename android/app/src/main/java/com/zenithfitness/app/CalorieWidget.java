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
    private PendingIntent open(Context c, boolean voice) {
        Intent i = new Intent(c, MainActivity.class).setAction("com.zenithfitness.app.MEAL")
            .putExtra("voice",voice).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, voice?1:0, i, PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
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
        view.setOnClickPendingIntent(R.id.calorie_root,open(c,false));
        view.setOnClickPendingIntent(R.id.calorie_meal,open(c,false));
        view.setOnClickPendingIntent(R.id.calorie_voice,open(c,true));
        for(int id:ids) manager.updateAppWidget(id,view);
    }
}
