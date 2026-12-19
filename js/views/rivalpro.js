/* بروفايل الخصم الذكي: من أول جولة لآخر جولة — هويته، أسلوبه، الكابتن، الانتقالات، وخطره عليك.
   كل البيانات من الفانتازي الرسمي (التاريخ، الانتقالات، تشكيلته بكل جولة، وملخص نقاط اللاعبين)، تنجلب تدريجياً وتنحفظ */
import { ST, PM, tShort, tName } from '../store.js';
import { tt } from '../i18n.js';
import { esc, I, fmt, lineChart, barChart, crest, morphHTML } from '../ui.js';

/* ستايل التحليل يتحمّل من هنا هم: إذا الجهاز ماسك نسخة قديمة من الصفحة (التطبيق المثبّت) الرسوم ما تطلع سودة بدون تنسيق */
(() => { try { const ok = [...document.styleSheets].some((x) => /\/rvpro\.css/.test(x.href || '')); if (!ok && !document.querySelector('link[href*="rvpro.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/rvpro.css?v=' + Date.now().toString(36).slice(0, -3); document.head.appendChild(l); } } catch {} })();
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
const nm = (id) => `<bdi>${esc(PM(id)?.name || '—')}</bdi>`; // عزل الاسم الإنگليزي حتى ما يتلخبط ترتيب السطر العربي
const pc = (v) => `<bdi>${v}%</bdi>`;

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
  (S.tr || []).forEach((t) => { ids.add(t.element_in); ids.add(t.element_out); }); // كل انتقالاته من أول جولة
  await pool([...ids], 4, async (id) => { S.sum = S.sum || {}; S.sum[id] = await sumOf(id); });
  S.ready = true; draw();
}

/* ---------- الحمض النووي: وسوم ذكية محسوبة من أرقامه ---------- */
function stats(S) {
  const cur = S.hb.current || [], ev = ST.G.events || [];
  const pts = cur.map((x) => x.points - (x.event_transfers_cost || 0));
  const avgW = cur.map((x) => ev.find((e) => e.id === x.event)?.avg).filter((v) => v != null);
  const above = cur.filter((x) => { const a = ev.find((e) => e.id === x.event)?.avg; return a != null && x.points - (x.event_transfers_cost || 0) > a; }).length;
  const hits = cur.filter((x) => x.event_transfers_cost > 0), hitPts = hits.reduce((s, x) => s + x.event_transfers_cost, 0);
  // عدد الانتقالات من قائمة انتقالاته نفسها (تشمل اللي بالوايلد كارد والفري هت)، حتى يطابق قسم الانتقالات
  const chipEv = new Set((S.hb.chips || []).filter((c) => c.name === 'wildcard' || c.name === 'freehit').map((c) => c.event));
  const trList = S.tr || [], trChip = trList.filter((t) => chipEv.has(t.event)).length;
  const trs = trList.length || cur.reduce((s, x) => s + (x.event_transfers || 0), 0), bench = cur.reduce((s, x) => s + (x.points_on_bench || 0), 0);
  const best = cur.reduce((a, x) => (!a || x.points > a.points ? x : a), null), worst = cur.reduce((a, x) => (!a || x.points < a.points ? x : a), null);
  const ranks = cur.map((x) => x.overall_rank).filter(Boolean), last5 = cur.slice(-6);
  const mom = last5.length >= 2 && last5[0].overall_rank && last5.at(-1).overall_rank ? last5[0].overall_rank - last5.at(-1).overall_rank : 0;
  const benchMax = cur.reduce((a, x) => (!a || (x.points_on_bench || 0) > (a.points_on_bench || 0) ? x : a), null);
  return { trChip, cur, pts, mean: pts.length ? pts.reduce((s, x) => s + x, 0) / pts.length : 0, wmean: avgW.length ? avgW.reduce((s, x) => s + x, 0) / avgW.length : null, above, hits, hitPts, trs, bench, best, worst, ranks, mom, dev: sd(pts), benchMax };
}
function capStats(S) {
  const out = []; if (!S.picks) return out;
  Object.keys(S.picks).map(Number).sort((a, b) => a - b).forEach((g) => { const pk = S.picks[g]; const c = pk?.picks?.find((p) => p.is_captain); if (!c) return; const base = S.sum?.[c.element]?.[g]; out.push({ g, id: c.element, mult: c.multiplier || 2, base, pts: base != null ? base * (c.multiplier || 2) : null, chip: pk.active_chip }); });
  return out;
}

