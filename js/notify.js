/* مركز الإشعارات: يولّد التنبيهات من البيانات الحقيقية (بدون تنبيهات وهمية) */
import { upcoming } from './fpl.js';
import { ST, saveNotifs, PM, tName } from './store.js';
import { tt } from './i18n.js';
import { toast, LS } from './ui.js';

const PREF = { lineup: 'lineups', deadline: 'deadline', injury: 'injury', absent: 'injury', price: 'price', goal: 'goals', assist: 'goals', red: 'goals', sub: 'subs', start: 'start', league: 'league', transfer: 'price', admin: null };
/* التكرار: السيرفر يرسل نسخة مفصّلة لأخبار لاعبي تشكيلة الجولة وقائمة المراقبة. كل إشعار عليه srv=true يعني السيرفر يرسله،
   فإذا الجهاز مشترك بإشعارات السيرفر ما نعيده. غيره (ترتيب الدوريات، رسائل الإدارة، لاعب اشتريته للجولة الجاية…) ينرسل من التطبيق */
const inPicks = (id) => !!ST.E?.picks?.picks?.some((x) => x.element === id);
const srvNews = (id) => inPicks(id) || !!ST.watch?.has(id); // الإصابات والأسعار
async function hasPush() { try { const reg = await navigator.serviceWorker?.getRegistration(); return !!(await reg?.pushManager?.getSubscription()); } catch { return false; } }
/* بصمة الخبر: نفس الخبر من التطبيق ومن السيرفر = إشعار واحد بالجرس، مهما اختلف شكل المفتاح */
const SIGS = [
  [/^w?pr_(\d+)_\d+_([\d.]+)$/, (m) => [`pc:${m[1]}:${Math.round(m[2] * 10)}`]], [/^push_pc_(\d+)_(\d+)_/, (m) => [`pc:${m[1]}:${m[2]}`]],
  [/^g_(\d+)_(\d+)_(\d+)$/, (m) => [`g:${m[2]}:${m[1]}:${m[3]}`]], [/^push_g2_(\d+)_(\d+)_(\d+)/, (m) => [`g:${m[1]}:${m[2]}:${m[3]}`]],
  [/^a_(\d+)_(\d+)_(\d+)$/, (m) => [`a:${m[2]}:${m[1]}:${m[3]}`]], [/^push_a2_(\d+)_(\d+)_(\d+)/, (m) => [`a:${m[1]}:${m[2]}:${m[3]}`]],
  [/^r_(\d+)_(\d+)$/, (m) => [`r:${m[2]}:${m[1]}`]], [/^push_r_(\d+)_(\d+)$/, (m) => [`r:${m[1]}:${m[2]}`]],
  [/^inj_(\d+)_([a-z])_(\w+)$/, (m) => [`st:${m[1]}:${m[2]}:${/^\d+$/.test(m[3]) ? m[3] : 100}`]], [/^push_st_(\d+)_([a-z])_(\d+)/, (m) => [`st:${m[1]}:${m[2]}:${m[3]}`]],
  [/^st_(\d+)$/, (m) => [`ko:${m[1]}`]], [/^push_ko_([\d_]+)$/, (m) => m[1].split('_').map((x) => `ko:${x}`)],
  [/^(?:push_)?(lu_\w+)$/, (m) => [m[1]]],
  [/^(?:push_)?(dl\d+_\d+)$/, (m) => [m[1]]],
];
const sigs = (key) => { for (const [re, f] of SIGS) { const m = re.exec(key || ''); if (m) return f(m); } return [key]; };
const same = (a, b) => { const B = sigs(b); return sigs(a).some((x) => B.includes(x)); };
const fresh = (n) => !sigs(n.key)[0].startsWith('pc:') || Date.now() - n.t < 3 * 864e5; // السعر ممكن يرجع لنفس الرقم بعدين
/* اللي مسحه المستخدم من الجرس ما يرجع يطلع كأنه جديد */
const goneKey = () => `fp_ntf_gone_${ST.profile?.teamId || 0}`;
export function clearNotifs() { const old = LS.get(goneKey(), []); LS.set(goneKey(), [...ST.notifs.map((n) => ({ key: n.key, t: n.t })), ...old].slice(0, 400)); ST.notifs = []; saveNotifs(); }

