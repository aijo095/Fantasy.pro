/* مركز الإشعارات + الإعدادات + شاشة "المزيد" */
import { ST, saveNotifs } from '../store.js';
import { t, tt, lang } from '../i18n.js';
import { esc, I, toast, timeAgo, fmtTime, LS, CLUB_AR, crest } from '../ui.js';
import * as AU from '../auth.js';
import { CONFIG } from '../config.js';
import * as FPL from '../fpl.js';
import { updateBadge, loadAll } from '../app.js';
import * as PU from '../push.js';
import { clearNotifs } from '../notify.js';

let filter = 'all';
const TYPES = [['all', tt('الكل', 'All')], ['deadline', tt('الإغلاق', 'Deadline')], ['injury', tt('الإصابات', 'Injuries')], ['price', tt('الأسعار', 'Prices')], ['goals', tt('الأهداف', 'Goals')], ['league', tt('الدوريات', 'Leagues')]];
const GROUP = { sub: 'goals', lineup: 'goals', deadline: 'deadline', injury: 'injury', absent: 'injury', price: 'price', transfer: 'price', goal: 'goals', assist: 'goals', red: 'goals', start: 'goals', league: 'league', admin: 'all' };
const COL = { sub: '#34D399', lineup: '#A78BFA', deadline: '#34D399', injury: '#F59E0B', absent: '#EF4444', price: '#60A5FA', transfer: '#60A5FA', goal: '#10B981', assist: '#10B981', red: '#EF4444', start: '#A78BFA', league: '#34D399', admin: '#A78BFA' };

export function vNotifs() {
  const list = ST.notifs.filter((n) => filter === 'all' || GROUP[n.type] === filter);
  return `<div class="seg" style="overflow-x:auto">${TYPES.map(([k, l]) => `<button class="${filter === k ? 'on' : ''}" onclick="nFilter('${k}')">${l}</button>`).join('')}</div>
   <div style="display:flex;gap:8px;margin:12px 0"><button class="btn btn-g btn-sm" onclick="nReadAll()">${I('i-check')}${tt('تعليم الكل كمقروء', 'Mark all read')}</button><button class="btn btn-g btn-sm" onclick="nClear()">${I('i-trash')}${tt('مسح', 'Clear')}</button><button class="btn btn-g btn-sm" onclick="go('settings')" style="margin-inline-start:auto">${I('i-settings')}</button></div>
   ${list.length ? `<div class="card" style="padding:4px 0">${list.map((n, i) => `<div class="ntf row tap ${n.read ? '' : 'unread'}" onclick="nOpen(${ST.notifs.indexOf(n)})" style="padding:12px 14px;${i ? 'border-top:1px solid var(--line)' : ''}">
      <div class="ai" style="background:${COL[n.type] || '#60A5FA'}22;color:${COL[n.type] || '#60A5FA'}">${I({ 'i-ball': 'i-fire', 'i-trend': 'i-coin' }[n.icon] || n.icon || 'i-bell')}</div>
      <div class="info"><b style="font-size:13.5px">${esc(n.title)}</b>${n.body ? `<span class="ntf-bd">${esc(n.body)}</span>` : ''}<span class="ntf-tm">${timeAgo(n.t)}</span></div>${n.read ? '' : '<i style="width:8px;height:8px;border-radius:50%;background:#34D399;flex:none"></i>'}</div>`).join('')}</div>`
    : `<div class="empty">${I('i-bell', 'i', 'width:42px;height:42px')}<b>${tt('ما في إشعارات', 'No notifications')}</b><p class="mut">${tt('الإشعارات تتولد من بيانات حقيقية: قرب الإغلاق، إصابات لاعبينك، تغير الأسعار، أهداف لاعبينك أثناء المباريات، وتغير ترتيبك.', 'Generated from real data: deadlines, injuries, price changes, live goals and rank changes.')}</p></div>`}`;
}
Object.assign(window, {
  nFilter: (k) => { filter = k; window.render(); },
  nReadAll: () => { ST.notifs.forEach((n) => (n.read = true)); saveNotifs(); updateBadge(); window.render(); },
  nClear: () => { clearNotifs(); updateBadge(); window.render(); },
  nOpen: (i) => { const n = ST.notifs[i]; if (!n) return; n.read = true; saveNotifs(); updateBadge(); window.render(); import('../notif-open.js').then((m) => m.openNotif(n)).catch(() => toast(tt('ما كدرنا نفتح الإشعار', 'Could not open this'))); },
});