/* ---------- رسوم تفاعلية: اضغط على عمود أو نقطة تطلع تفاصيله ---------- */
const CH = {};
window.rpPick = (cid, i) => {
  const c = CH[cid]; if (!c) return; const it = c.items[i]; if (!it) return;
  const box = document.getElementById(cid); if (!box) return;
  box.querySelectorAll('[data-i]').forEach((e) => e.classList.toggle('on', +e.dataset.i === i));
  const tip = box.querySelector('.rp-tip'); if (tip) tip.innerHTML = it.tip;
};
function iBars(cid, items, { color = 'g', avg = null, h = 150, neg = false } = {}) {
  CH[cid] = { items };
  if (!items.length) return '';
  const W = 320, P = 6, vals = items.map((x) => x.v), mx = Math.max(1, ...vals.map(Math.abs)), bw = (W - P * 2) / items.length;
  const zero = neg ? h / 2 : h - 14, sc = neg ? (h / 2 - 10) / mx : (h - 24) / mx;
  const bars = items.map((x, i) => { const v = x.v, bh = Math.max(2, Math.abs(v) * sc), y = v >= 0 ? zero - bh : zero; const tone = x.c || (v < 0 ? 'r' : color);
    return `<g data-i="${i}" class="rp-bar" onclick="rpPick('${cid}',${i})"><rect x="${P + i * bw}" y="0" width="${bw}" height="${h}" fill="transparent"/><rect x="${P + i * bw + bw * 0.18}" y="${y}" width="${bw * 0.64}" height="${bh}" rx="${Math.min(5, bw * 0.3)}" class="rp-f-${tone}"/>${items.length <= 20 ? `<text x="${P + i * bw + bw / 2}" y="${h - 2}" text-anchor="middle">${x.l}</text>` : ''}</g>`; }).join('');
  const av = avg != null && !neg ? `<line x1="${P}" x2="${W - P}" y1="${zero - avg * sc}" y2="${zero - avg * sc}" class="rp-avg"/><text x="${P + 2}" y="${zero - avg * sc - 4}" text-anchor="start" direction="ltr" class="rp-avgt">${tt('معدله', 'avg')} ${r1(avg)}</text>` : '';
  const z = neg ? `<line x1="${P}" x2="${W - P}" y1="${zero}" y2="${zero}" class="rp-zero"/>` : '';
  const last = items.length - 1;
  return `<div class="rp-chart" id="${cid}"><svg viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" class="rp-svg">${z}${bars}${av}</svg><div class="rp-tip">${items[last].tip}</div></div>`;
}
function iLine(cid, items, { color = '#60A5FA', invert = false, h = 140, fmtV = (v) => fmt(v) } = {}) {
  CH[cid] = { items };
  const pts = items.filter((x) => x.v != null); if (pts.length < 2) return '';
  const W = 320, P = 10, vs = pts.map((x) => x.v); let mx = Math.max(...vs), mn = Math.min(...vs); if (mx === mn) { mx += 1; mn -= 1; }
  const X = (i) => P + (i * (W - P * 2)) / (items.length - 1), Y = (v) => { const t = (v - mn) / (mx - mn); return P + (invert ? t : 1 - t) * (h - P * 2 - 12); };
  const d = items.map((x, i) => (x.v == null ? '' : `${X(i)},${Y(x.v)}`)).filter(Boolean).join(' ');
  const area = `${P},${h - 12} ${d} ${X(items.length - 1)},${h - 12}`;
  const dots = items.map((x, i) => (x.v == null ? '' : `<g data-i="${i}" class="rp-dot" onclick="rpPick('${cid}',${i})"><circle cx="${X(i)}" cy="${Y(x.v)}" r="12" fill="transparent"/><circle cx="${X(i)}" cy="${Y(x.v)}" r="3.5" fill="${color}"/></g>`)).join('');
  const labels = items.map((x, i) => (items.length <= 20 ? `<text x="${X(i)}" y="${h - 1}" text-anchor="middle">${x.l}</text>` : '')).join('');
  return `<div class="rp-chart" id="${cid}"><svg viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" class="rp-svg"><defs><linearGradient id="${cid}g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><polygon points="${area}" fill="url(#${cid}g)"/><polyline points="${d}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${dots}${labels}</svg><div class="rp-tip">${items.at(-1)?.tip || ''}</div></div>`;
}
/* بطاقة شرح: عنوان واضح + الحكم + رقم + سطر يشرح المعنى بالعامي */
const IC = (n, t = '') => `<span class="rp-i ${t}">${I(n)}</span>`;
const LG = (t) => `<i class="rp-lg ${t}"></i>`;
const card = (ic, title, verdict, tone, val, expl) => `<div class="rp-sc ${tone}"><div class="rp-sch">${IC(ic, tone)}<b>${title}</b><em>${verdict}</em></div><div class="rp-scv">${val}</div><p>${expl}</p></div>`;
const head = (ic, title, sub) => `<div class="rp-hero">${IC(ic, 'h')}<div><b>${title}</b><p>${sub}</p></div></div>`;

