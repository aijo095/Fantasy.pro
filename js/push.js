/* إشعارات الجوال (Web Push): تسجيل الـ Service Worker والاشتراك ومزامنة التفضيلات */
import { ST } from './store.js';
import { srvToken, firebaseOn, getIdToken } from './auth.js';
import { lang } from './i18n.js';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

let regP = null;
export function registerSW() {
  if (!('serviceWorker' in navigator)) return null;
  if (!regP) regP = navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => null);
  navigator.serviceWorker.addEventListener?.('message', (e) => { if (e.data?.type === 'open') window.dispatchEvent(new Event('fp-open')); if (e.data?.type === 'push') window.dispatchEvent(new CustomEvent('fp-push', { detail: e.data.d })); });
  return regP;
}
const b64ToU8 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
// هوية المستخدم للسيرفر: توكن Firebase إذا مفعّل، وإلا توكن الحساب القديم
const hasAcc = () => !!((firebaseOn && ST.user) || srvToken());
async function tok() { if (firebaseOn) { try { const t = await getIdToken(); if (t) return t; } catch {} } return srvToken(); }
async function api(action, body = {}) {
  const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, token: await tok(), prev: firebaseOn ? srvToken() : '', ...body }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'خطأ ' + r.status);
  return d;
}
const ctx = () => ({ teamId: ST.profile?.teamId, prefs: ST.prefs, lang: lang(), watch: [...(ST.watch || [])] });

/** حالة الإشعارات: unsupported | need-install | need-account | denied | off | on */
export async function pushState() {
  const N = nativeInfo(); if (N) return !hasAcc() ? 'need-account' : N.ok === false ? 'denied' : isOff() ? 'off' : 'on';
  if (!pushSupported()) return isIOS() && !isStandalone() ? 'need-install' : 'unsupported';
  if (isIOS() && !isStandalone()) return 'need-install';
  if (!hasAcc()) return 'need-account';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registerSW(); if (!reg) return 'unsupported';
  const sub = await reg.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}
/* المستخدم طفاها بنفسه؟ ما نرجعها من ورا ظهره */
const OFF = 'fp_push_off';
/* تطبيق الأندرويد: يستلم من Google مباشرة بدون Chrome، فاشتراكه يجي من التطبيق نفسه (index.html ياخذه من الرابط) */
export const nativeInfo = () => { try { const o = JSON.parse(localStorage.getItem('fp_native') || 'null'); return o?.pid || o?.sub?.endpoint ? o : null; } catch { return null; } };
const nativeSub = () => { const o = nativeInfo(); return o?.sub ? { ...o.sub, n: 1 } : undefined; };
/** داخل نسخة الأندرويد القديمة (إشعاراتها تمر من Chrome) */
export const oldApk = () => { try { return sessionStorage.getItem('fp_apk') === '1' && !localStorage.getItem('fp_native'); } catch { return false; } };
/** التطبيق صار يستلم بنفسه: نلغي اشتراك Chrome حتى ما يوصل الإشعار مرتين */
async function dropWeb() { try { const reg = await navigator.serviceWorker?.getRegistration(), s = await reg?.pushManager?.getSubscription(); if (s) { await api('unsubscribe', { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe(); } } catch {} }
export const isOff = () => { try { return localStorage.getItem(OFF) === '1'; } catch { return false; } };
const setOff = (v) => { try { v ? localStorage.setItem(OFF, '1') : localStorage.removeItem(OFF); } catch {} };
const u8b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** اشتراك صالح بنفس مفتاح السيرفر (يجدده إذا ضاع أو تبدّل المفتاح) */
async function goodSub(reg, key) {
  let sub = await reg.pushManager.getSubscription(); const k = sub?.options?.applicationServerKey;
  if (sub && k && key && u8b64(k) !== key) { await sub.unsubscribe().catch(() => {}); sub = null; }
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key) });
}
export async function enablePush() {
  if (nativeInfo()) { if (nativeInfo().ok === false) throw new Error('فعّل إشعارات فانتازي برو من إعدادات التلفون، وافتح التطبيق من جديد'); setOff(false); await dropWeb(); return nativeInfo().pid ? api('prefs', { sub: nativeSub(), pid: nativeInfo().pid, ...ctx() }) : api('subscribe', { sub: nativeSub(), ...ctx() }); }
  const cfg = await (await fetch('/api/push')).json();
  if (!cfg.enabled) throw new Error('السيرفر غير مهيأ للإشعارات');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('ما انعطى إذن الإشعارات');
  const reg = await registerSW(); await navigator.serviceWorker.ready;
  setOff(false); const sub = await goodSub(reg, cfg.key);
  return api('subscribe', { sub: sub.toJSON(), ...ctx() });
}
export async function disablePush() {
  setOff(true);
  const N = nativeInfo(); if (N) { if (N.pid) await api('prefs', { ...ctx(), pid: N.pid, off: 1 }).catch(() => {}); await api('unsubscribe', { endpoint: N.sub?.endpoint, pid: N.pid }).catch(() => {}); return; }
  const reg = await registerSW(); const sub = await reg?.pushManager.getSubscription();
  if (sub) { await api('unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
}
export const testPush = async () => { const N = nativeInfo(); let ep = N?.sub?.endpoint; if (!N) try { ep = (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.endpoint; } catch {} return api('test', { ep: ep || 'none', pid: N?.pid }); };
let syncT = 0;
/** يرسل التفضيلات وقائمة المراقبة للسيرفر (مؤخَّر حتى ما يتكرر) */
export function syncPush() {
  if (!hasAcc()) return;
  if (nativeInfo()) { clearTimeout(syncT); syncT = setTimeout(async () => { try { const d = await api('prefs', { ...ctx(), sub: isOff() ? undefined : nativeSub(), pid: nativeInfo().pid, ...(isOff() ? { off: 1 } : {}) }); if (!d.gone) await dropWeb(); /* إذا العنوان مات، تطبيق الأندرويد يبدله ويبلغ السيرفر وحده */ } catch {} }, 800); return; }
  if (!pushSupported() || Notification.permission !== 'granted') return;
  clearTimeout(syncT); syncT = setTimeout(async () => { try {
    let sub = null; const reg = isOff() ? null : await registerSW();
    if (reg) { await navigator.serviceWorker.ready; sub = await reg.pushManager.getSubscription().catch(() => null);
      if (!sub) { const cfg = await (await fetch('/api/push')).json(); if (cfg.enabled) sub = await goodSub(reg, cfg.key).catch(() => null); } }
    const d = await api('prefs', { ...ctx(), sub: sub?.toJSON() });
    if (d.gone && sub) { await sub.unsubscribe().catch(() => {}); sub = await goodSub(reg, d.key); await api('subscribe', { sub: sub.toJSON(), ...ctx() }); return; } // اشتراك ميت عند آبل/كوكل: نسوي غيره
    if (sub && d.key) { const s2 = await goodSub(reg, d.key); if (s2.endpoint !== sub.endpoint) await api('subscribe', { sub: s2.toJSON(), ...ctx() }); }
  } catch {} }, 800);
}

/* إشعارات وصلت لتطبيق الأندرويد وهو مسكّر: ناخذ نسختها للجرس */
let inbT = 0; // كل 3 دقايق والتطبيق مفتوح، وفوراً من ترجعله
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - inbT > 15e3) inbT = 0; });
export async function nativeInbox() {
  if (!nativeInfo() || !hasAcc() || Date.now() - inbT < 180e3) return []; inbT = Date.now();
  try { return (await api('inbox')).list || []; } catch { return []; }
}
