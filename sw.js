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
    await self.registration.showNotification('', { body, icon: '/assets/icon-192.png', badge: '/assets/icon-192.png', tag: d.tag, data: { url: d.url || '/' }, dir: 'rtl', lang: 'ar' });
    await saved;
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    cs.forEach((c) => c.postMessage({ type: 'push', d }));
    if (self.navigator && 'setAppBadge' in self.navigator) { try { await self.navigator.setAppBadge(); } catch {} }
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) { if ('focus' in c) { await c.focus(); try { await c.navigate(url); } catch {} return; } }
    await self.clients.openWindow(url);
  })());
});
