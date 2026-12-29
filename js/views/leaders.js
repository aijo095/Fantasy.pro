/* =========================================================
   إحصائيات اللاعبين: الهدافين، الصناعة، المساهمات الدفاعية، الإنذارات، الطرد، التصديات
   - المجموع الحالي من أرقام الفانتازي الرسمية، ووقت الجولة الجارية = الجولات السابقة + النقل المباشر
   - شريط الجولات يرجّع الترتيب مثل ما جان بأي جولة، وزر التشغيل يعرض السباق من الجولة الأولى
   الجولات المعتمدة تنحفظ بالجهاز وما تنجلب مرة ثانية
========================================================= */
import { ST, PM, tShort, tName } from '../store.js';
import { loadLive } from '../fpl.js';
import { t, tt, lang } from '../i18n.js';
import { esc, I, fmt, LS, KIT, centerStrip } from '../ui.js';
import { pShirt, ICO } from './common.js';
import { DC_T } from './defcon.js';

/* i = مكان الرقم بسجل الجولة، f = اسمه ببيانات اللاعب، u = مفرد/جمع، w = وحدة المعدّل */
const CATS = {
  goals: { i: 1, f: 'gls', ic: 'goals_scored', n: ['الهدافين', 'Goals'], u: ['هدف', 'أهداف', 'goals'], every: ['هدف كل', 'A goal every'] },
  assists: { i: 2, f: 'ast', ic: 'assists', n: ['الصناعة', 'Assists'], u: ['صناعة', 'صناعات', 'assists'], every: ['صناعة كل', 'An assist every'] },
  dc: { i: 7, f: null, two: 1, per: 1, ic: 'defensive_contribution', n: ['المساهمات الدفاعية', 'Defensive contributions'], u: ['مرة', 'مرات', 'times'] },
  yellow: { i: 4, f: 'yc', ic: 'yellow_cards', n: ['الإنذارات', 'Yellow cards'], u: ['إنذار', 'إنذارات', 'yellows'], gws: 1 },
  red: { i: 5, f: 'rc', ic: 'red_cards', n: ['الطرد', 'Red cards'], u: ['طرد', 'حالات طرد', 'reds'], gws: 1 },
  saves: { i: 9, f: null, sp: 1, per: 1, ic: 'saves', n: ['التصديات', 'Saves'], u: ['نقطة', 'نقاط', 'points'], gk: 1 },
};
const KEYS = ['minutes', 'goals_scored', 'assists', 'defensive_contribution', 'yellow_cards', 'red_cards', 'saves'];
const PF = ['min', 'gls', 'ast', 'dc', 'yc', 'rc', 'saves'];
const few = (n) => n % 100 >= 3 && n % 100 <= 10, word = (n, one, many) => (few(n) ? many : one);
const unit = (c, n) => { const u = CATS[c].u; if (lang() === 'en') return u[2]; const m = n % 100; return m >= 3 && m <= 10 ? u[1] : u[0]; };

let cat = 'goals', pos = 'all', to = null, limit = 30, playing = 0, ending = false;
const STEP = 1000; // زمن كل جولة بالتشغيل: الحركة تاخذ الثانية كلها فما توكف بين جولة وجولة

