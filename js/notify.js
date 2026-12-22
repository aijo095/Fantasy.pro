/* مركز الإشعارات: يولّد التنبيهات من البيانات الحقيقية (بدون تنبيهات وهمية) */
import { upcoming } from './fpl.js';
import { ST, saveNotifs, PM, tName } from './store.js';
import { tt } from './i18n.js';
import { toast } from './ui.js';

const PREF = { lineup: 'lineups', deadline: 'deadline', injury: 'injury', absent: 'injury', price: 'price', goal: 'goals', assist: 'goals', red: 'goals', sub: 'subs', start: 'start', league: 'league', transfer: 'price', admin: null };
/* التكرار: السيرفر يرسل نسخة مفصّلة لأخبار لاعبي تشكيلة الجولة وقائمة المراقبة. كل إشعار عليه srv=true يعني السيرفر يرسله،
   فإذا الجهاز مشترك بإشعارات السيرفر ما نعيده. غيره (ترتيب الدوريات، رسائل الإدارة، لاعب اشتريته للجولة الجاية…) ينرسل من التطبيق */
const inPicks = (id) => !!ST.E?.picks?.picks?.some((x) => x.element === id);
const srvNews = (id) => inPicks(id) || !!ST.watch?.has(id); // الإصابات والأسعار
async function hasPush() { try { const reg = await navigator.serviceWorker?.getRegistration(); return !!(await reg?.pushManager?.getSubscription()); } catch { return false; } }
/* تغيّر سعر نفس اللاعب لنفس السعر = خبر واحد بمركز الإشعارات، سواء من التطبيق (pr_/wpr_) أو من السيرفر (push_pc_) */
const priceSig = (key) => { let m = /^w?pr_(\d+)_\d+_([\d.]+)$/.exec(key || ''); if (m) return `${m[1]}:${Math.round(m[2] * 10)}`; m = /^push_pc_(\d+)_(\d+)_/.exec(key || ''); return m ? `${m[1]}:${m[2]}` : null; };
export function pushNotif(n) {
  const pref = PREF[n.type];
  if (pref && ST.prefs[pref] === false) return;
  if (ST.notifs.some((x) => x.key === n.key)) return;
  const ps = priceSig(n.key);
  if (ps) {
    const i = ST.notifs.findIndex((x) => priceSig(x.key) === ps && Date.now() - x.t < 3 * 864e5);
    if (i >= 0) { if (!n.key.startsWith('push_')) return; ST.notifs.splice(i, 1); } // المفصّل يحل محل المختصر
  }
  ST.notifs.unshift({ ...n, t: Date.now(), read: false });
  saveNotifs();
  if (ST.prefs.browser && 'Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
    (n.srv ? hasPush() : Promise.resolve(false)).then((on) => { if (!on) new Notification(n.title, { body: n.body || '', icon: '/assets/icon.svg', tag: n.key }); }).catch(() => {});
  }
  window.dispatchEvent(new Event('fp-notif'));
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
   1) أي إشعار يوصل من السيرفر والتطبيق مفتوح ← ينضاف لمركز الإشعارات + تنبيه داخل التطبيق
   2) إذا التطبيق مفتوح: نفحص كل 3 دقايق مباريات لاعبينك اللي باقي عليها ≤ 80 دقيقة لحد ما تنعلن التشكيلة */
const TAG_TYPE = [[/^lu_/, 'lineup', 'i-pitch'], [/^(g|a)_/, 'goal', 'i-ball'], [/^r_/, 'red', 'i-alert'], [/^sub_/, 'sub', 'i-swap'], [/^dl/, 'deadline', 'i-clock'], [/^(pc|pp)_/, 'price', 'i-trend'], [/^(st|nw)_/, 'injury', 'i-alert'], [/^ko_/, 'start', 'i-play'], [/^done_/, 'league', 'i-trophy']];
if (typeof window !== 'undefined') window.addEventListener('fp-push', (e) => {
  const d = e.detail || {}; if (!d.title) return;
  const [, type, icon] = TAG_TYPE.find(([re]) => re.test(d.tag || '')) || [null, 'admin', 'i-bell'];
  const h = String(d.url || '').split('#')[1];
  const before = ST.notifs.length;
  pushNotif({ key: `push_${d.tag || d.title}`, type, icon, title: d.title, body: d.body || '', act: h ? `location.hash='#${h}'` : '' });
  if (ST.notifs.length > before) toast(d.title);
});
export async function scanLineups() {
  const { G, plan } = ST; if (!G || !plan || ST.prefs.lineups === false || document.visibilityState !== 'visible') return;
  const squad = [...plan.xi, ...plan.bench].map(PM).filter(Boolean), teams = new Set(squad.map((p) => p.team));
  const fxs = [...(G.fx[G.cur] || []), ...(G.fx[G.next] || [])].filter((f) => !f.started && f.ko && (teams.has(f.h) || teams.has(f.a)));
  for (const f of fxs) {
    const mins = (new Date(f.ko) - Date.now()) / 6e4; if (mins > 80 || mins < -15) continue;
    const key = `push_lu_${f.id}`; if (ST.notifs.some((n) => n.key === key)) continue;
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
    pushNotif({ key, type: 'lineup', icon: 'i-pitch', title, body, act: "location.hash='#live'" });
    toast(title);
  }
}
