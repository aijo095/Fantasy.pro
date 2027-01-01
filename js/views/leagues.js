/* الدوريات: دوريات الفانتازي الرسمية + دوريات التطبيق الخاصة (Firestore) */
import { ST } from '../store.js';
import { t, tt } from '../i18n.js';
import { esc, I, fmt, openSheet, sheetHead, toast, lineChart, closeSheet, morphHTML, centerStrip, LS } from '../ui.js';
import * as FPL from '../fpl.js';
import * as AU from '../auth.js';
import { PM } from '../store.js';
import { liveCalc } from '../live-engine.js';
import { pitchHTML } from './team.js';
import { rvProSkel, rvProLoad } from './rivalpro.js';

let h2hOpen = null, h2hData = null, h2hGW = null, h2hTab = 'table', h2hMatches = {}, h2hLive = {};
let tab = 'fpl', appLeagues = null, open = null, lgData = null, lgPage = 1, appData = {}, lgLiveRows = null, lgLiveBusy = false;
export function vLeagues() {
  const lgs = ST.E.entry.leagues?.classic || [];
  const row = (l) => `<div class="row tap" onclick="openLg(${l.id})"><div class="mini" style="display:grid;place-items:center;border-radius:14px;background:${l.entry_rank === 1 ? 'rgba(var(--acc-rgb),.2)' : l.league_type === 'x' ? 'rgba(99,102,241,.18)' : 'rgba(96,165,250,.12)'};font-size:20px">${l.entry_rank === 1 ? I('i-crown', 'i', 'color:var(--gold)') : l.entry_rank <= 3 ? I('i-trophy', 'i', 'color:var(--acc)') : I('i-globe', 'i', 'color:var(--mut)')}</div><div class="info"><b>${esc(l.name)}</b><span>${l.rank_count ? fmt(l.rank_count) + ' ' + tt('مدرب', 'managers') : ''}</span></div><div class="col">${fmt(l.entry_rank)}<small>${l.entry_last_rank ? (l.entry_rank < l.entry_last_rank ? '<span class="up">▲</span>' : l.entry_rank > l.entry_last_rank ? '<span class="down">▼</span>' : '•') : ''}</small></div></div>`;
  let body = '';
  if (tab === 'fpl') body = h2hOpen ? h2hView() : open && lgData ? fplTable() : `<div class="sec"><h2>${I('i-users')}${tt('الدوريات الخاصة', 'Private leagues')}</h2></div>${lgs.filter((l) => l.league_type !== 's').map(row).join('') || `<p class="mut">—</p>`}${h2hList()}<div class="sec"><h2>${I('i-globe')}${tt('الدوريات العامة', 'Public leagues')}</h2></div>${lgs.filter((l) => l.league_type === 's').map(row).join('')}`;
  else if (tab === 'cup') body = cupBody();
  else body = appBody();
  return `<div class="seg" style="margin-bottom:12px"><button class="${tab === 'fpl' ? 'on' : ''}" onclick="lgTab('fpl')">${tt('دورياتي بالفانتازي', 'My FPL leagues')}</button><button class="${tab === 'cup' ? 'on' : ''}" onclick="lgTab('cup')">${tt('الكؤوس', 'Cups')}</button><button class="${tab === 'app' ? 'on' : ''}" onclick="lgTab('app')">${tt('دوريات التطبيق', 'App leagues')}</button></div>${body}`;
}
function fplTable() {
  const d = lgData, res = d.standings?.results || [], me = ST.profile.teamId;
  return `<div class="banner"><b>${I('i-trophy', 'i', 'width:17px;height:17px;vertical-align:-3px;color:var(--acc)')} ${esc(d.league?.name || '')}</b><span class="flex" style="gap:6px"><button class="btn btn-p btn-sm" onclick="lgLive()">${I('i-live', 'i', 'width:15px;height:15px')}${tt('مباشر', 'Live')}</button><button class="btn btn-g btn-sm" onclick="openLg(null)">${t('back')}</button></span></div>${liveHtml()}
   <div class="card scroll-x"><table class="tbl"><thead><tr><th>#</th><th>${tt('الفريق', 'Team')}</th><th>${t('gw')}</th><th>${t('total')}</th></tr></thead><tbody>${res.map((r) => `<tr class="${r.entry === me ? 'me' : ''}" data-n="${esc(r.entry_name)}" onclick="rivalSheet(${r.entry},this.dataset.n)"><td>${r.rank <= 3 ? `<span class="rate" style="background:${['#FBBF24', '#CBD5E1', '#D97706'][r.rank - 1]};color:#111">${r.rank}</span>` : r.rank} <span class="${r.last_rank > r.rank ? 'up' : r.last_rank < r.rank ? 'down' : 'mut'}" style="font-size:10px">${r.last_rank > r.rank ? '▲' : r.last_rank < r.rank ? '▼' : ''}</span></td><td><b>${esc(r.entry_name)}</b><div class="mut" style="font-size:11px">${esc(r.player_name)}</div></td><td>${r.event_total}</td><td><b>${fmt(r.total)}</b></td></tr>`).join('')}</tbody></table></div>
   <div style="display:flex;justify-content:center;gap:8px;margin-top:10px">${lgPage > 1 ? `<button class="btn btn-g btn-sm" onclick="lgPg(-1)">${tt('السابق', 'Prev')}</button>` : ''}<span class="mut" style="align-self:center">${lgPage}</span>${d.standings?.has_next ? `<button class="btn btn-g btn-sm" onclick="lgPg(1)">${tt('التالي', 'Next')}</button>` : ''}</div>
   <p class="mut" style="font-size:11.5px;text-align:center;margin-top:8px">${tt('اضغط على أي فريق لمقارنته بفريقك جولة بجولة', 'Tap any team to compare GW by GW')}</p>`;
}
function appBody() {
  if (!appLeagues) { AU.myLeagues(ST.user.uid).then((l) => { appLeagues = l; window.render(); }).catch((e) => { appLeagues = []; toast(e.message); }); return `<div class="aiload"><i></i><i></i><i></i><span>${t('loading')}</span></div>`; }
  if (open && appData[open]) return appLeagueView(appData[open]);
  return `<div class="grid g2"><button class="btn btn-p" onclick="newLg()">${I('i-plus')}${tt('إنشاء دوري', 'Create league')}</button><button class="btn btn-g" onclick="joinLg()">${I('i-users')}${tt('انضمام برمز', 'Join with code')}</button></div>
   ${appLeagues.length ? appLeagues.map((l) => `<div class="row tap" style="margin-top:10px" onclick="openApp('${l.code}')"><div class="mini" style="display:grid;place-items:center;border-radius:14px;background:rgba(var(--acc-rgb),.14);color:#34D399">${I('i-trophy')}</div><div class="info"><b>${esc(l.name)}</b><span>${Object.keys(l.members).length} ${tt('مشارك', 'members')} · ${tt('الرمز', 'Code')} ${l.code}</span></div>${I('i-chev', 'chev')}</div>`).join('') : `<div class="empty">${I('i-trophy', 'i', 'width:44px;height:44px')}<b>${tt('ما عندك دوريات بالتطبيق', 'No app leagues yet')}</b><p class="mut">${tt('سوّي دوري وادعُ أصدقائك بالرمز. الترتيب ينحسب من نقاطهم الحقيقية بالفانتازي.', 'Create one and invite friends with the code. Standings use their real FPL points.')}</p></div>`}`;
}
async function loadApp(code) {
  const l = appLeagues.find((x) => x.code === code); if (!l) return;
  const mem = Object.entries(l.members);
  const hs = await Promise.all(mem.map(([uid, m]) => FPL.fetchHistory(m.teamId).then((h) => ({ uid, ...m, h: h.current || [] })).catch(() => ({ uid, ...m, h: [] }))));
  appData[code] = { l, hs }; window.render();
}
function appLeagueView({ l, hs }) {
  const G = ST.G, gws = [...new Set(hs.flatMap((m) => m.h.map((x) => x.event)))].sort((a, b) => a - b);
  const tot = (m) => m.h.reduce((a, x) => a + x.points - (x.event_transfers_cost || 0), 0);
  const table = hs.map((m) => ({ ...m, total: tot(m), last: m.h[m.h.length - 1]?.points ?? 0 })).sort((a, b) => b.total - a.total);
  const wins = {}; gws.forEach((g) => { const best = Math.max(...hs.map((m) => m.h.find((x) => x.event === g)?.points ?? -1)); hs.forEach((m) => { if ((m.h.find((x) => x.event === g)?.points ?? -2) === best) wins[m.uid] = (wins[m.uid] || 0) + 1; }); });
  const me = hs.find((m) => m.uid === ST.user.uid);
  const h2h = me ? hs.filter((m) => m !== me).map((m) => { let w = 0, d = 0, lo = 0; gws.forEach((g) => { const a = me.h.find((x) => x.event === g)?.points, b = m.h.find((x) => x.event === g)?.points; if (a == null || b == null) return; a > b ? w++ : a < b ? lo++ : d++; }); return { m, w, d, lo }; }) : [];
  const lastGW = gws[gws.length - 1];
  const ch = lastGW ? [[tt('أعلى نقاط بالجولة', 'Top GW score'), (m) => m.h.find((x) => x.event === lastGW)?.points ?? 0, 1], [tt('أقل نقاط ضايعة بالدكة', 'Fewest bench points'), (m) => m.h.find((x) => x.event === lastGW)?.points_on_bench ?? 99, -1], [tt('بدون خصم', 'No hits'), (m) => -(m.h.find((x) => x.event === lastGW)?.event_transfers_cost ?? 0), 1]] : [];
  return `<div class="banner"><b>${I('i-trophy', 'i', 'width:17px;height:17px;vertical-align:-3px;color:var(--acc)')} ${esc(l.name)}</b><span style="display:flex;gap:6px"><button class="btn btn-g btn-sm" onclick="copyCode('${l.code}')">${I('i-copy', 'i', 'width:14px;height:14px')}${l.code}</button><button class="btn btn-g btn-sm" onclick="openApp(null)">${t('back')}</button></span></div>
   <div class="card scroll-x"><table class="tbl"><thead><tr><th>#</th><th>${tt('المدرب', 'Manager')}</th><th>${t('gw')} ${lastGW || ''}</th><th>${t('total')}</th><th>${tt('فوز أسبوعي', 'Weekly wins')}</th></tr></thead><tbody>${table.map((m, i) => `<tr class="${m.uid === ST.user.uid ? 'me' : ''}"><td>${i < 3 ? `<span class="rate" style="background:${['#FBBF24', '#CBD5E1', '#D97706'][i]};color:#111">${i + 1}</span>` : i + 1}</td><td><b>${esc(m.name)}</b><div class="mut" style="font-size:11px">${esc(m.team || '#' + m.teamId)}</div></td><td>${m.last}</td><td><b>${fmt(m.total)}</b></td><td>${wins[m.uid] || 0}</td></tr>`).join('')}</tbody></table></div>
   ${ch.length ? `<div class="sec"><h2>${I('i-target')}${tt(`تحديات الجولة ${lastGW}`, `GW${lastGW} challenges`)}</h2></div><div class="grid g3">${ch.map(([n, f, dir]) => { const w = [...hs].sort((a, b) => dir * (f(b) - f(a)))[0]; return `<div class="card"><div class="mut" style="font-size:12px">${n}</div><b style="display:block;margin-top:4px">${esc(w.name)}</b><span class="tag lime">${Math.abs(f(w))}</span></div>`; }).join('')}</div>` : ''}
   <div class="sec"><h2>${I('i-crown')}${tt('لوحة الشرف', 'Hall of fame')}</h2></div><div class="grid g3">${table.slice().sort((a, b) => (wins[b.uid] || 0) - (wins[a.uid] || 0)).slice(0, 3).map((m, i) => `<div class="card" style="text-align:center"><div class="pbig" style="margin:0 auto 6px;background:var(--s3);color:${['#FBBF24', '#CBD5E1', '#D97706'][i]}">${I(i ? 'i-medal' : 'i-crown')}</div><b>${esc(m.name)}</b><div class="mut" style="font-size:12px">${wins[m.uid] || 0} ${tt('فوز أسبوعي', 'weekly wins')} · ${tt('أعلى جولة', 'best GW')} ${Math.max(0, ...m.h.map((x) => x.points))}</div></div>`).join('')}</div>
   ${h2h.length ? `<div class="sec"><h2>${I('i-swap')}${tt('سجل مواجهاتك', 'Your head-to-head')}</h2></div>${h2h.map((x) => `<div class="row"><div class="info"><b>${esc(x.m.name)}</b><span>${tt('جولة بجولة', 'GW by GW')}</span></div><span class="tag lime">${x.w} ${tt('فوز', 'W')}</span><span class="tag">${x.d} ${tt('تعادل', 'D')}</span><span class="tag red">${x.lo} ${tt('خسارة', 'L')}</span></div>`).join('')}` : ''}
   <div class="sec"><h2>${I('i-chart')}${tt('مقارنة النقاط', 'Points comparison')}</h2></div><div class="card">${lineChart(gws, table.slice(0, 4).map((m, i) => ({ name: m.name, color: ['#34D399', '#60A5FA', '#10B981', '#FB7185'][i], vals: gws.map((g) => m.h.find((x) => x.event === g)?.points ?? null) })))}</div>
   <div class="grid g2" style="margin-top:12px">${l.owner === ST.user.uid ? `<button class="btn btn-r" onclick="delLg('${l.code}')">${I('i-trash')}${tt('حذف الدوري', 'Delete league')}</button>` : `<button class="btn btn-r" onclick="leaveLg('${l.code}')">${I('i-logout')}${tt('مغادرة', 'Leave')}</button>`}<button class="btn btn-g" onclick="appData['${l.code}']=null;openApp('${l.code}')">${I('i-refresh')}${t('refresh')}</button></div>`;
}
/* ---------- الكؤوس: كل كأس بدورياتك، حالتك فيه، وكل مواجهة جولة بجولة، والجولة الجارية تنحسب مباشرة ---------- */
let cupEn = null, cupAt = 0, cupBusy = false, cupOpen = null, cupOvM = []; const CUPLIVE = {};
const CUPX = {}; // مواجهات مأكدة من جدول مباريات كل كأس دوري خاص (للجولة الجارية والجاية)
function cupVerify(en) {
  // مواجهتك بكل كأس مباشرة من جدول الكأس مفلتر برقم فريقك (نفس اللي يسويه التطبيق الرسمي) — للجولة الجارية والجاية
  // بيانات الحساب ما تنزل بيها مواجهة الجولة الجاية إلا بعد ما تبدي، فهذا هو المصدر الأساسي
  const me = ST.profile.teamId, G = ST.G, evs = [...new Set([G.cur, G.next].filter((g) => g >= 1 && g <= 38))], L = en?.leagues || {};
  const ids = new Set([...(L.classic || []).map((x) => x.cup_league), L.cup?.cup_league, ...(L.cup_matches || []).map((m) => m.league), ...(L.cup?.matches || []).map((m) => m.league)].filter(Boolean));
  ids.forEach((cl) => cupHistory(cl, false));
  for (const cl of ids) for (const ev of evs) {
    const k = `${cl}:${ev}`, c = CUPX[k]; if (c && (c.busy || Date.now() - c.at < 60e3)) continue;
    CUPX[k] = { ...(c || {}), busy: true };
    FPL.loadH2HMatches(cl, ev, 1, false, me)
      .then((r) => { const m = (r.results || []).find((x) => x.entry_1_entry === me || x.entry_2_entry === me) || null; CUPX[k] = { m: m ? { ...m, league: m.league || cl } : null, at: Date.now() }; })
      .catch(() => { CUPX[k] = { ...(CUPX[k] || {}), busy: false, at: Date.now() }; })
      .finally(() => { if (ST.view === 'leagues' && tab === 'cup') window.render(); });
  }
}
/* كل أدوار الكأس من بدايته. الدور اللي خلص نتيجته ما تتغير، فينحفظ بالتلفون وما ينجلب مرة ثانية */
const cupKey = () => `fp_cup_v1_${ST.profile.teamId}`, cupPast = {}; let cupStore = null;
const cupMem = () => (cupStore?.id === ST.profile.teamId ? cupStore : (cupStore = { id: ST.profile.teamId, d: LS.get(cupKey(), {}) })).d;
const CF = ['id', 'league', 'event', 'knockout_name', 'is_bye', 'winner', 'tiebreak', ...[1, 2].flatMap((n) => ['entry', 'name', 'player_name', 'points'].map((k) => `entry_${n}_${k}`))];
const cupIsBye = (m) => !!m.is_bye || !m.entry_1_entry || !m.entry_2_entry;
/** الفائز الرسمي، وإذا جولة قديمة ما انكتب فائزها فمن النقاط */
const cupWinner = (m) => { if (m.winner) return m.winner; if (cupIsBye(m) || m.event >= ST.G.cur || m.entry_1_points === m.entry_2_points) return null; return m.entry_1_points > m.entry_2_points ? m.entry_1_entry : m.entry_2_entry; };
function cupPut(cl, ev, m) {
  const me = ST.profile.teamId; if (m && m.entry_1_entry !== me && m.entry_2_entry !== me) m = null;
  const slim = m ? Object.fromEntries(CF.filter((k) => m[k] != null).map((k) => [k, m[k]])) : null; if (slim) slim.league ||= cl;
  (cupPast[cl] ||= {})[ev] = slim;
  const over = ev < ST.G.cur && ST.G.events.find((e) => e.id === ev)?.checked;
  if (over && (!slim || slim.winner || cupIsBye(slim))) { const d = cupMem(); (d[cl] ||= {})[ev] = slim || 0; LS.set(cupKey(), d); }
}
const cupKnown = (cl, ev) => cupPast[cl]?.[ev] !== undefined || cupMem()[cl]?.[ev] !== undefined;
const cupGet = (cl, ev) => cupPast[cl]?.[ev] || cupMem()[cl]?.[ev] || null;
const cupAll = () => { const o = []; for (const src of [cupPast, cupMem()]) for (const cl in src) for (const ev in src[cl]) if (src[cl][ev]) o.push(src[cl][ev]); return o; };
const cupH = {};
/** deep = فتح الكأس نفسه: نرجع جولة جولة لحد أول الكأس إذا القائمة الكاملة ما جابتهن */
async function cupHistory(cl, deep) {
  const h = (cupH[cl] ||= { at: 0, deep: 0, fail: 0, busy: false, err: false }), me = ST.profile.teamId, cur = ST.G.cur; if (!cl || h.busy || Date.now() - h.fail < 60e3) return; // بعد أي فشل ننتظر دقيقة، حتى ما تنعاد الطلبات بلا توقف
  if (Date.now() - (deep ? h.deep : h.at) < 600e3) return; h.busy = true; h.err = false;
  try {
    const known = () => { for (let e = cur - 1; e >= 1; e--) if (cupGet(cl, e)) return true; return false; };
    if (Date.now() - h.at >= 600e3 && !known()) { const r = await FPL.loadH2HMatches(cl, 0, 1, false, me); (r.results || []).forEach((m) => { if (m.event && (m.entry_1_entry === me || m.entry_2_entry === me)) cupPut(cl, m.event, m); }); }
    h.at = Date.now();
    if (deep) {
      // أدوار الكأس متتالية: نوكف عند أول جولة فارغة قبل أول دور إلك. وإذا بعدنا ما لكينا شي (طلعت من زمان) ندور لحد 10 جولات
      let found = !!CUPX[`${cl}:${cur}`]?.m;
      for (let e = cur - 1, miss = 0; e >= 1; e--) {
        if (!cupKnown(cl, e) || (cupGet(cl, e) && !cupWinner(cupGet(cl, e)) && !cupIsBye(cupGet(cl, e)))) { const r = await FPL.loadH2HMatches(cl, e, 1, false, me); cupPut(cl, e, (r.results || []).find((m) => m.event === e && (m.entry_1_entry === me || m.entry_2_entry === me)) || null); if (ST.view === 'leagues' && tab === 'cup') window.render(); }
        if (cupGet(cl, e)) { found = true; miss = 0; } else if (++miss >= (found ? 1 : 10)) break;
      }
      h.deep = Date.now();
    }
  } catch { h.err = true; h.fail = Date.now(); } finally { h.busy = false; if (ST.view === 'leagues' && tab === 'cup') window.render(); }
}
let cupTimer = 0;
function cupTick() { clearInterval(cupTimer); cupTimer = setInterval(() => { if (ST.view !== 'leagues' || tab !== 'cup' || document.hidden) return; cupLoad(true); }, 60e3); }
function cupLoad(force) {
  if (cupBusy || (!force && cupEn && Date.now() - cupAt < 60e3)) return; cupBusy = true;
  FPL.fetchEntry(ST.profile.teamId, !!force).then((e) => { cupEn = e; cupAt = Date.now(); cupVerify(e); }).catch(() => { cupEn = cupEn || ST.E.entry; }).finally(() => { cupBusy = false; if (ST.view === 'leagues' && tab === 'cup') window.render(); });
}
const cupRound = (m) => { const k = m.knockout_name || ''; const n = +(k.match(/\d+/) || [0])[0]; if (/final/i.test(k) && !/semi|quarter/i.test(k)) return tt('النهائي', 'Final'); if (/semi/i.test(k)) return tt('نصف النهائي', 'Semi-final'); if (/quarter/i.test(k)) return tt('ربع النهائي', 'Quarter-final'); return n ? tt(`دور الـ ${fmt(n)}`, `Round of ${fmt(n)}`) : k || tt('مواجهة', 'Match'); };
function cupLive(m) {
  const g = m.event, k = `${m.id}`, c = CUPLIVE[k];
  if (c && Date.now() - c.at < 60e3) return c;
  if (!c?.busy) {
    CUPLIVE[k] = { ...(c || {}), busy: true, at: c?.at || 0 };
    Promise.all([FPL.fetchPicks(m.entry_1_entry, g), FPL.fetchPicks(m.entry_2_entry, g), FPL.loadLive(g, true)]).then(([a, b, lv]) => {
      const L = Object.fromEntries((lv.elements || []).map((x) => [x.id, x.stats]));
      CUPLIVE[k] = { a: liveCalc(a, g, null, L)?.total, b: liveCalc(b, g, null, L)?.total, at: Date.now() };
    }).catch(() => { CUPLIVE[k] = { ...(CUPLIVE[k] || {}), busy: false, at: Date.now() }; }).finally(() => { if (ST.view === 'leagues' && tab === 'cup') window.render(); });
  }
  return CUPLIVE[k];
}
const cupPlaying = () => (ST.G.fx[ST.G.cur] || []).some((f) => f.started && !f.fin);
function cupMatch(m, me, ov = false) {
  const flip = m.entry_2_entry === me, A = flip ? 2 : 1, B = flip ? 1 : 2, G = ST.G;
  const bye0 = m.is_bye || !m[`entry_${B}_entry`];
  const live = !bye0 && m.event === G.cur && !G.events.find((e) => e.id === G.cur)?.fin && !m.winner;
  // وقت اللعب نحسبها مباشرة، وبين المباريات نعرض الرقم الرسمي نفسه (حتى يطابق تطبيق الفانتازي)
  const playing = live && cupPlaying(), offic = (m.entry_1_points || 0) + (m.entry_2_points || 0) > 0;
  const L = live && (playing || !offic) ? cupLive(m) : null;
  const pa = live ? L?.[flip ? 'b' : 'a'] ?? m[`entry_${A}_points`] : m[`entry_${A}_points`], pb = live ? L?.[flip ? 'a' : 'b'] ?? m[`entry_${B}_points`] : m[`entry_${B}_points`];
  const wn = cupWinner(m), done = !!wn, won = done && wn === me, future = m.event > G.cur, bye = m.is_bye || !m[`entry_${B}_entry`];
  const st = bye ? `<span class="tag lime">${tt('تأهل مباشر', 'Bye')}</span>` : done ? `<span class="tag ${won ? 'lime' : 'red'}">${won ? tt('فزت وتأهلت', 'Won') : tt('خسرت وطلعت', 'Lost')}</span>` : playing ? `<span class="tag red"><i class="cup-dot"></i>${tt('مباشر', 'Live')}</span>` : live ? `<span class="tag amber">${tt('الجولة ما خلصت', 'In progress')}</span>` : future ? `<span class="tag">${tt('جاية', 'Upcoming')}</span>` : `<span class="tag">${tt('بانتظار النتيجة', 'Pending')}</span>`;
  const tie = done && pa === pb && m.tiebreak ? `<p class="mut cup-tb">${tt('تعادل وانحسمت بكسر التعادل', 'Decided on tiebreak')}</p>` : '';
  return `<div class="cup-m${done ? (won ? ' w' : ' l') : playing ? ' lv' : ''}">
    <div class="cup-mh"><b>${cupRound(m)}</b><span class="mut">${tt('الجولة', 'GW')} ${m.event}</span>${st}</div>
    ${bye ? `<p class="mut" style="margin:6px 0 0">${m.event < G.cur ? (ov ? tt(`تأهلت بدون خصم بسبب نقاطك بالجولة ${m.event - 1}`, `Bye thanks to your GW ${m.event - 1} score`) : tt('ما كان عندك خصم بهالدور، وتأهلت مباشرة', 'You had a bye and progressed')) : tt('ما عندك خصم بهالدور، تتأهل مباشرة', 'No opponent this round')}</p>` : `<div class="cup-sc">
      <div class="cup-t me"><b>${tt('إنت', 'You')}</b><small>${esc(m[`entry_${A}_name`] || '')}</small></div>
      <div class="cup-n"><span class="${pa > pb ? 'hi' : ''}">${future ? '–' : pa ?? 0}</span><i>:</i><span class="${pb > pa ? 'hi' : ''}">${future ? '–' : pb ?? 0}</span></div>
      <button class="cup-t op" data-n="${esc(m[`entry_${B}_name`] || '')}" onclick="rivalSheet(${m[`entry_${B}_entry`]},this.dataset.n)"><b>${esc(m[`entry_${B}_name`] || '')}</b><small>${esc(m[`entry_${B}_player_name`] || '')}</small></button>
    </div>${live && L && L.a == null ? `<p class="mut cup-tb">${tt('نحسب النقاط المباشرة…', 'Calculating live points…')}</p>` : ''}${tie}`}
  </div>`;
}
function cupBody() {
  cupLoad(); if (!cupTimer) cupTick();
  const en = cupEn || ST.E.entry, me = ST.profile.teamId, L = en.leagues || {}, all = (L.classic || []).filter((l) => l.has_cup || l.cup_league);
  // مواجهات الكأس العام بـ leagues.cup.matches، وكؤوس الدوريات بـ leagues.cup_matches — نجمعهم بدون تكرار
  const seen = new Set(), ms = [...Object.values(CUPX).map((x) => x?.m).filter(Boolean), ...cupOvM, ...(L.cup?.matches || []), ...(L.cup_matches || []), ...cupAll()].filter((m) => { if (!m) return false; const k = `${m.league}:${m.event}`; if (seen.has(m.id) || seen.has(k)) return false; seen.add(m.id); seen.add(k); return true; }).sort((a, b) => b.event - a.event);
  const ovId = L.cup?.cup_league || [...(L.cup?.matches || [])].find((m) => m.league)?.league, isOv = (l) => /^overall$/i.test(l.short_name || '') || /^overall$/i.test(l.name || '') || (ovId && l.cup_league === ovId);
  const ovIds = new Set([...cupOvM, ...(L.cup?.matches || [])].map((m) => m.id));
  const mOf = (l) => ms.filter((m) => (l.cup_league && m.league === l.cup_league) || (isOv(l) && (ovIds.has(m.id) || (ovId && m.league === ovId))));
  const nm = (l) => l.name;
  const opp = (m) => { const B = m.entry_2_entry === me ? 1 : 2; return m.is_bye || !m[`entry_${B}_entry`] ? null : m[`entry_${B}_name`]; };
  const status = (l) => {
    const x = mOf(l);
    if (x.length) { const last = x[0];
      const w = cupWinner(last); if (w) return w === me ? [tt('فزت وتأهلت', 'Won'), 'lime'] : [tt('طلعت', 'Out'), 'red'];
      if (!opp(last)) return [tt('بدون خصم بهالدور', 'Bye'), 'lime'];
      return last.event === ST.G.cur ? (cupPlaying() ? [tt('يلعب هسه', 'Playing'), 'red'] : [tt('الجولة ما خلصت', 'In progress'), 'amber']) : [tt('عنده مواجهة', 'Drawn'), ''];
    }
    const q = isOv(l) && L.cup?.status?.qualification_state ? /^qualif/i.test(L.cup.status.qualification_state) : l.cup_qualified;
    return q === true ? [tt('متأهل، بانتظار القرعة', 'Qualified, awaiting draw'), 'lime'] : q === false ? [tt('ما تأهلت', 'Not qualified'), 'red'] : [tt('القرعة ما صارت بعد', 'Not drawn yet'), ''];
  };
  if (cupOpen) {
    const l = all.find((x) => x.id === cupOpen); if (!l) { cupOpen = null; return cupBody(); }
    const cid = l.cup_league || (isOv(l) ? ovId : null) || mOf(l)[0]?.league; if (cid) cupHistory(cid, true);
    const x = mOf(l), [sl, sc] = status(l), hs = cid ? cupH[cid] : null, start = x.length ? Math.min(...x.map((m) => m.event)) : 0;
    return `<div class="banner"><b>${I('i-trophy', 'i', 'width:17px;height:17px;vertical-align:-3px;color:var(--gold)')} ${esc(l.name)} · ${tt('الكأس', 'Cup')}</b><button class="btn btn-g btn-sm" onclick="cupBack()">${tt('رجوع', 'Back')}</button></div>
      <div class="kv"><div><b class="${sc === 'red' ? 'down' : sc === 'lime' ? 'up' : ''}">${sl}</b><span>${tt('حالتك', 'Status')}</span></div><div><b>${x.filter((m) => !cupIsBye(m) && cupWinner(m) === me).length}</b><span>${tt('مواجهات فزتها', 'Won')}</span></div><div><b>${x.length}</b><span>${tt('الأدوار', 'Rounds')}</span></div></div>
      ${x.length ? x.map((m) => cupMatch(m, me, isOv(l))).join('') : `<p class="mut" style="padding:12px 4px">${l.cup_qualified === false ? tt('ما تأهلت لهالكأس.', 'You did not qualify for this cup.') : tt('القرعة ما صارت بعد. أول ما تنعلن مواجهتك تطلع هنا، وتتحدث نتيجتها مباشرة أثناء الجولة.', 'No draw yet. Your match will appear here and update live.')}</p>`}
      ${hs?.busy ? `<p class="mut cup-tb">${tt('نجيب أدوارك السابقة…', 'Loading earlier rounds…')}</p>` : hs?.err ? `<p class="mut cup-tb">${tt('بعض الأدوار السابقة ما وصلت، نعيد المحاولة بعد دقيقة', 'Some earlier rounds did not load')}</p>` : start && hs?.deep ? `<p class="mut cup-tb">${tt(`بديت الكأس بالجولة ${start}`, `Your cup started in GW ${start}`)}</p>` : ''}
      <p class="mut" style="font-size:11.5px;text-align:center;margin-top:8px">${tt('اضغط على اسم الخصم حتى تشوف تشكيلته ومقارنته بفريقك', 'Tap an opponent to compare teams')}</p>`;
  }
  const row = (l) => { const [sl, sc] = status(l), x = mOf(l), cur = x[0], o = cur && opp(cur); return `<div class="row tap" onclick="cupGo(${l.id})"><div class="mini" style="display:grid;place-items:center;border-radius:14px;background:rgba(251,191,36,.14);color:var(--gold)">${I('i-trophy', 'i', 'width:18px;height:18px')}</div><div class="info"><b>${esc(nm(l))}</b><span>${cur ? `${cupRound(cur)} · ${tt('الجولة', 'GW')} ${cur.event}${o ? ` · ${tt('ضد', 'vs')} ${esc(o)}` : ''}` : tt('كأس الدوري', 'League cup')}</span></div><span class="tag ${sc}">${sl}</span></div>`; };
  const inv = all.filter((l) => l.league_type !== 's'), gen = all.filter((l) => l.league_type === 's');
  if (!all.length) return `<p class="mut" style="padding:12px 4px">${cupEn ? tt('ما عندك كؤوس بدورياتك.', 'No cups in your leagues.') : t('loading')}</p>`;
  const curM = ms.filter((m) => m.event >= ST.G.cur);
  return `${curM.length ? `<div class="sec"><h2>${I('i-live')}${tt('مواجهاتك الحالية', 'Your current cup matches')}</h2></div>${curM.map((m) => { const l = all.find((x) => mOf(x).includes(m)); return `${l ? `<p class="mut cup-lg">${esc(nm(l))}</p>` : ''}${cupMatch(m, me)}`; }).join('')}` : ''}
    ${inv.length ? `<div class="sec"><h2>${I('i-users')}${tt('كؤوس الدوريات الخاصة', 'Invitational league cups')}</h2></div><div class="list">${inv.map(row).join('')}</div>` : ''}
    ${gen.length ? `<div class="sec"><h2>${I('i-globe')}${tt('الكؤوس العامة', 'General cups')}</h2></div><div class="list">${gen.map(row).join('')}</div>` : ''}`;
}
Object.assign(window, { cupGo: (id) => { cupOpen = id; window.render(); window.scrollTo({ top: 0 }); }, cupBack: () => { cupOpen = null; window.render(); } });

