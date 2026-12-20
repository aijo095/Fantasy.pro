/* =========================================================
   متتبّع المساهمات الدفاعية (DefCon)
   المدافع: 10 (تشتيت + صد + اعتراض + تاكل) = +2 نقطة
   الوسط/المهاجم: 12 (نفسها + استرجاع الكرة) = +2 نقطة
   الاحتمال تقديري من معدّل اللاعب لكل 90 دقيقة ومعدّل دقائقه
========================================================= */
import { ST, PM, tShort, tName } from '../store.js';
import { loadLive } from '../fpl.js';
import { tt, t } from '../i18n.js';
import { esc, I } from '../ui.js';
import { pShirt } from './common.js';
import { fixturesFor } from '../engine.js';

export const DC_T = { DEF: 10, MID: 12, FWD: 12 };
const erf = (x) => { const s = Math.sign(x); x = Math.abs(x); const k = 1 / (1 + 0.3275911 * x); return s * (1 - ((((1.061405429 * k - 1.453152027) * k + 1.421413741) * k - 0.284496736) * k + 0.254829592) * k * Math.exp(-x * x)); };
const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));

/** دقائق متوقعة للاعب لما يلعب */
const minsPerStart = (p) => (p.starts ? Math.min(90, p.min / Math.max(1, p.starts)) : p.min > 0 ? 70 : 0);
/** احتمال يوصل للحد بالمباراة الوحدة (0..1) — توزيع طبيعي بتشتت أعلى من بواسون */
export function dcProb(p) {
  const T = DC_T[p.pos]; if (!T || !p.dc90) return 0;
  const lam = p.dc90 * (minsPerStart(p) / 90); if (lam <= 0) return 0;
  return Math.max(0, Math.min(0.99, 1 - Phi((T - 0.5 - lam) / Math.sqrt(1.7 * lam))));
}
/** نقاط DefCon المتوقعة لعدة جولات (يحسب الجولات المزدوجة والفارغة) */
export const dcXP = (p, from, n) => { let s = 0; for (let g = from; g < from + n && g <= ST.G.lastGW; g++) s += fixturesFor(p.team, g).length * dcProb(p) * 2; return Math.round(s * 10) / 10; };
const pct = (x) => Math.round(x * 100);
const col = (x) => (x >= 0.5 ? 'var(--acc)' : x >= 0.3 ? 'var(--gold)' : 'var(--mut)');

let tab = 'top', pos = 'DEF', span = 'season';

/* ---------- البيانات الحقيقية: نقاط المساهمات الدفاعية لكل لاعب بكل جولة ----------
   من بيانات الجولات المباشرة الرسمية (لكل مباراة: كم مساهمة، وهل أخذ +2). الجولات المنتهية تنحفظ بالجهاز
   حتى ما تنجلب مرة ثانية، والجولة الحالية تتحدث كل دقيقة وإنت فاتح الصفحة */
const LSK = 'fp_dc_gw_v1';
let GWD = (() => { try { return JSON.parse(localStorage.getItem(LSK)) || {}; } catch { return {}; } })(); // gw -> {id:[pts,mins,dc,hits]}
let busy = false, loaded = 0, need = 0, liveAt = 0, AGG = null, AGGK = '';
const saveLS = () => { try { const keep = {}; for (const g in GWD) if (GWD[g]._f) keep[g] = GWD[g]; localStorage.setItem(LSK, JSON.stringify(keep)); } catch {} };
function digest(l, fin) {
  const o = { _f: fin ? 1 : 0 };
  for (const e of l.elements || []) {
    let pts = 0, hits = 0, dc = 0; for (const x of e.explain || []) for (const r of x.stats || []) if (r.identifier === 'defensive_contribution') { dc += r.value || 0; if (r.points > 0) { pts += r.points; hits++; } }
    const m = e.stats?.minutes || 0, sdc = e.stats?.defensive_contribution || 0;
    // احتياط: إذا التفصيل ما بيه سطر المساهمات، نحسبها من المجموع وحد مركز اللاعب
    if (!dc && sdc && !pts) { const T = DC_T[PM(e.id)?.pos]; if (T && sdc >= T) { hits = 1; pts = 2; } }
    if (m || dc || sdc) o[e.id] = [pts, m, dc || sdc, hits];
  }
  return o;
}
async function pull() {
  const G = ST.G, cur = G.cur; if (busy || !cur) return; busy = true;
  const fin = (g) => !!G.events.find((e) => e.id === g)?.fin;
  const todo = []; for (let g = 1; g <= cur; g++) if (!GWD[g] || !GWD[g]._f || (g === cur && !fin(g))) todo.push(g);
  need = todo.length; loaded = 0;
  try {
    let i = 0; const work = async () => { while (i < todo.length) { const g = todo[i++]; try { const l = await loadLive(g, g === cur && !fin(g)); GWD[g] = digest(l, fin(g)); } catch {} loaded++; if (ST.view === 'defcon' && loaded % 4 === 0) window.render(); } };
    await Promise.all([work(), work(), work()]);
    saveLS(); liveAt = Date.now(); AGG = null;
  } finally { busy = false; }
  if (ST.view === 'defcon') window.render();
}
setInterval(() => { const G = ST.G; if (ST.view !== 'defcon' || document.hidden || !G?.cur) return; const ev = G.events.find((e) => e.id === G.cur); if (ev && !ev.fin && Date.now() - liveAt > 55e3) pull(); }, 15e3);

