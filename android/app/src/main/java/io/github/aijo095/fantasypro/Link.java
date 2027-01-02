package io.github.aijo095.fantasypro;

import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import org.json.JSONArray;
import org.json.JSONObject;

/** للأجهزة بدون خدمات Google (مثل هواوي): اتصال دائم خفيف بخدمة إشعارات Mozilla. المحتوى مشفر، وما ينفتح إلا بهذا الجهاز. */
public class Link extends Service {
  static final String URL = "wss://push.services.mozilla.com/", CH = "fp_link2"; static final long BEAT = 9 * 60000L;
  private final Handler h = new Handler(Looper.getMainLooper());
  private OkHttpClient http; private WebSocket ws; private ConnectivityManager.NetworkCallback net; private PowerManager.WakeLock lock;
  private boolean ready; private int fails; private long seen;

  static boolean use(Context c) { return Push.prefs(c).getBoolean("ws", false); }
  static void start(Context c) {
    Push.prefs(c).edit().putBoolean("ws", true).apply();
    try { Intent i = new Intent(c, Link.class); if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); } catch (Exception e) { Log.w(Push.TAG, "link " + e); Push.prefs(c).edit().putString("st", "start: " + e).apply(); }
  }
  /** يصحى كل 9 دقايق يتأكد من الاتصال، وبعد إعادة تشغيل الجهاز أو تحديث التطبيق */
  public static class Wake extends BroadcastReceiver { @Override public void onReceive(Context c, Intent i) { if (use(c)) start(c); Update.tick(c, false); } }

  @Override public IBinder onBind(Intent i) { return null; }
  @Override public void onCreate() {
    super.onCreate(); http = new OkHttpClient.Builder().connectTimeout(20, TimeUnit.SECONDS).readTimeout(0, TimeUnit.SECONDS).build();
    lock = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "fantasypro:link"); lock.setReferenceCounted(false);
    try { net = new ConnectivityManager.NetworkCallback() { @Override public void onAvailable(Network n) { h.post(new Runnable() { public void run() { fails = 0; connect(true); } }); } };
      if (Build.VERSION.SDK_INT >= 24) ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).registerDefaultNetworkCallback(net); } catch (Exception e) { net = null; }
  }
  @Override public int onStartCommand(Intent in, int f, int id) {
    Notification n = note(); if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(7, n);
    beat(); lock.acquire(25000);
    if (ws == null) connect(false); else if (ready) { if (Push.prefs(this).getString("ep", "").isEmpty()) register(); ping(); }
    return START_STICKY;
  }
  @Override public void onDestroy() {
    h.removeCallbacksAndMessages(null); if (ws != null) ws.cancel(); ws = null;
    if (net != null) try { ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).unregisterNetworkCallback(net); } catch (Exception e) { /* انتهى */ }
    if (lock.isHeld()) lock.release(); super.onDestroy();
  }
  private Notification note() {
    if (Build.VERSION.SDK_INT >= 26) { NotificationChannel c = new NotificationChannel(CH, "اتصال الإشعارات", NotificationManager.IMPORTANCE_LOW); c.setShowBadge(false); getSystemService(NotificationManager.class).createNotificationChannel(c); }
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this).setPriority(Notification.PRIORITY_LOW);
    return b.setSmallIcon(R.drawable.ic_stat).setColor(0xFF1F7A4D).setContentTitle("إشعارات فانتازي برو شغالة").setShowWhen(false).setOngoing(true)
      .setContentIntent(PendingIntent.getActivity(this, 7, new Intent(this, Start.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE)).build();
  }
  @SuppressLint("MissingPermission") private void beat() {
    PendingIntent p = PendingIntent.getBroadcast(this, 8, new Intent(this, Wake.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    ((AlarmManager) getSystemService(ALARM_SERVICE)).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + BEAT, p);
  }
  private void ping() {
    final WebSocket w = ws; final long t = SystemClock.elapsedRealtime(); w.send("{}");
    h.postDelayed(new Runnable() { public void run() { if (ws == w && seen < t) connect(true); } }, 15000); // ما جاوب = الاتصال ميت
  }
  private void connect(boolean again) {
    if (ws != null) { if (!again) return; WebSocket o = ws; ws = null; o.cancel(); }
    ready = false; final WebSocketListener L = new WebSocketListener() {
      private void on(final WebSocket w, final Runnable r) { h.post(new Runnable() { public void run() { if (w == ws) r.run(); } }); }
      @Override public void onOpen(final WebSocket w, Response r) { on(w, new Runnable() { public void run() { String id = Push.prefs(Link.this).getString("uaid", ""); if (id.isEmpty()) send(w, "hello", "use_webpush", true); else send(w, "hello", "uaid", id, "use_webpush", true); } }); }
      @Override public void onMessage(final WebSocket w, final String s) { lock.acquire(10000); on(w, new Runnable() { public void run() { seen = SystemClock.elapsedRealtime(); try { got(w, new JSONObject(s)); } catch (Exception e) { Log.w(Push.TAG, "msg " + e); } } }); }
      @Override public void onClosing(WebSocket w, int c, String r) { w.close(1000, null); lost(w, "closing " + c); }
      @Override public void onFailure(WebSocket w, Throwable t, Response r) { lost(w, String.valueOf(t)); }
      private void lost(final WebSocket w, final String why) { on(w, new Runnable() { public void run() { Log.i(Push.TAG, "link lost: " + why); Push.prefs(Link.this).edit().putString("st", "link: " + why).apply(); ws = null; ready = false; long d = Math.min(300000L, 2000L << Math.min(fails++, 8)); h.postDelayed(new Runnable() { public void run() { if (ws == null) connect(false); } }, d); } }); }
    };
    ws = http.newWebSocket(new Request.Builder().url(URL).build(), L);
  }
  private static void send(WebSocket w, String type, Object... kv) { try { JSONObject o = new JSONObject().put("messageType", type); for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); w.send(o.toString()); } catch (Exception e) { Log.w(Push.TAG, e.toString()); } }
  private void register() {
    SharedPreferences s = Push.prefs(this); String k = s.getString("vapid", ""); if (k.isEmpty()) return;
    String ch = UUID.randomUUID().toString(); s.edit().putString("chan", ch).apply(); send(ws, "register", "channelID", ch, "key", k);
  }
  private void got(WebSocket w, JSONObject o) throws Exception {
    SharedPreferences s = Push.prefs(this); String t = o.optString("messageType");
    if (t.equals("hello")) {
      fails = 0; ready = true; String id = o.optString("uaid"); Log.i(Push.TAG, "link on"); s.edit().putString("st", "").apply();
      // رقم جديد = الخدمة نست اشتراكنا القديم، فنطلب عنوان جديد ونبلغ السيرفر
      if (!id.equals(s.getString("uaid", ""))) { SharedPreferences.Editor x = s.edit().putString("uaid", id).remove("ep"); x.commit(); }
      if (s.getString("ep", "").isEmpty()) register();
    } else if (t.equals("register")) {
      if (o.optInt("status") != 200 || !o.optString("channelID").equals(s.getString("chan", ""))) { Log.w(Push.TAG, "register " + o.optInt("status")); return; }
      Push.saved(this, o.getString("pushEndpoint"), null);
    } else if (t.equals("notification")) {
      int code = 100;
      if (o.optString("channelID").equals(s.getString("chan", ""))) try { Push.show(this, new JSONObject(new String(Push.decrypt(this, Push.un64(o.optString("data"))), "UTF-8"))); } catch (Exception e) { code = 101; Log.w(Push.TAG, "show " + e); }
      send(w, "ack", "updates", new JSONArray().put(new JSONObject().put("channelID", o.optString("channelID")).put("version", o.optString("version")).put("code", code)));
    }
  }
}