/* «إنت ضد …»: كل البيانات (التاريخ + التشكيلتين) تنجلب سوا وتنرسم مرة وحدة بمكان محجوز — بدون قفزات أو تقطيع،
   والنتيجة تنحفظ دقيقة حتى إذا رجعت تفتحها تطلع فوراً */
const RVC = {};
const rvSkel = `<div class="rvsk"><div class="sk h1"></div><div class="sk h2"></div><div class="sk h3"></div><div class="sk h4"></div></div>`;
async function rivalSheet(entry, name) {
  const gw = ST.G.cur, k = `${entry}:${gw}`, c = RVC[k], t0 = performance.now();
  openSheet(`${sheetHead(I('i-swords'), tt('إنت ضد ', 'You vs ') + esc(name))}<div id="rv">${c && Date.now() - c.at < 60e3 ? c.html : rvSkel}</div>`);
  if (c && Date.now() - c.at < 60e3) { setTimeout(() => { rvGW(entry, RVH[entry]?.g); RVCUR = entry; rvTop(entry, name); rvRanks(entry); if (c.d) rvProLoad(entry, name, ...c.d); }, 60); return; }
  const [ha, hb, pa, pb] = await Promise.all([FPL.fetchHistory(ST.profile.teamId), FPL.fetchHistory(entry), gw ? FPL.fetchPicks(ST.profile.teamId, gw).catch(() => null) : null, gw ? FPL.fetchPicks(entry, gw).catch(() => null) : null].map((p) => Promise.resolve(p).catch((e) => ({ __err: e }))));
  let html;
  if (ha?.__err || hb?.__err) html = `<p class="mut">${esc((ha.__err || hb.__err).message)}</p>`;
  else html = `<div id="rvTop">${rvMain(ha, hb, name)}</div>` + rvProSkel(entry) + rvDiff(pa, pb, name, gw) + rvGWSec(entry, ha, hb, name);
  const ok = !(ha?.__err || hb?.__err), d = ok ? [ha, hb, pa?.__err ? null : pa, pb?.__err ? null : pb] : null;
  RVC[k] = { html, at: Date.now(), d };
  const el = document.getElementById('rv'); if (!el) return;
  await new Promise((r) => setTimeout(r, Math.max(0, 340 - (performance.now() - t0)))); // نخلي حركة فتح الورقة تخلص أول
  requestAnimationFrame(() => { const e2 = document.getElementById('rv'); if (e2) { e2.innerHTML = html; e2.classList.add('rv-in'); rvGW(entry, RVH[entry]?.g); RVCUR = entry; rvTop(entry, name); rvRanks(entry); if (d) rvProLoad(entry, name, ...d); } });
}
/* تشكيلة المدرب بكل جولة: ملعب بنفس تصميم فريقي، نقاطه، انتقالاته، وورقته */
const RVH = {}, RVP = {}; let RVCUR = null;
setInterval(() => { const e = RVCUR, H = e && RVH[e]; if (!H || document.hidden || !document.getElementById('rvgBody') || H.g !== ST.G.cur) return; if (ST.G.events.find((x) => x.id === ST.G.cur)?.fin) return; rvGW(e, H.g); }, 45e3);
/* ترتيبه (العام، الجولة، الدولة) يتحدث كل دقيقة لحد ما الفانتازي يثبّت بيانات الجولة، بأي جولة فاتحها */
async function rvRanks(e) { const H = RVH[e]; if (!H) return; const [en2, hb2] = await Promise.all([FPL.fetchEntry(e, true).catch(() => null), FPL.fetchHistory(e, true).catch(() => null)]); if (RVH[e] !== H) return; if (en2) RVP['en:' + e] = en2; if (hb2?.current) H.hb = hb2; if (document.getElementById('rvgBody') && RVCUR === e) rvGW(e, H.g); }
setInterval(() => { const e = RVCUR; if (!e || !RVH[e] || document.hidden || !document.getElementById('rvgBody')) return; const ev = ST.G.events.find((x) => x.id === ST.G.cur); if (ev && ev.checked) return; rvRanks(e); }, 60e3);
/* ترتيب المدرب على دولته: دوري الدولة العام بـ FPL (نوعه s واسمه نفس اسم المنطقة) */
export function regionRank(en) {
  const rn = en?.player_region_name, l = (en?.leagues?.classic || []).find((x) => x.league_type === 's' && rn && x.name === rn);
  if (!l?.entry_rank) return null;
  let name = rn; const iso = en.player_region_iso_code_short;
  try { if (tt(1, 0) && iso && /^[A-Z]{2}$/.test(iso)) name = new Intl.DisplayNames(['ar'], { type: 'region' }).of(iso) || rn; } catch {}
  return { name, rank: l.entry_rank };
}
const CHIP_AR = () => ({ wildcard: tt('وايلد كارد', 'Wildcard'), freehit: tt('فري هت', 'Free Hit'), bboost: tt('بنش بوست', 'Bench Boost'), '3xc': tt('تربل كابتن', 'Triple Captain'), manager: tt('المدرب', 'Manager') });
function rvGWSec(entry, ha, hb, name) {
  /* الجولة الحالية تطلع دائماً حتى لو الفانتازي بعده ما ضافها لتاريخه، وتكون هي المختارة */
  const evs = [...new Set([...hb.current.map((x) => x.event), ...(ST.G.cur ? [ST.G.cur] : [])])].filter((g) => g <= ST.G.cur).sort((a, b) => a - b), last = evs.at(-1);
  RVH[entry] = { ha, hb, name, g: RVH[entry]?.g && evs.includes(RVH[entry].g) ? RVH[entry].g : last };
  if (!evs.length) return '';
  return `<div class="sec"><h2>${I('i-pitch')}${tt(`تشكيلة ${esc(name)} بكل جولة`, `${esc(name)} by gameweek`)}</h2></div>
    <div class="rvg-chips" role="tablist">${[...evs].reverse().map((g) => `<button role="tab" data-g="${g}" class="${g === RVH[entry].g ? 'on' : ''}" onclick="rvGW(${entry},${g})">${tt(`ج${g}`, `GW${g}`)}</button>`).join('')}</div>
    <div id="rvgBody" class="rvg-body"><div class="rvsk" style="height:420px"></div></div>`;
}
async function rvGW(entry, g) {
  const H = RVH[entry]; if (!H || !g) return; H.g = g;
  document.querySelectorAll('.rvg-chips button').forEach((b) => b.classList.toggle('on', +b.dataset.g === g));
  const body = () => document.getElementById('rvgBody'); if (!body()) return;
  const k = `${entry}:${g}`, cur = g === ST.G.cur; RVCUR = entry;
  /* الجولة الحالية: النقاط تتحدث من المباشر كل 45 ثانية (القديم يبقى ظاهر لحد ما يوصل الجديد) */
  if (!RVP[k] || (cur && Date.now() - RVP[k].at > 45e3)) { if (!RVP[k]) body().innerHTML = `<div class="rvsk" style="height:420px"></div>`;
    try {
      const [pk, lv, tr, en, my] = await Promise.all([FPL.fetchPicks(entry, g), FPL.loadLive(g, g === ST.G.cur), RVP['tr:' + entry] || FPL.fetchTransfers(entry).catch(() => []), RVP['en:' + entry] || FPL.fetchEntry(entry).catch(() => null), cur ? FPL.fetchPicks(ST.profile.teamId, g).catch(() => null) : null]);
      RVP['tr:' + entry] = tr; if (en) RVP['en:' + entry] = en;
      const L = Object.fromEntries((lv.elements || []).map((x) => [x.id, x.stats]));
      RVP[k] = { pk, L, my, tr: (tr || []).filter((x) => x.event === g), at: Date.now() };
    } catch (e) { if (RVP[k]) { RVP[k].at = Date.now(); } else if (H.g === g && body()) body().innerHTML = `<p class="mut" style="padding:12px">${tt('ما گدرنا نجيب تشكيلته لهالجولة', 'Could not load this gameweek')}</p>`; return; }
  }
  if (H.g !== g || !body()) return;
  const D = RVP[k], c = liveCalc(D.pk, g, null, D.L), me = H.ha.current.find((x) => x.event === g);
  let h = H.hb.current.find((x) => x.event === g) || {};
  /* الجولة الحالية: الترتيب العام وترتيب الجولة والبنك والقيمة من ملف المدرب (يتحدث أول ما ينشره الفانتازي، مثل باقي التطبيقات) */
  const EN = RVP['en:' + entry];
  if (cur && EN) h = { ...h, overall_rank: EN.summary_overall_rank || h.overall_rank, rank: EN.current_event === g ? EN.summary_event_rank || h.rank : h.rank, bank: h.bank ?? EN.last_deadline_bank, value: h.value ?? EN.last_deadline_value };
  const chip = (H.hb.chips || []).find((x) => x.event === g)?.name || D.pk.active_chip, cost = h.event_transfers_cost || 0;
  const pts = g === ST.G.cur && c ? c.total : (h.points ?? c?.total ?? 0) - cost;
  const trs = D.tr.map((x) => `<div class="rvg-tr"><span class="in">${tt('اشترى', 'In')} <b>${esc(PM(x.element_in)?.name || '?')}</b><small class="num">${(x.element_in_cost / 10).toFixed(1)}</small></span>${I('i-swap', 'i')}<span class="out">${tt('باع', 'Out')} <b>${esc(PM(x.element_out)?.name || '?')}</b><small class="num">${(x.element_out_cost / 10).toFixed(1)}</small></span></div>`).join('');
  const rvOut = `<div class="kv rvg-kv"><div><b class="num">${pts}</b><span>${tt('نقاطه', 'His points')}${cost ? ` <em class="down">(−${cost})</em>` : ''}</span></div><div><b class="num">${(() => { if (g === ST.G.cur && D.my) { const m = liveCalc(D.my, g, null, D.L); if (m) return m.total; } return me ? me.points - (me.event_transfers_cost || 0) : '—'; })()}</b><span>${tt('نقاطك', 'Yours')}</span></div><div><b class="num">${h.rank ? fmt(h.rank) : '—'}</b><span>${tt('ترتيب الجولة', 'GW rank')}</span></div></div>
    ${chip || h.overall_rank || RVP['en:' + entry] ? `<div class="rvg-meta">${chip ? `<span class="tag lime">${CHIP_AR()[chip] || chip}</span>` : ''}${h.overall_rank ? `<span>${tt('الترتيب العام', 'Overall')} <b class="num">${fmt(h.overall_rank)}</b></span>` : ''}${(() => { const r = regionRank(RVP['en:' + entry]); return r ? `<span>${tt(`ترتيب ${esc(r.name)}`, `${esc(r.name)} rank`)} <b class="num">${fmt(r.rank)}</b></span>` : ''; })()}${h.bank != null ? `<span>${tt('البنك', 'Bank')} <b class="num">${(h.bank / 10).toFixed(1)}</b></span>` : ''}${h.value ? `<span>${tt('القيمة', 'Value')} <b class="num">${(h.value / 10).toFixed(1)}</b></span>` : ''}</div>` : ''}
    ${trs ? `<div class="rvg-trs"><h3>${tt(`انتقالاته بالجولة ${g}`, `GW${g} transfers`)}</h3>${trs}</div>` : `<p class="mut rvg-none">${chip === 'freehit' || chip === 'wildcard' ? tt('استخدم ورقة بهالجولة', 'Chip week') : tt('ما سوّى انتقالات بهالجولة', 'No transfers this gameweek')}</p>`}
    ${c ? pitchHTML(c, g) : ''}`;
  const bd = body(); if (bd.firstElementChild?.classList.contains('rvg-kv')) morphHTML(bd, rvOut); else bd.innerHTML = rvOut;
}
function rvMain(a, b, name, lv) {
  /* lv = نقاط الجولة الحالية المباشرة {g, a, b}: تنضاف للمجموع والرسم والفوز/الخسارة أول بأول */
  const pts = (h, g, x) => (lv && g === lv.g ? x : h.current.find((y) => y.event === g)?.points ?? null);
  const gws = [...new Set([...a.current.map((x) => x.event), ...(lv ? [lv.g] : [])])].sort((x, y) => x - y); let w = 0, lo = 0, d = 0;
  gws.forEach((g) => { const x = pts(a, g, lv?.a), y = pts(b, g, lv?.b); if (x == null || y == null) return; x > y ? w++ : x < y ? lo++ : d++; });
  const base = (h) => (lv ? h.current.filter((x) => x.event < lv.g).at(-1)?.total_points ?? 0 : h.current.at(-1)?.total_points ?? 0);
  const ta = base(a) + (lv ? lv.a : 0), tb = base(b) + (lv ? lv.b : 0);
  const liveL = lv ? `<div class="rv-livebar"><i></i>${tt(`مباشر · الجولة ${lv.g}: إنت <b class="num">${lv.a}</b> ضد <b class="num">${lv.b}</b>`, `Live GW${lv.g}: ${lv.a} vs ${lv.b}`)}</div>` : '';
  return `${liveL}<div class="vs"><div><b>${tt('إنت', 'You')}</b><div class="big">${fmt(ta)}</div></div><div class="mid">${tt('ضد', 'VS')}</div><div><b>${esc(name)}</b><div class="big">${fmt(tb)}</div></div></div><div class="vsbar"><i style="width:${(ta / (ta + tb || 1)) * 100}%"></i></div>
     <div class="kv"><div><b class="up">${w}</b><span>${tt('جولات فزت', 'GWs won')}</span></div><div><b>${d}</b><span>${tt('تعادل', 'Drawn')}</span></div><div><b class="down">${lo}</b><span>${tt('خسرت', 'Lost')}</span></div></div>
     <div class="card">${lineChart(gws, [{ name: tt('إنت', 'You'), color: '#34D399', vals: gws.map((g) => pts(a, g, lv?.a)) }, { name: esc(name), color: '#60A5FA', vals: gws.map((g) => pts(b, g, lv?.b)) }])}</div>`;
}
/* رأس ورقة الخصم يتحدث وقت المباريات: نقاطك ونقاطه بالجولة الحالية من المباشر كل 45 ثانية */
const RVT = {};
async function rvTop(entry, name) {
  const g = ST.G.cur, ev = ST.G.events.find((x) => x.id === g), H = RVH[entry]; if (!g || !H || !ev || ev.fin) return;
  const box = document.getElementById('rvTop'); if (!box) return;
  try {
    const T = RVT[entry + ':' + g] || (RVT[entry + ':' + g] = {});
    if (!T.pa) T.pa = await FPL.fetchPicks(ST.profile.teamId, g); if (!T.pb) T.pb = await FPL.fetchPicks(entry, g);
    const lv = await FPL.loadLive(g, true), L = Object.fromEntries((lv.elements || []).map((x) => [x.id, x.stats]));
    const ca = liveCalc(T.pa, g, null, L), cb = liveCalc(T.pb, g, null, L); if (!ca || !cb) return;
    const b2 = document.getElementById('rvTop'); if (b2) morphHTML(b2, rvMain(H.ha, H.hb, name, { g, a: ca.total, b: cb.total }));
  } catch {}
}
setInterval(() => { const e = RVCUR, H = e && RVH[e]; if (!H || document.hidden || !document.getElementById('rvTop')) return; rvTop(e, H.name); }, 45e3);
function rvDiff(a, b, name, gw) {
  if (!a?.picks || !b?.picks || a.__err || b.__err) return `<p class="mut" style="font-size:12px;margin-top:10px">${tt('تشكيلة المنافس تنكشف بعد إغلاق الجولة.', 'Rival picks show after the deadline.')}</p>`;
    const ca = ST.live && ST.liveRawGW === gw ? liveCalc(a, gw) : null, cb = ca ? liveCalc(b, gw) : null;
    const mult = (pk, id) => pk.picks.find((x) => x.element === id)?.multiplier ?? 0;
    const ids = [...new Set([...a.picks, ...b.picks].map((x) => x.element))];
    const diff = ids.map((id) => ({ id, ma: mult(a, id), mb: mult(b, id), pts: ST.live?.[id]?.total_points ?? null })).filter((x) => x.ma !== x.mb);
    const mine = diff.filter((x) => x.ma > x.mb), theirs = diff.filter((x) => x.mb > x.ma);
    const li = (x, me) => { const p = PM(x.id); return p ? `<div class="row tap" onclick="openPlayer(${p.id})"><div class="info"><b>${esc(p.name)}</b><span>${me ? `×${x.ma} ${tt('عندك', 'you')}` : `×${x.mb} ${tt('عنده', 'them')}`}${(me ? x.mb : x.ma) ? ` · ×${me ? x.mb : x.ma} ${me ? tt('عنده', 'them') : tt('عندك', 'you')}` : ''}</span></div>${x.pts != null ? `<div class="col">${x.pts}<small>${tt('نقطة', 'pts')}</small></div>` : ''}</div>` : ''; };
  return `<div class="sec"><h2>${I('i-compare')}${tt('الفروقات بالجولة', 'Differentials this GW')} ${gw}</h2></div>
     ${ca ? `<div class="kv"><div><b class="up">${ca.total}</b><span>${tt('إنت مباشر', 'You live')}</span></div><div><b>${ca.total - cb.total >= 0 ? '+' : ''}${ca.total - cb.total}</b><span>${tt('الفرق', 'Gap')}</span></div><div><b style="color:var(--info)">${cb.total}</b><span>${esc(name)}</span></div></div>` : ''}
     <div class="grid g2"><div><div class="mut" style="font-size:12px;margin:4px 2px">${tt('عندك وما عنده', 'Only you')}</div><div class="list">${mine.map((x) => li(x, true)).join('') || '<p class="mut" style="padding:10px">—</p>'}</div></div><div><div class="mut" style="font-size:12px;margin:4px 2px">${tt('عنده وما عندك', 'Only them')}</div><div class="list">${theirs.map((x) => li(x, false)).join('') || '<p class="mut" style="padding:10px">—</p>'}</div></div></div>`;
}
Object.assign(window, {
  lgTab: (x) => { tab = x; open = null; cupOpen = null; if (x === 'cup') { cupLoad(true); cupTick(); } window.render(); },
  /** يفتح دوري معيّن مباشرة من أي مكان بالتطبيق */
  openLeague: (id) => { const h = (ST.E?.entry?.leagues?.h2h || []).some((l) => l.id === id); tab = 'fpl'; cupOpen = null; if (ST.view !== 'leagues') window.go('leagues'); return h ? window.openH2H(id) : window.openLg(id); },
  openLg: async (id) => { lgLiveRows = null; if (!id) { open = null; lgData = null; return window.render(); } open = id; lgPage = 1; toast(t('loading')); try { lgData = await FPL.loadLeague(id, 1); window.render(); window.scrollTo(0, 0); } catch (e) { toast(e.message); open = null; } },
  lgPg: async (d) => { lgPage += d; lgData = await FPL.loadLeague(open, lgPage); window.render(); },
  rivalSheet, rvGW,
  openApp: (code) => { open = code; if (code && !appData[code]) { loadApp(code); toast(t('loading')); } window.render(); },
  newLg: () => openSheet(`${sheetHead(I('i-plus'), tt('إنشاء دوري خاص', 'Create a league'))}<div class="field"><label>${tt('اسم الدوري', 'League name')}</label><input id="lgName" maxlength="40"></div><button class="btn btn-p btn-b" id="lgGo">${tt('إنشاء', 'Create')}</button>`, () => { document.getElementById('lgGo').onclick = async () => { const n = document.getElementById('lgName').value.trim(); if (n.length < 2) return toast(tt('اكتب اسم', 'Enter a name')); try { const l = await AU.createLeague(ST.user, ST.profile, n); appLeagues = [...(appLeagues || []), l]; closeSheet(); window.render(); openSheet(`${sheetHead(I('i-check'), tt('تم إنشاء الدوري', 'League created'))}<p>${tt('شارك هذا الرمز ويا أصدقائك:', 'Share this code with friends:')}</p><div class="urlbox" onclick="copyCode('${l.code}')"><code style="font-size:24px;text-align:center">${l.code}</code>${I('i-copy')}</div>`); } catch (e) { toast(e.message); } }; }),
  joinLg: () => openSheet(`${sheetHead(I('i-users'), tt('الانضمام لدوري', 'Join a league'))}<div class="field"><label>${tt('رمز الدعوة (6 أحرف)', 'Invite code (6 chars)')}</label><input id="lgCode" dir="ltr" maxlength="6" style="text-transform:uppercase;letter-spacing:4px;font-size:20px;text-align:center"></div><button class="btn btn-p btn-b" id="lgJ">${tt('انضمام', 'Join')}</button>`, () => { document.getElementById('lgJ').onclick = async () => { try { const l = await AU.joinLeague(ST.user, ST.profile, document.getElementById('lgCode').value); appLeagues = [...(appLeagues || []).filter((x) => x.code !== l.code), l]; closeSheet(); toast(tt('تم الانضمام ✓', 'Joined ✓')); window.render(); } catch (e) { toast(e.message); } }; }),
  leaveLg: async (c) => { await AU.leaveLeague(ST.user.uid, c); appLeagues = appLeagues.filter((x) => x.code !== c); open = null; window.render(); },
  delLg: async (c) => { await AU.deleteLeague(c); appLeagues = appLeagues.filter((x) => x.code !== c); open = null; window.render(); toast(tt('تم الحذف', 'Deleted')); },
  copyCode: async (c) => { try { await navigator.clipboard.writeText(c); toast(tt('تم النسخ ✓', 'Copied ✓')); } catch { toast(c); } },
});
window.appData = appData;

