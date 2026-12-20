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
    android.content.SharedPreferences prefs = context.getSharedPreferences("fajr_widget", Context.MODE_PRIVATE);
    String tone = prefs.getString("tone" + index, "");
    Uri sound = tone == null || tone.isEmpty() ? null : Uri.parse(tone);
    String channel = "fajr-alarm-v2-" + index + "-" + (sound == null ? "default" : Integer.toHexString(sound.toString().hashCode()));
    NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    if (manager == null) return;
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel notificationChannel = new NotificationChannel(channel, "تنبيهات الفجر " + (index+1), NotificationManager.IMPORTANCE_HIGH);
      notificationChannel.setDescription("تنبيهات تطبيق رجال الفجر");
      if (sound != null) notificationChannel.setSound(sound, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
      manager.createNotificationChannel(notificationChannel);
    }
    prefs.edit().putBoolean("wake_pending_" + index, true).putString("wake_result_" + index, "pending").apply();
    Intent timeoutIntent = new Intent(context, FajrAlarmActionReceiver.class)
      .setAction(FajrAlarmActionReceiver.ACTION_TIMEOUT).putExtra("index", index);
    PendingIntent timeoutPending = PendingIntent.getBroadcast(context, 950 + index, timeoutIntent,
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    long timeoutAt = System.currentTimeMillis() + 20L * 60L * 1000L;
    if (alarmManager != null) {
      if (Build.VERSION.SDK_INT >= 23) alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timeoutAt, timeoutPending);
      else alarmManager.setExact(AlarmManager.RTC_WAKEUP, timeoutAt, timeoutPending);
    }
    Intent wakeIntent = new Intent(context, FajrAlarmActionReceiver.class)
      .setAction(FajrAlarmActionReceiver.ACTION_WAKE).putExtra("index", index);
    PendingIntent wakePending = PendingIntent.getBroadcast(context, 920 + index, wakeIntent,
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder builder = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(context, channel) : new Notification.Builder(context);
    builder.setSmallIcon(context.getApplicationInfo().icon)
      .setContentTitle(titles[index])
      .setContentText(messages[index])
      .addAction(new Notification.Action.Builder(0, "خلاص صحيت", wakePending).build())
      .setAutoCancel(false).setPriority(Notification.PRIORITY_HIGH);
    if (Build.VERSION.SDK_INT < 26 && sound != null) builder.setSound(sound);
    manager.notify(900 + index, builder.build());

    if (index == 2 && prefs.getBoolean("alarms_enabled", false)) {
      long nextFajr = prefs.getLong("fajr_base", 0L) + 24L * 60L * 60L * 1000L;
      if (nextFajr > 24L * 60L * 60L * 1000L) {
        try { AlarmScheduler.schedule(context, nextFajr); }
        catch (SecurityException ignored) { prefs.edit().putBoolean("alarms_enabled", false).apply(); AlarmScheduler.updateWidget(context); }
      }
    }
  }
}