/** n.push = وصل من إشعار الجوال: ينضاف بوقت وصوله الحقيقي، وياخذ محل النسخة المختصرة اللي سوّاها التطبيق */
export function pushNotif(n) {
  const { push, ...x } = n, pref = PREF[x.type];
  if (!push && pref && ST.prefs[pref] === false) return false;
  if (ST.notifs.some((o) => o.key === x.key)) return false;
  let read = false, isNew = true;
  if (push) ST.notifs = ST.notifs.filter((o) => { if (o.key.startsWith('push_') || !same(o.key, x.key) || !fresh(o)) return true; read = read || o.read; isNew = false; return false; });
  else if (ST.notifs.some((o) => same(o.key, x.key) && fresh(o)) || LS.get(goneKey(), []).some((o) => same(o.key, x.key) && fresh(o))) return false;
  ST.notifs.unshift({ ...x, t: x.t || Date.now(), read });
  ST.notifs.sort((a, b) => b.t - a.t); saveNotifs();
  if (!push && ST.prefs.browser && 'Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
    (x.srv ? hasPush() : Promise.resolve(false)).then((on) => { if (!on) new Notification(x.title, { body: x.body || '', icon: '/assets/icon.svg', tag: x.key }); }).catch(() => {});
  }
  window.dispatchEvent(new Event('fp-notif'));
  return isNew;
}
export const unreadCount = () => ST.notifs.filter((n) => !n.read).length;

export function scanStatic() {
  const { G, E, plan } = ST; if (!G || !E) return;
  // قرب إغلاق الجولة
  const UPD = upcoming(G);
  if (UPD.deadline) {
    const h = (new Date(UPD.deadline) - Date.now()) / 36e5;
    if (h > 0 && h <= 24) pushNotif({ key: `dl24_${UPD.gw}`, srv: true, type: 'deadline', title: tt(`باقي أقل من 24 ساعة على إغلاق الجولة ${UPD.gw}`, `Less than 24h to GW${UPD.gw} deadline`), body: tt('راجع تشكيلتك والكابتن', 'Check your lineup and captain'), icon: 'i-clock' });
    if (h > 0 && h <= 2) pushNotif({ key: `dl2_${UPD.gw}`, srv: true, type: 'deadline', title: tt(`باقي أقل من ساعتين على إغلاق الجولة ${UPD.gw}!`, `Under 2 hours to GW${UPD.gw} deadline!`), icon: 'i-clock' });
  }
  const squad = plan ? [...plan.xi, ...plan.bench] : [];
  squad.forEach((id) => {
    const p = PM(id); if (!p) return;
    if (p.st !== 'a') pushNotif({ key: `inj_${id}_${p.st}_${p.chance}`, srv: srvNews(id), type: p.st === 'i' || p.st === 's' || p.st === 'u' ? 'absent' : 'injury', title: tt(`${p.name}: ${p.st === 's' ? 'موقوف' : p.st === 'i' ? 'مصاب' : 'مشكوك بمشاركته'}`, `${p.name}: ${p.st === 's' ? 'suspended' : p.st === 'i' ? 'injured' : 'doubtful'}`), body: p.news, icon: 'i-alert', act: `openPlayer(${id})` });
    if (p.cc) pushNotif({ key: `pr_${id}_${G.cur}_${p.price}`, srv: srvNews(id), body: tName(p.team), type: 'price', title: tt(`سعر ${p.name} ${p.cc > 0 ? 'صعد' : 'نزل'} إلى ${p.price.toFixed(1)}م`, `${p.name} price ${p.cc > 0 ? 'rose' : 'fell'} to £${p.price.toFixed(1)}m`), icon: 'i-coin', act: `openPlayer(${id})` });
  });
  [...ST.watch].forEach((id) => { const p = PM(id); if (p && p.cc && !squad.includes(id)) pushNotif({ key: `wpr_${id}_${G.cur}_${p.price}`, srv: true, type: 'transfer', title: tt(`قائمة المراقبة: سعر ${p.name} ${p.cc > 0 ? 'صعد' : 'نزل'}`, `Watchlist: ${p.name} price ${p.cc > 0 ? 'rose' : 'fell'}`), body: `${p.price.toFixed(1)}م`, icon: 'i-eye', act: `openPlayer(${id})` }); });
  (E.entry.leagues?.classic || []).filter((l) => l.league_type === 'x' && l.entry_last_rank && l.entry_rank !== l.entry_last_rank).forEach((l) => pushNotif({ key: `lg_${l.id}_${G.cur}_${l.entry_rank}`, type: 'league', title: tt(`${l.name}: صرت بالمركز ${l.entry_rank}`, `${l.name}: you are now ${l.entry_rank}`), body: tt(`كنت ${l.entry_last_rank}`, `was ${l.entry_last_rank}`), icon: 'i-trophy', act: `go('leagues')` }));
  if (ST.broadcast?.text && (!ST.broadcast.until || ST.broadcast.until > Date.now())) pushNotif({ key: `bc_${ST.broadcast.updatedAt}`, type: 'admin', title: tt('رسالة من إدارة التطبيق', 'Message from admin'), body: ST.broadcast.text, icon: 'i-msg' });
}

