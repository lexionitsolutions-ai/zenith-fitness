package com.zenithfitness.app;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
@CapacitorPlugin(name="ZenithWidget")
public class ZenithWidgetPlugin extends Plugin {
 @PluginMethod public void consumeLaunch(PluginCall call){
  android.content.SharedPreferences p=getContext().getSharedPreferences("zenith_widget",0);
  JSObject result=new JSObject();
  result.put("mode",p.getString("launch",""));
  p.edit().remove("launch").apply();
  call.resolve(result);
 }
 @PluginMethod public void update(PluginCall call) {
  String member=call.getString("memberId","");
  if(!member.matches("[0-9a-fA-F-]{36}")){call.reject("Member required");return;}
  getContext().getSharedPreferences("zenith_widget",0).edit().putString("data",call.getData().toString()).apply();
  ZenithWidgetProvider.refresh(getContext());call.resolve();
 }
 @PluginMethod public void clear(PluginCall call) {
  getContext().getSharedPreferences("zenith_widget",0).edit().remove("data").apply();ZenithWidgetProvider.refresh(getContext());call.resolve();
 }
}
