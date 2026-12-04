package com.zenithfitness.app;
import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.os.*;
import android.widget.*;
public class WidgetQaActivity extends Activity {
 private AppWidgetHost host;
 @Override public void onCreate(Bundle state){super.onCreate(state);
  String scenario=getIntent().getStringExtra("scenario");if(scenario==null)scenario="square";
  android.content.SharedPreferences prefs=getSharedPreferences("zenith_widget",0);
  String today=StepStore.day(System.currentTimeMillis());
  if(scenario.equals("logout"))prefs.edit().remove("data").commit();
  else prefs.edit().putString("data","{\"memberId\":\"00000000-0000-0000-0000-000000000001\",\"streak\":12,\"steps\":8240,\"businessDate\":\""+today+"\",\"streakExpiresAt\":\"2099-01-01T00:00:00.000Z\"}").commit();
  host=new AppWidgetHost(this,40516);host.startListening();int id=host.allocateAppWidgetId();
  AppWidgetManager manager=AppWidgetManager.getInstance(this);ComponentName provider=new ComponentName(this,ZenithWidgetProvider.class);
  Bundle opts=new Bundle();boolean wide=scenario.equals("wide");int width=wide?330:210,height=wide?170:230;
  opts.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH,width);opts.putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,height);opts.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH,width);opts.putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,height);
  if(!manager.bindAppWidgetIdIfAllowed(id,provider,opts)){TextView error=new TextView(this);error.setText("Widget bind permission required");setContentView(error);return;}
  AppWidgetHostView view=host.createView(this,id,manager.getAppWidgetInfo(id));
  LinearLayout root=new LinearLayout(this);root.setGravity(17);root.setBackgroundColor(0xffe8e9e5);
  float density=getResources().getDisplayMetrics().density;root.addView(view,new LinearLayout.LayoutParams((int)(width*density),(int)(height*density)));setContentView(root);ZenithWidgetProvider.refresh(this);
 }
 @Override public void onDestroy(){if(host!=null){host.stopListening();host.deleteHost();}super.onDestroy();}
}