/* ---------- الإعدادات ---------- */
const PREFS = [['deadline', tt('قرب إغلاق الجولة', 'Deadline reminders')], ['injury', tt('إصابات وغيابات لاعبيني', 'Injuries & absences')], ['price', tt('تغير الأسعار (فريقي وقائمة المراقبة)', 'Price changes')], ['goals', tt('أهداف وصناعات وإنذارات وطرد لاعبيني (مباشر)', 'Live goals/assists/reds')], ['subs', tt('تبديلات لاعبيني: نزول من الدكة أو خروج (مباشر)', 'My players’ substitutions (live)')], ['lineups', tt('التشكيلة الرسمية لمباريات لاعبيني', 'Official lineups for my players')], ['start', tt('بداية المباريات', 'Kick-offs')], ['league', tt('تغير ترتيبي بالدوريات', 'League rank changes')]];
export function vSettings() {
  const U = ST.user, P = ST.profile, prov = AU.linkedProviders();
  const sw = (on, fn) => `<button class="switch ${on ? 'on' : ''}" onclick="${fn}" aria-pressed="${on}"><i></i></button>`;
  const lu = ST.G.fetchedAt || Date.now();
  return `<div class="card row"><div class="tm" style="width:52px;height:52px;border-radius:16px;background:var(--g1);color:var(--on-acc);display:grid;place-items:center;font-weight:700;font-size:22px">${esc((U.name || '?').trim()[0])}</div><div class="info"><b>${esc(U.name || '')}</b><span>${esc(U.email || U.username || '')} · ${AU.firebaseOn || AU.srvToken() ? tt('حساب سحابي — يشتغل من أي جهاز', 'Cloud account') : tt('وضع تجريبي محلي (بدون Firebase)', 'Local demo mode (no Firebase)')}</span></div>${ST.admin ? '<span class="tag violet">Admin</span>' : ''}</div>
   <div class="sec"><h2>${I('i-pitch')}${tt('فريق الفانتازي', 'FPL team')}</h2></div>
   <div class="card"><div class="set-row"><span>${tt('اسم الفريق', 'Team')}</span><b>${esc(ST.E.entry.name)}</b></div><div class="set-row"><span>Team ID</span><b class="num">${P.teamId}</b></div><div class="set-row"><span>${tt('النادي المفضل', 'Favourite club')}</span><select class="sel" onchange="setFav(this.value)"><option value="">—</option>${Object.values(ST.G.teams).map((tm) => `<option value="${tm.id}" ${String(P.fav) === String(tm.id) ? 'selected' : ''}>${lang() === 'en' ? tm.name : CLUB_AR[tm.short] || tm.name}</option>`).join('')}</select></div>
    <button class="btn btn-g btn-b" style="margin-top:10px" onclick="changeTeam()">${I('i-swap')}${tt('تغيير رقم الفريق', 'Change Team ID')}</button></div>
   ${AU.firebaseOn ? `<div class="sec"><h2>${I('i-shield')}${tt('طرق الدخول المرتبطة', 'Linked sign-in methods')}</h2></div>
   <div class="card">${AU.firebaseOn ? [['google', 'google.com', 'Google'], ['apple', 'apple.com', 'Apple'], ['facebook', 'facebook.com', 'Facebook'], ['twitter', 'twitter.com', 'X']].filter(([k]) => CONFIG.providers[k === 'twitter' ? 'x' : k]).map(([k, id, n]) => `<div class="set-row"><span>${n}</span>${prov.includes(id) ? `<span class="tag lime">${I('i-check')}${tt('مرتبط', 'Linked')}</span>` : `<button class="btn btn-g btn-sm" onclick="linkP('${k}')">${tt('ربط', 'Link')}</button>`}</div>`).join('') : `<p class="mut" style="font-size:13px;margin:0">${tt('ربط Google/Apple/Facebook يحتاج إعداد Firebase (شوف README).', 'Linking providers requires Firebase setup (see README).')}</p>`}</div>` : ''}
   <div class="sec"><h2>${I('i-bell')}${tt('الإشعارات', 'Notifications')}</h2></div>
   <div class="card push-card" id="pushCard">${pushCardHTML()}</div>
   <div class="card" style="margin-top:10px">${PREFS.map(([k, l]) => `<div class="set-row"><span>${l}</span>${sw(ST.prefs[k] !== false, `setPref('${k}')`)}</div>`).join('')}
    <div class="set-row"><span>${tt('إشعارات المتصفح', 'Browser notifications')}<br><small class="mut">${'Notification' in window ? tt('تشتغل والتطبيق مفتوح بالخلفية', 'Works while the app is open in background') : tt('المتصفح لا يدعمها', 'Not supported')}</small></span>${sw(ST.prefs.browser && 'Notification' in window && Notification.permission === 'granted', 'setBrowserN()')}</div></div>
   ${appearanceHTML()}
   <div class="sec"><h2>${I('i-globe')}${tt('عام', 'General')}</h2></div>
   <div class="card"><div class="set-row"><span>${tt('اللغة', 'Language')}</span><button class="btn btn-g btn-sm" onclick="toggleLang()">${lang() === 'ar' ? 'English' : 'العربية'}</button></div>
    <div class="set-row"><span>${tt('آخر تحديث للبيانات', 'Last data update')}</span><b class="num" style="font-size:12px">${fmtTime(new Date(lu).toISOString())}</b></div>
    <div class="set-row"><span>${tt('مصدر البيانات', 'Data source')}</span><span class="mut" style="font-size:12px">fantasy.premierleague.com (API)</span></div>
    <button class="btn btn-g btn-b" style="margin-top:10px" onclick="loadAll(true)">${I('i-refresh')}${tt('تحديث البيانات الآن', 'Refresh data now')}</button>
    <button class="btn btn-g btn-b" style="margin-top:8px" onclick="clearCache()">${I('i-trash')}${tt('مسح الكاش المحلي', 'Clear local cache')}</button></div>
   <button class="btn btn-r btn-b" style="margin-top:14px" onclick="doLogout()">${I('i-logout')}${tt('تسجيل الخروج', 'Sign out')}</button>
   <p class="mut" style="text-align:center;font-size:11px;margin-top:12px">${tt('تطبيق مستقل غير تابع للدوري الإنجليزي. البيانات من واجهة الفانتازي العامة.', 'Independent app, not affiliated with the Premier League.')}</p>`;
}
/* ---------- المظهر: ألوان وخلفيات مريحة للبصر ---------- */
const THEMES = [
  ['def', tt('الأصلي', 'Original'), tt('أسود وأخضر زمردي', 'Black & emerald'), '#0A0D14', '#171C27', '#34D399'],
  ['royal', tt('أزرق ملكي', 'Royal blue'), tt('كحلي غامق وأزرق ساطع', 'Deep navy & bright blue'), '#080D1C', '#172242', '#4F8CFF'],
  ['cyan', tt('فيروزي', 'Cyan'), tt('أخضر بحري وفيروزي حيوي', 'Sea dark & vivid cyan'), '#061316', '#132F36', '#22D3EE'],
  ['violet', tt('بنفسجي', 'Violet'), tt('ليلي وبنفسجي لامع', 'Night & bright violet'), '#0D0A1C', '#221C42', '#9D7BFF'],
  ['gold', tt('ذهبي فاخر', 'Premium gold'), tt('أسود دافئ وذهبي', 'Warm black & gold'), '#110F0A', '#282318', '#F5B83D'],
  ['crimson', tt('أحمر ناري', 'Crimson'), tt('غامق وأحمر حيوي', 'Dark & vivid red'), '#130A0D', '#2D1922', '#FF4D6D'],
  ['sunset', tt('برتقالي غروب', 'Sunset'), tt('بني غامق وبرتقالي', 'Dark brown & orange'), '#130D09', '#2D2017', '#FF8A3D'],
  ['pink', tt('وردي', 'Pink'), tt('غامق ووردي لامع', 'Dark & bright pink'), '#140A13', '#2E192D', '#F472B6'],
];
const BGS = [['live', tt('حيّة', 'Live')], ['stars', tt('نجوم', 'Stars')], ['waves', tt('أمواج', 'Waves')], ['glow', tt('أضواء', 'Glow')], ['silk', tt('حرير', 'Silk')]];
const curTh = () => { try { const t = localStorage.getItem('fp_theme') || 'def'; return THEMES.some((x) => x[0] === t) ? t : 'def'; } catch { return 'def'; } };
const UIS = [
  ['def', tt('الأصلية', 'Original'), tt('غامقة بالأسود والأخضر', 'Dark, black & green'), '#0B0E0C', '#151916', '#1C211D', '#151916', '#7FE6A6'],
  ['mint', tt('زمرّد', 'Emerald'), tt('فاتحة بالأخضر الغامق والليموني', 'Light, deep green & lime'), '#EEF3EE', '#1C4532', '#FFFFFF', '#FFFFFF', '#D6F26A'],
  ['sky', tt('سماء', 'Sky'), tt('فاتحة بالنيلي والبنفسجي الهادئ', 'Light, indigo & lavender'), '#EEF0FA', '#1F2A80', '#FFFFFF', '#FFFFFF', '#2A37A0'],
];
const curUi = () => { try { const u = localStorage.getItem('fp_ui'); return u === 'mint' || u === 'sky' ? u : 'def'; } catch { return 'def'; } };
// ملفات الواجهة الفاتحة تنحمّل بس لمن يختارها، فالأصلية ما يزيد عليها شي
const uiCss = (ui) => { [['uiGen', `/${ui}-gen.css`], ['uiCss', `/${ui}.css`]].forEach(([id, href]) => {
  let l = document.getElementById(id); if (ui === 'def') { l?.remove(); return; }
  if (!l) { l = document.createElement('link'); l.rel = 'stylesheet'; l.id = id; document.head.appendChild(l); }
  if (!l.href.endsWith(href)) l.href = href; }); };
