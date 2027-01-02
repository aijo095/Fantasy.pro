/* =========================================================
   /api/push — اشتراك إشعارات الآيفون/المتصفح
   GET            → { enabled, key }  (مفتاح VAPID العام)
   POST subscribe → يحفظ الاشتراك ويا رقم الفريق والتفضيلات
   POST prefs     → يحدّث التفضيلات
   POST unsubscribe / test
========================================================= */
import crypto from 'node:crypto';
import { kv, kvPipe, getJ, setJ, kvEnabled, send, readBody } from './_kv.js';
import { getVapid, sendPush, goneKey } from './_webpush.js';
import { verify } from './account.js';
import { verifyFirebase } from './_fbauth.js';

/** بصمة الجهاز ← حسابه: إذا بدّل حساب ما يوصله إشعار الحسابين، وإذا المتصفح جدّد الاشتراك نعرف لمن */
const epKey = (e) => 'push:ep:' + crypto.createHash('sha1').update(e).digest('hex');
const PID = /^[\w-]{20,40}$/;
const clean = (s) => (s?.endpoint && /^https:\/\//.test(s.endpoint) && s.keys?.p256dh && s.keys?.auth ? { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth }, ...(s.n && /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)\//.test(s.endpoint) ? { n: 1, ...(PID.test(s.pid || '') ? { pid: s.pid } : {}) } : {}), at: Date.now() } : null);
/** يضيف الجهاز للحساب ويشيله من أي حساب ثاني. يرجّع true إذا جان ناقص */
async function attach(cur, uid, s) {
  const o = cur.subs.find((x) => x.endpoint === s.endpoint), isNew = !o || o.keys?.p256dh !== s.keys.p256dh || o.keys?.auth !== s.keys.auth;
  const [own, dead] = (await kv('MGET', epKey(s.endpoint), goneKey(s.endpoint))) || [];
  if (dead) return null; // خدمة آبل/كوكل كالت هذا الاشتراك انتهى
  if (own && own !== uid) { const O = await getJ('push:' + own); if (O?.subs) { O.subs = O.subs.filter((x) => x.endpoint !== s.endpoint); await setJ('push:' + own, O); if (!O.subs.length) await kv('SREM', 'push:users', own); } }
  if (own !== uid) await kv('SET', epKey(s.endpoint), uid);
  // تطبيق أندرويد جديد: إشعار ترحيب يأكد للمستخدم، ويكشف إذا العنوان ميت من البداية (والتطبيق يبدله وحده)
  if (isNew && s.n && !o) {
    const r = await sendPush(s, { title: 'فانتازي برو ✓', body: 'إشعاراتك صارت توصل والتطبيق مسكّر.', url: '/#notifs', tag: 'welcome' }, { urgency: 'high' }).catch(() => null);
    if (r?.gone) { await kv('SET', goneKey(s.endpoint), '1', 'EX', 60 * 86400); return null; }
  }
  if (isNew) cur.subs = [s, ...cur.subs.filter((x) => x.endpoint !== s.endpoint && !(s.pid && x.pid === s.pid))].slice(0, 5); // نفس الجهاز بعنوان جديد = يحل محل القديم
  return isNew;
}

/** عنوان وصل من التطبيق قبل ما يسجل المستخدم دخول */
async function claim(pid) { const s = await getJ('push:pidsub:' + pid); if (s) await kv('DEL', 'push:pidsub:' + pid); return s; }

export default async function handler(req, res) {
  if (!kvEnabled) return send(res, 200, { enabled: false });
  if (req.method === 'GET') { const V = await getVapid(); return send(res, 200, { enabled: true, key: V.pub }); }
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const origin = req.headers.origin || req.headers.referer || '';
  if (origin && host && !origin.includes(host)) return send(res, 403, { error: 'forbidden' });
  let b; try { b = await readBody(req); } catch { return send(res, 400, { error: 'bad json' }); }
  // المتصفح جدّد الاشتراك بالخلفية (بدون فتح التطبيق): الرابط القديم السري هو الإثبات
  if (b.action === 'rotate') {
    const s = clean(b.sub), own = b.old && (await kv('GET', epKey(String(b.old)))); if (!s || !own) return send(res, 404, { error: 'unknown' });
    const c = (await getJ('push:' + own)) || { subs: [], prefs: {} }; const was = c.subs.find((x) => x.endpoint === b.old); if (!was && !(await kv('GET', goneKey(String(b.old))))) return send(res, 404, { error: 'unknown' }); // أو انشال لأن عنوانه انتهى
    if (was?.n) s.n = 1;
    c.subs = c.subs.filter((x) => x.endpoint !== b.old); await attach(c, own, s); await setJ('push:' + own, c); await kv('SADD', 'push:users', own); await kv('DEL', 'push:snap', epKey(String(b.old)));
    return send(res, 200, { ok: true });
  }
  if (b.action === 'alive') return send(res, 200, { gone: !!(b.ep && (await kv('GET', goneKey(String(b.ep))))) });
  // تطبيق الأندرويد يبعث عنوانه برقمه السري. إذا الصفحة بعدها ما ربطت الرقم بحساب، ينتظر لحد ما تربطه
  if (b.action === 'pair') {
    const s = clean({ ...b.sub, n: 1, pid: b.pid }); if (!s?.pid) return send(res, 400, { error: 'bad' });
    const own = await kv('GET', 'push:pid:' + s.pid);
    if (!own) { if (await kv('GET', goneKey(s.endpoint))) return send(res, 200, { gone: true }); await setJ('push:pidsub:' + s.pid, s, 30 * 86400); return send(res, 200, { ok: true, wait: true }); }
    const c = (await getJ('push:' + own)) || { subs: [], prefs: {} }; if (c.off?.includes(s.pid)) return send(res, 200, { ok: true, off: true });
    const r = await attach(c, own, s); if (r === null) return send(res, 200, { gone: true });
    if (r) { await setJ('push:' + own, c); await kv('SADD', 'push:users', own); await kv('DEL', 'push:snap'); }
    return send(res, 200, { ok: true });
  }
  const uid = verify(b.token) || (await verifyFirebase(b.token));
  if (!uid) return send(res, 401, { error: 'سجّل دخول بحساب أولاً' });
  const key = 'push:' + uid;
  const cur = (await getJ(key)) || { subs: [], prefs: {} };
  try {
    if (b.action === 'subscribe') {
      const s = b.sub;
      if (!s?.endpoint || !/^https:\/\//.test(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth) return send(res, 400, { error: 'اشتراك غير صالح' });
      if ((await attach(cur, uid, clean(s))) === null) return send(res, 200, { ok: false, gone: true });
      if (b.teamId) cur.teamId = +b.teamId;
      if (b.prefs) cur.prefs = b.prefs;
      if (b.lang) cur.lang = b.lang;
      if (Array.isArray(b.watch)) cur.watch = b.watch.slice(0, 60).map(Number);
      await setJ(key, cur); await kv('SADD', 'push:users', uid); await kv('DEL', 'push:snap'); // المشترك الجديد يبين للإشعارات فوراً
      // نفس الجهاز كان مشترك بحساب قديم؟ نشيله حتى ما يوصل الإشعار مرتين
      const old = verify(b.prev);
      if (old && old !== uid) { const O = await getJ('push:' + old); if (O?.subs) { O.subs = O.subs.filter((x) => x.endpoint !== s.endpoint); await setJ('push:' + old, O); if (!O.subs.length) await kv('SREM', 'push:users', old); } }
      return send(res, 200, { ok: true, devices: cur.subs.length });
    }
    if (b.action === 'prefs') {
      const was = JSON.stringify(cur), s = b.sub ? clean({ ...b.sub, pid: b.pid }) : PID.test(b.pid || '') && !b.off ? await claim(b.pid) : null;
      if (PID.test(b.pid || '')) { const k = 'push:pid:' + b.pid; if ((await kv('GET', k)) !== uid) await kv('SET', k, uid); cur.off = (cur.off || []).filter((x) => x !== b.pid); if (b.off) cur.off.push(b.pid); if (!cur.off.length) delete cur.off; }
      // كل فتحة للتطبيق تتأكد إن هذا الجهاز مسجل فعلاً عند السيرفر، وترجعه إذا ناقص
      const fixed = s ? await attach(cur, uid, s) : false;
      if (b.prefs) cur.prefs = b.prefs;
      if (b.teamId) cur.teamId = +b.teamId;
      if (b.lang) cur.lang = b.lang;
      if (Array.isArray(b.watch)) cur.watch = b.watch.slice(0, 60).map(Number);
      if (cur.subs.length) { if (JSON.stringify(cur) !== was) { await setJ(key, cur); await kv('DEL', 'push:snap'); } if (s) await kv('SADD', 'push:users', uid); } else if (JSON.stringify(cur) !== was) await setJ(key, cur);
      return send(res, 200, { ok: true, fixed: !!fixed, ...(fixed === null ? { gone: true } : {}), key: (await getVapid()).pub });
    }
    if (b.action === 'inbox') {
      const [L] = await kvPipe([['LRANGE', 'inb:' + uid, 0, 49], ['DEL', 'inb:' + uid]]);
      return send(res, 200, { list: (L || []).map((x) => { try { return typeof x === 'string' ? JSON.parse(x) : x; } catch { return null; } }).filter(Boolean) });
    }
    if (b.action === 'unsubscribe') {
      cur.subs = cur.subs.filter((x) => x.endpoint !== b.endpoint && !(b.pid && x.pid === b.pid));
      await setJ(key, cur); await kv('DEL', 'push:snap');
      if (!cur.subs.length) await kv('SREM', 'push:users', uid);
      return send(res, 200, { ok: true });
    }
    if (b.action === 'test') {
      Object.defineProperty(cur, 'subs0', { value: cur.subs, enumerable: false });
      const out = await Promise.all(cur.subs.map((s) => sendPush(s, { title: 'فانتازي برو ✓', body: 'الإشعارات شغالة! راح توصلك تنبيهات فريقك هنا.', url: '/#notifs', tag: 'test' }, { urgency: 'high' }).catch(() => ({ ok: false, status: 0 }))));
      const gone = new Set(cur.subs.filter((_, i) => out[i].gone).map((s) => s.endpoint));
      if (gone.size) { cur.subs = cur.subs.filter((s) => !gone.has(s.endpoint)); await setJ(key, cur); }
      // نتيجة هذا الجهاز بالذات (مو أي جهاز ثاني بالحساب)
      const me = b.ep || b.pid ? cur.subs0.findIndex((x) => x.endpoint === b.ep || (b.pid && x.pid === b.pid)) : -2;
      return send(res, 200, { mine: me === -2 ? null : me < 0 ? 'none' : out[me].ok ? 'ok' : out[me].gone ? 'gone' : 'fail', ok: out.some((o) => o.ok), sent: out.filter((o) => o.ok).length, statuses: out.map((o) => o.status) });
    }
    if (b.action === 'status') return send(res, 200, { devices: cur.subs.length, endpoints: cur.subs.map((s) => s.endpoint.slice(-12)) });
    return send(res, 400, { error: 'unknown action' });
  } catch (e) { return send(res, 502, { error: e.message }); }
}
