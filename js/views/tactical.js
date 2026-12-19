/* =========================================================
   الملعب التحليلي — TACTICAL ONE TAKE (نسخة 2)
   ---------------------------------------------------------
   المخطط (كلّه مرتبط بالفانتازي، وكل رقم من أحداث تجيب نقاط):
   1) الملعب: تشكيلة ثابتة فخمة (آخر مباراة رسمية) + الدكة، والضغط على لاعب يفتح تفاصيله.
   2) اللاعبين: ترتيب بالنقاط حسب المركز، والضغط ينزّل تفاصيله مباراة بمباراة داخل القائمة.
   3) الأهداف: الهدافين والصنّاع (كل هدف بدقيقته وصانعه وخصمه ونقاطه).
   4) الدفاع: الشباك النظيفة، والمساهمات الدفاعية مباراة بمباراة (شكد حصّل ومتى أخذ +2)، والحراس.
   5) الجاية: آخر 5 مباريات والجاية بصعوبتها.
========================================================= */
import { ST, PM, tShort, tName } from '../store.js';
import { tt } from '../i18n.js';
import { esc, crest, KITS, openSheet, fmt } from '../ui.js';
import { pShirt } from './common.js';
import { LINES } from './team.js';
import { mapFPL, espnLines } from './live.js';
import { load as loadMX, progress as mxProg, matchOf } from '../club-intel.js';
import { loadPlayerSummary, loadLive } from '../fpl.js';

const LS = 'fp_tac_team';
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let TID = null, TAB = 'take', LU = {}, pick = false, q = '', PF = 'ALL';
try { TID = +localStorage.getItem(LS) || null; } catch {}
/* ---------------- طبقة البيانات ---------------- */
const fin = (tid) => ST.G.fxList.filter((f) => f.fin && f.hs != null && (f.h === tid || f.a === tid)).sort((a, b) => new Date(a.ko) - new Date(b.ko));
const kit = (tid) => { const k = KITS[tShort(tid)] || {}; const ok = (c) => /^#[0-9a-f]{6}$/i.test(c || ''); const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };
  const c = [k.b, k.s, k.p2, k.t].filter(ok); const a = c.find((x) => lum(x) > 0.12 && lum(x) < 0.85) || c[0] || '#3CF5A0'; const b = c.find((x) => x !== a && lum(x) > 0.12) || '#FFFFFF'; return [a, b]; };
