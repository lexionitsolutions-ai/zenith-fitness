package com.zenithfitness.app;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    private void captureMeal(android.content.Intent intent){
        if(intent!=null && "com.zenithfitness.app.MEAL".equals(intent.getAction())){
            getSharedPreferences("zenith_widget",0).edit().putString("launch",intent.getBooleanExtra("voice",false)?"voice":"meal").apply();
            intent.setAction(null);
        }
    }
    @Override protected void onNewIntent(android.content.Intent intent){
        captureMeal(intent);
        super.onNewIntent(intent);
    }
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ZenithStepsPlugin.class);
        registerPlugin(ZenithWidgetPlugin.class);
        captureMeal(getIntent());
        super.onCreate(savedInstanceState);
    }
}
