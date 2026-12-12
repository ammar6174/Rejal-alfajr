package com.rijalalfajr.app;
import android.app.*;import android.content.*;import android.os.Build;
public class FajrAlarmReceiver extends BroadcastReceiver{
 @Override public void onReceive(Context c,Intent i){int n=i.getIntExtra("index",0);String[] titles={"حان وقت الفجر","حان وقت تسجيل الصلاة","تذكير الاستيقاظ الثاني","التذكير الأخير للفجر"};String[] text={"انهض للصلاة، جعلها الله قرة عينك","هل صليت الفجر؟ افتح التطبيق وسجّل الصلاة","هل استيقظت؟ بادر إلى صلاة الفجر","لا تجعل الفجر يفوتك"};
  String channel="fajr-reminders";NotificationManager nm=(NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);if(Build.VERSION.SDK_INT>=26)nm.createNotificationChannel(new NotificationChannel(channel,"تنبيهات الفجر",NotificationManager.IMPORTANCE_HIGH));
  Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(c,channel):new Notification.Builder(c);
  b.setSmallIcon(c.getApplicationInfo().icon).setContentTitle(titles[n]).setContentText(text[n]).setAutoCancel(true).setPriority(Notification.PRIORITY_HIGH);
  nm.notify(900+n,b.build());
 }
}