const hx = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const mixC = (a, b, t) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const lumC = (h) => { const [r, g, b] = hx(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
/** ألوان مشتقة من النادي: kr الأصلي للخلفية، kl فاتح ومقروء للكتابة والأشرطة، kd خلفية غامقة مصبوغة */
const tone = (tid) => { const [a, b] = kit(tid); let kl = a, t = 0; while (lumC(kl) < 0.62 && t < 0.9) { t += 0.08; kl = mixC(a, '#ffffff', t); } const br = lumC(a) > 0.5; return { kr: a, kb: b, kl, kd: mixC(a, '#05070A', br ? 0.9 : 0.84), kg: br ? '20%' : '38%' }; };
const toneCSS = (tid) => { const T = tone(tid); return `--ka:${T.kl};--kb:${T.kb};--kr:${T.kr};--kd:${T.kd};--kg:${T.kg}`; };
const norm = (s) => String(s || '').replace(/[ıİ]/g, 'i').replace(/[łŁ]/g, 'l').replace(/[đĐð]/g, 'd').replace(/[æÆ]/g, 'ae').replace(/[œŒ]/g, 'oe').replace(/[øØ]/g, 'o').replace(/ß/g, 'ss').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').trim();
const statOf = (f, id) => (f.stats || []).find((s) => s.identifier === id) || { h: [], a: [] };

/** يطابق اسم ESPN (مثل "Bukayo Saka") على لاعب فانتازي، والأولوية للي سجّلوا بهالمباراة حسب الفانتازي */
function byName(name, pool, prefer = []) {
  const n = norm(name); if (!n) return null;
  const parts = n.split(' ').filter((x) => x.length > 1), last = parts[parts.length - 1];
  const score = (p) => { const f = norm(p.full), w = norm(p.name); if (f === n) return 5; if (w === n) return 4; if (last && (w === last || f.endsWith(' ' + last))) return 3; if (parts.some((x) => w.includes(x) || f.split(' ').includes(x))) return 2; return 0; };
  const cand = [...prefer.map((id) => PM(id)).filter(Boolean), ...pool];
  let best = null, bs = 0; for (const p of cand) { const s = score(p) + (prefer.includes(p.id) ? 0.5 : 0); if (s > bs) { bs = s; best = p; } }
  return bs >= 2 ? best : null;
}

/** كل أهداف الفريق هدف هدف: المباراة، الخصم، التاريخ، الدقيقة، المسجّل، الصانع، الطريقة، المنطقة */
function goalsOf(tid) {
  const pool = ST.G.players.filter((p) => p.team === tid), out = [], pending = [];
  for (const f of fin(tid)) {
    const side = f.h === tid ? 'h' : 'a', opp = side === 'h' ? f.a : f.h, gf = side === 'h' ? f.hs : f.as;
    const fplG = statOf(f, 'goals_scored')[side].flatMap((x) => Array(x.value).fill(x.element)), fplA = statOf(f, 'assists')[side].map((x) => x.element);
    const m = matchOf(f.id);
    if (!m) { pending.push(f); if (gf) out.push(...fplG.map((id) => ({ f, opp, side, min: null, who: id, ast: null, how: '', dz: '', sz: '', ok: false })), ...Array(Math.max(0, gf - fplG.length)).fill(0).map(() => ({ f, opp, side, min: null, who: null, og: true, ok: false }))); continue; }
    const left = [...fplG];
    (m.G || []).filter((g) => g[0] === side).forEach((g) => {
      const [, mn, ad, how, dz, sz, at, pl, nm, an] = g;
      if (how === 'og') { out.push({ f, opp, side, min: mn, ad, who: null, og: true, ogName: nm, how, ok: true }); return; }
      const p = byName(nm, pool, left); if (p) { const i = left.indexOf(p.id); if (i >= 0) left.splice(i, 1); }
      const a = an ? byName(an, pool, fplA) : null;
      out.push({ f, opp, side, min: mn, ad, who: p?.id || null, whoName: p ? null : nm, ast: a?.id || null, astName: a ? null : an || null, how, dz, sz, at, pl, ok: true });
    });
  }
  return { goals: out, pending };
}

/** تشكيلة آخر مباراة (ESPN) — وإذا ما توفرت: الأكثر دقائق بكل مركز (وتنكتب كذا بوضوح) */
async function lineupOf(tid) {
  if (LU[tid]) return LU[tid];
  const fx = fin(tid), f = fx[fx.length - 1];
  if (f) {
    const T = ST.G.teams;
    const d = await fetch(`/api/lineups?ko=${encodeURIComponent(f.ko)}&h=${T[f.h].short}&a=${T[f.a].short}&v=2`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const sd = d?.sides?.[f.h === tid ? 'h' : 'a'];
    if (sd?.players?.length) {
      const st = sd.players.filter((p) => p.starter), M = mapFPL(sd.players, tid), rows = espnLines(st, sd.formation);
      const one = (e) => ({ id: M[e.id]?.id || null, name: e.short || e.last || e.name, jersey: e.jersey, pos: e.pos, subIn: !!e.subIn });
      if (rows?.length) return (LU[tid] = { src: 'espn', f, formation: sd.formation, rows: rows.map((r) => r.map(one)), bench: sd.players.filter((p) => !p.starter).map(one) });
    }
  }
  const pl = ST.G.players.filter((p) => p.team === tid && p.min > 0).sort((a, b) => b.min - a.min);
  const gk = pl.filter((p) => p.pos === 'GK').slice(0, 1), want = { DEF: 4, MID: 4, FWD: 2 }, pick = { DEF: [], MID: [], FWD: [] };
  for (const pos of ['DEF', 'MID', 'FWD']) pick[pos] = pl.filter((p) => p.pos === pos).slice(0, want[pos]);
  const rest = [...pick.DEF, ...pick.MID, ...pick.FWD];
  // إذا مركز ناقص نكمّل من الأكثر دقائق بالمراكز الثانية حتى تصير 10
  pl.filter((p) => p.pos !== 'GK' && !rest.includes(p)).slice(0, Math.max(0, 10 - rest.length)).forEach((p) => { pick[p.pos].push(p); rest.push(p); });
  const by = (pos) => pick[pos];
  const rows = [gk, by('DEF'), by('MID'), by('FWD')].filter((r) => r.length).map((r) => r.map((p) => ({ id: p.id, name: p.name, jersey: '', pos: p.pos })));
  const inXI = new Set(rows.flat().map((x) => x.id)), bench = pl.filter((p) => !inXI.has(p.id)).slice(0, 9).map((p) => ({ id: p.id, name: p.name, jersey: '', pos: p.pos }));
  return (LU[tid] = { src: 'min', f: null, formation: rows.slice(1).map((r) => r.length).join('-'), rows, bench });
}

/** ملف الفريق: نتائج + إحصائيات ESPN + xG الفانتازي */
function dna(tid) {
  const fx = fin(tid), R = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, cs: 0, pts: 0, H: { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }, A: { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }, seq: [], S: {}, nS: 0, h1: [0, 0], h2: [0, 0], bk: [0, 0, 0, 0, 0, 0], shZ: {}, glZ: {}, shots: 0, sot: 0, nm: 0 };
  for (const f of fx) {
    const s = f.h === tid ? 'h' : 'a', gf = s === 'h' ? f.hs : f.as, ga = s === 'h' ? f.as : f.hs, r = gf > ga ? 'w' : gf === ga ? 'd' : 'l', V = s === 'h' ? R.H : R.A;
    R.p++; R[r]++; R.gf += gf; R.ga += ga; if (!ga) R.cs++; R.pts += r === 'w' ? 3 : r === 'd' ? 1 : 0;
    V.p++; V[r]++; V.gf += gf; V.ga += ga;
    R.seq.push({ f, gf, ga, r, opp: s === 'h' ? f.a : f.h, home: s === 'h' });
    const m = matchOf(f.id); if (!m) continue;
    R.nm++;
    const ms = m.S?.[s]; if (ms && Object.keys(ms).length) { R.nS++; for (const [k, v] of Object.entries(ms)) R.S[k] = (R.S[k] || 0) + v; }
    (m.G || []).forEach((g) => { const ours = g[0] === s, half = g[1] <= 45 ? 'h1' : 'h2'; R[half][ours ? 0 : 1]++; if (ours) { R.bk[Math.min(5, Math.floor((Math.min(g[1], 90) - 1) / 15))]++; if (g[3] !== 'og') { const z = g[4] + g[5]; R.glZ[z] = (R.glZ[z] || 0) + 1; } } });
    (m.X || []).filter((x) => x[0] === s).forEach((x) => { const z = x[3] + x[4]; R.shZ[z] = (R.shZ[z] || 0) + 1; R.shots++; if (x[5] === 's' || x[5] === 'g') R.sot++; });
  }
  const pl = ST.G.players.filter((p) => p.team === tid);
  R.xg = pl.reduce((a, p) => a + (p.xg || 0), 0); R.xa = pl.reduce((a, p) => a + (p.xa || 0), 0);
  R.avg = (k) => (R.nS ? R.S[k] / R.nS : null);
  return R;
}

/* ---------------- أدوات العرض ---------------- */
const n1 = (v) => (v == null || isNaN(v) ? '—' : (Math.round(v * 10) / 10).toString());
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const posL = (p) => ({ GK: tt('حارس', 'GK'), DEF: tt('مدافع', 'DEF'), MID: tt('وسط', 'MID'), FWD: tt('مهاجم', 'FWD') }[p] || p);
const fdrC = (d) => ['', '#1F8A52', '#3CB371', '#8E929B', '#E8742A', '#D9443F'][d] || '#8E929B';
const p90 = (v, m) => (m ? (v / m) * 90 : 0);

/** أرقام كل مركز (اللي يهم الفانتازي) + معدل لاعبي نفس المركز بالدوري (450 دقيقة فأكثر) للمقارنة */
const STATS = {
  GK: [['saves', tt('تصديات', 'Saves')], ['cs', tt('شباك نظيفة', 'Clean sheets')], ['gc', tt('استقبل', 'Conceded'), true], ['ps', tt('جزاء مصدود', 'Pens saved')], ['bonus', tt('بونص', 'Bonus')]],
  DEF: [['dc', tt('مساهمات دفاعية', 'DefCon')], ['cs', tt('شباك نظيفة', 'Clean sheets')], ['gls', tt('أهداف', 'Goals')], ['ast', tt('صناعة', 'Assists')], ['bonus', tt('بونص', 'Bonus')]],
  MID: [['gls', tt('أهداف', 'Goals')], ['ast', tt('صناعة', 'Assists')], ['dc', tt('مساهمات دفاعية', 'DefCon')], ['cs', tt('شباك نظيفة', 'Clean sheets')], ['bonus', tt('بونص', 'Bonus')]],
  FWD: [['gls', tt('أهداف', 'Goals')], ['ast', tt('صناعة', 'Assists')], ['dc', tt('مساهمات دفاعية', 'DefCon')], ['bonus', tt('بونص', 'Bonus')]],
};
let AVG = null;
function posAvg() {
  if (AVG && AVG.at === ST.G.fetchedAt) return AVG;
  AVG = { at: ST.G.fetchedAt };
  for (const pos of ['GK', 'DEF', 'MID', 'FWD']) {
    const pl = ST.G.players.filter((p) => p.pos === pos && p.min >= 450), o = {};
    for (const k of ['saves', 'cs', 'gc', 'bonus', 'dc', 'gls', 'ast', 'ps', 'yc', 'rc', 'total']) o[k] = pl.length ? pl.reduce((a, p) => a + p90(p[k] || 0, p.min), 0) / pl.length : 0;
    o.maxTotal = Math.max(1, ...pl.map((p) => p.total)); AVG[pos] = o;
  }
  return AVG;
}

/** بطاقة اللاعب بالأرقام حسب مركزه، وكل رقم مقارنة لكل 90 دقيقة بمعدل مركزه — الرسوم تنرسم بحركة */
function statCard(p, jersey, compact) {
  const A = posAvg()[p.pos], rows = STATS[p.pos] || STATS.MID, r = 26, c = 2 * Math.PI * r, share = Math.min(1, p.total / (A.maxTotal || 1));
  const bar = ([k, l, inv]) => { const v = p[k] || 0, me = p90(v, p.min), av = A[k] || 0, mx = Math.max(me, av, 0.0001), better = inv ? me <= av : me >= av;
    return `<div class="tc-sr"><span>${l}</span><b class="num">${v}</b><div class="tc-sb"><i class="me ${better ? 'up' : ''}" style="--w:${(me / mx) * 100}%"></i><i class="av" style="--w:${(av / mx) * 100}%"></i></div><small>${n1(me)} / ${n1(av)}</small></div>`; };
  return `<div class="tc-card${compact ? ' compact' : ''}">
    <div class="tc-ch">${pShirt(p, '', jersey || '')}<div class="tc-cn"><b>${esc(p.name)}</b><small>${posL(p.pos)}${jersey ? ` · #${esc(jersey)}` : ''} · ${p.price.toFixed(1)}م · ${tt('ملكية', 'Own')} ${p.own}%</small></div>
      <div class="tc-ring"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${r}" class="tr"/><circle cx="32" cy="32" r="${r}" class="pr" style="--c:${c.toFixed(1)};--o:${(c * (1 - share)).toFixed(1)}"/></svg><b class="num">${p.total}</b><small>${tt('نقطة', 'pts')}</small></div></div>
    <div class="tc-meta"><span>${tt('دقائق', 'Min')} <b class="num">${fmt(p.min)}</b></span><span>${tt('أساسي', 'Starts')} <b class="num">${p.starts ?? '—'}</b></span><span>${tt('معدل', 'PPG')} <b class="num">${p.ppg}</b></span><span>${tt('فورمة', 'Form')} <b class="num">${p.form}</b></span></div>
    <div class="tc-srs">${rows.map(bar).join('')}</div>
    <div class="tc-cards"><span><i class="y"></i>${tt('إنذار', 'Yellow')} <b class="num">${p.yc}</b></span><span><i class="r"></i>${tt('طرد', 'Red')} <b class="num">${p.rc}</b></span>${p.og ? `<span>${tt('عكسي', 'OG')} <b class="num">${p.og}</b></span>` : ''}${p.pm ? `<span>${tt('أضاع جزاء', 'Pen missed')} <b class="num">${p.pm}</b></span>` : ''}</div>
    <div class="tc-leg"><span><i class="me"></i>${tt('لكل 90 دقيقة', 'Per 90')}</span><span><i class="av"></i>${tt(`معدل ${posL(p.pos)} بالدوري`, `League ${p.pos} avg`)}</span></div>
  </div>`;
}

/* ---------------- اختيار الفريق ---------------- */
function picker() {
  const teams = Object.values(ST.G.teams).filter((x) => !q || norm(x.name).includes(norm(q)) || tName(x.id).includes(q) || x.short.toLowerCase().includes(q.toLowerCase())).sort((a, b) => tName(a.id).localeCompare(tName(b.id), 'ar'));
  return `<div class="tc-pick">
    <div class="tc-pick-h"><h2>${tt('اختر فريق', 'Pick a team')}</h2>${TID ? `<button class="tc-ghost" onclick="tcPick(false)">${tt('رجوع', 'Back')}</button>` : ''}</div>
    <label class="tc-search"><svg class="i"><use href="#i-search"/></svg><input id="tcQ" value="${esc(q)}" placeholder="${tt('ابحث باسم الفريق…', 'Search team…')}" oninput="tcQ(this.value)" autocomplete="off"></label>
    <div class="tc-teams">${teams.map((x, i) => { const nx = ST.G.fxList.find((f) => !f.fin && !f.started && f.ev && (f.h === x.id || f.a === x.id)); const o = nx ? (nx.h === x.id ? nx.a : nx.h) : null; return `<button class="tc-team${x.id === TID ? ' on' : ''}" style="${toneCSS(x.id)};--i:${i}" onclick="tcTeam(${x.id})"><span class="tc-wm" aria-hidden="true">${crest(x.short, 96)}</span><span class="tc-tc">${crest(x.short, 42)}</span><b>${esc(tName(x.id))}</b>${o ? `<small>${tt('الجاية', 'Next')} ${crest(tShort(o), 14)} ${esc(tShort(o))} ${nx.h === x.id ? tt('ملعبه', 'H') : tt('خارج', 'A')}</small>` : ''}${x.id === TID ? '<em aria-hidden="true">✓</em>' : ''}</button>`; }).join('') || `<p class="tc-none">${tt('ماكو فريق بهالاسم', 'No team found')}</p>`}</div>
  </div>`;
}

export function vTactical() {
  if (!ST.G) return '';
  if (!TID || pick) return `<div class="tc-root">${picker()}</div>`;
  const tabs = [['take', tt('الملعب', 'Pitch')], ['players', tt('اللاعبين', 'Players')], ['goals', tt('الأهداف', 'Goals')], ['def', tt('الدفاع', 'Defence')], ['next', tt('الجاية', 'Fixtures')]];
  loadMX(TID, () => { if (ST.view === 'tactical' && (TAB === 'goals' || TAB === 'def')) window.render(); });
  return `<div class="tc-root tc-tint" style="${toneCSS(TID)}">
    <div class="tc-head"><button class="tc-club" onclick="tcPick(true)">${crest(tShort(TID), 34)}<span><b>${esc(tName(TID))}</b><small>${tt('غيّر الفريق', 'Change team')}</small></span><svg class="i tc-sw"><use href="#i-swap"/></svg></button>
      <div class="tc-tabs">${tabs.map(([k, n]) => `<button class="${TAB === k ? 'on' : ''}" onclick="tcTab('${k}')">${n}</button>`).join('')}</div></div>
    ${TAB === 'take' ? stageHTML() : TAB === 'players' ? playersHTML() : TAB === 'goals' ? goalsHTML() : TAB === 'def' ? defHTML() : nextHTML()}
  </div>`;
}

/* ---------------- الملعب (ثابت) ---------------- */
function stageHTML() {
  return `<div class="tc-board" id="tcBoard" data-tid="${TID}"><div class="tc-loading">${crest(tShort(TID), 56)}<small>${tt('نجهّز التشكيلة…', 'Loading lineup…')}</small></div></div>`;
}
function rowsY(n) { return Array.from({ length: n }, (_, i) => (i === 0 ? 92 : n === 2 ? 30 : 67 - ((i - 1) * (67 - 11)) / (n - 2))); }
function rowX(n, j) { if (n === 1) return 50; const gap = Math.min(24, 78 / (n - 1)); return 50 + (j - (n - 1) / 2) * gap; }
/* الملعب بنفس شكل «فريقي»: القميص، الاسم، النقاط، وتحتها التفاصيل حسب المركز */
function detail(p) {
  const x = [];
  if (p.pos === 'GK') { x.push(`${p.saves} ${tt('تصدي', 'saves')}`); x.push(`${p.cs} ${tt('نظيفة', 'CS')}`); }
  else if (p.pos === 'DEF') { x.push(`${p.dc} ${tt('مساهمة', 'DC')}`); if (p.gls) x.push(`${p.gls} ${tt('هدف', 'G')}`); if (p.ast) x.push(`${p.ast} ${tt('صناعة', 'A')}`); if (!p.gls && !p.ast) x.push(`${p.cs} ${tt('نظيفة', 'CS')}`); }
  else { x.push(`${p.gls} ${tt('هدف', 'G')}`); x.push(`${p.ast} ${tt('صناعة', 'A')}`); }
  return x.map((v) => `<span>${v}</span>`).join('');
}
const nmFit = (n) => { const l = [...String(n || '')].length; return l <= 7 ? '' : ` style="font-size:${l <= 9 ? 10 : l <= 11 ? 9 : 8}px;padding-inline:3px"`; };
function boardHTML(L) {
  const fd = dna(TID); let k = 0;
  const card = (pl, bench) => { const p = pl.id ? PM(pl.id) : null; if (!p) return `<div class="pl tc-plz"><div class="sh"><i class="tc-dot">${esc(pl.jersey || '')}</i></div><div class="nm"${nmFit(pl.name)}>${esc(pl.name)}</div></div>`;
    const t = p.total, bg = t >= 60 ? '#34D399' : t >= 35 ? '#A7F3D0' : t >= 15 ? '#F1F5F9' : t > 0 ? '#FED7AA' : '#CBD5E1';
    return `<div class="pl tc-plc" style="--d:${k++ * 35}ms" role="button" onclick="tcProf(${p.id},'${esc(pl.jersey || '')}',${bench ? 1 : 0})"><div class="sh">${pShirt(p)}</div><div class="nm"${nmFit(p.name)}>${esc(p.name)}</div><div class="lb lpts" style="background:${bg}">${t}</div><div class="pst done">${detail(p)}</div></div>`; };
  const src = L.src === 'espn' ? `${tt('تشكيلة آخر مباراة', 'Last match XI')} · ${tt('ضد', 'vs')} ${esc(tName(L.f.h === TID ? L.f.a : L.f.h))}` : tt('الأكثر دقائق بكل مركز', 'Most minutes per position');
  return `<div class="tc-bh"><div><small>${src}</small><b dir="ltr">${esc(L.formation || '')}</b></div><div class="tc-bk2">${[[tt('نقاط', 'Pts'), fd.pts], [tt('أهداف', 'GF'), fd.gf], [tt('استقبل', 'GA'), fd.ga], [tt('نظيفة', 'CS'), fd.cs]].map(([l, v]) => `<span><b class="num">${v}</b><small>${l}</small></span>`).join('')}</div></div>
    <div class="pitch tc-pitch2">${LINES}${L.rows.map((r) => `<div class="prow">${r.map((pl) => card(pl, false)).join('')}</div>`).join('')}</div>
    ${L.bench?.length ? `<div class="benchbox tc-bb"><div class="t"><span>${tt('الدكة', 'Bench')} <span class="mut" style="font-size:12px">· ${tt('من نفس المباراة', 'same match')}</span></span></div><div class="prow tc-brow2">${L.bench.map((pl) => `<div class="slot">${card(pl, true)}</div>`).join('')}</div></div>` : ''}
    <p class="tc-hint2">${tt('النقاط مجموع الموسم · اضغط أي لاعب لتفاصيله', 'Season points · tap a player for details')}</p>`;
}
function mount() {
  const el = document.getElementById('tcBoard'); if (!el || el._m) return; el._m = 1;
  const tid = +el.dataset.tid;
  lineupOf(tid).then((L) => { if (el.isConnected && tid === TID) { el.innerHTML = boardHTML(L); el.classList.add('in'); } });
}

/* ---------------- تفاصيل مباراة بمباراة (تنسدل داخل القائمة) ---------------- */
const SUM = {}, OPEN = new Set();
/* تحميل تفاصيل اللاعبين بطابور (4 بنفس الوقت) حتى ما تفشل الطلبات من كثرتها؛ الفشل يعاد بدل ما يصير صفر وهمي */
const SQ = [], SFAIL = {}; let SRUN = 0;
function sumPump() { while (SRUN < 4 && SQ.length) { const id = SQ.shift(); SRUN++; loadPlayerSummary(id).then((d) => { if (!d || !Array.isArray(d.history)) throw 0; SUM[id] = d.history; const pm = document.getElementById('tcPM'); if (pm && PROF === id) pm.innerHTML = matchRows(PM(id), 'all'); else if (ST.view === 'tactical' && !document.querySelector('.ov')) { clearTimeout(sumOf.t); sumOf.t = setTimeout(() => { if (ST.view === 'tactical' && !document.querySelector('.ov')) window.render(); }, 300); } }).catch(() => { SFAIL[id] = (SFAIL[id] || 0) + 1; SUM[id] = SFAIL[id] < 3 ? null : []; if (SFAIL[id] < 3) setTimeout(() => { SUM[id] = undefined; sumOf(id); }, 1500 * SFAIL[id]); }).finally(() => { SRUN--; sumPump(); }); } }
function sumRaw(id) { if (SUM[id] === undefined) { SUM[id] = null; SQ.push(id); sumPump(); } return SUM[id]; }
/* الجولة الحالية تتحدث من البيانات المباشرة أول بأول (كل 30 ثانية وقت المباريات): دقائق، أهداف، صناعة، مساهمات دفاعية، نقاط… */
let LV = null, LVG = 0, LVAt = 0, LVBusy = false; const LVM = {};
const LVK = ['minutes', 'goals_scored', 'assists', 'clean_sheets', 'goals_conceded', 'saves', 'bonus', 'yellow_cards', 'red_cards', 'own_goals', 'penalties_saved', 'penalties_missed', 'defensive_contribution'];
function lvOn() { const g = ST.G?.cur, fx = (g && ST.G.fx[g]) || []; return fx.some((f) => f.started && !f.fin); }
async function lvPull(force) {
  const g = ST.G?.cur; if (!g || LVBusy) return; const fx = ST.G.fx[g] || []; if (!fx.some((f) => f.started)) return;
  if (!force && LV && LVG === g && (Date.now() - LVAt < 25e3 || !lvOn())) return;
  LVBusy = true;
  try { const l = await loadLive(g, true); LV = Object.fromEntries((l.elements || []).map((e) => [e.id, e])); LVG = g; LVAt = Date.now(); for (const k in LVM) delete LVM[k];
    if (ST.view === 'tactical') { const pm = document.getElementById('tcPM'); if (pm && PROF) pm.innerHTML = matchRows(PM(PROF), 'all'); else if (!document.querySelector('.ov')) window.render(); } } catch {} finally { LVBusy = false; }
}
setInterval(() => { if (ST.view === 'tactical' && !document.hidden && lvOn()) lvPull(); }, 30e3);
function lvMerge(id, h) {
  const g = LVG, e = LV && LV[id]; if (!h || !e || g !== ST.G?.cur) return h;
  if (LVM[id] && LVM[id].h === h) return LVM[id].r;
  const p = PM(id), fx = ST.G.fx[g] || [], out = h.slice();
  for (const x of e.explain || []) {
    const st = {}; let pts = 0; LVK.forEach((k) => (st[k] = 0));
    for (const s of x.stats || []) { if (s.identifier in st) st[s.identifier] = s.value; pts += s.points || 0; }
    if (!st.minutes && !pts) continue;
    const i = out.findIndex((m) => m.fixture === x.fixture);
    if (i >= 0) out[i] = { ...out[i], ...st, total_points: pts };
    else { const f = fx.find((z) => z.id === x.fixture); if (!f || !p) continue; const home = f.h === p.team; out.push({ fixture: x.fixture, round: g, opponent_team: home ? f.a : f.h, was_home: home, ...st, total_points: pts }); }
  }
  LVM[id] = { h, r: out }; return out;
}
function sumOf(id) { const h = sumRaw(id); if (h && ST.view === 'tactical') lvPull(); return lvMerge(id, h); }
const DCT = (pos) => (pos === 'DEF' ? 10 : pos === 'GK' ? 0 : 12);
function matchRows(p, mode) {
  const h = sumOf(p.id); if (h === null) return `<div class="tc-ld">${tt('نجيب مبارياته…', 'Loading matches…')}</div>`;
  const list = h.filter((m) => m.minutes > 0 || m.total_points).slice().reverse();
  if (!list.length) return `<div class="tc-ld">${tt('ما لعب بعد', 'No appearances yet')}</div>`;
  const th = DCT(p.pos);
  return `<div class="tc-ms-list">${list.map((m) => {
    const dc = m.defensive_contribution ?? 0, hit = th && dc >= th;
    const ev = [], chip = (cls, txt) => ev.push(`<span class="tc-ev ${cls}">${txt}</span>`);
    if (m.goals_scored) chip('g', `${tt('هدف', 'Goal')}${m.goals_scored > 1 ? ` ×${m.goals_scored}` : ''}`);
    if (m.assists) chip('a', `${tt('صناعة', 'Assist')}${m.assists > 1 ? ` ×${m.assists}` : ''}`);
    if (m.clean_sheets && p.pos !== 'FWD') chip('cs', tt('شباك نظيفة', 'Clean sheet'));
    if (p.pos === 'GK' && m.saves) chip('sv', `${m.saves} ${tt('تصديات', 'saves')}`);
    if (m.penalties_saved) chip('cs', `${tt('صد جزاء', 'Pen saved')}${m.penalties_saved > 1 ? ` ×${m.penalties_saved}` : ''}`);
    if (m.bonus) chip('bn', `${tt('بونص', 'Bonus')} ${m.bonus}`);
    if (m.yellow_cards) chip('yc', tt('إنذار', 'Yellow'));
    if (m.red_cards) chip('rc', tt('طرد', 'Red'));
    if (m.own_goals) chip('rc', tt('هدف عكسي', 'Own goal'));
    if (m.penalties_missed) chip('rc', tt('أضاع جزاء', 'Pen missed'));
    const dcBar = th ? `<span class="tc-dcb ${hit ? 'hit' : ''}"><span class="tc-dct"><i style="--w:${Math.min(100, (dc / th) * 100)}%"></i></span><b class="num" dir="ltr">${dc}/${th}</b>${hit ? '<em>+2</em>' : ''}</span>` : '';
    return `<div class="tc-mr"><span class="tc-mo">${crest(tShort(m.opponent_team), 18)}<span><b>${esc(tShort(m.opponent_team))}</b><small>${m.was_home ? tt('ملعبه', 'H') : tt('خارج', 'A')} · ${tt('ج', 'GW')}${m.round}</small></span></span>
      <span class="tc-mc">${mode === 'dc' ? dcBar : ''}<span class="tc-me">${ev.join('')}<span class="tc-ev mn">${m.minutes} ${tt('دقيقة', 'min')}</span></span>${mode !== 'dc' && th && dc ? `<small class="tc-dcs ${hit ? 'hit' : ''}">${tt('مساهمات دفاعية', 'Defensive contributions')} ${dc}${hit ? ` · +2 ${tt('نقطة', 'pts')}` : ` ${tt('من', 'of')} ${th}`}</small>` : ''}</span>
      <b class="tc-mp ${m.total_points >= 6 ? 'hi' : m.total_points <= 1 ? 'lo' : ''}"><span class="num">${m.total_points}</span><small>${tt('نقطة', 'pts')}</small></b></div>`; }).join('')}</div>`;
}
function exp(key, p, mode, extra = '') {
  const on = OPEN.has(key);
  return on ? `<div class="tc-exp">${extra}${matchRows(p, mode)}<button class="tc-more" onclick="tcProf(${p.id})">${tt('كل تفاصيله', 'Full details')}</button></div>` : '';
}

/* ---------------- اللاعبين ---------------- */
function playersHTML() {
  const pl = ST.G.players.filter((p) => p.team === TID && (p.min > 0 || p.total > 0)), act = pl.filter((p) => p.min >= 270);
  const badge = {}, put = (p, k) => { if (p) (badge[p.id] = badge[p.id] || []).push(k); };
  put(act.filter((p) => p.pos === 'MID' || p.pos === 'FWD').sort((a, b) => (b.gls + b.ast) / b.min - (a.gls + a.ast) / a.min)[0], tt('أكثر مساهمة تهديفية لكل 90 (أهداف+صناعة)', 'Top G+A per 90'));
  put(act.filter((p) => p.pos === 'DEF' || p.pos === 'GK').sort((a, b) => b.total - a.total)[0], tt('أفضل خيار دفاعي (نقاط)', 'Best defender (pts)'));
  put(act.slice().sort((a, b) => b.total / b.price - a.total / a.price)[0], tt('أفضل قيمة (نقطة/مليون)', 'Best value (pts/£m)'));
  put(act.slice().sort((a, b) => b.form - a.form)[0], tt('أعلى فورمة', 'Best form'));
  const list = pl.filter((p) => PF === 'ALL' || p.pos === PF).sort((a, b) => b.total - a.total), mx = Math.max(1, ...list.map((p) => p.total));
  const dcHits = (p) => { if (!p.min || p.pos === 'GK') return ''; const h = sumOf(p.id); if (!h || (!h.length && p.dc)) return ''; const n = h.filter((m) => (m.defensive_contribution ?? 0) >= DCT(p.pos)).length; return ` (${tt('حصّل نقاطها', 'hit')} ${n} ${n === 1 ? tt('مرة', 'time') : tt('مرات', 'times')})`; };
  const key = (p) => `${p.pos === 'GK' ? `${tt('تصديات', 'Saves')} ${p.saves} · ${tt('شباك نظيفة', 'CS')} ${p.cs} · ${tt('استقبل', 'Conceded')} ${p.gc}` : p.pos === 'DEF' ? `${tt('مساهمات دفاعية', 'DefCon')} ${p.dc}${dcHits(p)} · ${tt('شباك نظيفة', 'CS')} ${p.cs} · ${tt('أهداف', 'G')} ${p.gls} · ${tt('صناعة', 'A')} ${p.ast}` : `${tt('أهداف', 'G')} ${p.gls} · ${tt('صناعة', 'A')} ${p.ast} · ${tt('مساهمات دفاعية', 'DefCon')} ${p.dc}${dcHits(p)}`} · ${tt('بونص', 'Bonus')} ${p.bonus} · ${tt('الدقائق', 'Minutes')} ${fmt(p.min)}`;
  return `<section class="tc-sec">
    <div class="tc-pf">${[['ALL', tt('الكل', 'All')], ['GK', tt('حراس', 'GK')], ['DEF', tt('دفاع', 'DEF')], ['MID', tt('وسط', 'MID')], ['FWD', tt('هجوم', 'FWD')]].map(([k, n]) => `<button class="${PF === k ? 'on' : ''}" onclick="tcPF('${k}')">${n}</button>`).join('')}</div>
    <div class="tc-fl">${list.map((p, i) => `<button onclick="tcOpen('p${p.id}')" style="--i:${i}"><span class="tc-fs">${pShirt(p)}</span><span class="tc-ft"><b>${esc(p.name)} <small>${posL(p.pos)} · ${p.price.toFixed(1)}م${p.cc ? ` <i class="${p.cc > 0 ? 'up' : 'down'}">${p.cc > 0 ? '▲' : '▼'}</i>` : ''} · ${p.own}%</small></b><small>${key(p)}</small><span class="tc-fb"><i style="--w:${(p.total / mx) * 100}%"></i></span>${badge[p.id] ? `<span class="tc-badges">${badge[p.id].map((b) => `<em>${b}</em>`).join('')}</span>` : ''}</span><b class="num tc-fp">${p.total}<small>${tt('نقطة', 'pts')}</small></b></button>${exp('p' + p.id, p, 'all')}`).join('')}</div>
  </section>`;
}

/* ---------------- الأهداف ---------------- */
let GSEL = null;
const HOW = () => ({ h: tt('رأسية', 'Header'), l: tt('يسرى', 'Left foot'), r: tt('يمنى', 'Right foot'), p: tt('جزاء', 'Penalty'), og: tt('عكسي', 'OG'), o: '' });
function gRow(g) {
  return `<button class="tc-gl" onclick="openMatchC(${g.f.id},${g.f.ev})"><span class="tc-gm num">${g.min != null ? `${g.min}′${g.ad ? `+${g.ad}` : ''}` : '—'}</span><span class="tc-gx"><b>${g.who ? esc(PM(g.who)?.name || '') : g.og ? `${tt('عكسي', 'OG')}${g.ogName ? ` · ${esc(g.ogName)}` : ''}` : esc(g.whoName || '—')}${g.ok && HOW()[g.how] ? ` <em>${HOW()[g.how]}</em>` : ''}</b><small>${crest(tShort(g.opp), 14)} ${tt('ضد', 'vs')} ${esc(tName(g.opp))} · ${tt('ج', 'GW')}${g.f.ev} · ${new Date(g.f.ko).toLocaleDateString('ar-IQ', { day: 'numeric', month: 'short' })}</small>${g.ast || g.astName ? `<small class="tc-as">🅰️ ${esc(g.ast ? PM(g.ast)?.name : g.astName)}</small>` : g.ok && !g.og ? `<small class="tc-as dim">${tt('بدون صانع', 'Unassisted')}</small>` : ''}</span></button>`;
}
function goalsHTML() {
  const { goals, pending } = goalsOf(TID), D = dna(TID);
  const sc = {}, as = {}; goals.forEach((g) => { if (g.who) (sc[g.who] = sc[g.who] || []).push(g); if (g.ast) (as[g.ast] = as[g.ast] || []).push(g); });
  const top = Object.entries(sc).sort((a, b) => b[1].length - a[1].length), topA = Object.entries(as).sort((a, b) => b[1].length - a[1].length);
  const mx = Math.max(1, ...D.bk), sel = GSEL && (sc[GSEL] || as[GSEL]) ? { g: sc[GSEL] || [], a: as[GSEL] || [] } : null;
  return `<section class="tc-sec">
    <div class="tc-hero"><div><b class="num">${D.gf}</b><small>${tt('هدف', 'goals')}</small></div><div><b class="num">${D.p ? n1(D.gf / D.p) : '—'}</b><small>${tt('بالمباراة', 'per game')}</small></div><div><b class="num">${goals.filter((g) => g.ast).length}</b><small>${tt('بصناعة', 'Assisted')}</small></div></div>
    ${pending.length ? `<p class="tc-note">${tt(`نجيب تفاصيل ${pending.length} مباريات (الدقيقة والصانع)…`, `Loading ${pending.length} matches…`)}</p>` : ''}
    <h3>${tt('الهدافين', 'Scorers')}<small>${tt('اضغط لكل أهدافه', 'tap for details')}</small></h3>
    <div class="tc-rank">${top.map(([id, l]) => { const k = 'g' + id, p = PM(+id); return `<div class="tc-ri${OPEN.has(k) ? ' open' : ''}"><button onclick="tcOpen('${k}')">${pShirt(p)}<b>${esc(p?.name || '')}</b><span class="num">${l.length}</span><i style="--w:${(l.length / top[0][1].length) * 100}%"></i><small>${tt('أهداف', 'goals')} · ${p.gls * ({ GK: 10, DEF: 6, MID: 5, FWD: 4 }[p.pos] || 4)} ${tt('نقطة من الأهداف', 'pts from goals')}</small></button>${OPEN.has(k) ? `<div class="tc-exp"><div class="tc-gls">${l.map(gRow).join('')}</div><h5>${tt('نقاطه مباراة بمباراة', 'Points by match')}</h5>${matchRows(p, 'all')}</div>` : ''}</div>`; }).join('') || `<p class="tc-note">${tt('ما سجّل بعد', 'No goals yet')}</p>`}</div>
    <h3>${tt('الصنّاع', 'Assisters')}</h3>
    <div class="tc-rank">${topA.map(([id, l]) => { const k = 'a' + id, p = PM(+id); return `<div class="tc-ri${OPEN.has(k) ? ' open' : ''}"><button onclick="tcOpen('${k}')">${pShirt(p)}<b>${esc(p?.name || '')}</b><span class="num">${l.length}</span><i style="--w:${(l.length / topA[0][1].length) * 100}%"></i><small>${tt('صناعات', 'assists')} · ${p.ast * 3} ${tt('نقطة من الصناعة', 'pts from assists')}</small></button>${OPEN.has(k) ? `<div class="tc-exp"><div class="tc-gls">${l.map(gRow).join('')}</div><h5>${tt('نقاطه مباراة بمباراة', 'Points by match')}</h5>${matchRows(p, 'all')}</div>` : ''}</div>`; }).join('') || `<p class="tc-note">—</p>`}</div>
    <h3>${tt('متى يسجّل الفريق', 'When they score')}</h3>
    <div class="tc-bk">${D.bk.map((v, i) => `<div><i style="--h:${(v / mx) * 100}%"><b class="num">${v}</b></i><small>${i * 15}–${i * 15 + 15}</small></div>`).join('')}</div>
    <div class="tc-split"><span>${tt('الشوط الأول', '1st half')} <b class="num">${D.h1[0]}</b></span><span>${tt('الشوط الثاني', '2nd half')} <b class="num">${D.h2[0]}</b></span></div>
    <h3>${tt('كل الأهداف', 'Every goal')}<small>${tt('الأحدث أول', 'newest first')}</small></h3>
    <div class="tc-gls">${goals.slice().reverse().map(gRow).join('')}</div>
  </section>`;
}

/* ---------------- الدفاع ---------------- */
function defHTML() {
  const D = dna(TID), seq = D.seq, mx = Math.max(1, ...seq.map((s) => s.ga));
  const pl = ST.G.players.filter((p) => p.team === TID && p.min > 0), dcL = pl.filter((p) => p.pos !== 'GK').sort((a, b) => b.dc - a.dc).slice(0, 8), mdc = Math.max(1, ...dcL.map((p) => p.dc));
  const gk = pl.filter((p) => p.pos === 'GK').sort((a, b) => b.min - a.min);
  return `<section class="tc-sec">
    <div class="tc-hero"><div><b class="num">${D.cs}</b><small>${tt('شباك نظيفة', 'Clean sheets')}</small></div><div><b class="num">${D.ga}</b><small>${tt('استقبل', 'Conceded')}</small></div><div><b class="num">${D.p ? n1(D.ga / D.p) : '—'}</b><small>${tt('بالمباراة', 'per game')}</small></div></div>
    <h3>${tt('اللي استقبله مباراة بمباراة', 'Conceded by match')}<small>${tt('الأخضر = شباك نظيفة', 'green = clean sheet')}</small></h3>
    <div class="tc-cs" dir="ltr">${seq.map((s, i) => `<button class="${s.ga ? '' : 'cs'}" style="--h:${s.ga ? (s.ga / mx) * 100 : 100}%;--i:${i}" onclick="openMatchC(${s.f.id},${s.f.ev})"><i><b class="num">${s.ga || '✓'}</b></i>${crest(tShort(s.opp), 16)}<small>${s.f.ev}</small></button>`).join('')}</div>
    <div class="tc-split"><span>${tt('بملعبه', 'Home')} <b class="num">${D.H.ga}</b> ${tt('بـ', 'in')} ${D.H.p}</span><span>${tt('خارج', 'Away')} <b class="num">${D.A.ga}</b> ${tt('بـ', 'in')} ${D.A.p}</span></div>
    <h3>${tt('المساهمات الدفاعية', 'Defensive contributions')}<small>${tt('مدافع 10 · وسط ومهاجم 12 = نقطتين', 'DEF 10 · MID/FWD 12 = 2 pts')}</small></h3>
    <div class="tc-rank">${dcL.map((p) => { const k = 'dc' + p.id, hits = (sumOf(p.id) || []).filter((m) => (m.defensive_contribution ?? 0) >= DCT(p.pos)).length; return `<div class="tc-ri${OPEN.has(k) ? ' open' : ''}"><button onclick="tcOpen('${k}')">${pShirt(p)}<b>${esc(p.name)}</b><span class="num">${p.dc}</span><i style="--w:${(p.dc / mdc) * 100}%"></i><small>${n1(p.dc90)} ${tt('لكل 90', '/90')}${SUM[p.id] ? ` · ${tt('وصل الحد', 'hit')} ${hits} ${tt('مرات', 'times')} = ${hits * 2} ${tt('نقطة', 'pts')}` : ''}</small></button>${exp(k, p, 'dc')}</div>`; }).join('')}</div>
    ${gk.length ? `<h3>${tt('الحراس', 'Goalkeepers')}</h3><div class="tc-fl">${gk.map((p) => `<button onclick="tcOpen('gk${p.id}')"><span class="tc-fs">${pShirt(p)}</span><span class="tc-ft"><b>${esc(p.name)}</b><small>${tt('تصديات', 'Saves')} ${p.saves} · ${tt('شباك نظيفة', 'CS')} ${p.cs} · ${tt('استقبل', 'Conceded')} ${p.gc} · ${tt('جزاء مصدود', 'Pens saved')} ${p.ps} · ${tt('بونص', 'Bonus')} ${p.bonus} · ${tt('الدقائق', 'Minutes')} ${fmt(p.min)}</small></span><b class="num tc-fp">${p.total}<small>${tt('نقطة', 'pts')}</small></b></button>${exp('gk' + p.id, p, 'all')}`).join('')}</div>` : ''}
  </section>`;
}

/* ---------------- المباريات الجاية ---------------- */
function nextHTML() {
  const G = ST.G, D = dna(TID), nx = G.fxList.filter((f) => !f.fin && !f.started && (f.h === TID || f.a === TID) && f.ev).slice(0, 6);
  const last5 = D.seq.slice(-5), gf5 = last5.reduce((a, s) => a + s.gf, 0), ga5 = last5.reduce((a, s) => a + s.ga, 0), cs5 = last5.filter((s) => !s.ga).length;
  return `<section class="tc-sec">
    <h3>${tt('آخر 5 مباريات', 'Last 5')}</h3>
    <div class="tc-form" dir="ltr">${last5.map((s) => `<button class="${s.r}" onclick="openMatchC(${s.f.id},${s.f.ev})">${crest(tShort(s.opp), 20)}<b class="num">${s.gf}-${s.ga}</b><small>${s.home ? tt('ملعبه', 'H') : tt('خارج', 'A')}</small></button>`).join('')}</div>
    <div class="tc-hero"><div><b class="num">${gf5}</b><small>${tt('سجّل بآخر 5', 'Scored (5)')}</small></div><div><b class="num">${ga5}</b><small>${tt('استقبل بآخر 5', 'Conceded (5)')}</small></div><div><b class="num">${cs5}</b><small>${tt('نظيفة بآخر 5', 'CS (5)')}</small></div></div>
    <h3>${tt('الجاية وصعوبتها', 'Upcoming & difficulty')}<small>${tt('1 سهلة · 5 صعبة', '1 easy · 5 hard')}</small></h3>
    <div class="tc-nx">${nx.map((f, i) => { const h = f.h === TID, o = h ? f.a : f.h, d = h ? f.hd : f.ad; return `<div style="--c:${fdrC(d)};--i:${i}"><span class="tc-nd num">${d}</span>${crest(tShort(o), 30)}<b>${esc(tName(o))}</b><small>${h ? tt('بملعبه', 'Home') : tt('خارج ملعبه', 'Away')} · ${tt('الجولة', 'GW')} ${f.ev}</small><small>${new Date(f.ko).toLocaleDateString('ar-IQ', { weekday: 'short', day: 'numeric', month: 'short' })}</small></div>`; }).join('') || `<p class="tc-note">—</p>`}</div>
  </section>`;
}

/* ---------------- ملف اللاعب (ينفتح من أي مكان بالقسم) ---------------- */
let PROF = null;
function profile(id, jersey, bench) {
  const p = PM(id); if (!p) return; PROF = id;
  const { goals } = goalsOf(p.team), mine = goals.filter((g) => g.who === p.id), ast = goals.filter((g) => g.ast === p.id);
  const nx = ST.G.fxList.filter((f) => !f.fin && !f.started && (f.h === p.team || f.a === p.team) && f.ev).slice(0, 5);
  openSheet(`<div class="tc-prof" style="--ka:${kit(p.team)[0]}">
    ${statCard(p, jersey, false)}
    ${bench ? `<p class="tc-note">${tt('كان على الدكة بآخر مباراة', 'Was on the bench last match')}</p>` : ''}
    <h4>${tt('نقاطه مباراة بمباراة', 'Points by match')}</h4><div id="tcPM">${matchRows(p, 'all')}</div>
    <h4>${tt('مبارياته الجاية', 'Next fixtures')}</h4>
    <div class="tc-next">${nx.map((f) => { const h = f.h === p.team, o = h ? f.a : f.h, d = h ? f.hd : f.ad; return `<div style="--c:${fdrC(d)}">${crest(tShort(o), 20)}<b>${esc(tShort(o))}</b><small>${h ? tt('ملعبه', 'H') : tt('خارج', 'A')}</small><i class="num">${d}</i></div>`; }).join('')}</div>
    ${mine.length ? `<h4>${tt('أهدافه', 'Goals')} (${mine.length})</h4><div class="tc-gls">${mine.map(gRow).join('')}</div>` : ''}
    ${ast.length ? `<h4>${tt('صناعاته', 'Assists')} (${ast.length})</h4><div class="tc-gls">${ast.map(gRow).join('')}</div>` : ''}
    <button class="btn tc-full" onclick="closeSheet();setTimeout(()=>openPlayer(${p.id}),200)">${tt('صفحته الكاملة', 'Full page')}</button>
  </div>`);
}

/* ---------------- الأوامر ---------------- */
window.tcPick = (on) => { pick = !!on; window.render(); };
window.tcQ = (v) => { q = v; const pos = document.getElementById('tcQ')?.selectionStart; window.render(); const i = document.getElementById('tcQ'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch {} } };
window.tcTeam = (id) => { TID = id; pick = false; q = ''; TAB = 'take'; GSEL = null; try { localStorage.setItem(LS, id); } catch {} window.render(); window.scrollTo(0, 0); };
window.tcTab = (k) => { TAB = k; window.render(); };
window.tcPF = (k) => { PF = k; window.render(); };
window.tcGsel = (k) => { GSEL = GSEL === k ? null : k; window.render(); };
window.tcProf = (id, j, b) => profile(id, j, b);
window.tcOpen = (k) => { OPEN.has(k) ? OPEN.delete(k) : OPEN.add(k); window.render(); };

export function afterTactical() { if (TAB === 'take') requestAnimationFrame(mount); }