/** تجميع: الموسم أو آخر 5 جولات */
function agg() {
  const G = ST.G, cur = G.cur, k = `${span}:${cur}:${Object.keys(GWD).length}:${liveAt}`; if (AGG && AGGK === k) return AGG;
  const from = span === 'season' ? 1 : Math.max(1, cur - 4), A = {};
  for (let g = from; g <= cur; g++) { const d = GWD[g]; if (!d) continue; for (const id in d) { if (id === '_f') continue; const [pts, m, dc, hits] = d[id]; const a = A[id] || (A[id] = { pts: 0, hits: 0, apps: 0, dc: 0, mins: 0 }); a.pts += pts; a.hits += hits; a.dc += dc; a.mins += m; if (m > 0) a.apps++; } }
  AGG = A; AGGK = k; return A;
}
const strip = (id) => { const G = ST.G, out = []; for (let g = Math.max(1, G.cur - 5); g <= G.cur; g++) { const d = GWD[g]?.[id]; const c = !d || !d[1] ? 'no' : d[3] ? 'ok' : 'miss'; out.push(`<i class="dc-d ${c}" title="${tt('ج', 'GW')}${g}">${d && d[3] > 1 ? '2' : ''}</i>`); } return `<span class="dc-strip" aria-label="${tt('آخر 6 جولات', 'Last 6 GWs')}">${out.join('')}</span>`; };

function liveDC(id) {
  const G = ST.G; if (!ST.liveRaw || ST.liveRawGW !== G.cur) return null;
  const s = ST.liveRaw.find((e) => e.id === id)?.stats; return s && s.minutes ? s : null;
}
function row(p, i, A) {
  const T = DC_T[p.pos], L = liveDC(p.id), a = A[p.id] || { pts: 0, hits: 0, apps: 0, dc: 0, mins: 0 }, rate = a.apps ? a.hits / a.apps : 0, per = a.mins ? (a.dc / a.mins) * 90 : 0;
  const live = L && L.defensive_contribution != null ? `<div class="dc-live"><div class="dc-bar"><i style="width:${Math.min(100, (L.defensive_contribution / T) * 100)}%;background:${L.defensive_contribution >= T ? 'var(--acc)' : 'var(--gold)'}"></i></div><span class="num" dir="ltr">${L.defensive_contribution}/${T}</span>${L.defensive_contribution >= T ? '<b class="up" style="font-size:11.5px">+2</b>' : ''}</div>` : '';
  const vpm = tab === 'value' && p.price ? `<small class="dc-vpm">${tt(`${(a.pts / p.price).toFixed(1)} نقطة لكل مليون`, `${(a.pts / p.price).toFixed(1)} pts/£m`)}</small>` : '';
  return `<div class="row tap dc-row" style="--d:${Math.min(i, 12) * 25}ms" onclick="openPlayer(${p.id})"><div class="mini">${pShirt(p)}</div>
   <div class="info"><b>${esc(p.name)}</b><span><bdi>${tShort(p.team)}</bdi> · ${t(p.pos.toLowerCase())} · <bdi>${p.price.toFixed(1)}م</bdi> · <span class="num">${per.toFixed(1)}</span> ${tt('بالمباراة', '/90')}</span>
   <span class="dc-sub">${tt(`حصّلها <b class="num">${a.hits}</b> من <b class="num">${a.apps}</b> مباراة`, `Hit <b>${a.hits}</b> of <b>${a.apps}</b>`)} ${strip(p.id)}</span>${vpm}${live}</div>
   <div class="dc-ring" style="--p:${pct(rate)};--c:${col(rate)}" title="${tt('نسبة المباريات اللي حصّل بيها النقاط', 'Hit rate')}"><b class="num">${pct(rate)}<small>%</small></b></div>
   <div class="col" style="min-width:44px"><span class="num" style="color:var(--acc);font-weight:800;font-size:18px">${a.pts}</span><small>${tt('نقطة', 'pts')}</small></div></div>`;
}
const CAP = { DEF: 4.6, MID: 5.6, FWD: 6.6 };

