package com.zenithfitness.app;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ZenithStepsPlugin.class);
        registerPlugin(ZenithWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