/* ---------- سجل كل جولة ---------- */
const LK = 'fp_ld_gw_v3'; // v3: ضفنا نقاط التصديات. الجولات المحفوظة قبل تتحول بمكانها بدون طلبات، إلا المزدوجة لأن كل مباراة تنحسب وحدها
try { localStorage.removeItem('fp_ld_gw_v1'); } catch {}
let GWS = null, busy = false, got = 0, need = 0, failAt = 0, curAt = 0;
const store = () => (GWS = GWS || LS.get(LK, null) || upgrade());
function upgrade() {
  const old = LS.get('fp_ld_gw_v2', {}) || {}, out = {};
  for (const g in old) { const R = Object.values(old[g]); if (R.some((r) => r[6] > 0 && r[8] > 1)) continue; for (const id in old[g]) old[g][id][9] = PM(+id)?.pos === 'GK' ? Math.floor((old[g][id][6] || 0) / 3) : 0; out[g] = old[g]; }
  try { localStorage.removeItem('fp_ld_gw_v2'); } catch {}
  if (Object.keys(out).length) LS.set(LK, out);
  return out;
}
const checked = (g) => !!ST.G.events.find((e) => e.id === g)?.checked;
/** [جم مباراة أخذ بيها نقطتين المساهمات، جم مباراة لعب، نقاط التصديات] — من تفصيل كل مباراة، حتى الجولة المزدوجة تنحسب مباراة مباراة */
function dcHits(e) {
  let hit = 0, app = 0, dc = 0, sp = 0, sv = 0; for (const x of e.explain || []) for (const l of x.stats || []) { if (l.identifier === 'minutes' && l.value > 0) app++; if (l.identifier === 'defensive_contribution') { dc += l.value || 0; if (l.points > 0) hit++; } if (l.identifier === 'saves') { sv += l.value || 0; sp += l.points || 0; } }
  const T = DC_T[PM(e.id)?.pos], v = +e.stats?.defensive_contribution || 0;
  if (!hit && !dc && T && v >= T) hit = 1; // التفصيل ما بيه سطر المساهمات: نحسبها من المجموع وحد المركز
  if (!sv && PM(e.id)?.pos === 'GK') sp = Math.floor((+e.stats?.saves || 0) / 3); // كل 3 تصديات بنفس المباراة = نقطة
  return [hit, app || (+e.stats?.minutes > 0 ? 1 : 0), sp];
}
const rec = (s, e) => [...KEYS.map((k) => +s?.[k] || 0), ...dcHits(e || {})];
const digest = (els) => { const o = {}; for (const e of els || []) { const r = rec(e.stats, e); if (r.some(Boolean)) o[e.id] = r; } return o; };
const curMap = () => (ST.live && ST.liveRawGW === ST.G.cur ? ST.live : null);
let rawOf = null, rawM = {}; // تفصيل مباريات الجولة الجارية من النقل المباشر
const curEl = (id) => { if (rawOf !== ST.liveRaw) { rawOf = ST.liveRaw; rawM = Object.fromEntries((rawOf || []).map((e) => [e.id, e])); } return { id, stats: ST.live[id], explain: rawM[id]?.explain }; };
const missing = () => { const d = store(), out = []; for (let g = 1; g <= ST.G.cur; g++) if (!d[g] && !(g === ST.G.cur && curMap())) out.push(g); return out; };
const ready = () => !missing().length;
async function pull() {
  if (busy || Date.now() - failAt < 60e3) return; // بعد الفشل ننتظر دقيقة حتى ما تنعاد الطلبات بلا توقف
  const todo = missing(); if (!todo.length) return;
  busy = true; need = todo.length; got = 0;
  let k = 0; const D = store();
  const work = async () => { while (k < todo.length) { const g = todo[k++]; try { const l = await loadLive(g); D[g] = digest(l.elements); if (g === ST.G.cur) curAt = Date.now(); } catch { failAt = Date.now(); } got++; const el = document.getElementById('ldLoad'); if (el) el.textContent = `${got}/${need}`; } };
  await Promise.all([work(), work(), work()]);
  save(); busy = false; if (ST.view === 'leaders') window.render();
}
const save = () => { const keep = {}; for (const g in GWS) if (checked(+g)) keep[g] = GWS[g]; LS.set(LK, keep); };
/* الجولة الجارية: وقت المباريات تتحدث وية النقل المباشر للتطبيق، وبين المباريات كل دقيقتين */
setInterval(() => {
  if (ST.view !== 'leaders' || document.hidden || !ST.G?.cur) return;
  if (!ready()) return void pull();
  const g = ST.G.cur; if (checked(g) || curMap() || Date.now() - curAt < 120e3) return;
  curAt = Date.now(); loadLive(g, true).then((l) => { store()[g] = digest(l.elements); if (ST.view === 'leaders' && !playing) window.render(); }).catch(() => {});
}, 15e3);