/** يقارن لقطتين من البيانات المباشرة ويطلق تنبيهات الأهداف والصناعات والطرد وبداية المباريات */
export function scanLive(prev, next, fxPrev, fxNext) {
  if (!ST.plan) return;
  const squad = [...ST.plan.xi, ...ST.plan.bench];
  if (prev) squad.forEach((id) => {
    const a = prev[id] || {}, b = next[id] || {}, p = PM(id); if (!p) return;
    if ((b.goals_scored || 0) > (a.goals_scored || 0)) pushNotif({ key: `g_${id}_${ST.G.cur}_${b.goals_scored}`, srv: inPicks(id), type: 'goal', title: tt(`هدف! ${p.name}`, `Goal! ${p.name}`), body: tt(`${b.total_points} نقطة لحد هسه`, `${b.total_points} pts so far`), icon: 'i-fire', act: `go('live')` });
    if ((b.assists || 0) > (a.assists || 0)) pushNotif({ key: `a_${id}_${ST.G.cur}_${b.assists}`, srv: inPicks(id), type: 'assist', title: tt(`صناعة: ${p.name}`, `Assist: ${p.name}`), icon: 'i-star', act: `go('live')` });
    if ((b.red_cards || 0) > (a.red_cards || 0)) pushNotif({ key: `r_${id}_${ST.G.cur}`, srv: inPicks(id), type: 'red', title: tt(`طرد: ${p.name}`, `Red card: ${p.name}`), icon: 'i-alert', act: `go('live')` });
  });
  if (fxPrev && fxNext) {
    const teams = new Set(squad.map((id) => PM(id)?.team));
    fxNext.forEach((f) => { const o = fxPrev.find((x) => x.id === f.id); if (f.started && o && !o.started && (teams.has(f.h) || teams.has(f.a))) pushNotif({ key: `st_${f.id}`, srv: (ST.E?.picks?.picks || []).some((x) => [f.h, f.a].includes(PM(x.element)?.team)), type: 'start', title: tt(`بدأت مباراة ${tName(f.h)} × ${tName(f.a)}`, `Kick-off: ${tName(f.h)} v ${tName(f.a)}`), body: tt('بيها لاعبين من تشكيلتك', 'Your players are involved'), icon: 'i-live', act: `go('live')` }); });
  }
}

