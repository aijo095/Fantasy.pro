/* بروفايل الخصم الذكي: من أول جولة لآخر جولة — هويته، أسلوبه، الكابتن، الانتقالات، وخطره عليك.
   كل البيانات من الفانتازي الرسمي (التاريخ، الانتقالات، تشكيلته بكل جولة، وملخص نقاط اللاعبين)، تنجلب تدريجياً وتنحفظ */
import { ST, PM, tShort, tName } from '../store.js';
import { tt } from '../i18n.js';
import { esc, I, fmt, lineChart, barChart, crest, morphHTML } from '../ui.js';
import * as FPL from '../fpl.js';
import { xp, fixturesFor } from '../engine.js';
import { pShirt } from './common.js';
import { regionRank } from './leagues.js';

const CHIP = () => ({ wildcard: tt('وايلد كارد', 'Wildcard'), freehit: tt('فري هت', 'Free Hit'), bboost: tt('بنش بوست', 'Bench Boost'), '3xc': tt('تربل كابتن', 'Triple Captain'), manager: tt('المدرب', 'Manager') });
const RP = {}; // حالة كل خصم: { tab, en, tr, picks:{gw:pk}, sum:{id:history}, at }
const SUM = {};
const sumOf = (id) => (SUM[id] ? SUM[id] : (SUM[id] = FPL.loadPlayerSummary(id).then((s) => { const m = {}; (s.history || []).forEach((h) => { m[h.round] = (m[h.round] || 0) + (h.total_points || 0); }); return m; }).catch(() => ({}))));
const r1 = (v) => Math.round(v * 10) / 10;
const sd = (a) => { if (a.length < 2) return 0; const m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };
const nm = (id) => esc(PM(id)?.name || '—');

/* تحميل تدريجي حتى ما نضغط الخادم: 4 طلبات بنفس الوقت */
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch(() => null); } })); return out; }

export function rvProSkel(entry) {
  return `<div id="rvPro" data-e="${entry}" class="rp"><div class="rp-sk"><div></div><div></div><div></div></div></div>`;
}

export async function rvProLoad(entry, name, ha, hb, pa, pb) {
  const S = RP[entry] || (RP[entry] = { tab: 'id', name });
  S.name = name; S.ha = ha; S.hb = hb; S.pa = pa; S.pb = pb;
  const draw = () => { const el = document.getElementById('rvPro'); if (el && el.dataset.e == entry) morphHTML(el, rvProHTML(entry)); };
  if (!S.en || Date.now() - (S.at || 0) > 5 * 60e3) {
    const [en, tr] = await Promise.all([FPL.fetchEntry(entry).catch(() => null), FPL.fetchTransfers(entry).catch(() => [])]);
    S.en = en; S.tr = tr || []; S.at = Date.now();
  }
  draw();
  // تشكيلته بكل جولة منتهية (للكابتن واللاعبين اللي جابوله نقاط)
  const gws = (hb.current || []).map((x) => x.event).filter((g) => g <= ST.G.cur);
  S.picks = S.picks || {};
  const need = gws.filter((g) => !S.picks[g]);
  if (need.length) { await pool(need, 4, async (g) => { S.picks[g] = await FPL.fetchPicks(entry, g); }); draw(); }
  // نقاط اللاعبين جولة بجولة: الكباتن + كل من لعبله + لاعبي الانتقالات الأخيرة
  const ids = new Set();
  gws.forEach((g) => (S.picks[g]?.picks || []).forEach((p) => { if (p.multiplier > 0) ids.add(p.element); }));
  (S.tr || []).slice(0, 14).forEach((t) => { ids.add(t.element_in); ids.add(t.element_out); });
  await pool([...ids], 4, async (id) => { S.sum = S.sum || {}; S.sum[id] = await sumOf(id); });
  S.ready = true; draw();
}