export function vDefcon() {
  const G = ST.G, has = G.players.some((p) => p.dc90 > 0);
  const head = `<div class="card dc-hero"><div class="flex" style="gap:12px;align-items:center"><div class="pbig" style="background:rgba(var(--acc-rgb),.14);color:var(--acc)">${I('i-shield', 'i', 'width:22px;height:22px')}</div><div style="flex:1"><b style="font-size:15px">${tt('المساهمات الدفاعية', 'Defensive contributions')}</b><div class="mut" style="font-size:12.5px;line-height:1.7">${tt('<b>المدافع</b>: 10 (تشتيت، صد، اعتراض، تاكل) = <b class="up">+2</b> · <b>الوسط والمهاجم</b>: 12 (ونفسها + استرجاع الكرة) = <b class="up">+2</b>', '<b>DEF</b>: 10 CBIT = <b class="up">+2</b> · <b>MID/FWD</b>: 12 CBIRT = <b class="up">+2</b>')}</div></div></div></div>`;
  if (!has) return head + `<div class="empty">${I('i-shield', 'i', 'width:40px;height:40px')}<b>${tt('بيانات المساهمات الدفاعية مو متوفرة حالياً', 'No defensive data yet')}</b></div>`;
  const ready = Object.keys(GWD).length >= G.cur && !(busy && loaded < need);
  if (!busy && (Object.keys(GWD).filter((g) => GWD[g]._f).length < G.cur - 1 || !GWD[G.cur])) pull();
  const tabs = `<div class="seg" style="margin-top:12px"><button class="${tab === 'mine' ? 'on' : ''}" onclick="dcTab('mine')">${tt('فريقي', 'My team')}</button><button class="${tab === 'top' ? 'on' : ''}" onclick="dcTab('top')">${tt('الأفضل', 'Leaders')}</button><button class="${tab === 'value' ? 'on' : ''}" onclick="dcTab('value')">${tt('رخيص ومفيد', 'Value')}</button></div>`;
  const spanSeg = `<div class="chips2 dc-span"><button class="${span === 'season' ? 'on' : ''}" onclick="dcSpan('season')">${tt('الموسم كله', 'Season')}</button><button class="${span === 'form' ? 'on' : ''}" onclick="dcSpan('form')">${tt('آخر 5 جولات', 'Last 5')}</button></div>`;
  if (!ready && Object.keys(GWD).length < 3) return head + tabs + `<div class="card dc-load"><div class="dc-bar"><i style="width:${need ? Math.round((loaded / need) * 100) : 5}%;background:var(--acc)"></i></div><span class="mut">${tt(`نجمع نقاط المساهمات الدفاعية جولة جولة (${loaded}/${need || G.cur})… مرة وحدة وتنحفظ`, `Loading GW data (${loaded}/${need})…`)}</span></div>`;
  const A = agg();
  let L;
  if (tab === 'mine') {
    const sq = ST.plan ? [...ST.plan.xi, ...ST.plan.bench] : [];
    L = sq.map(PM).filter((p) => p && p.pos !== 'GK').sort((a, b) => (A[b.id]?.pts || 0) - (A[a.id]?.pts || 0) || dcProb(b) - dcProb(a));
    const tot = L.filter((p) => ST.plan.xi.includes(p.id)).reduce((a, p) => a + dcXP(p, G.next || G.cur, 1), 0), earned = L.reduce((s, p) => s + (A[p.id]?.pts || 0), 0);
    const curPts = L.reduce((s, p) => s + (GWD[G.cur]?.[p.id]?.[0] || 0), 0);
    return head + tabs + spanSeg + `<div class="dc-kpis"><div class="card"><b class="num">${earned}</b><span>${span === 'season' ? tt('نقاط لاعبيك من المساهمات هالموسم', 'Season DC pts (your squad)') : tt('نقاط لاعبيك بآخر 5 جولات', 'Last 5 GWs')}</span></div><div class="card"><b class="num">${curPts}</b><span>${tt(`بالجولة ${G.cur}`, `GW${G.cur}`)}</span></div><div class="card"><b class="num">${tot.toFixed(1)}</b><span>${tt('متوقع لأساسييك بالجولة الجاية', 'Expected next GW')}</span></div></div>
      <div class="list" style="margin-top:10px">${L.map((p, i) => row(p, i, A)).join('')}</div>${foot()}`;
  }
  const posSeg = `<div class="chips2" style="margin-top:10px">${['DEF', 'MID', 'FWD'].map((k) => `<button class="${pos === k ? 'on' : ''}" onclick="dcPos('${k}')">${t(k.toLowerCase())}</button>`).join('')}</div>`;
  L = G.players.filter((p) => p.pos === pos && p.st !== 'u' && (A[p.id]?.apps || 0) >= (span === 'season' ? 2 : 1) && (tab !== 'value' || p.price <= CAP[pos]));
  L.sort((a, b) => (A[b.id]?.pts || 0) - (A[a.id]?.pts || 0) || (tab === 'value' ? a.price - b.price : 0) || (A[b.id]?.hits || 0) / (A[b.id]?.apps || 1) - (A[a.id]?.hits || 0) / (A[a.id]?.apps || 1));
  /* ملخص مفيد: أي نادي لاعبينه يحصّلونها أكثر بهالمركز */
  const club = {}; L.slice(0, 40).forEach((p) => { club[p.team] = (club[p.team] || 0) + (A[p.id]?.pts || 0); });
  const topClub = Object.entries(club).sort((a, b) => b[1] - a[1])[0];
  const best = L[0], note = best ? `<div class="card dc-note">${I('i-sparkle', 'i', 'width:16px;height:16px')}<span>${tab === 'value' ? tt(`أرخص لاعبين (لحد ${CAP[pos]}م) مرتبين حسب نقاط المساهمات اللي حصّلوها فعلاً. الأول: <b>${esc(best.name)}</b> بـ <b class="num">${A[best.id]?.pts || 0}</b> نقطة بسعر <b class="num">${best.price.toFixed(1)}</b>م`, `Cheapest by real DC points`) : tt(`مرتبين حسب نقاط المساهمات الدفاعية اللي أخذوها فعلاً${topClub ? `، وأكثر نادي يحصّلها بهالمركز: <b>${esc(tName(+topClub[0]))}</b>` : ''}`, `Sorted by real DC points earned`)}</span></div>` : '';
  return head + tabs + posSeg + spanSeg + note + `<div class="list" style="margin-top:10px">${L.slice(0, 25).map((p, i) => row(p, i, A)).join('') || `<div class="empty"><b>${tt('ماكو لاعبين بهالفلتر', 'No players')}</b></div>`}</div>${foot()}`;
}
const foot = () => `<p class="mut" style="font-size:11.5px;margin:12px 4px;line-height:1.7">${I('i-info', 'i', 'width:13px;height:13px;vertical-align:-2px')} ${tt('الأرقام حقيقية من بيانات الجولات الرسمية: «نقطة» = مجموع نقاط المساهمات الدفاعية اللي أخذها، والنسبة = بكم مباراة من اللي لعبها وصل للحد. المربعات = آخر 6 جولات (أخضر حصّلها، رمادي ما وصل، فارغ ما لعب). الجولة الحالية تتحدث كل دقيقة.', 'Real data from official GW stats.')}</p>`;
Object.assign(window, {
  dcTab: (k) => { tab = k; window.render(); },
  dcPos: (k) => { pos = k; window.render(); },
  dcSpan: (k) => { span = k; AGG = null; window.render(); },
});