function rvProHTML(entry) {
  const S = RP[entry], tabs = [['id', 'i-user', tt('الملف', 'Profile')], ['style', 'i-gauge', tt('أسلوبه', 'Style')], ['cap', 'i-crown', tt('الكابتن', 'Captain')], ['tr', 'i-swap', tt('الانتقالات', 'Transfers')], ['threat', 'i-alert', tt('خطره عليك', 'Threat')]];
  return `<div class="sec"><h2>${I('i-sparkle')}${tt(`تحليل ${esc(S.name)} الذكي`, `${esc(S.name)} — smart analysis`)}</h2></div>
    ${dna(S)}
    <div class="rp-tabs" role="tablist">${tabs.map(([k, ic, l]) => `<button role="tab" class="${S.tab === k ? 'on' : ''}" onclick="rpTab(${entry},'${k}')">${I(ic)}${l}</button>`).join('')}</div>
    <div class="rp-pane" key="${S.tab}">${({ id: pId, style: pStyle, cap: pCap, tr: pTr, threat: pThreat })[S.tab](S, entry)}</div>`;
}
window.rpTab = (entry, k) => { const S = RP[entry]; if (!S) return; S.tab = k; const el = document.getElementById('rvPro'); if (el) morphHTML(el, rvProHTML(entry)); };
function dna(S) {
  const s = stats(S), tags = [];
  if (s.wmean != null) tags.push(s.mean - s.wmean >= 5 ? ['g', 'i-up', tt('أقوى من أغلب المدربين', 'Stronger than most')] : s.mean - s.wmean <= -3 ? ['r', 'i-down', tt('أضعف من المعدل', 'Below average')] : ['n', 'i-minus', tt('مستواه قريب من المعدل', 'Around average')]);
  tags.push(s.dev < 12 ? ['g', 'i-target', tt('نقاطه متقاربة كل جولة', 'Steady scorer')] : s.dev > 18 ? ['y', 'i-activity', tt('جولة نار وجولة برد', 'Streaky')] : ['n', 'i-activity', tt('تذبذب طبيعي', 'Normal swings')]);
  tags.push(s.hits.length >= 3 ? ['y', 'i-coin', tt(`يدفع خصومات (${s.hits.length} مرات)`, `Takes hits (${s.hits.length})`)] : (s.trs - s.trChip) / Math.max(1, s.cur.length) < 0.8 ? ['n', 'i-swap', tt('هادي بالانتقالات', 'Patient')] : ['n', 'i-swap', tt('يغير كثير', 'Active trader')]);
  if (s.mom > 0 && s.ranks.length > 4) tags.push(['g', 'i-up', tt('صاعد بالترتيب مؤخراً', 'Climbing')]); else if (s.mom < 0 && s.ranks.length > 4) tags.push(['r', 'i-down', tt('نازل بالترتيب مؤخراً', 'Falling')]);
  const caps = capStats(S).filter((c) => c.base != null);
  if (caps.length >= 4) { const ok = caps.filter((c) => c.base >= 6).length / caps.length; tags.push(ok >= 0.5 ? ['g', 'i-crown', tt(`كابتنه يجيب نقاط ${pc(Math.round(ok * 100))} من الجولات`, `Captain delivers ${pc(Math.round(ok * 100))}`)] : ['r', 'i-crown', tt(`كابتنه يخيب ${pc(Math.round((1 - ok) * 100))} من الجولات`, `Captain blanks ${pc(Math.round((1 - ok) * 100))}`)]); }
  const lvl = s.wmean != null ? s.mean - s.wmean : 0, score = Math.max(0, Math.min(100, Math.round(50 + lvl * 4 + (s.above / Math.max(1, s.cur.length) - 0.5) * 40)));
  const word = score >= 75 ? tt('خصم قوي جداً', 'Very strong') : score >= 60 ? tt('خصم قوي', 'Strong') : score >= 45 ? tt('خصم متوسط', 'Average') : tt('خصم ضعيف', 'Weak');
  return `<div class="rp-dna"><div class="rp-dtop"><div class="rp-ring ${score >= 60 ? '' : score >= 45 ? 'o' : 'r'}" style="--p:${score}"><b>${score}</b></div><div><b class="rp-dw">${word}</b><p class="rp-read">${tt(`تقييم من 100 حسب معدله مقارنة بكل المدربين، وبكم جولة تفوّق على المعدل (${s.above} من ${s.cur.length})`, `Score vs all managers; beat avg ${s.above}/${s.cur.length}`)}</p></div></div>
    <div class="rp-tags">${tags.map(([c, ic, l]) => `<span class="rp-tag ${c}">${I(ic)}${l}</span>`).join('')}</div></div>`;
}