const gwRec = (g, id) => { const L = g === ST.G.cur && !checked(g) ? curMap() : null; return L ? (L[id] ? rec(L[id], curEl(id)) : null) : store()[g]?.[id] || (g === ST.G.cur && curMap()?.[id] ? rec(curMap()[id], curEl(id)) : null); };
/** مجموع كل لاعب لحد جولة معيّنة: [دقائق، أهداف، صناعة، مساهمات، إنذار، طرد، تصدي] */
const TC = {}, SC = {}; let cacheOf = null; // الجولات الخالصة ما تتغير، فما نعيد حسابها مع كل سحبة
function totals(g) {
  const G = ST.G, o = {}, keep = g < G.cur && ready();
  if (cacheOf !== G) { cacheOf = G; for (const k in TC) delete TC[k]; for (const k in SC) delete SC[k]; }
  if (keep && TC[g]) return TC[g];
  if (g === G.cur && (checked(g) || !ready())) {
    const full = ready();
    for (const p of G.players) { const h = [0, 0, 0]; if (full) for (let x = 1; x <= g; x++) { const y = gwRec(x, p.id); if (y) { h[0] += y[7] || 0; h[1] += y[8] || 0; h[2] += y[9] || 0; } } o[p.id] = [...PF.map((f) => p[f] || 0), ...h]; }
    return o;
  } // الرقم الرسمي المعتمد
  for (const p of G.players) { const s = Array(10).fill(0); for (let x = 1; x <= g; x++) { const r = gwRec(x, p.id); if (r) for (let i = 0; i < 10; i++) s[i] += r[i] || 0; } o[p.id] = s; }
  if (keep) TC[g] = o;
  return o;
}
/** الترتيب من الأعلى للأقل. المتساوين ياخذون نفس المركز، والأقل دقائق ينكتب أول */
function table(g) {
  const T = totals(g), i = CATS[cat].i;
  const L = ST.G.players.filter((p) => T[p.id][i] > 0).map((p) => ({ p, v: T[p.id][i], m: T[p.id][0], dc: T[p.id][3], sv: T[p.id][6], ap: T[p.id][8] })).sort((a, b) => b.v - a.v || (CATS[cat].two ? b.dc - a.dc : CATS[cat].sp ? b.sv - a.sv : 0) || a.m - b.m || b.p.total - a.p.total);
  let r = 0; L.forEach((x, k) => { if (!k || x.v !== L[k - 1].v) r = k + 1; x.r = r; });
  return L;
}