function rvProHTML(entry) {
  const S = RP[entry], tabs = [['id', tt('الملف', 'Profile')], ['style', tt('أسلوبه', 'Style')], ['cap', tt('الكابتن', 'Captain')], ['tr', tt('الانتقالات', 'Transfers')], ['threat', tt('خطره عليك', 'Threat')]];
  return `<div class="sec"><h2>${I('i-sparkle')}${tt(`بروفايل ${esc(S.name)} الذكي`, `${esc(S.name)} — smart profile`)}</h2></div>
    ${dna(S)}
    <div class="rp-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" class="${S.tab === k ? 'on' : ''}" onclick="rpTab(${entry},'${k}')">${l}</button>`).join('')}</div>
    <div class="rp-pane">${({ id: pId, style: pStyle, cap: pCap, tr: pTr, threat: pThreat })[S.tab](S)}</div>`;
}
window.rpTab = (entry, k) => { const S = RP[entry]; if (!S) return; S.tab = k; const el = document.getElementById('rvPro'); if (el) morphHTML(el, rvProHTML(entry)); };

/* ---------- الحمض النووي: وسوم ذكية محسوبة من أرقامه ---------- */
function stats(S) {
  const cur = S.hb.current || [], ev = ST.G.events || [];
  const pts = cur.map((x) => x.points - (x.event_transfers_cost || 0));
  const avgW = cur.map((x) => ev.find((e) => e.id === x.event)?.avg).filter((v) => v != null);
  const above = cur.filter((x) => { const a = ev.find((e) => e.id === x.event)?.avg; return a != null && x.points - (x.event_transfers_cost || 0) > a; }).length;
  const hits = cur.filter((x) => x.event_transfers_cost > 0), hitPts = hits.reduce((s, x) => s + x.event_transfers_cost, 0);
  const trs = cur.reduce((s, x) => s + (x.event_transfers || 0), 0), bench = cur.reduce((s, x) => s + (x.points_on_bench || 0), 0);
  const best = cur.reduce((a, x) => (!a || x.points > a.points ? x : a), null), worst = cur.reduce((a, x) => (!a || x.points < a.points ? x : a), null);
  const ranks = cur.map((x) => x.overall_rank).filter(Boolean), last5 = cur.slice(-6);
  const mom = last5.length >= 2 && last5[0].overall_rank && last5.at(-1).overall_rank ? last5[0].overall_rank - last5.at(-1).overall_rank : 0;
  const benchMax = cur.reduce((a, x) => (!a || (x.points_on_bench || 0) > (a.points_on_bench || 0) ? x : a), null);
  return { cur, pts, mean: pts.length ? pts.reduce((s, x) => s + x, 0) / pts.length : 0, wmean: avgW.length ? avgW.reduce((s, x) => s + x, 0) / avgW.length : null, above, hits, hitPts, trs, bench, best, worst, ranks, mom, dev: sd(pts), benchMax };
}
function capStats(S) {
  const out = []; if (!S.picks) return out;
  Object.keys(S.picks).map(Number).sort((a, b) => a - b).forEach((g) => { const pk = S.picks[g]; const c = pk?.picks?.find((p) => p.is_captain); if (!c) return; const base = S.sum?.[c.element]?.[g]; out.push({ g, id: c.element, mult: c.multiplier || 2, base, pts: base != null ? base * (c.multiplier || 2) : null, chip: pk.active_chip }); });
  return out;
}
function dna(S) {
  const s = stats(S), tags = [];
  if (s.wmean != null) tags.push(s.mean - s.wmean >= 5 ? ['g', tt('فوق المعدل بوضوح', 'Well above average')] : s.mean - s.wmean <= -3 ? ['r', tt('تحت المعدل', 'Below average')] : ['n', tt('قريب من المعدل', 'Around average')]);
  tags.push(s.dev < 12 ? ['g', tt('ثابت ومنتظم', 'Consistent')] : s.dev > 18 ? ['y', tt('متقلب: جولات نار وجولات برد', 'Streaky')] : ['n', tt('تذبذب طبيعي', 'Normal swings')]);
  tags.push(s.hits.length >= 3 ? ['y', tt(`مغامر بالخصومات (${s.hits.length})`, `Takes hits (${s.hits.length})`)] : s.trs / Math.max(1, s.cur.length) < 0.8 ? ['n', tt('صبور بالانتقالات', 'Patient with transfers')] : ['n', tt('نشيط بالانتقالات', 'Active trader')]);
  if (s.bench / Math.max(1, s.cur.length) >= 6) tags.push(['r', tt('يهدر نقاط بالدكة', 'Wastes bench points')]);
  if (s.mom > 0 && s.ranks.length > 4) tags.push(['g', tt('صاعد بآخر الجولات', 'Climbing lately')]); else if (s.mom < 0 && s.ranks.length > 4) tags.push(['r', tt('نازل بآخر الجولات', 'Dropping lately')]);
  const caps = capStats(S).filter((c) => c.base != null);
  if (caps.length >= 4) { const ok = caps.filter((c) => c.base >= 6).length / caps.length; tags.push(ok >= 0.5 ? ['g', tt(`كابتنه ينجح ${Math.round(ok * 100)}%`, `Captain hits ${Math.round(ok * 100)}%`)] : ['r', tt(`كابتنه يخيب ${Math.round((1 - ok) * 100)}%`, `Captain blanks ${Math.round((1 - ok) * 100)}%`)]); }
  // جملة قراءة ذكية
  const read = [];
  if (s.wmean != null) read.push(tt(`معدله ${r1(s.mean)} نقطة بالجولة مقابل معدل العالم ${r1(s.wmean)}`, `Averages ${r1(s.mean)} vs global ${r1(s.wmean)}`));
  read.push(tt(`تفوّق على المعدل بـ ${s.above} من ${s.cur.length} جولة`, `Beat the average in ${s.above}/${s.cur.length} GWs`));
  if (s.hitPts) read.push(tt(`صرف ${s.hitPts} نقطة على الخصومات`, `Spent ${s.hitPts} pts on hits`));
  return `<div class="rp-dna"><div class="rp-tags">${tags.map(([c, l]) => `<span class="rp-tag ${c}">${l}</span>`).join('')}</div><p class="rp-read">${read.join(' · ')}</p></div>`;
}

/* ---------- الملف ---------- */
function pId(S) {
  const en = S.en || {}, s = stats(S), rr = en.leagues ? regionRank(en) : null, ch = CHIP(), cur = s.cur, last = cur.at(-1) || {};
  const v0 = cur[0]?.value, v1 = last.value;
  const chips = (S.hb.chips || []).map((c) => { const g = cur.find((x) => x.event === c.event); return `<div class="rp-chip"><b>${ch[c.name] || c.name}</b><span>${tt('ج', 'GW')}${c.event}${g ? ` · ${g.points} ${tt('نقطة', 'pts')}` : ''}</span></div>`; }).join('');
  const kv = [
    [fmt(last.overall_rank || en.summary_overall_rank || 0), tt('الترتيب العام', 'Overall rank')],
    rr ? [fmt(rr.rank), tt(`ترتيب ${rr.name}`, `${rr.name} rank`)] : null,
    [fmt(last.total_points || en.summary_overall_points || 0), tt('مجموع النقاط', 'Total points')],
    [en.started_event ? `${tt('ج', 'GW')}${en.started_event}` : '—', tt('بدأ الموسم من', 'Started')],
    [en.favourite_team ? `${crest(tShort(en.favourite_team), 18)} ${esc(tName(en.favourite_team))}` : '—', tt('فريقه المفضل', 'Favourite club')],
    [v1 ? `${(v1 / 10).toFixed(1)}م` : '—', tt('قيمة الفريق', 'Team value') + (v0 && v1 ? ` (${v1 >= v0 ? '+' : ''}${((v1 - v0) / 10).toFixed(1)})` : '')],
    [s.best ? `${s.best.points}` : '—', tt(`أعلى جولة${s.best ? ` (ج${s.best.event})` : ''}`, 'Best GW')],
    [s.worst ? `${s.worst.points}` : '—', tt(`أسوأ جولة${s.worst ? ` (ج${s.worst.event})` : ''}`, 'Worst GW')],
    [en.years_active ? fmt(en.years_active) : '—', tt('سنوات لعب الفانتازي', 'Seasons played')],
  ].filter(Boolean);
  const gws = cur.map((x) => x.event);
  return `<div class="rp-kv">${kv.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>
    <div class="card rp-card"><div class="rp-h">${tt('مسار ترتيبه العام', 'Overall rank path')}</div>${lineChart(gws, [{ name: tt('ترتيبه', 'Rank'), color: '#60A5FA', vals: cur.map((x) => x.overall_rank || null) }], { h: 150, invert: true, fmtV: (v) => (v >= 1e6 ? `${r1(v / 1e6)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}K` : v) })}</div>
    <div class="card rp-card"><div class="rp-h">${tt('نقاطه جولة بجولة', 'Points by GW')}</div>${barChart(gws.map((g) => `${g}`), cur.map((x) => x.points), { h: 130 })}</div>
    <div class="rp-h">${tt('الشبات (الأوراق) اللي لعبها', 'Chips played')}</div><div class="rp-chips">${chips || `<p class="mut">${tt('ما لعب ولا ورقة لحد هسه', 'No chips played yet')}</p>`}</div>`;
}

/* ---------- أسلوبه ---------- */
function pStyle(S) {
  const s = stats(S), n = Math.max(1, s.cur.length);
  const meter = (v, max, l, sub, col) => `<div class="rp-m"><div class="rp-mh"><b>${l}</b><span>${sub}</span></div><div class="rp-mb"><i style="--w:${Math.min(100, (v / max) * 100)}%;--c:${col}"></i></div></div>`;
  // اللاعبين اللي جابوله أكثر نقاط (بالمضاعف، من أول جولة)
  const contrib = {};
  if (S.picks && S.sum) Object.entries(S.picks).forEach(([g, pk]) => (pk?.picks || []).forEach((p) => { if (p.multiplier > 0) { const b = S.sum[p.element]?.[g]; if (b != null) contrib[p.element] = (contrib[p.element] || 0) + b * p.multiplier; } }));
  const top = Object.entries(contrib).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `${meter(s.mean, 90, tt('قوة الهجوم', 'Scoring power'), tt(`${r1(s.mean)} نقطة بالجولة`, `${r1(s.mean)} per GW`), '#34D399')}
    ${meter(Math.max(0, 30 - s.dev), 30, tt('الثبات', 'Consistency'), tt(`انحراف ${r1(s.dev)} نقطة`, `σ ${r1(s.dev)}`), '#60A5FA')}
    ${meter(s.trs / n, 2, tt('نشاط الانتقالات', 'Transfer activity'), tt(`${s.trs} انتقال · ${s.hits.length} خصم (−${s.hitPts})`, `${s.trs} moves · ${s.hits.length} hits`), '#F59E0B')}
    ${meter(s.bench / n, 12, tt('نقاط ضايعة بالدكة', 'Bench waste'), tt(`${s.bench} نقطة${s.benchMax?.points_on_bench ? ` · أكثرها ج${s.benchMax.event} (${s.benchMax.points_on_bench})` : ''}`, `${s.bench} pts`), '#F87171')}
    ${meter(s.above, n, tt('جولات فوق المعدل', 'GWs above average'), `${s.above}/${s.cur.length}`, '#A78BFA')}
    <div class="rp-h">${tt('أكثر لاعبين جابوله نقاط بالموسم', 'Top point-getters for him')}</div>
    ${top.length ? `<div class="list">${top.map(([id, v], i) => { const p = PM(+id); return `<div class="row tap" onclick="openPlayer(${id})"><span class="rp-rk">${i + 1}</span>${p ? `<div class="mini">${pShirt(p)}</div>` : ''}<div class="info"><b>${nm(+id)}</b><span>${p ? esc(tName(p.team)) : ''}</span></div><b class="rp-v">${v}</b></div>`; }).join('')}</div>` : `<p class="mut">${S.ready ? tt('ما كو بيانات كافية', 'Not enough data') : tt('نحسب…', 'Calculating…')}</p>`}`;
}

/* ---------- الكابتن ---------- */
function pCap(S) {
  const caps = capStats(S);
  if (!caps.length) return `<p class="mut">${tt('نجيب كباتنه جولة بجولة…', 'Loading captains…')}</p>`;
  const got = caps.filter((c) => c.pts != null), tot = got.reduce((s, c) => s + c.pts, 0), ok = got.filter((c) => c.base >= 6).length;
  const fav = Object.entries(caps.reduce((m, c) => ((m[c.id] = (m[c.id] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1])[0];
  const best = got.reduce((a, c) => (!a || c.pts > a.pts ? c : a), null), worst = got.reduce((a, c) => (!a || c.pts < a.pts ? c : a), null);
  return `<div class="rp-kv"><div><b>${tot}</b><span>${tt('نقاط الكابتن بالموسم', 'Captain points')}</span></div><div><b>${got.length ? Math.round((ok / got.length) * 100) : 0}%</b><span>${tt('نجاح (6 نقاط أو أكثر)', 'Success (6+)')}</span></div><div><b>${fav ? nm(+fav[0]) : '—'}</b><span>${tt(`كابتنه المفضل (${fav?.[1] || 0} مرات)`, 'Favourite captain')}</span></div>
      <div><b>${best ? `${nm(best.id)} ${best.pts}` : '—'}</b><span>${tt(`أفضل كابتن${best ? ` (ج${best.g})` : ''}`, 'Best captaincy')}</span></div><div><b>${worst ? `${nm(worst.id)} ${worst.pts}` : '—'}</b><span>${tt(`أسوأ كابتن${worst ? ` (ج${worst.g})` : ''}`, 'Worst captaincy')}</span></div><div><b>${new Set(caps.map((c) => c.id)).size}</b><span>${tt('كباتن مختلفين', 'Different captains')}</span></div></div>
    <div class="list rp-caps">${[...caps].reverse().map((c) => { const p = PM(c.id); return `<div class="row tap" onclick="openPlayer(${c.id})"><span class="rp-gw">${tt('ج', 'GW')}${c.g}</span>${p ? `<div class="mini">${pShirt(p)}</div>` : ''}<div class="info"><b>${nm(c.id)}${c.mult === 3 ? ' ×3' : ''}</b><span>${c.base != null ? tt(`${c.base} × ${c.mult}`, `${c.base} × ${c.mult}`) : '…'}</span></div><b class="rp-v ${c.base == null ? '' : c.base >= 6 ? 'up' : c.base <= 2 ? 'down' : ''}">${c.pts ?? '…'}</b></div>`; }).join('')}</div>`;
}

/* ---------- الانتقالات: كل صفقة، ونقاط الداخل مقابل الطالع من وكتها لهسه ---------- */
function pTr(S) {
  const tr = S.tr || [];
  if (!tr.length) return `<p class="mut">${tt('ما سوى أي انتقال لحد هسه', 'No transfers yet')}</p>`;
  const since = (id, g) => { const m = S.sum?.[id]; if (!m) return null; return Object.entries(m).filter(([r]) => +r >= g).reduce((s, [, v]) => s + v, 0); };
  const deals = tr.slice(0, 14).map((t) => { const a = since(t.element_in, t.event), b = since(t.element_out, t.event); return { ...t, a, b, net: a != null && b != null ? a - b : null }; });
  const scored = deals.filter((d) => d.net != null), win = scored.filter((d) => d.net > 0).length;
  const best = scored.reduce((x, d) => (!x || d.net > x.net ? d : x), null), worst = scored.reduce((x, d) => (!x || d.net < x.net ? d : x), null);
  const byGW = {}; deals.forEach((d) => (byGW[d.event] = byGW[d.event] || []).push(d));
  return `<div class="rp-kv"><div><b>${tr.length}</b><span>${tt('كل انتقالاته', 'All transfers')}</span></div><div><b>${scored.length ? Math.round((win / scored.length) * 100) : 0}%</b><span>${tt('صفقات ناجحة (آخر 14)', 'Successful (last 14)')}</span></div><div><b class="${scored.reduce((s, d) => s + d.net, 0) >= 0 ? 'up' : 'down'}">${scored.reduce((s, d) => s + d.net, 0) >= 0 ? '+' : ''}${scored.reduce((s, d) => s + d.net, 0)}</b><span>${tt('صافي ربحه منها', 'Net gain')}</span></div></div>
    ${best && best.net > 0 ? `<p class="rp-read">✅ ${tt(`أفضل صفقة: ${nm(best.element_in)} بدل ${nm(best.element_out)} (+${best.net})`, `Best: ${nm(best.element_in)} for ${nm(best.element_out)} (+${best.net})`)}</p>` : ''}
    ${worst && worst.net < 0 ? `<p class="rp-read">❌ ${tt(`أسوأ صفقة: ${nm(worst.element_in)} بدل ${nm(worst.element_out)} (${worst.net})`, `Worst: ${nm(worst.element_in)} for ${nm(worst.element_out)} (${worst.net})`)}</p>` : ''}
    ${Object.keys(byGW).map(Number).sort((a, b) => b - a).map((g) => `<div class="rp-h">${tt('الجولة', 'GW')} ${g}</div><div class="list">${byGW[g].map((d) => `<div class="row rp-tr"><div class="info"><b><span class="up">▲ ${nm(d.element_in)}</span> <span class="mut">${tt('بدل', 'for')}</span> <span class="down">▼ ${nm(d.element_out)}</span></b><span>${d.a != null ? tt(`من وكتها: ${d.a} مقابل ${d.b}`, `Since: ${d.a} vs ${d.b}`) : tt('نحسب…', '…')}</span></div><b class="rp-v ${d.net == null ? '' : d.net > 0 ? 'up' : d.net < 0 ? 'down' : ''}">${d.net == null ? '' : (d.net > 0 ? '+' : '') + d.net}</b></div>`).join('')}</div>`).join('')}`;
}

/* ---------- خطره عليك: لاعبيه اللي مو عندك، بالنقاط المتوقعة للجولة الجاية ---------- */
function pThreat(S) {
  const g = ST.G.next, mine = new Set((S.pa?.picks || []).map((p) => p.element)), his = (S.pb?.picks || []).map((p) => p.element);
  if (!his.length || !mine.size) return `<p class="mut">${tt('تشكيلته تنكشف بعد إغلاق الجولة.', 'Squad visible after the deadline.')}</p>`;
  const common = his.filter((id) => mine.has(id)).length, sim = Math.round((common / 15) * 100);
  const row = (id) => { const p = PM(id); if (!p) return ''; const fx = fixturesFor(p.team, g).map((f) => `<span class="rate f${f.fdr}">${tShort(f.opp)}${f.home ? '' : ' ' + tt('خ', 'A')}</span>`).join(''); return `<div class="row tap" onclick="openPlayer(${id})"><div class="mini">${pShirt(p)}</div><div class="info"><b>${esc(p.name)}</b><span>${fx || tt('ما يلعب', 'Blank')}</span></div><b class="rp-v">${r1(xp(p, g))}</b></div>`; };
  const only = his.filter((id) => !mine.has(id)).sort((a, b) => xp(PM(b) || {}, g) - xp(PM(a) || {}, g));
  const yours = [...mine].filter((id) => !his.includes(id)).sort((a, b) => xp(PM(b) || {}, g) - xp(PM(a) || {}, g));
  const thr = only.slice(0, 5).reduce((s, id) => s + xp(PM(id) || {}, g), 0), adv = yours.slice(0, 5).reduce((s, id) => s + xp(PM(id) || {}, g), 0);
  const top = only[0] && PM(only[0]);
  return `<div class="rp-sim"><div class="rp-ring" style="--p:${sim}"><b>${sim}%</b></div><div><b>${tt(`تشكيلته تشبه تشكيلتك بنسبة ${sim}%`, `${sim}% squad overlap`)}</b><p class="rp-read">${tt(`${common} لاعب مشترك. خطر لاعبيه المختلفين بالجولة ${g}: ${r1(thr)} نقطة متوقعة، وأفضليتك: ${r1(adv)}`, `${common} shared. His edge ${r1(thr)} vs yours ${r1(adv)} xP in GW${g}`)}</p>${top ? `<p class="rp-read">⚠️ ${tt(`أخطر لاعب عنده ومو عندك: ${esc(top.name)}`, `Biggest threat: ${esc(top.name)}`)}</p>` : ''}</div></div>
    <div class="rp-h">${tt(`عنده ومو عندك · متوقع الجولة ${g}`, `He has, you don't · xP GW${g}`)}</div><div class="list">${only.map(row).join('')}</div>
    <div class="rp-h">${tt('عندك ومو عنده (أفضليتك)', 'Your edge')}</div><div class="list">${yours.map(row).join('')}</div>`;
}
