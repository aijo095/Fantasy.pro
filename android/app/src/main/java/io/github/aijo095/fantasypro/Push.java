package io.github.aijo095.fantasypro;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

/** يستلم إشعارات فانتازي برو من خدمة Google مباشرة (Web Push + VAPID) بدون المرور بـ Chrome، فتوصل والتطبيق مسكّر. */
public class Push extends BroadcastReceiver {
  static final String SITE = "https://fantasy-pro-aijo0.vercel.app", TAG = "FPPush", CH = "fp_main", GMS = "com.google.android.gms";

  /** بعد تحديث التطبيق نتأكد من العنوان بدون ما ننتظر فتحه */
  public static class Up extends BroadcastReceiver { @Override public void onReceive(Context c, Intent i) { String k = prefs(c).getString("vapid", ""); if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction()) && !k.isEmpty()) try { register(c, k); } catch (Exception e) { Log.w(TAG, e.toString()); } } }

  /** طلب واحد بنفس الوقت: طلبين سوية يطلعون عنوانين والثاني يلغي الأول */
  static volatile long waiting = 0;

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("push", Context.MODE_PRIVATE); }
  static String b64(byte[] b) { return Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING); }
  static byte[] un64(String s) { return Base64.decode(s, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING); }

  @Override public void onReceive(final Context c, Intent in) {
    String a = in.getAction(); if (a == null) return;
    try {
      if (a.endsWith(".RECEIVE")) {
        byte[] raw = in.getByteArrayExtra("rawData");
        String st = in.getStringExtra("subtype"); if (raw == null || st == null || !st.startsWith("wp:fp")) return;
        show(c, new JSONObject(new String(decrypt(c, raw), "UTF-8"))); Update.tick(c, false);
      } else if (a.endsWith(".REGISTRATION")) {
        String id = in.getStringExtra("registration_id"); if (id == null) { Log.w(TAG, "no token: " + in.getStringExtra("error")); prefs(c).edit().putString("st", "google: " + in.getStringExtra("error")).apply(); waiting = 0; return; }
        waiting = 0;
        String[] p = id.split(":", 3); if (p.length != 3 || !chan(c).equals(p[1])) return;
        saved(c, "https://fcm.googleapis.com/fcm/send/" + p[2], goAsync());
      } 
    } catch (Exception e) { Log.e(TAG, e.toString()); }
  }

  /** عنوان وصل (من Google أو Mozilla): نحفظه، وإذا تبدّل والتطبيق مسكّر نبلغ السيرفر حتى ما تنقطع الإشعارات */
  static void saved(final Context c, final String now, final PendingResult r) {
    prefs(c).edit().putString("ep", now).putString("st", "").commit();
    if (BuildConfig.DEBUG) try { Log.i(TAG, "EP " + sub(c)); } catch (Exception e) { /* فحص */ }
    new Thread(new Runnable() { public void run() { try { pair(c); } catch (Exception e) { Log.w(TAG, e.toString()); } finally { if (r != null) r.finish(); } } }).start();
  }
  /** رقم سري لهذا الجهاز: الصفحة تربطه بالحساب، والتطبيق يبعث عليه عنوانه بأي وقت، فما يهم منو يجهز أول */
  static synchronized String pid(Context c) { String p = prefs(c).getString("pid", ""); if (p.isEmpty()) { byte[] b = new byte[18]; new SecureRandom().nextBytes(b); p = b64(b); prefs(c).edit().putString("pid", p).commit(); } return p; }
  /** يبعث العنوان للسيرفر. يرجّع true إذا السيرفر كال هذا العنوان ميت */
  static boolean pair(Context c) throws Exception { return !prefs(c).getString("ep", "").isEmpty() && new JSONObject(http("POST", new JSONObject().put("action", "pair").put("pid", pid(c)).put("sub", sub(c)).toString())).optBoolean("gone"); }

  /** العنوان ومفاتيح التشفير بصيغة الاشتراك المعتادة */
  static JSONObject sub(Context c) throws Exception {
    SharedPreferences s = prefs(c); keys(c);
    return new JSONObject().put("n", 1).put("endpoint", s.getString("ep", "")).put("keys", new JSONObject().put("p256dh", s.getString("pub", "")).put("auth", s.getString("auth", "")));
  }
  static synchronized void keys(Context c) throws Exception {
    SharedPreferences s = prefs(c); if (s.contains("priv")) return;
    KeyPairGenerator g = KeyPairGenerator.getInstance("EC"); g.initialize(new ECGenParameterSpec("secp256r1")); KeyPair k = g.generateKeyPair();
    byte[] auth = new byte[16]; new SecureRandom().nextBytes(auth);
    s.edit().putString("priv", b64(k.getPrivate().getEncoded())).putString("pub", b64(point((ECPublicKey) k.getPublic()))).putString("auth", b64(auth)).commit();
  }
  static byte[] point(ECPublicKey k) { byte[] o = new byte[65]; o[0] = 4; put(k.getW().getAffineX(), o, 1); put(k.getW().getAffineY(), o, 33); return o; }
  static void put(BigInteger v, byte[] o, int at) { byte[] b = v.toByteArray(); int n = Math.min(32, b.length); System.arraycopy(b, b.length - n, o, at + 32 - n, n); }

  static String chan(Context c) { int n = prefs(c).getInt("n", 0); return n == 0 ? "fp" : "fp" + n; }
  /** العنوان الحالي مات عند Google: نطلب عنوان جديد بالكامل (وبعد ما يوصل نبلغ السيرفر يبدله) */
  static void reset(Context c) throws Exception {
    SharedPreferences s = prefs(c); s.edit().putString("old", s.getString("ep", "")).remove("ep").putInt("n", s.getInt("n", 0) + 1).commit(); waiting = 0; Log.i(TAG, "reset " + chan(c)); register(c, s.getString("vapid", ""));
  }
  static void register(Context c, String vapid) throws Exception {
    keys(c); prefs(c).edit().putString("vapid", vapid).apply();
    if (Link.use(c)) { Link.start(c); return; }
    if (waiting > System.currentTimeMillis() - 60000) return; waiting = System.currentTimeMillis();
    Intent i = new Intent("com.google.iid.TOKEN_REQUEST").setPackage(GMS);
    i.putExtra("scope", "GCM").putExtra("sender", vapid).putExtra("subscription", vapid).putExtra("X-subscription", vapid).putExtra("subtype", "wp:" + chan(c)).putExtra("X-subtype", "wp:" + chan(c)).putExtra("kid", "0:" + chan(c));
    i.putExtra("app", PendingIntent.getBroadcast(c, 0, new Intent(), PendingIntent.FLAG_IMMUTABLE));
    c.sendBroadcast(i);
  }
  /** خدمات Google حقيقية: لازم هي والمتجر موجودين (بعض أجهزة هواوي بيها نسخة شكلية) */
  static boolean hasGms(Context c) { try { return c.getPackageManager().getApplicationInfo(GMS, 0).enabled && c.getPackageManager().getApplicationInfo("com.android.vending", 0).enabled; } catch (Exception e) { return false; } }

  static String http(String method, String body) throws Exception {
    HttpURLConnection h = (HttpURLConnection) new URL(SITE + "/api/push").openConnection();
    h.setConnectTimeout(4000); h.setReadTimeout(5000); h.setRequestMethod(method);
    if (body != null) { h.setDoOutput(true); h.setRequestProperty("Content-Type", "application/json"); OutputStream o = h.getOutputStream(); o.write(body.getBytes("UTF-8")); o.close(); }
    InputStream in = h.getInputStream(); ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] x = new byte[2048]; int n; while ((n = in.read(x)) > 0) b.write(x, 0, n); in.close(); return b.toString("UTF-8");
  }

  /* RFC 8291 / aes128gcm */
  static byte[] hmac(byte[] k, byte[]... d) throws Exception { Mac m = Mac.getInstance("HmacSHA256"); m.init(new SecretKeySpec(k, "HmacSHA256")); for (byte[] x : d) m.update(x); return m.doFinal(); }
  static byte[] decrypt(Context c, byte[] b) throws Exception {
    SharedPreferences s = prefs(c); byte[] one = {1}, zero = {0}, salt = Arrays.copyOfRange(b, 0, 16); int n = b[20] & 255; byte[] as = Arrays.copyOfRange(b, 21, 21 + n);
    KeyFactory kf = KeyFactory.getInstance("EC"); PrivateKey priv = kf.generatePrivate(new PKCS8EncodedKeySpec(un64(s.getString("priv", "")))); byte[] ua = un64(s.getString("pub", ""));
    ECPublicKey mine = (ECPublicKey) kf.generatePublic(new ECPublicKeySpec(pt(ua), params()));
    KeyAgreement ka = KeyAgreement.getInstance("ECDH"); ka.init(priv); ka.doPhase(kf.generatePublic(new ECPublicKeySpec(pt(as), mine.getParams())), true);
    byte[] ikm = hmac(hmac(un64(s.getString("auth", "")), ka.generateSecret()), "WebPush: info\0".getBytes("UTF-8"), ua, as, one), prk = hmac(salt, ikm);
    byte[] cek = Arrays.copyOf(hmac(prk, "Content-Encoding: aes128gcm".getBytes("UTF-8"), zero, one), 16), iv = Arrays.copyOf(hmac(prk, "Content-Encoding: nonce".getBytes("UTF-8"), zero, one), 12);
    Cipher x = Cipher.getInstance("AES/GCM/NoPadding"); x.init(Cipher.DECRYPT_MODE, new SecretKeySpec(cek, "AES"), new GCMParameterSpec(128, iv));
    byte[] o = x.doFinal(b, 21 + n, b.length - 21 - n); int e = o.length - 1; while (e > 0 && o[e] == 0) e--; return Arrays.copyOf(o, e);
  }
  static ECPoint pt(byte[] p) { return new ECPoint(new BigInteger(1, Arrays.copyOfRange(p, 1, 33)), new BigInteger(1, Arrays.copyOfRange(p, 33, 65))); }
  static java.security.spec.ECParameterSpec params() throws Exception { KeyPairGenerator g = KeyPairGenerator.getInstance("EC"); g.initialize(new ECGenParameterSpec("secp256r1")); return ((ECPublicKey) g.generateKeyPair().getPublic()).getParams(); }

  static void channel(Context c) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationChannel ch = new NotificationChannel(CH, "تنبيهات فانتازي برو", NotificationManager.IMPORTANCE_HIGH); ch.setDescription("التشكيلات والأهداف والإصابات والأسعار والإغلاق"); ch.enableVibration(true);
    c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
  }
  static void show(Context c, JSONObject d) throws Exception {
    channel(c); String tag = d.optString("tag", "fp"), title = d.optString("title", "فانتازي برو"), body = d.optString("body", ""), url = d.optString("url", "/");
    Intent i = new Intent(c, Start.class).setAction(Intent.ACTION_VIEW).setData(Uri.parse(SITE + (url.startsWith("/") ? url : "/"))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    i.putExtra("click", new JSONObject().put("tag", tag).put("title", title).put("body", body).put("url", url).put("link", d.optString("link", "")).toString());
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
    b.setSmallIcon(R.drawable.ic_stat).setColor(0xFF1F7A4D).setContentTitle(title).setContentText(body.split("\n")[0]).setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true).setShowWhen(true).setWhen(System.currentTimeMillis())
      .setContentIntent(PendingIntent.getActivity(c, tag.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(tag, 1, b.build());
  }
}