const curBg = () => { try { const b = localStorage.getItem('fp_bg'); return BGS.some((x) => x[0] === b) ? b : 'live'; } catch { return 'live'; } };
function appearanceHTML() {
  const th = curTh(), bg = curBg();
  const ui = curUi();
  return `<div class="sec"><h2>${I('i-sparkle')}${tt('المظهر', 'Appearance')}</h2></div>
   <div class="card"><div class="set-row" style="border:0;padding-bottom:4px"><span>${tt('واجهة التطبيق', 'App interface')}<br><small class="mut">${tt('الأصلية تبقى مثل ما هي، وتكدر ترجعلها بأي وقت', 'The original stays as is; switch back anytime')}</small></span></div>
    <div class="ui-grid ui-grid3">${UIS.map(([k, n, d, b, c, dd, nv, a]) => `<button class="ui-opt ${ui === k ? 'on' : ''}" type="button" onclick="setUi('${k}')" aria-pressed="${ui === k}" style="--pb:${b};--pc:${c};--pd:${dd};--pn:${nv};--pa:${a}"><div class="ui-prev"><i class="a"></i><i class="b"></i><i class="c"></i></div><span>${n}</span><small>${d}</small><i class="ui-ck">✓</i></button>`).join('')}</div></div>
   <div class="card ${ui !== 'def' ? 'th-lock' : ''}"><div class="set-row" style="border:0;padding-bottom:4px"><span>${tt('ألوان التطبيق', 'App colours')}<br><small class="mut">${tt('كل ثيم بلون رئيسي حيوي وخلفية غامقة مريحة', 'Each theme: a vivid accent on a comfortable dark base')}</small></span></div>
    <div class="th-grid">${THEMES.map(([k, n, d, b, s2, a]) => `<button class="th-opt ${th === k ? 'on' : ''}" onclick="setTheme('${k}')" style="--pb:${b};--ps:${s2};--pa:${a}"><div class="th-prev"><i></i><i></i><b></b><em></em></div><span>${n}</span><small>${d}</small><i class="th-ck">✓</i></button>`).join('')}</div>
   </div>
   <div class="card"><div class="set-row" style="border:0;padding:0 0 4px"><span>${tt('الخلفية', 'Background')}<br><small class="mut">${tt('كلها حيّة وتتحرك بهدوء، وتشتغل بكل الواجهات', 'All animated and gentle, on every interface')}</small></span></div>
    <div class="bg-row">${BGS.map(([k, n]) => `<button class="bg-opt ${bg === k ? 'on' : ''}" onclick="setBg('${k}')"><i class="${k}"></i>${n}</button>`).join('')}</div>
   </div>`;
}
function applyLook() {
  const r = document.documentElement, th = curTh(), bg = curBg(), ui = curUi();
  ui !== 'def' ? r.setAttribute('data-ui', ui) : r.removeAttribute('data-ui'); uiCss(ui);
  th === 'def' ? r.removeAttribute('data-th') : r.setAttribute('data-th', th);
  bg === 'live' ? r.removeAttribute('data-bg') : r.setAttribute('data-bg', bg);
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', ui === 'sky' ? '#1A2372' : ui === 'mint' ? '#EEF3EE' : (THEMES.find((x) => x[0] === th) || THEMES[0])[3]);
  window.dispatchEvent(new Event('fp-theme'));
}
applyLook();