/* ---------- الملف ---------- */
function pId(S) {
  const en = S.en || {}, s = stats(S), rr = en.leagues ? regionRank(en) : null, ch = CHIP(), cur = s.cur, last = cur.at(-1) || {}, ev = ST.G.events || [];
  const v0 = cur[0]?.value, v1 = last.value;
  const kv = [
    ['i-globe', fmt(last.overall_rank || en.summary_overall_rank || 0), tt('ترتيبه العام', 'Overall rank')],
    rr ? ['i-medal', fmt(rr.rank), tt(`ترتيبه بـ ${rr.name}`, `${rr.name} rank`)] : null,
    ['i-chart', fmt(last.total_points || en.summary_overall_points || 0), tt('مجموع نقاطه', 'Total points')],
    ['i-coin', v1 ? `${(v1 / 10).toFixed(1)}م` : '—', tt('قيمة فريقه', 'Team value') + (v0 && v1 ? ` (${v1 >= v0 ? '+' : ''}${((v1 - v0) / 10).toFixed(1)} من البداية)` : '')],
    ['i-heart', en.favourite_team ? esc(tName(en.favourite_team)) : '—', tt('فريقه المفضل', 'Favourite club')],
    ['i-cal', en.years_active ? tt(`${en.years_active} مواسم`, `${en.years_active} seasons`) : en.started_event ? `${tt('من ج', 'GW')}${en.started_event}` : '—', tt('خبرته بالفانتازي', 'Experience')],
  ].filter(Boolean);
  const bars = cur.map((x) => { const a = ev.find((e) => e.id === x.event)?.avg; const net = x.points - (x.event_transfers_cost || 0); return { l: x.event, v: net, c: a != null ? (net >= a ? 'g' : 'o') : null, tip: `<b>${tt('الجولة', 'GW')} ${x.event}</b> · ${net} ${tt('نقطة', 'pts')}${a != null ? ` · ${tt('معدل العالم', 'avg')} ${a} (${net - a >= 0 ? '+' : ''}${net - a})` : ''}${x.event_transfers_cost ? ` · ${tt('خصم', 'hit')} −${x.event_transfers_cost}` : ''}${x.points_on_bench ? ` · ${tt('دكته', 'bench')} ${x.points_on_bench}` : ''}` }; });
  const rk = cur.map((x, i) => ({ l: x.event, v: x.overall_rank || null, tip: `<b>${tt('الجولة', 'GW')} ${x.event}</b> · ${tt('ترتيبه', 'rank')} ${fmt(x.overall_rank || 0)}${i && cur[i - 1].overall_rank && x.overall_rank ? ` · ${cur[i - 1].overall_rank > x.overall_rank ? `▲ ${fmt(cur[i - 1].overall_rank - x.overall_rank)}` : `▼ ${fmt(x.overall_rank - cur[i - 1].overall_rank)}`}` : ''}` }));
  const chips = (S.hb.chips || []).map((c) => { const g = cur.find((x) => x.event === c.event), a = ev.find((e) => e.id === c.event)?.avg; return `<div class="rp-chip"><b>${ch[c.name] || c.name}</b><span>${tt('الجولة', 'GW')} ${c.event}${g ? ` · ${g.points} ${tt('نقطة', 'pts')}${a != null ? ` (${g.points - a >= 0 ? '+' : ''}${g.points - a} ${tt('عن المعدل', 'vs avg')})` : ''}` : ''}</span></div>`; }).join('');
  return `${head('i-user', tt('بطاقة الخصم', 'Rival card'), tt('أهم أرقامه من أول الموسم لهسه', 'Key numbers this season'))}
    <div class="rp-kv">${kv.map(([ic, v, l]) => `<div>${IC(ic)}<b>${v}</b><span>${l}</span></div>`).join('')}</div>
    <div class="rp-box"><div class="rp-bh"><b>${tt('نقاطه بكل جولة', 'Points per GW')}</b><span>${`${LG('g')}${tt('فوق معدل العالم', 'above avg')} ${LG('o')}${tt('تحته · اضغط على أي عمود', 'below · tap a bar')}`}</span></div>${iBars('rpb1', bars, { avg: s.mean })}</div>
    <div class="rp-box"><div class="rp-bh"><b>${tt('مسار ترتيبه العام', 'Overall rank path')}</b><span>${tt('الخط يصعد = ترتيبه يتحسن — اضغط على أي نقطة', 'Up = improving — tap a point')}</span></div>${iLine('rpl1', rk, { invert: true })}</div>
    <div class="rp-hi"><div><span>${I('i-fire')}${tt('أفضل جولة', 'Best GW')}</span><b>${s.best ? `${s.best.points} · ${tt('ج', 'GW')}${s.best.event}` : '—'}</b></div><div><span>${I('i-down')}${tt('أسوأ جولة', 'Worst GW')}</span><b>${s.worst ? `${s.worst.points} · ${tt('ج', 'GW')}${s.worst.event}` : '—'}</b></div></div>
    <div class="rp-box"><div class="rp-bh"><b>${tt('الأوراق اللي لعبها', 'Chips played')}</b><span>${tt('وشكد جابتله', 'and what they returned')}</span></div><div class="rp-chips">${chips || `<p class="mut">${tt('بعده محتفظ بكل أوراقه', 'All chips still available')}</p>`}</div></div>`;
}

