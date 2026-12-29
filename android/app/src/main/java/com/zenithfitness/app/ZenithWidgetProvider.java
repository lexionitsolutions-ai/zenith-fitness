package com.zenithfitness.app;
import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import org.json.JSONObject;
public class ZenithWidgetProvider extends AppWidgetProvider {
 private static final String SWITCH="com.zenithfitness.app.WIDGET_SWITCH";
 public static void refresh(Context context){CalorieWidget.refresh(context);AppWidgetManager m=AppWidgetManager.getInstance(context);for(int id:m.getAppWidgetIds(new ComponentName(context,ZenithWidgetProvider.class)))render(context,m,id);}
 @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,android.os.Bundle options){render(c,m,id);}
 @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){for(int id:ids)render(c,m,id);}
 @Override public void onReceive(Context c,Intent i){super.onReceive(c,i);if(SWITCH.equals(i.getAction())){int id=i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,-1);if(id<0)return;android.content.SharedPreferences p=c.getSharedPreferences("zenith_widget",0);p.edit().putBoolean("steps:"+id,!p.getBoolean("steps:"+id,false)).apply();render(c,AppWidgetManager.getInstance(c),id);}}
 @Override public void onDeleted(Context c,int[] ids){android.content.SharedPreferences.Editor e=c.getSharedPreferences("zenith_widget",0).edit();for(int id:ids)e.remove("steps:"+id);e.apply();}
 static long parseExpiry(String text) throws Exception {java.text.SimpleDateFormat f=new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",java.util.Locale.US);f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));return f.parse(text).getTime();}
 static void render(Context c,AppWidgetManager m,int id){
  android.content.SharedPreferences p=c.getSharedPreferences("zenith_widget",0);boolean steps=p.getBoolean("steps:"+id,false);JSONObject data=new JSONObject();try{data=new JSONObject(p.getString("data","{}"));}catch(Exception ignored){}
  boolean signed=data.has("memberId");int value=data.optInt(steps?"steps":"streak",0);
  if(steps&&!StepStore.day(System.currentTimeMillis()).equals(data.optString("businessDate")))value=0;
  if(!steps){try{String expiry=data.optString("streakExpiresAt","");if(!expiry.isEmpty()&&parseExpiry(expiry)<System.currentTimeMillis())value=0;}catch(Exception ignored){}}
  boolean wide=m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,180)>=250;
  RemoteViews view=new RemoteViews(c.getPackageName(),wide?R.layout.zenith_widget_wide:R.layout.zenith_widget);
  if(!wide){view.setTextViewText(R.id.widget_value,signed?String.format(java.util.Locale.US,"%,d",Math.max(0,value)):"--");
  view.setTextViewText(R.id.widget_label,steps?"STEPS TODAY":"DAY GYM STREAK");
  view.setTextViewText(R.id.widget_hint,signed?"Open Zenith to refresh":"Log in to Zenith to get started");
  view.setTextColor(R.id.widget_streak,steps?0xffaec0b2:0xffefd476);view.setTextColor(R.id.widget_steps,steps?0xffefd476:0xffaec0b2);}
  else {
   int streak=data.optInt("streak",0);try{if(parseExpiry(data.optString("streakExpiresAt"))<System.currentTimeMillis())streak=0;}catch(Exception ignored){}
   int total=StepStore.day(System.currentTimeMillis()).equals(data.optString("businessDate"))?data.optInt("steps",0):0;
   view.setTextViewText(R.id.widget_streak_value,signed?String.format(java.util.Locale.US,"%,d",Math.max(0,streak)):"--");
   view.setTextViewText(R.id.widget_steps_value,signed?String.format(java.util.Locale.US,"%,d",Math.max(0,total)):"--");
   view.setTextViewText(R.id.widget_hint,signed?"Open Zenith to refresh":"Log in to Zenith to get started");
  }
  Intent toggle=new Intent(c,ZenithWidgetProvider.class).setAction(SWITCH).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id);
  PendingIntent switchMode=PendingIntent.getBroadcast(c,id,toggle,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  if(!wide)view.setOnClickPendingIntent(R.id.widget_switch,switchMode);
  Intent open=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
  view.setOnClickPendingIntent(R.id.widget_root,PendingIntent.getActivity(c,id,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
  m.updateAppWidget(id,view);
 }
}