let pushSt = null;
function pushCardHTML() {
  if (pushSt === null) { PU.pushState().then((v) => { pushSt = v; const c = document.getElementById('pushCard'); if (c) c.innerHTML = pushCardHTML(); }); return `<div class="mut" style="font-size:13px">${tt('جارِ التحقق…', 'Checking…')}</div>`; }
  const head = (sub) => `<div class="flex" style="gap:12px;align-items:center"><div class="pbig" style="background:${pushSt === 'on' ? 'rgba(var(--acc-rgb),.16)' : 'var(--s3)'};color:${pushSt === 'on' ? 'var(--acc)' : 'var(--mut)'}">${I('i-bell', 'i', 'width:20px;height:20px')}</div><div style="flex:1"><b style="font-size:14.5px">${tt('إشعارات على الجوال', 'Phone notifications')}</b><div class="mut" style="font-size:12.5px;line-height:1.6">${sub}</div></div>${pushSt === 'on' ? `<span class="tag lime">${I('i-check')}${tt('مفعّلة', 'On')}</span>` : ''}</div>`;
  const M = {
    on: [tt('توصلك حتى والتطبيق مسكّر: الإغلاق، الإصابات، الأسعار، الأهداف، ونهاية الجولة.', 'Delivered even when the app is closed.'), `<div class="flex" style="gap:8px;margin-top:12px"><button class="btn btn-g btn-sm" style="flex:1" onclick="pushTest(this)">${I('i-send')}${tt('إشعار تجريبي', 'Send test')}</button><button class="btn btn-g btn-sm" onclick="pushOff()">${tt('إيقاف', 'Turn off')}</button></div>`],
    off: [tt('فعّلها حتى يوصلك كل شي يخص فريقك والتطبيق مسكّر.', 'Turn on to get alerts even when the app is closed.'), `<button class="btn btn-p btn-b" style="margin-top:12px" onclick="pushOn(this)">${I('i-bell')}${tt('تفعيل الإشعارات', 'Enable notifications')}</button>`],
    'need-install': [tt('على الآيفون الإشعارات تشتغل بس من أيقونة الشاشة الرئيسية: افتح الموقع بسفاري ← زر المشاركة ← «إضافة إلى الشاشة الرئيسية»، وبعدها افتح التطبيق من الأيقونة وفعّلها من هنا.', 'On iPhone: add to Home Screen from Safari, open from the icon, then enable here.'), ''],
    'need-account': [tt('تحتاج تسجيل دخول بحساب (اسم مستخدم وكلمة مرور) حتى نعرف وين نرسل إشعاراتك.', 'Sign in with an account to enable.'), `<button class="btn btn-g btn-b" style="margin-top:12px" onclick="doLogout()">${tt('تسجيل الدخول بحساب', 'Sign in')}</button>`],
    denied: [PU.nativeInfo() || /android/i.test(navigator.userAgent) ? tt('الإذن مرفوض. فعّله من إعدادات التلفون ← التطبيقات ← فانتازي برو ← الإشعارات، وافتح التطبيق من جديد.', 'Permission denied: enable it in Android settings.') : tt('الإذن مرفوض. فعّله من إعدادات الآيفون ← الإشعارات ← فانتازي برو.', 'Permission denied — enable it in system settings.'), ''],
    unsupported: [tt('هذا المتصفح ما يدعم الإشعارات.', 'Not supported on this browser.'), ''],
  }[pushSt] || ['', ''];
  const N = PU.nativeInfo(), apk = (() => { try { return sessionStorage.getItem('fp_apk') === '1'; } catch { return false; } })();
  const dg = N ? `${tt('تطبيق الأندرويد', 'Android app')} ${esc(N.v || '')} · ${N.m === 'ws' ? tt('استلام مباشر بدون Google', 'direct, no Google') : tt('عن طريق Google', 'via Google')} · ${N.sub ? tt('العنوان جاهز', 'address ready') : tt('العنوان بعده ما جاهز', 'address pending')}${N.ok === false ? ` · ${tt('إذن الإشعارات مطفي بالتلفون', 'permission off')}` : ''}${N.st ? `<br><span dir="ltr">${esc(N.st)}</span>` : ''}` : apk ? tt('تطبيق أندرويد قديم، أو ما سلّم معلومات الإشعارات', 'Old Android app, or it did not pass its push info') : '';
  return head(M[0]) + M[1] + (dg ? `<div class="mut" style="font-size:11.5px;line-height:1.7;margin-top:10px">${dg}</div>` : '');
}
const refreshPush = async () => { pushSt = await PU.pushState(); const c = document.getElementById('pushCard'); if (c) c.innerHTML = pushCardHTML(); };
const persistPrefs = () => { PU.syncPush(); LS.set('fp_prefs', ST.prefs); ST.profile.notif = ST.prefs; AU.saveProfile(ST.user.uid, { notif: ST.prefs }).catch(() => {}); };
Object.assign(window, {
  pushOn: async (b) => { b.disabled = true; try { await PU.enablePush(); toast(tt('تم تفعيل الإشعارات ✓', 'Notifications on ✓')); await refreshPush(); PU.testPush().catch(() => {}); } catch (e) { toast(e.message); b.disabled = false; } },
  pushOff: async () => { await PU.disablePush(); toast(tt('تم الإيقاف', 'Turned off')); refreshPush(); },
  pushTest: async (b) => { b.disabled = true; try { const r = await PU.testPush(); toast(r.mine === 'ok' ? tt('انرسل لهذا الجهاز، راح يوصلك خلال ثواني', 'Sent to this device') : r.mine === 'none' ? tt('هذا الجهاز بعده ما مربوط بحسابك. سكّر التطبيق بالكامل وافتحه من جديد', 'This device is not linked yet. Fully close and reopen the app') : r.mine ? tt('ما انرسل لهذا الجهاز. سكّر التطبيق بالكامل وافتحه من جديد', 'Could not send to this device. Fully close and reopen the app') : r.sent ? tt('انرسل', 'Sent') : tt('ما وصل', 'Failed')); } catch (e) { toast(e.message); } b.disabled = false; },
  setPref: (k) => { ST.prefs[k] = ST.prefs[k] === false; persistPrefs(); window.render(); },
  setBrowserN: async () => {
    if (!('Notification' in window)) return toast(tt('المتصفح لا يدعم الإشعارات', 'Not supported'));
    if (ST.prefs.browser && Notification.permission === 'granted') { ST.prefs.browser = false; persistPrefs(); return window.render(); }
    const r = await Notification.requestPermission(); ST.prefs.browser = r === 'granted'; persistPrefs();
    toast(r === 'granted' ? tt('تم التفعيل', 'Enabled') : tt('رفض المتصفح الإذن', 'Permission denied')); window.render();
  },
  setFav: (v) => { ST.profile.fav = v ? +v : null; AU.saveProfile(ST.user.uid, { fav: ST.profile.fav }).catch(() => {}); toast(tt('تم الحفظ', 'Saved')); },
  linkP: async (k) => { try { await AU.linkProvider(k); toast(tt('تم الربط', 'Linked')); window.render(); } catch (e) { toast(AU.authError(e)); } },
  setTheme: (k) => { try { localStorage.setItem('fp_theme', k); } catch {} applyLook(); try { AU.saveProfile(ST.user.uid, { look: { th: k, bg: curBg(), ui: curUi() } }).catch(() => {}); } catch {} window.render(); },
  setUi: (k) => { try { localStorage.setItem('fp_ui', k); } catch {} applyLook(); try { AU.saveProfile(ST.user.uid, { look: { th: curTh(), bg: curBg(), ui: k } }).catch(() => {}); } catch {} window.render(); },
  setBg: (k) => { try { localStorage.setItem('fp_bg', k); } catch {} applyLook(); try { AU.saveProfile(ST.user.uid, { look: { th: curTh(), bg: k, ui: curUi() } }).catch(() => {}); } catch {} window.render(); },
  clearCache: () => { Object.keys(localStorage).filter((k) => k.startsWith('fpc_')).forEach((k) => localStorage.removeItem(k)); toast(tt('تم مسح الكاش', 'Cache cleared')); },
});