/* ---------- أسلوبه: كل مقياس بكلام واضح ---------- */
function pStyle(S) {
  const s = stats(S), n = Math.max(1, s.cur.length), wm = s.wmean;
  const lo = Math.max(0, Math.round(s.mean - s.dev)), hi = Math.round(s.mean + s.dev);
  const cons = s.dev < 12 ? [tt('ثابت', 'Steady'), 'g'] : s.dev > 18 ? [tt('متقلب', 'Streaky'), 'y'] : [tt('متوسط', 'Medium'), 'n'];
  const act = (s.trs - s.trChip) / n, actW = s.hits.length >= 3 ? [tt('مغامر', 'Risky'), 'y'] : act < 0.8 ? [tt('هادي', 'Calm'), 'n'] : [tt('نشيط', 'Active'), 'n'];
  const bw = s.bench / n, benchW = bw >= 6 ? [tt('يضيع كثير', 'Wasteful'), 'r'] : bw >= 3.5 ? [tt('عادي', 'Normal'), 'n'] : [tt('مضبوط', 'Tight'), 'g'];
  const lvl = wm != null ? s.mean - wm : 0, lvlW = lvl >= 5 ? [tt('قوي', 'Strong'), 'g'] : lvl <= -3 ? [tt('ضعيف', 'Weak'), 'r'] : [tt('متوسط', 'Average'), 'n'];
  const contrib = {};
  if (S.picks && S.sum) Object.entries(S.picks).forEach(([g, pk]) => (pk?.picks || []).forEach((p) => { if (p.multiplier > 0) { const b = S.sum[p.element]?.[g]; if (b != null) contrib[p.element] = (contrib[p.element] || 0) + b * p.multiplier; } }));
  const top = Object.entries(contrib).sort((a, b) => b[1] - a[1]).slice(0, 6), tot = Object.values(contrib).reduce((a, b) => a + b, 0) || 1;
  const tb = top.map(([id, v]) => ({ l: (PM(+id)?.name || '').slice(0, 6), v, tip: `<b>${nm(+id)}</b> · ${v} ${tt('نقطة جابها إله', 'pts for him')} · ${pc(Math.round((v / tot) * 100))} ${tt('من نقاطه', 'of his points')}` }));
  return `${head('i-gauge', tt('شلون يلعب؟', 'How he plays'), tt('كل مقياس مشروح بكلام بسيط', 'Each metric explained simply'))}
    <div class="rp-scs">
      ${card('i-bolt', tt('مستواه', 'Level'), lvlW[0], lvlW[1], `${r1(s.mean)} <small>${tt('نقطة بالجولة', 'per GW')}</small>`, wm != null ? tt(`معدل كل المدربين ${r1(wm)}. يعني هو ${lvl >= 0 ? `يجيب ${r1(lvl)} نقطة أكثر` : `يجيب ${r1(-lvl)} نقطة أقل`} من المدرب العادي بكل جولة.`, `Global avg ${r1(wm)}`) : '')}
      ${card('i-target', tt('ثبات نقاطه', 'Consistency'), cons[0], cons[1], `${lo} <small>${tt('إلى', 'to')}</small> ${hi} <small>${tt('نقطة', 'pts')}</small>`, tt(`أغلب جولاته تجي بين ${lo} و ${hi} نقطة. كلما المدى أضيق يعني نقاطه متوقعة وما يفاجئك، وكلما أوسع يعني ممكن يطلع جولة كبيرة أو يطيح فجأة.`, `Most GWs between ${lo} and ${hi}`))}
      ${card('i-swap', tt('الانتقالات', 'Transfers'), actW[0], actW[1], `${s.trs} <small>${tt('انتقال', 'moves')}</small>`, tt(`كل انتقالاته من أول الموسم${s.trChip ? `، منها ${s.trChip} بالوايلد كارد والفري هت` : ''}. بالمعدل ${r1(act)} انتقال بالجولة بدون الأوراق. دفع خصم ${s.hits.length} مرات وخسر بيها ${s.hitPts} نقطة.`, `${r1(act)}/GW · ${s.hits.length} hits (−${s.hitPts})`))}
      ${card('i-bench', tt('نقاط ضاعت بالدكة', 'Bench points'), tt(`${r1(bw)} بالجولة`, `${r1(bw)}/GW`), 'n', `${s.bench} <small>${tt('نقطة', 'pts')}</small>`, tt(`نقاط جابوها لاعبين دكته وما انحسبتله. يعني ${r1(bw)} بالجولة${s.benchMax?.points_on_bench ? `، وأكثرها بالجولة ${s.benchMax.event} (${s.benchMax.points_on_bench} نقطة)` : ''}.`, `${r1(bw)}/GW`))}
      ${card('i-chart', tt('يتفوق على المعدل', 'Beats the average'), pc(Math.round((s.above / n) * 100)), s.above / n >= 0.6 ? 'g' : s.above / n <= 0.4 ? 'r' : 'n', `${s.above}/${s.cur.length} <small>${tt('جولة', 'GWs')}</small>`, tt('بكم جولة جاب نقاط أكثر من معدل كل مدربين العالم.', 'GWs above global average'))}
    </div>
    <div class="rp-box"><div class="rp-bh"><b>${tt('لاعبين جابوله أكثر نقاط', 'His top point-getters')}</b><span>${tt('من أول جولة، بحساب الكابتن — اضغط على عمود', 'Season, incl. captaincy — tap a bar')}</span></div>${top.length ? iBars('rpb2', tb, { color: 'p' }) : `<p class="mut">${S.ready ? tt('ما كو بيانات كافية', 'Not enough data') : tt('نحسب…', 'Calculating…')}</p>`}</div>`;
}

