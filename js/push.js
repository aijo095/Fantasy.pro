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
  const reg = await registerSW(); const sub = await reg?.pushManager.getSubscription();
  if (sub) { await api('unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
}
export const testPush = () => api('test');
let syncT = 0;
/** يرسل التفضيلات وقائمة المراقبة للسيرفر (مؤخَّر حتى ما يتكرر) */
export function syncPush() {
  if (!hasAcc() || !pushSupported() || Notification.permission !== 'granted') return;
  clearTimeout(syncT); syncT = setTimeout(async () => { try {
    let sub = null; const reg = isOff() ? null : await registerSW();
    if (reg) { await navigator.serviceWorker.ready; sub = await reg.pushManager.getSubscription().catch(() => null);
      if (!sub) { const cfg = await (await fetch('/api/push')).json(); if (cfg.enabled) sub = await goodSub(reg, cfg.key).catch(() => null); } }
    const d = await api('prefs', { ...ctx(), sub: sub?.toJSON() });
    if (sub && d.key) { const s2 = await goodSub(reg, d.key); if (s2.endpoint !== sub.endpoint) await api('subscribe', { sub: s2.toJSON(), ...ctx() }); }
  } catch {} }, 800);
}
