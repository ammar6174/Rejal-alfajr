package com.rejalalfajr.app;

import android.app.*;
import android.content.*;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;

public class FajrAlarmReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    int index = intent.getIntExtra("index", 0);
    String[] titles = {"حان وقت الفجر","تذكير الفجر بعد 20 دقيقة","التذكير الأخير للفجر"};
    String[] messages = {"انهض للصلاة، جعلها الله قرة عينك","هل صليت الفجر؟ بادر وسجّل صلاتك","لا تجعل الفجر يفوتك، بادر إلى الصلاة"};
    if (index < 0 || index > 2) return;
    String tone = context.getSharedPreferences("fajr_widget", Context.MODE_PRIVATE).getString("tone" + index, "");
    Uri sound = tone == null || tone.isEmpty() ? null : Uri.parse(tone);
    String channel = "fajr-reminders-" + index + "-" + (sound == null ? "default" : Integer.toHexString(sound.toString().hashCode()));
    NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    if (manager == null) return;
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel notificationChannel = new NotificationChannel(channel, "تنبيهات الفجر " + (index+1), NotificationManager.IMPORTANCE_HIGH);
      notificationChannel.setDescription("تنبيهات تطبيق رجال الفجر");
      if (sound != null) notificationChannel.setSound(sound, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build());
      manager.createNotificationChannel(notificationChannel);
    }
    Notification.Builder builder = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(context, channel) : new Notification.Builder(context);
    builder.setSmallIcon(context.getApplicationInfo().icon)
      .setContentTitle(titles[index])
      .setContentText(messages[index])
      .setAutoCancel(true).setPriority(Notification.PRIORITY_HIGH);
    if (Build.VERSION.SDK_INT < 26 && sound != null) builder.setSound(sound);
    manager.notify(900 + index, builder.build());
    if (index == 2) {
      android.content.SharedPreferences prefs = context.getSharedPreferences("fajr_widget", Context.MODE_PRIVATE);
      if (prefs.getBoolean("alarms_enabled", false)) {
        long nextFajr = prefs.getLong("fajr_base", 0L) + 24L * 60L * 60L * 1000L;
        if (nextFajr > 24L * 60L * 60L * 1000L) {
          try { AlarmScheduler.schedule(context, nextFajr); }
          catch (SecurityException ignored) { prefs.edit().putBoolean("alarms_enabled", false).apply(); AlarmScheduler.updateWidget(context); }
        }
      }
    }
  }
}