/* ---------- المزيد (موبايل) ---------- */
export function vMore() {
  const G = [[t('g_main'), [['check', 'i-check', tt('صلّح أخطاء فريقك قبل الديدلاين', 'Fix your team before the deadline')], ['search', 'i-sparkle', tt('اسأل عن أي شي بالفانتازي', 'Ask anything')], ['live', 'i-live', tt('النتائج والنقاط لحظة بلحظة', 'Live scores & points')], ['pulse', 'i-activity', tt('أحداث فريقك ومنافسك وترتيبك لحظة بلحظة', 'Your team, your rival and your rank — live')], ['news', 'i-news', tt('إصابات، إيقافات، تصريحات المدربين أول بأول', 'Injuries, bans, press — live')]]],
    [t('g_players'), [['leaders', 'i-chart', tt('الهدافين، الصناعة، البطاقات والتصديات بالترتيب', 'Goals, assists, defensive contributions, cards and saves since GW1')], ['tactical', 'i-pitch', tt('ملعب تفاعلي بكاميرا سينمائية وتحليل كامل لأي فريق', 'Cinematic tactical pitch for any team')], ['clubs', 'i-list', tt('كل الأندية: نتائجها، مبارياتها الجاية، ولاعبيها بالنقاط', 'All clubs: results, fixtures and players by points')], ['squads', 'i-layers', tt('5 تشكيلات للوايلد كارد والفري هيت', '5 squads for WC & FH')], ['market', 'i-swap', tt('بدلاء ضمن ميزانيتك', 'Replacements in budget')], ['prices', 'i-coin', tt('منو يصعد وينزل سعره', 'Who will rise or fall')], ['planner', 'i-season', tt('ارسم انتقالاتك لأربع جولات', 'Plan transfers 4 GWs ahead')], ['watch', 'i-star', tt('لاعبين تتابع سعرهم وأخبارهم', 'Players you track')], ['lab', 'i-lab', tt('هل الانتقال يستاهل؟', 'Is the move worth it?')], ['defcon', 'i-shield', tt('منو يجيب نقاط دفاعية +2', 'Who hits the +2 DefCon')], ['setpieces', 'i-target', tt('منو يسدد الجزاء والركنيات والفاولات', 'Penalty & set-piece takers')], ['compare', 'i-compare', tt('لحد 3 لاعبين', 'Up to 3 players')]]],
    [t('g_comp'), [['leagues', 'i-trophy', tt('الترتيب والمنافسين', 'Standings & rivals')], ['rivals', 'i-swords', tt('تشكيلات وانتقالات منافسينك + H2H', 'Rivals’ lineups, moves + H2H')], ['captains', 'i-crown', tt('منو اختاروا كابتن بكل جولة', 'Who got captained each GW')], ['elite', 'i-globe', tt('منو عند المتصدرين وما عندك', 'What the elite own that you don’t')], ['chips', 'i-bolt', tt('أفضل توقيت للأوراق', 'Best chip timing')], ['stats', 'i-history', tt('قراراتك ونتائجها', 'Your decisions')], ['achievements', 'i-medal', tt('شاراتك', 'Badges')], ...(localStorage.getItem('fp_jr') === '1' ? [['journey', 'i-season', tt('طريقك المضيء من الجولة الأولى لحد الكأس', 'Your glowing road from GW1 to the cup')]] : [])]],
    [t('g_more'), [['notifs', 'i-bell', tt('التنبيهات', 'Alerts')], ['settings', 'i-settings', tt('الحساب والتفضيلات', 'Account')], ...(ST.admin ? [['admin', 'i-admin', tt('إدارة التطبيق', 'Admin')]] : [])]]];
  // الملعب التحليلي: قسم رئيسي بأعلى «المزيد»
  const tac = `<button class="more-tac tap" onclick="go('tactical')"><span class="mt-glow"></span><span class="mt-pitch" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="mt-tx"><b>${tt('الملعب التحليلي', 'Tactical pitch')}</b><span>${tt('اختر أي فريق: تشكيلته بنقاط كل لاعب، أهدافه بالدقيقة والصانع، المساهمات الدفاعية، ونقاط كل لاعب مباراة بمباراة', 'Pick any team: lineup with points, every goal and assister, defensive contributions and match-by-match points')}</span></span>${I('i-chev', 'mt-chev')}</button>`;
  return tac + G.map(([g, items]) => `<div class="sec" style="margin-top:14px"><h2 style="font-size:13px;color:var(--mut);font-weight:600">${g}</h2></div><div class="list">${items.map(([v, ic, d]) => `<button class="row tap" style="width:100%;text-align:start" onclick="go('${v}')"><div class="pbig" style="background:var(--s3);color:var(--acc)">${I(ic, 'i', 'width:19px;height:19px')}</div><div class="info"><b>${t(v)}</b><span>${d}</span></div>${I('i-chev', 'chev')}</button>`).join('')}</div>`).join('');
}
export { loadAll };