/* ---------- الترتيب المباشر للدوري (نقاط كل منافس لحظياً مع البونص المؤقت والتبديلات) ---------- */
function liveHtml() {
  if (lgLiveBusy) return `<div class="card aiload" style="margin-bottom:10px"><i></i><i></i><i></i><span>${tt('يحسب نقاط المنافسين المباشرة…', 'Computing rivals\' live points…')}</span></div>`;
  if (!lgLiveRows) return '';
  if (lgLiveRows.err) return `<div class="note" style="margin:0 0 10px">${I('i-info', 'i', 'color:var(--info)')}<span>${esc(lgLiveRows.err)}</span></div>`;
  const me = ST.profile.teamId;
  return `<div class="card scroll-x" style="margin-bottom:10px"><div class="flex between" style="margin-bottom:6px"><b>${I('i-live', 'i', 'width:16px;height:16px;vertical-align:-3px;color:var(--bad)')} ${tt('الترتيب المباشر', 'Live table')} · ${t('gw')} ${ST.G.cur}</b><span class="mut" style="font-size:11.5px">${tt('تقديري', 'estimate')}</span></div><table class="tbl"><thead><tr><th>#</th><th>${tt('الفريق', 'Team')}</th><th class="n">${tt('مباشر', 'Live')}</th><th class="n">${t('total')}</th><th class="n">${tt('الكابتن', 'C')}</th></tr></thead><tbody>${lgLiveRows.map((r, i) => `<tr class="${r.entry === me ? 'me' : ''}" data-n="${esc(r.name)}" onclick="rivalSheet(${r.entry},this.dataset.n)"><td>${i + 1} ${r.rank !== i + 1 ? `<span class="${r.rank > i + 1 ? 'up' : 'down'}" style="font-size:11px">${r.rank > i + 1 ? '▲' : '▼'}${Math.abs(r.rank - i - 1)}</span>` : ''}</td><td><b>${esc(r.name)}</b><br><small class="mut">${esc(r.mgr)}</small></td><td class="n" style="color:var(--acc);font-weight:600">${r.live ?? '—'}</td><td class="n"><b>${r.total}</b></td><td class="n" style="font-size:12px">${esc(r.cap || '—')}</td></tr>`).join('')}</tbody></table></div>`;
}
window.lgLive = async () => {
  if (!lgData) return; const G = ST.G, gw = G.cur;
  const ev = G.events.find((e) => e.id === gw);
  if (!ev || new Date(ev.deadline) > new Date()) { lgLiveRows = { err: tt('الترتيب المباشر يشتغل بعد إغلاق الجولة، لأن تشكيلات المنافسين تنكشف بعدها.', 'Live table works after the deadline, when rivals\' teams are revealed.') }; return window.render(); }
  lgLiveBusy = true; window.render();
  try {
    if (!ST.live || ST.liveRawGW !== gw) { const l = await FPL.loadLive(gw); ST.live = Object.fromEntries(l.elements.map((x) => [x.id, x.stats])); ST.liveRaw = l.elements; ST.liveRawGW = gw; }
    const rows = (lgData.standings?.results || []).slice(0, 30), out = [];
    for (let i = 0; i < rows.length; i += 6) {
      const part = await Promise.all(rows.slice(i, i + 6).map(async (r) => { try { const pk = await FPL.fetchPicks(r.entry, gw); const c = liveCalc(pk, gw); const cap = pk.picks.find((x) => x.is_captain); return { entry: r.entry, name: r.entry_name, mgr: r.player_name, rank: r.rank, live: c.total, total: r.total - r.event_total + c.total, cap: PM(cap?.element)?.name }; } catch { return { entry: r.entry, name: r.entry_name, mgr: r.player_name, rank: r.rank, live: null, total: r.total }; } }));
      out.push(...part);
    }
    lgLiveRows = out.sort((a, b) => b.total - a.total);
  } catch (e) { lgLiveRows = { err: e.message }; }
  lgLiveBusy = false; window.render();
};

