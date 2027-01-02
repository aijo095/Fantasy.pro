/* Service Worker — إشعارات الآيفون/المتصفح (بدون كاش حتى ما تعلق نسخة قديمة) */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
/* صندوق الوارد: أي إشعار يوصل للتلفون ينحفظ هنا بوقت وصوله، والتطبيق ياخذه للجرس (حتى لو جان مسكّر وقت الوصول) */
const inboxPut = (d) => new Promise((ok) => {
  const t = setTimeout(() => ok(false), 2500), end = (v) => { clearTimeout(t); ok(v); };
  try { const r = indexedDB.open('fp-inbox', 1); r.onupgradeneeded = () => r.result.createObjectStore('in', { autoIncrement: true }); r.onerror = () => end(false);
    r.onsuccess = () => { const db = r.result; try { const x = db.transaction('in', 'readwrite'); x.objectStore('in').add(d); x.oncomplete = () => { db.close(); end(true); }; x.onerror = x.onabort = () => { db.close(); end(false); }; } catch { db.close(); end(false); } };
  } catch { end(false); }
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  d.at = Date.now();
  e.waitUntil((async () => {
    const saved = inboxPut(d);
    // بدون عنوان: آبل تحط «from فانتازي برو» أول سطر، وتحته الخبر كامل
    const body = d.title && d.body ? `${d.title}\n${d.body}` : (d.title || d.body || ''); // العنوان سطر، والتفاصيل سطور تحته
    await self.registration.showNotification('', { body, icon: '/assets/icon-192.png', badge: '/assets/icon-192.png', tag: d.tag, data: { url: d.url || '/', tag: d.tag, title: d.title, body: d.body, link: d.link }, dir: 'rtl', lang: 'ar' });
    await saved;
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    cs.forEach((c) => c.postMessage({ type: 'push', d }));
    if (self.navigator && 'setAppBadge' in self.navigator) { try { await self.navigator.setAppBadge(); } catch {} }
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {}, url = d.url || '/';
  e.waitUntil((async () => {
    // الضغطة تنحفظ أول، والتطبيق هو اللي يفتح المكان الصحيح (notif-open.js) حتى لو جان مسكّر
    await inboxPut({ click: true, at: Date.now(), tag: d.tag, title: d.title, body: d.body, link: d.link, url });
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) { if ('focus' in c) { try { await c.focus(); } catch {} c.postMessage({ type: 'open' }); return; } }
    await self.clients.openWindow(url);
  })());
});
/* المتصفح جدّد الاشتراك بالخلفية: نبلغ السيرفر بالجديد حتى ما تنقطع الإشعارات */
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    const old = e.oldSubscription; if (!old) return;
    const sub = e.newSubscription || (await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: old.options.applicationServerKey }));
    await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'rotate', old: old.endpoint, sub: sub.toJSON() }) });
  })().catch(() => {}));
});