/* ---------- التشكيلة الرسمية داخل التطبيق ----------
   1) أي إشعار يوصل للتلفون ← sw.js يحفظه بصندوق الوارد ← الجرس ياخذه بنفس وقت وصوله (التطبيق مفتوح أو مسكّر)
   2) إذا التطبيق مفتوح: نفحص كل 3 دقايق مباريات لاعبينك اللي باقي عليها ≤ 80 دقيقة لحد ما تنعلن التشكيلة */
const TAG_TYPE = [[/^lu_/, 'lineup', 'i-pitch'], [/^(g2?|a2?|var)_/, 'goal', 'i-fire'], [/^fix_/, 'goal', 'i-swap'], [/^[ry]_/, 'red', 'i-alert'], [/^sub_/, 'sub', 'i-swap'], [/^dl/, 'deadline', 'i-clock'], [/^(pc|pp)_/, 'price', 'i-coin'], [/^(st|nw)_/, 'injury', 'i-alert'], [/^ko_/, 'start', 'i-play'], [/^done_/, 'league', 'i-trophy']];
let ready = false, draining = null;
function fromPush(d) {
  if (d?.click) return void import('./notif-open.js').then((m) => m.queueClick(d)).catch(() => {});
  if (!d?.title) return;
  const tag = String(d.tag || d.title), at = d.at || Date.now(), [, type, icon] = TAG_TYPE.find(([re]) => re.test(tag)) || [null, 'admin', 'i-bell'];
  const h = String(d.url || '').split('#')[1], safe = h && /^[\w\-/=?&.]+$/.test(h) ? h : '';
  // زر «إشعار تجريبي» يتكرر بنفس الوسم، فنميّزه بوقته
  const isNew = pushNotif({ key: `push_${tag}${tag === 'test' ? `_${at}` : ''}`, type, icon, title: d.title, body: d.body || '', act: safe ? `location.hash='#${safe}'` : '', t: at, push: true, ...(d.link ? { link: d.link } : {}) });
  if (isNew && Date.now() - at < 30e3 && document.visibilityState === 'visible') toast(d.title);
}
/** ياخذ كل اللي وصل للتلفون من صندوق الوارد ويحطه بالجرس. قراءة محلية من التلفون، بدون أي طلب للسيرفر */
const takeInbox = () => new Promise((ok) => {
  let late = false; const t = setTimeout(() => { late = true; ok([]); }, 1500), end = (v) => { clearTimeout(t); late ? v.forEach(fromPush) : ok(v); }; // إذا تأخرت القراءة ما يضيع شي
  try { const r = indexedDB.open('fp-inbox', 1); r.onupgradeneeded = () => r.result.createObjectStore('in', { autoIncrement: true }); r.onerror = () => end([]);
    r.onsuccess = () => { const db = r.result; let v = []; try { const x = db.transaction('in', 'readwrite'), s = x.objectStore('in'), g = s.getAll(); g.onsuccess = () => { v = g.result || []; if (v.length) s.clear(); }; x.oncomplete = () => { db.close(); end(v); }; x.onerror = x.onabort = () => { db.close(); end([]); }; } catch { db.close(); end([]); } };
  } catch { end([]); }
});
export function drainInbox() {
  if (!ready || !ST.profile || !window.indexedDB) return Promise.resolve();
  import('./push.js').then((m) => m.nativeInbox()).then((L) => L.sort((a, b) => (a.at || 0) - (b.at || 0)).forEach(fromPush)).catch(() => {});
  nativeClick();
  return (draining ||= takeInbox().then((L) => L.sort((a, b) => (a.at || 0) - (b.at || 0)).forEach(fromPush)).catch(() => {}).finally(() => { draining = null; }));
}
/* ضغط على إشعار من تطبيق الأندرويد */
function nativeClick() { let c = null; try { c = JSON.parse(sessionStorage.getItem('fp_np_click') || 'null'); sessionStorage.removeItem('fp_np_click'); } catch {} if (c?.tag) fromPush({ ...c, click: true }); }
if (typeof window !== 'undefined') window.addEventListener('fp-native', () => { drainInbox(); import('./push.js').then((m) => m.syncPush()).catch(() => {}); });
/** بعد ما تتحمّل إشعارات المستخدم المحفوظة */
export function startInbox() {
  ready = true;
  if (!window.__inbox) {
    window.__inbox = 1; const go = () => { if (document.visibilityState === 'visible') drainInbox(); };
    document.addEventListener('visibilitychange', go); ['focus', 'pageshow'].forEach((e) => window.addEventListener(e, go)); setInterval(go, 4000);
  }
  return drainInbox();
}
if (typeof window !== 'undefined') window.addEventListener('fp-open', () => { drainInbox(); setTimeout(drainInbox, 600); });
if (typeof window !== 'undefined') window.addEventListener('fp-push', (e) => { const d = e.detail; drainInbox().then(() => { if (ready) fromPush(d); }); });
export async function scanLineups() {
  const { G, plan } = ST; if (!G || !plan || ST.prefs.lineups === false || document.visibilityState !== 'visible') return;
  const squad = [...plan.xi, ...plan.bench].map(PM).filter(Boolean), teams = new Set(squad.map((p) => p.team));
  const fxs = [...(G.fx[G.cur] || []), ...(G.fx[G.next] || [])].filter((f) => !f.started && f.ko && (teams.has(f.h) || teams.has(f.a)));
  for (const f of fxs) {
    const mins = (new Date(f.ko) - Date.now()) / 6e4; if (mins > 80 || mins < -15) continue;
    if (ST.notifs.some((n) => same(n.key, `lu_${f.id}`))) continue;
    const d = await fetch(`/api/lineups?ko=${encodeURIComponent(f.ko)}&h=${G.teams[f.h].short}&a=${G.teams[f.a].short}&v=2`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const sd = d?.sides; if (!sd?.h || !sd?.a || sd.h.players.filter((x) => x.starter).length < 11 || sd.a.players.filter((x) => x.starter).length < 11) continue;
    const { mapFPL } = await import('./views/live.js');
    const ids = (k, team) => { const M = mapFPL(sd[k].players, team); return { st: sd[k].players.filter((x) => x.starter).map((x) => M[x.id]?.id).filter(Boolean), bn: sd[k].players.filter((x) => !x.starter).map((x) => M[x.id]?.id).filter(Boolean) }; };
    const H = ids('h', f.h), A = ids('a', f.a), mine = squad.filter((p) => p.team === f.h || p.team === f.a);
    const side = (p) => (p.team === f.h ? H : A);
    const st = mine.filter((p) => side(p).st.includes(p.id)), bn = mine.filter((p) => side(p).bn.includes(p.id)), out = mine.filter((p) => !st.includes(p) && !bn.includes(p));
    const capId = plan.cap, capOut = [...bn, ...out].some((p) => p.id === capId);
    const body = [st.length ? tt(`أساسي: ${st.map((p) => p.name).join('، ')}`, `Starting: ${st.map((p) => p.name).join(', ')}`) : '', bn.length ? tt(`دكة: ${bn.map((p) => p.name).join('، ')}`, `Bench: ${bn.map((p) => p.name).join(', ')}`) : '', out.length ? tt(`برا القائمة: ${out.map((p) => p.name).join('، ')}`, `Not in squad: ${out.map((p) => p.name).join(', ')}`) : ''].filter(Boolean).join(' · ');
    const title = tt(`📋 التشكيلة الرسمية: ${G.teams[f.h].short}×${G.teams[f.a].short}`, `📋 Official lineups: ${G.teams[f.h].short} v ${G.teams[f.a].short}`) + (capOut ? tt(' ⚠️ كابتنك مو أساسي!', ' ⚠️ your captain isn’t starting!') : '');
    if (pushNotif({ key: `lu_${f.id}`, srv: true, type: 'lineup', icon: 'i-pitch', title, body, act: "location.hash='#live'" })) toast(title);
  }
}