/* ---------- الكابتن ---------- */
function pCap(S) {
  const caps = capStats(S);
  if (!caps.length) return `${head('i-crown', tt('اختياراته للكابتن', 'Captaincy'), tt('نجيب كباتنه جولة بجولة…', 'Loading…'))}`;
  const got = caps.filter((c) => c.pts != null), tot = got.reduce((s, c) => s + c.pts, 0), ok = got.filter((c) => c.base >= 6).length, rate = got.length ? Math.round((ok / got.length) * 100) : 0;
  const fav = Object.entries(caps.reduce((m, c) => ((m[c.id] = (m[c.id] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1])[0];
  const best = got.reduce((a, c) => (!a || c.pts > a.pts ? c : a), null), worst = got.reduce((a, c) => (!a || c.pts < a.pts ? c : a), null);
  const bars = caps.map((c) => ({ l: c.g, v: c.pts ?? 0, c: c.base == null ? 'n' : c.base >= 6 ? 'g' : c.base <= 2 ? 'r' : 'o', tip: `<b>${tt('الجولة', 'GW')} ${c.g}</b> · ${nm(c.id)} · ${c.base != null ? `<bdi dir="ltr">${c.base} × ${c.mult} = ${c.pts}</bdi>` : '…'}` }));
  return `${head('i-crown', tt('اختياراته للكابتن', 'Captaincy'), tt('الكابتن يتضاعف، فاختياره يقرر الجولة', 'Captain points are doubled'))}
    <div class="rp-scs">
      ${card('i-check', tt('نسبة نجاح الكابتن', 'Captain success'), rate >= 60 ? tt('ممتاز', 'Great') : rate >= 45 ? tt('عادي', 'OK') : tt('ضعيف', 'Poor'), rate >= 60 ? 'g' : rate >= 45 ? 'n' : 'r', pc(rate), tt(`نعتبره ناجح إذا الكابتن جاب 6 نقاط أو أكثر قبل المضاعفة. نجح ${ok} من ${got.length} جولة.`, `6+ pts = success. ${ok}/${got.length}`))}
      ${card('i-calc', tt('مجموع نقاط الكابتن', 'Captain points'), `${r1(tot / Math.max(1, got.length))} ${tt('بالجولة', '/GW')}`, 'n', `${tot}`, tt('كل النقاط اللي جابها الكابتن بعد المضاعفة من أول الموسم.', 'Total after doubling'))}
    </div>
    <div class="rp-hi"><div><span>${I('i-star')}${tt('كابتنه المفضل', 'Favourite')}</span><b>${fav ? `${nm(+fav[0])} <small>${tt(`(${fav[1]} مرات)`, `(${fav[1]}×)`)}</small>` : '—'}</b></div><div><span>${I('i-fire')}${tt('أفضل اختيار', 'Best pick')}</span><b>${best ? `${nm(best.id)} <small>${best.pts} ${tt('نقطة', 'pts')}</small>` : '—'}</b></div><div><span>${I('i-down')}${tt('أسوأ اختيار', 'Worst pick')}</span><b>${worst ? `${nm(worst.id)} <small>${worst.pts} ${tt('نقطة', 'pts')}</small>` : '—'}</b></div></div>
    <div class="rp-box"><div class="rp-bh"><b>${tt('كابتنه بكل جولة', 'Captain by GW')}</b><span>${`${LG('g')}${tt('نجح', 'hit')} ${LG('o')}${tt('وسط', 'ok')} ${LG('r')}${tt('خيّب · اضغط على عمود', 'blank · tap')}`}</span></div>${iBars('rpb3', bars)}</div>`;
}

/* ---------- الانتقالات ---------- */
function pTr(S) {
  const tr = S.tr || [];
  if (!tr.length) return `${head('i-swap', tt('انتقالاته', 'Transfers'), tt('ما سوى أي انتقال لحد هسه', 'No transfers yet'))}`;
  const since = (id, g) => { const m = S.sum?.[id]; if (!m) return null; return Object.entries(m).filter(([r]) => +r >= g).reduce((s, [, v]) => s + v, 0); };
  const deals = tr.map((t) => { const a = since(t.element_in, t.event), b = since(t.element_out, t.event); return { ...t, a, b, net: a != null && b != null ? a - b : null }; });
  const scored = deals.filter((d) => d.net != null), win = scored.filter((d) => d.net > 0).length, net = scored.reduce((s, d) => s + d.net, 0);
  const bars = [...scored].reverse().map((d) => ({ l: d.event, v: d.net, c: d.net > 0 ? 'g' : d.net < 0 ? 'r' : 'n', tip: `<b>${tt('ج', 'GW')}${d.event}</b> · ▲ ${nm(d.element_in)} ${d.a} · ▼ ${nm(d.element_out)} ${d.b} · ${d.net > 0 ? '+' : ''}${d.net}` }));
  const byGW = {}; deals.forEach((d) => (byGW[d.event] = byGW[d.event] || []).push(d));
  return `${head('i-swap', tt('شلون يشتري ويبيع؟', 'How he trades'), tt('نقارن نقاط اللاعب اللي دخل باللي طلع من يوم الصفقة لهسه', 'Points of player in vs out since the deal'))}
    <div class="rp-scs">
      ${card('i-swap', tt('صفقات ربحته', 'Winning deals'), scored.length ? pc(Math.round((win / scored.length) * 100)) : '—', win / Math.max(1, scored.length) >= 0.55 ? 'g' : win / Math.max(1, scored.length) <= 0.4 ? 'r' : 'n', `${win}/${scored.length}`, tt('صفقة رابحة يعني اللاعب اللي اشتراه جاب نقاط أكثر من اللي باعه.', 'In-player outscored out-player'))}
      ${card('i-coin', tt('صافي ربحه من الصفقات', 'Net from deals'), net >= 0 ? tt('رابح', 'Up') : tt('خسران', 'Down'), net >= 0 ? 'g' : 'r', `${net >= 0 ? '+' : ''}${net}`, tt(`مجموع الفرق بين نقاط الداخلين والطالعين بكل صفقاته من أول الموسم (${scored.length} صفقة).`, 'Sum over all deals'))}
    </div>
    <div class="rp-box"><div class="rp-bh"><b>${tt('ربح وخسارة كل صفقة', 'Gain/loss per deal')}</b><span>${`${LG('g')}${tt('ربح (فوق الخط)', 'gain')} ${LG('r')}${tt('خسارة (تحت الخط) · اضغط', 'loss · tap')}`}</span></div>${iBars('rpb4', bars, { neg: true })}</div>
    ${Object.keys(byGW).map(Number).sort((a, b) => b - a).map((g) => `<div class="rp-h">${tt('الجولة', 'GW')} ${g}</div>${byGW[g].map((d) => `<div class="rp-deal"><div class="rp-in"><span>${I('i-up')}${tt('دخل', 'In')}</span><b>${nm(d.element_in)}</b><em>${d.a ?? '…'}</em></div><div class="rp-net ${d.net == null ? '' : d.net > 0 ? 'up' : d.net < 0 ? 'down' : ''}">${d.net == null ? '…' : (d.net > 0 ? '+' : '') + d.net}</div><div class="rp-out"><span>${I('i-down')}${tt('طلع', 'Out')}</span><b>${nm(d.element_out)}</b><em>${d.b ?? '…'}</em></div></div>`).join('')}`).join('')}`;
}

/* ---------- خطره عليك ---------- */
function pThreat(S) {
  const g = ST.G.next, mine = new Set((S.pa?.picks || []).map((p) => p.element)), his = (S.pb?.picks || []).map((p) => p.element);
  if (!his.length || !mine.size) return `${head('i-alert', tt('خطره عليك', 'Threat'), tt('تشكيلته تنكشف بعد إغلاق الجولة.', 'Visible after the deadline.'))}`;
  const common = his.filter((id) => mine.has(id)).length, sim = Math.round((common / 15) * 100);
  const X = (id) => xp(PM(id) || {}, g);
  const row = (id, side) => { const p = PM(id); if (!p) return ''; const fx = fixturesFor(p.team, g).map((f) => `<span class="rate f${f.fdr}">${tShort(f.opp)}${f.home ? '' : ' ' + tt('خ', 'A')}</span>`).join(''); return `<div class="row tap ${side}" onclick="openPlayer(${id})"><div class="mini">${pShirt(p)}</div><div class="info"><b>${esc(p.name)}</b><span>${fx || tt('ما يلعب', 'Blank')}</span></div><b class="rp-v">${r1(X(id))}</b></div>`; };
  const only = his.filter((id) => !mine.has(id)).sort((a, b) => X(b) - X(a));
  const yours = [...mine].filter((id) => !his.includes(id)).sort((a, b) => X(b) - X(a));
  const thr = only.slice(0, 5).reduce((s, id) => s + X(id), 0), adv = yours.slice(0, 5).reduce((s, id) => s + X(id), 0), tot = thr + adv || 1;
  const top = only[0] && PM(only[0]);
  return `${head('i-alert', tt(`خطره عليك بالجولة ${g}`, `Threat in GW${g}`), tt('الفرق بينكم يجي من اللاعبين المختلفين، مو المشتركين', 'The gap comes from different players'))}
    <div class="rp-dna"><div class="rp-dtop"><div class="rp-ring" style="--p:${sim}"><b>${pc(sim)}</b></div><div><b class="rp-dw">${tt(`تشكيلته تشبه تشكيلتك ${pc(sim)}`, `${sim}% overlap`)}</b><p class="rp-read">${tt(`${common} لاعب مشترك بينكم، نقاطهم تنلغي. المعركة على الـ ${15 - common} الباقين.`, `${common} shared players cancel out`)}</p></div></div></div>
    <div class="rp-box"><div class="rp-bh"><b>${tt('ميزان القوة للجولة الجاية', 'Balance next GW')}</b><span>${tt('نقاط متوقعة لأفضل 5 مختلفين عند كل واحد', 'xP of top-5 differentials')}</span></div>
      <div class="rp-bal"><div class="rp-bals"><span>${tt('أفضليتك', 'You')} <b>${r1(adv)}</b></span><span>${tt('خطره', 'Him')} <b>${r1(thr)}</b></span></div><div class="rp-balb"><i class="me" style="--w:${(adv / tot) * 100}%"></i><i class="him" style="--w:${(thr / tot) * 100}%"></i></div>
      <p class="rp-read">${adv >= thr ? IC('i-check', 'g') + tt('أفضليتك أكبر، لاعبينك المختلفين متوقع يجيبون أكثر.', 'Your differentials are stronger.') : IC('i-alert', 'r') + tt('خطره أكبر، لاعبينه المختلفين متوقع يجيبون أكثر.', 'His differentials are stronger.')}${top ? ` ${tt(`أخطر واحد: ${esc(top.name)}.`, `Biggest threat: ${esc(top.name)}.`)}` : ''}</p></div></div>
    <div class="rp-cols"><div><div class="rp-h him">${I('i-alert')}${tt('عنده ومو عندك', 'He has')}</div><div class="list">${only.map((id) => row(id, 'him')).join('')}</div></div>
    <div><div class="rp-h me">${I('i-check')}${tt('عندك ومو عنده', 'You have')}</div><div class="list">${yours.map((id) => row(id, 'me')).join('')}</div></div></div>`;
}