const prevHookL = window.__backHook;
window.__backHook = (fromPop) => { if (ST.view === 'leagues' && h2hOpen) { window.openH2H(null); return true; } if (ST.view === 'leagues' && open) { window.openLg(null); return true; } return prevHookL ? prevHookL(fromPop) : false; };

/* ---------- دوريات المواجهات (H2H) ---------- */
function h2hList() {
  const L = ST.E.entry.leagues?.h2h || [];
  if (!L.length) return '';
  return `<div class="sec"><h2>${I('i-swords')}${tt('دوريات المواجهات (H2H)', 'Head-to-head leagues')}</h2></div><div class="list">${L.map((l) => `<div class="row tap" onclick="openH2H(${l.id})"><div class="pbig" style="background:rgba(167,139,250,.12);color:var(--violet)">${I('i-swords', 'i', 'width:19px;height:19px')}</div><div class="info"><b>${esc(l.name)}</b><span>${tt('ترتيبك', 'Your rank')} ${l.entry_rank ?? '—'}${l.rank_count ? ` ${tt('من', 'of')} ${fmt(l.rank_count)}` : ''}</span></div>${l.entry_last_rank && l.entry_rank && l.entry_rank !== l.entry_last_rank ? `<span class="${l.entry_rank < l.entry_last_rank ? 'up' : 'down'}" style="font-size:13px">${l.entry_rank < l.entry_last_rank ? '▲' : '▼'}${Math.abs(l.entry_last_rank - l.entry_rank)}</span>` : ''}${I('i-chev', 'chev')}</div>`).join('')}</div>`;
}
function h2hView() {
  const d = h2hData, me = ST.profile.teamId, G = ST.G;
  if (!d) return `<div class="card aiload"><i></i><i></i><i></i><span>${t('loading')}</span></div>`;
  if (d.err) return `<div class="banner"><b>${esc(d.name || '')}</b><button class="btn btn-g btn-sm" onclick="openH2H(null)">${t('back')}</button></div><div class="note">${I('i-info', 'i', 'color:var(--info)')}<span>${esc(d.err)}</span></div>`;
  const rows = d.standings?.results || [], my = rows.find((r) => r.entry === me);
  const gw = h2hGW, M = h2hMatches[gw];
  const myM = (M?.results || []).find((m) => m.entry_1_entry === me || m.entry_2_entry === me);
  const matchCard = (m) => { const L = h2hLive[gw]?.[m.id]; const p1 = L ? L[0] : m.entry_1_points, p2 = L ? L[1] : m.entry_2_points; const mine = m.entry_1_entry === me || m.entry_2_entry === me; const started = G.events.find((e) => e.id === gw && new Date(e.deadline) < new Date());
    const w1 = p1 > p2, w2 = p2 > p1;
    return `<div class="h2h-m ${mine ? 'mine' : ''}"><button class="h2h-t ${w1 && started ? 'win' : ''}" data-n="${esc(m.entry_1_name)}" onclick="rivalSheet(${m.entry_1_entry},this.dataset.n)"><b>${esc(m.entry_1_name)}</b><small>${esc(m.entry_1_player_name || '')}</small></button><div class="h2h-s">${started ? `<span class="score">${p1 ?? 0}</span><i>–</i><span class="score">${p2 ?? 0}</span>` : `<span class="mut">VS</span>`}${L ? `<small class="livebadge" style="font-size:10px">${tt('مباشر', 'Live')}</small>` : ''}</div><button class="h2h-t end ${w2 && started ? 'win' : ''}" data-n="${esc(m.entry_2_name)}" onclick="rivalSheet(${m.entry_2_entry},this.dataset.n)"><b>${esc(m.entry_2_name)}</b><small>${esc(m.entry_2_player_name || '')}</small></button></div>`; };
  return `<div class="banner"><b>${I('i-swords', 'i', 'width:17px;height:17px;vertical-align:-3px;color:var(--violet)')} ${esc(d.standings ? d.league?.name || d.name : d.name)}</b><button class="btn btn-g btn-sm" onclick="openH2H(null)">${t('back')}</button></div>
   ${my ? `<div class="h2h-me"><div><small>${tt('ترتيبك', 'Rank')}</small><b>${my.rank}</b></div><div><small>${tt('فوز', 'W')}</small><b class="up">${my.matches_won}</b></div><div><small>${tt('تعادل', 'D')}</small><b>${my.matches_drawn}</b></div><div><small>${tt('خسارة', 'L')}</small><b class="down">${my.matches_lost}</b></div><div><small>${tt('النقاط', 'Pts')}</small><b style="color:var(--acc)">${my.total}</b></div></div>` : ''}
   <div class="tabs2" style="margin-top:12px"><button class="${h2hTab === 'table' ? 'on' : ''}" onclick="h2hTabSet('table')">${tt('الترتيب', 'Table')}</button><button class="${h2hTab === 'm' ? 'on' : ''}" onclick="h2hTabSet('m')">${tt('المباريات', 'Fixtures')}</button></div>
   ${h2hTab === 'table' ? `<div class="card scroll-x"><table class="tbl"><thead><tr><th>#</th><th>${tt('الفريق', 'Team')}</th><th class="n">${'W'}</th><th class="n">${'D'}</th><th class="n">${'L'}</th><th class="n">${tt('مجموع', 'PF')}</th><th class="n">${tt('نقاط', 'Pts')}</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.entry === me ? 'me' : ''}" data-n="${esc(r.entry_name)}" onclick="rivalSheet(${r.entry},this.dataset.n)"><td>${r.rank}${r.last_rank && r.last_rank !== r.rank ? ` <span class="${r.last_rank > r.rank ? 'up' : 'down'}" style="font-size:11px">${r.last_rank > r.rank ? '▲' : '▼'}</span>` : ''}</td><td><b>${esc(r.entry_name)}</b><br><small class="mut">${esc(r.player_name)}</small></td><td class="n">${r.matches_won}</td><td class="n">${r.matches_drawn}</td><td class="n">${r.matches_lost}</td><td class="n">${fmt(r.points_for)}</td><td class="n"><b>${r.total}</b></td></tr>`).join('')}</tbody></table></div>`
    : `<div class="seg" id="h2hseg" style="margin-bottom:10px">${Array.from({ length: G.lastGW }, (_, i) => i + 1).map((g) => `<button class="${g === gw ? 'on' : ''}" onclick="h2hGo(${g})">${g}</button>`).join('')}</div>
       ${!M ? `<div class="card aiload"><i></i><i></i><i></i><span>${t('loading')}</span></div>` : M.err ? `<div class="card mut">${esc(M.err)}</div>` : `${myM ? `<div class="mut" style="font-size:12px;margin:0 2px 6px">${tt('مباراتك', 'Your match')}</div>${matchCard(myM)}` : ''}<div class="mut" style="font-size:12px;margin:12px 2px 6px">${tt('كل مباريات الجولة', 'All matches')}</div><div class="stack">${(M.results || []).filter((m) => m !== myM).map(matchCard).join('') || `<p class="mut">${t('noData')}</p>`}</div>`}
       ${gw === G.cur && M && !M.err ? `<button class="btn btn-g btn-b" style="margin-top:10px" onclick="h2hLiveCalc()">${I('i-live', 'i', 'width:16px;height:16px')}${tt('احسب النقاط المباشرة', 'Compute live scores')}</button>` : ''}`}`;
}
async function loadH2HMatches(g) {
  if (h2hMatches[g]) return;
  try { h2hMatches[g] = await FPL.loadH2HMatches(h2hOpen, g); } catch (e) { h2hMatches[g] = { err: e.message }; }
  if (ST.view === 'leagues' && h2hOpen) window.render();
}
Object.assign(window, {
  openH2H: async (id) => {
    h2hOpen = id; h2hData = null; h2hMatches = {}; h2hLive = {}; h2hTab = 'table'; h2hGW = ST.G.cur || 1;
    if (!id) return window.render();
    const meta = (ST.E.entry.leagues?.h2h || []).find((l) => l.id === id) || {};
    window.render(); window.scrollTo(0, 0);
    try { h2hData = await FPL.loadH2H(id); } catch (e) { h2hData = { err: e.message, name: meta.name }; }
    if (ST.view === 'leagues') window.render();
  },
  h2hTabSet: (x) => { h2hTab = x; window.render(); if (x === 'm') { loadH2HMatches(h2hGW); setTimeout(() => centerStrip('#h2hseg'), 50); } },
  h2hGo: (g) => { h2hGW = g; window.render(); loadH2HMatches(g); },
  h2hLiveCalc: async () => {
    const gw = ST.G.cur, M = h2hMatches[gw]; if (!M?.results) return;
    const ev = ST.G.events.find((e) => e.id === gw); if (!ev || new Date(ev.deadline) > new Date()) return toast(tt('النقاط المباشرة تشتغل بعد إغلاق الجولة', 'Live scores work after the deadline'));
    toast(tt('يحسب النقاط المباشرة…', 'Computing live scores…'));
    try {
      if (!ST.live || ST.liveRawGW !== gw) { const l = await FPL.loadLive(gw); ST.live = Object.fromEntries(l.elements.map((x) => [x.id, x.stats])); ST.liveRaw = l.elements; ST.liveRawGW = gw; }
      const pts = {}; const ids = [...new Set(M.results.flatMap((m) => [m.entry_1_entry, m.entry_2_entry]).filter(Boolean))];
      for (let i = 0; i < ids.length; i += 6) await Promise.all(ids.slice(i, i + 6).map(async (id) => { try { pts[id] = liveCalc(await FPL.fetchPicks(id, gw), gw).total; } catch {} }));
      h2hLive[gw] = Object.fromEntries(M.results.map((m) => [m.id, [pts[m.entry_1_entry] ?? m.entry_1_points, pts[m.entry_2_entry] ?? m.entry_2_points]]));
      window.render();
    } catch (e) { toast(e.message); }
  },
});
