package com.rejalalfajr.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.app.NotificationManager;
import android.os.Build;
import android.provider.Settings;

public class FajrWidgetActionReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    if (!FajrWidgetProvider.ACTION_TOGGLE.equals(intent.getAction())) return;
    SharedPreferences prefs = context.getSharedPreferences("fajr_widget", Context.MODE_PRIVATE);
    boolean enabled = !prefs.getBoolean("alarms_enabled", false);
    if (enabled) {
      if (Build.VERSION.SDK_INT >= 24) {
        NotificationManager notifications = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (notifications != null && !notifications.areNotificationsEnabled()) {
          Intent settings;
          if (Build.VERSION.SDK_INT >= 26) {
            settings = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            settings.putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
          } else {
            settings = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            settings.setData(android.net.Uri.parse("package:" + context.getPackageName()));
          }
          settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
          context.startActivity(settings);
          return;
        }
      }
      long base = prefs.getLong("fajr_base", 0L);
      if (base <= 0L) {
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) { launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP); context.startActivity(launch); }
        return;
      }
      try { AlarmScheduler.schedule(context, base); }
      catch (SecurityException denied) {
        prefs.edit().putBoolean("alarms_enabled", false).apply();
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) { launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP); context.startActivity(launch); }
      }
    } else {
      prefs.edit().putBoolean("alarms_enabled", false).apply();
      AlarmScheduler.cancel(context);
    }
    FajrWidgetProvider.refreshAll(context);
  }
}