/* لون بطاقة المتصدر من لون ناديه */
const lum = (h) => { let s = h.slice(1); if (s.length === 3) s = [...s].map((c) => c + c).join(''); const n = parseInt(s, 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const clubCol = (team) => (KIT[tShort(team)] || []).find((c) => /^#/.test(c) && lum(c) < 0.62) || '#334155';

const rate = (x) => {
  const C = CATS[cat], n = (v) => `<b class="num">${v}</b>`;
  if (C.two) return tt(`بـ ${n(x.v)} من ${n(x.ap)} ${word(x.ap, 'مباراة', 'مباريات')}، ${n(fmt(x.dc))} ${word(x.dc, 'مساهمة', 'مساهمات')}`, `${n(x.v)} of ${n(x.ap)} matches, ${n(fmt(x.dc))} contributions`);
  if (C.sp) return tt(`${n(fmt(x.sv))} ${word(x.sv, 'تصدي', 'تصديات')} بـ ${n(x.ap)} ${word(x.ap, 'مباراة', 'مباريات')}`, `${n(fmt(x.sv))} saves in ${n(x.ap)} matches`);
  if (x.m < 90) return '';
  if (C.every) return tt(`${C.every[0]} ${n(fmt(Math.round(x.m / x.v)))} دقيقة`, `${C.every[1]} ${n(Math.round(x.m / x.v))} min`);
  if (C.gws) return '';
  return tt(`${n(((x.v / x.m) * 90).toFixed(1))} بكل 90 دقيقة`, `${n(((x.v / x.m) * 90).toFixed(1))} per 90`);
};
const whichGws = (id, g) => { if (!CATS[cat].gws || !ready()) return ''; const o = []; for (let x = 1; x <= g; x++) if ((gwRec(x, id)?.[CATS[cat].i] || 0) > 0) o.push(x); return o.length ? tt(`${o.length > 1 ? 'الجولات' : 'الجولة'} <bdi class="num">${o.join('، ')}</bdi>`, `GW <bdi class="num">${o.join(', ')}</bdi>`) : ''; };

function row(x, top, prev, g) {
  const { p, v, r } = x, i = CATS[cat].i, mine = ST.plan?.squad?.includes(p.id), inc = ready() ? gwRec(g, p.id)?.[i] || 0 : 0;
  const was = prev?.[p.id], mv = prev ? (was ? was - r : null) : 0;
  const move = !prev ? '' : mv === null ? `<small class="ld-mv new">${tt('جديد', 'New')}</small>` : mv > 0 ? `<small class="ld-mv up" aria-label="${tt('صعد', 'Up')} ${mv}">${I('i-up')}<i class="num">${mv}</i></small>` : mv < 0 ? `<small class="ld-mv dn" aria-label="${tt('نزل', 'Down')} ${-mv}">${I('i-down')}<i class="num">${-mv}</i></small>` : '';
  const sub = rate(x) || whichGws(p.id, g);
  return `<button class="ld-r${mine ? ' mine' : ''}${r <= 3 ? ' top' : ''}" data-pid="${p.id}" onclick="openPlayer(${p.id})">
    <span class="ld-rk"><b class="num">${r}</b>${move}</span><span class="ld-sh">${pShirt(p)}</span>
    <span class="ld-in"><span class="ld-nm"><b>${esc(p.name)}</b>${mine ? `<em>${tt('بفريقك', 'Yours')}</em>` : ''}</span><span class="ld-cl">${esc(tName(p.team))}، ${t(p.pos.toLowerCase())}</span>${sub ? `<span class="ld-sb">${sub}</span>` : ''}
    <span class="ld-br"><i style="transform:scaleX(${(v / top).toFixed(3)})"></i></span></span>
    <span class="ld-v"><b class="num">${fmt(v)}</b>${inc && CATS[cat].two ? `<small>${tt(`${inc > 1 ? 'مرتين' : 'حصّلها'} بالجولة ${g}`, `${inc > 1 ? 'Twice' : 'Hit'} in GW${g}`)}</small>` : inc ? `<small><bdi class="num" dir="ltr">+${inc}</bdi> ${tt(`بالجولة ${g}`, `in GW${g}`)}</small>` : ''}</span></button>`;
}

function hero(L, g) {
  const a = L[0]; if (!a) return '';
  const same = L.filter((x) => x.r === 1).length - 1, nx = L.find((x) => x.r > 1);
  const lead = same ? tt(`${same === 1 ? 'يتعادل وياه لاعب واحد' : same === 2 ? 'يتعادلون وياه لاعبين اثنين' : same <= 10 ? `يتعادلون وياه ${same} لاعبين` : `يتعادلون وياه ${same} لاعب`} بنفس الرقم`, `Level with ${same} more`)
    : nx ? tt(`متقدم بـ <b class="num">${fmt(a.v - nx.v)}</b> على ${esc(nx.p.name)}`, `<b class="num">${fmt(a.v - nx.v)}</b> clear of ${esc(nx.p.name)}`) : '';
  return `<button class="ld-hero" style="--k:${clubCol(a.p.team)}" onclick="openPlayer(${a.p.id})">
    <span class="ld-h1"><small>${same ? tt('بالصدارة', 'Joint top') : tt('المتصدر', 'Leader')}</small><b>${esc(a.p.name)}</b><span>${esc(tName(a.p.team))}، ${t(a.p.pos.toLowerCase())}</span></span>
    <span class="ld-hs">${pShirt(a.p)}</span>
    <span class="ld-hv"><b class="num">${fmt(a.v)}</b><span>${unit(cat, a.v)}${CATS[cat].two ? tt(' حصّل النقطتين', ' earned +2') : CATS[cat].sp ? tt(' من التصديات', ' from saves') : ''}</span></span>
    ${lead ? `<span class="ld-hl">${lead}</span>` : ''}</button>`;
}

/* شريط الجولات: كل عمود = مجموع الدوري بهالجولة، والسحب عليه يرجّع الترتيب لذيج الجولة */
function scrub(g) {
  const G = ST.G, i = CATS[cat].i, n = G.cur;
  if (!ready()) return `<div class="card ld-sc ld-wait">${busy ? `<span>${tt('نجمع أرقام كل جولة من الجولة الأولى', 'Collecting every gameweek')}</span><b class="num" id="ldLoad" dir="ltr">${got}/${need}</b>` : `<span>${failAt ? tt('بعض الجولات ما وصلت، نعيد المحاولة بعد دقيقة. ' + (CATS[cat].per ? '' : 'الترتيب جوه كامل.'), 'Some gameweeks did not load. Retrying in a minute.') : tt('نجمع أرقام كل جولة…', 'Collecting gameweeks…')}</span>`}</div>`;
  if (n < 2) return '';
  const S = Array.from({ length: n }, (_, k) => { const key = `${cat}:${k}`; if (k + 1 < n && SC[key] != null) return SC[key]; let s = 0; for (const p of G.players) s += gwRec(k + 1, p.id)?.[i] || 0; return (SC[key] = s); }), at = ((g - 0.5) / n) * 100 * (lang() === 'en' ? 1 : -1), mx = Math.max(1, ...S);
  return `<div class="card ld-sc${playing ? ' run' : ''}"><div class="ld-sh1"><span><b>${g === n ? tt(`من الجولة 1 إلى الجولة ${n}`, `GW1 to GW${n}`) : tt(`الترتيب بعد الجولة ${g}`, `Table after GW${g}`)}</b><small>${tt(`<b class="num">${fmt(S[g - 1])}</b> ${unit(cat, S[g - 1])} ${CATS[cat].two ? 'انحصلت النقطتين' : CATS[cat].sp ? 'للحراس من التصديات' : 'بالدوري'} بالجولة ${g}`, `<b class="num">${fmt(S[g - 1])}</b> ${unit(cat, S[g - 1])} in the league in GW${g}`)}</small></span>
    ${g !== n && !playing ? `<button class="ld-now" onclick="ldTo(${n})">${tt('الآن', 'Now')}</button>` : ''}<button class="ld-play" onclick="ldPlay()" aria-label="${playing ? tt('إيقاف', 'Pause') : tt('شغّل السباق من الجولة الأولى', 'Play from GW1')}">${I(playing ? 'i-pause' : 'i-play')}</button></div>
    <div class="ld-pad" id="ldPad" ontouchstart="event.stopPropagation()"><div class="ld-bx" aria-hidden="true">${S.map((s, k) => `<i class="${k < g ? 'on' : ''}${k === g - 1 ? ' at' : ''}"><u style="transform:scaleY(${Math.max(0.05, s / mx).toFixed(3)})"></u></i>`).join('')}</div>
    <div class="ld-tr" aria-hidden="true"><span style="transform:translateX(${at.toFixed(2)}%)"><i></i></span></div>
    <div class="ld-ax"><span>${tt('الجولة 1', 'GW1')}</span><span>${tt(`الجولة ${n}`, `GW${n}`)}</span></div>
    <input id="ldRange" type="range" min="1" max="${n}" step="1" value="${g}" aria-label="${tt('اختر الجولة', 'Pick a gameweek')}" oninput="ldTo(+this.value)"></div></div>`;
}

export function vLeaders() {
  const G = ST.G, n = G.cur;
  if (!n) return `<div class="empty">${I('i-chart', 'i', 'width:40px;height:40px')}<b>${tt('الإحصائيات تبدي وية أول جولة', 'Stats start with GW1')}</b></div>`;
  if (!ready()) pull();
  const g = to && to < n && ready() ? to : n, C = CATS[cat], all = table(g);
  const prev = g > 1 && ready() ? Object.fromEntries(table(g - 1).map((x) => [x.p.id, x.r])) : null;
  const L = all.filter((x) => pos === 'all' || (pos === 'mine' ? ST.plan?.squad?.includes(x.p.id) : C.gk || x.p.pos === pos)), top = all[0]?.v || 1, wait = C.per && !ready();
  const cats = `<div class="ld-cats" role="tablist">${Object.entries(CATS).map(([k, c]) => `<button role="tab" aria-selected="${k === cat}" class="${k === cat ? 'on' : ''}" onclick="ldCat('${k}')">${ICO[c.ic]}<span>${tt(...c.n)}</span></button>`).join('')}</div>`;
  const fl = [['all', tt('كل اللاعبين', 'All')], ...(C.gk ? [] : (C.two ? ['DEF', 'MID', 'FWD'] : ['FWD', 'MID', 'DEF', 'GK']).map((k) => [k, t(k.toLowerCase())])), ['mine', tt('فريقي', 'My team')]];
  return `<div class="ld">${cats}${hero(all, g)}${scrub(g)}
    <div class="chips2 ld-fl">${fl.map(([k, l]) => `<button class="${pos === k ? 'on' : ''}" onclick="ldPos('${k}')">${l}</button>`).join('')}</div>
    ${C.two ? `<p class="mut ld-rule">${tt('المدافع يحتاج <b>10</b> مساهمات بالمباراة حتى ياخذ النقطتين، والوسط والمهاجم <b>12</b>.', 'Defenders need <b>10</b> contributions in a match for +2, midfielders and forwards <b>12</b>.')}</p>` : C.sp ? `<p class="mut ld-rule">${tt('كل <b>3</b> تصديات بنفس المباراة تنطي الحارس نقطة. صد ضربة الجزاء نقاطه وحدها وما محسوبة هنا.', 'Every <b>3</b> saves in a match earn a point. Penalty saves are scored separately.')}</p>` : ''}
    ${wait ? '' : L.length ? `<div class="card ld-list">${L.slice(0, limit).map((x) => row(x, top, prev, g)).join('')}</div>` : `<div class="empty"><b>${pos === 'mine' ? tt('ماكو لاعب من فريقك بهالقائمة', 'None of your players are on this list') : tt('ماكو لاعبين بهالمركز بعد', 'No players in this position yet')}</b></div>`}
    ${L.length > limit ? `<button class="btn btn-g ld-more" onclick="ldMore()">${tt(`اعرض أكثر، باقي ${L.length - limit}`, `Show more, ${L.length - limit} left`)}</button>` : ''}
    <p class="mut ld-note">${tt('الأرقام من الفانتازي الرسمي وتتحدث لحالها وقت المباريات. الصناعة تنحسب بقوانين الفانتازي، فممكن تختلف شوي عن مواقع الإحصائيات.', 'Official FPL numbers, updating during matches. Assists follow FPL rules.')}</p></div>`;
}
export function afterLeaders() {
  centerStrip('.ld-cats'); const r = document.getElementById('ldRange'), g = to && to < ST.G.cur ? to : ST.G.cur; if (r && +r.value !== g) r.value = g;
}
const stop = () => { clearInterval(playing); playing = 0; ending = false; };
const paint = (ms) => { window.__flipMs = ms; try { window.render(); } finally { window.__flipMs = 0; } };

/* اللمس على الأعمدة: ضغطة بأي مكان تختار الجولة، والسحب يمين ويسار يمشي وياك.
   إذا جنت دا تمرّر الصفحة فوك وجوه، المتصفح ياخذ اللمسة منا وما نحسبها ضغطة */
let D = null, raf = 0;
const pick = (x) => {
  const el = document.querySelector('#ldPad .ld-bx'); if (!el) return;
  const r = el.getBoundingClientRect(), k = (lang() === 'en' ? x - r.left : r.right - x) / r.width, n = ST.G.cur;
  const g = Math.max(1, Math.min(n, Math.floor(k * n) + 1)), v = g >= n ? null : g;
  if (playing) stop(); else if (v === to) return;
  if (v !== to) try { navigator.vibrate?.(5); } catch {}
  to = v; paint(220);
};
document.addEventListener('pointerdown', (e) => {
  const pad = e.target.closest?.('#ldPad'); if (!pad || e.button > 0) return;
  D = { id: e.pointerId, x: e.clientX, y: e.clientY, on: e.pointerType === 'mouse' };
  try { pad.setPointerCapture(e.pointerId); } catch {}
  if (D.on) pick(e.clientX);
});
document.addEventListener('pointermove', (e) => {
  if (!D || e.pointerId !== D.id) return;
  if (!D.on) { const dx = Math.abs(e.clientX - D.x); if (dx < 6 || dx < Math.abs(e.clientY - D.y) * 1.2) return; }
  D.on = true; D.last = e.clientX; if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (D) pick(D.last); });
}, { passive: true });
document.addEventListener('pointerup', (e) => { if (!D || e.pointerId !== D.id) return; D = null; pick(e.clientX); });
document.addEventListener('pointercancel', (e) => { if (D && e.pointerId === D.id) D = null; });
Object.assign(window, {
  ldCat: (k) => { cat = k; limit = 30; if ((k === 'saves' && pos !== 'mine') || (k === 'dc' && pos === 'GK')) pos = 'all'; window.render(); },
  ldPos: (k) => { pos = k; limit = 30; window.render(); },
  ldMore: () => { limit += 50; window.render(); },
  ldTo: (g) => { if (playing) stop(); const v = g >= ST.G.cur ? null : g; if (v === to) return; to = v; window.render(); },
  ldPlay: () => {
    if (playing) { stop(); return paint(220); }
    const n = ST.G.cur; if (!to || to >= n) { to = 1; paint(320); }
    const tick = () => {
      if (ST.view !== 'leaders' || document.hidden) return stop();
      if (ending) { stop(); return paint(0); }
      const nx = (to || n) + 1; if (nx >= n) { to = null; ending = true; } else to = nx;
      paint(STEP * 0.92);
    };
    playing = setInterval(tick, STEP); paint(320);
  },
});
