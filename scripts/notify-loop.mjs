/* =========================================================
   حلقة مراقبة الإشعارات (تشتغل على GitHub Actions باستمرار)
   هي اللي تراقب المصادر كل كم ثانية، وأول ما يتغير شي تنادي /api/notify فوراً.
   وقت المباريات: ESPN كل ~3 ثواني (أهداف، صناعات، بطاقات، تبديلات، فار) والفانتازي كل ~8 ثواني
   قبل المباراة بـ95 دقيقة: التشكيلات كل ~4 ثواني لحد ما تنعلن
   باقي الوقت: الأسعار والإصابات كل دقيقة، وأخبار الصحف كل دقيقة ونص
   ومواعيد الإغلاق وبداية المباريات تنطلب بوقتها بالثانية. كل هذا الفحص ما ياخذ شي من حصة Vercel
========================================================= */
import { getLineup } from '../api/lineups.js';
import { fetchFeeds } from '../api/news.js';
const VER = 2, API = process.env.NOTIFY_URL || 'https://fantasy-pro-aijo0.vercel.app/api/notify', FPL = 'https://fantasy.premierleague.com/api/';
const END = Date.now() + +(process.env.LOOP_MIN || 170) * 6e4, TICK = +(process.env.TICK || 3000);
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const J = async (u, ms = 12e3) => { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FantasyPro/2.0)', Accept: 'application/json' }, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(r.status); return r.json(); };
let S = { mode: 'live', watch: [], due: 0, gw: 0 }, last = 0, again = [];
const q = new Set(); // أسباب النداء الجاي: boot | news | hot
async function call(why) {
  const p = new URLSearchParams(); if (q.has('boot')) p.set('boot', 1); if (q.has('news')) p.set('news', 1); q.clear(); last = Date.now();
  try { const d = await J(`${API}?${p}`, 58e3);
    if (d.ok) { S = { ...S, ...d }; if (d.loop > VER) return 'old'; if (d.retry) again.push(Date.now() + 5e3); }
    console.log(new Date().toISOString(), why, d.ok ? `${d.mode} sent:${d.sent} users:${d.users} ${d.ms}ms ${(d.events || []).join(' ')}` : JSON.stringify(d).slice(0, 200));
  } catch (e) { console.log(new Date().toISOString(), why, 'err', e.message); again.push(Date.now() + 4e3); }
}
const sig = {}; /** true إذا تغيّر عن آخر مرة (أول مرة = أساس) */
const changed = (k, v) => { const s = JSON.stringify(v), had = k in sig, ch = had && sig[k] !== s; sig[k] = s; return ch; };
const at = {}; const due = (k, ms) => { if (Date.now() - (at[k] || 0) < ms) return false; at[k] = Date.now(); return true; };

async function look() {
  const now = Date.now(), W = S.watch || [], jobs = [], hot = [];
  for (const f of W) {
    const ko = new Date(f.ko).getTime(), live = now >= ko - 90e3;
    if (!live && !f.lu) continue;
    if (!due('f' + f.id, live ? TICK : TICK + 1000)) continue;
    jobs.push(getLineup(new Date(f.ko), f.h, f.a, { maxAge: 500 }).then((r) => {
      const d = r?.code === 200 ? r.d : null; if (!d) return;
      if (f.lu && d.ready && due('lh' + f.id, 10e3)) hot.push('lineup ' + f.h + '-' + f.a);
      if (!live) return;
      if (changed('m' + f.id, [d.state, d.score, d.goals.map((g) => [g.id, g.ast]), d.reds.map((x) => x.id), d.yellows.map((x) => x.id), d.subs.map((x) => [x.in, x.out])])) { hot.push('match ' + f.h + '-' + f.a); again.push(Date.now() + 6e3); }
    }).catch(() => {}));
  }
  if (S.mode === 'match' && S.gw && due('live', 8e3)) jobs.push(J(`${FPL}event/${S.gw}/live/`).then((d) => { const o = {}; for (const e of d.elements) { const s = e.stats; if (s.minutes || s.red_cards || s.yellow_cards) o[e.id] = [s.goals_scored, s.assists, s.red_cards, s.yellow_cards, s.clean_sheets, s.bonus]; } if (changed('l' + S.gw, o)) hot.push('fpl'); }).catch(() => {}));
  if (due('boot', 60e3)) jobs.push(J(FPL + 'bootstrap-static/', 20e3).then((d) => { if (changed('boot', [d.events.map((e) => [e.finished, e.data_checked, e.deadline_time]), d.elements.map((e) => [e.id, e.status, e.chance_of_playing_next_round, e.now_cost, e.news])])) { q.add('boot'); hot.push('boot'); } }).catch(() => {}));
  if (due('news', 90e3)) jobs.push(fetchFeeds().then(({ items }) => { const seen = (sig.news ||= new Set()), first = !seen.size, nw = items.filter((x) => !seen.has(x.link)); nw.forEach((x) => seen.add(x.link)); if (!first && nw.length) { q.add('news'); hot.push('news'); } }).catch(() => {}));
  await Promise.all(jobs); return hot;
}
q.add('boot'); q.add('news');
let bye = await call('start');
while (bye !== 'old' && Date.now() < END) {
  const t = Date.now(), hot = await look().catch(() => []);
  const now = Date.now(), base = S.mode === 'match' ? 30e3 : S.mode === 'idle' ? 300e3 : 60e3, re = again.some((x) => x <= now);
  if (re) again = again.filter((x) => x > now);
  const onTime = S.due && now >= S.due;
  if (hot.length || re || onTime || now - last >= base) bye = await call(hot.join(',') || (onTime ? 'due' : re ? 'again' : 'tick'));
  if (onTime && S.due && S.due <= now) S.due = 0;
  const busy = (S.watch || []).some((f) => f.lu || Date.now() >= new Date(f.ko) - 90e3);
  await sleep(Math.min(busy ? TICK - (Date.now() - t) : 15e3, S.due ? S.due - Date.now() + 300 : 15e3, ...again.map((x) => x - Date.now())));
}
console.log('handover');
