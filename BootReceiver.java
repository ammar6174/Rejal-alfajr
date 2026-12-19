package com.rijalalfajr.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

public class BootReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
    SharedPreferences prefs = context.getSharedPreferences("fajr_widget", Context.MODE_PRIVATE);
    if (prefs.getBoolean("alarms_enabled", false)) {
      long base = prefs.getLong("fajr_base", 0L);
      if (base > 0L) AlarmScheduler.schedule(context, base);
    }
    FajrWidgetProvider.refreshAll(context);
  }
}
