/* =========================================================
   الملعب التحليلي — TACTICAL ONE TAKE (نسخة 2)
   ---------------------------------------------------------
   المخطط (كلّه مرتبط بالفانتازي):
   1) اللقطة: ملعب مرسوم بـ Canvas بإسقاط منظوري محسوب بالكود (مو CSS 3D) — الكاميرا حالة
      (x, y, ارتفاع، ميلان، دوران) على إحداثيات الملعب بالمتر، والزمن t هو المتغير الوحيد،
      فالإيقاف والإكمال من نفس النقطة. تمر على الحارس ← الدفاع ← الوسط ← الهجوم ← الدكة.
      اللاعبين علامات HTML بحجم ثابت فوق المسقط، وكل لاعب توقف عنده الكاميرا تطلع بطاقته
      بأرقام حسب مركزه ورسوم تنرسم (مقارنة بمعدل مركزه بالدوري).
   2) اللاعبين: ترتيب فانتازي حسب المركز مع وسوم مبنية على أرقام.
   3) الأهداف: كل هدف بدقيقته وصانعه وخصمه، والهدافين والصنّاع.
   4) الدفاع: الشباك النظيفة واللي استقبله مباراة بمباراة، والمساهمات الدفاعية والتصديات.
   5) المباريات الجاية: الصعوبة وشكل الفريق هجوماً ودفاعاً.
========================================================= */
import { ST, PM, tShort, tName } from '../store.js';
import { tt } from '../i18n.js';
import { esc, crest, KITS, openSheet, fmt } from '../ui.js';
import { pShirt } from './common.js';
import { mapFPL, espnLines } from './live.js';
import { load as loadMX, progress as mxProg, matchOf } from '../club-intel.js';

const LS = 'fp_tac_team';
const PW = 68, PL = 105;
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let TID = null, TAB = 'take', LU = {}, eng = null, pick = false, q = '', PF = 'ALL';
try { TID = +localStorage.getItem(LS) || null; } catch {}
/* ---------------- طبقة البيانات ---------------- */
const fin = (tid) => ST.G.fxList.filter((f) => f.fin && f.hs != null && (f.h === tid || f.a === tid)).sort((a, b) => new Date(a.ko) - new Date(b.ko));
const kit = (tid) => { const k = KITS[tShort(tid)] || {}; const ok = (c) => /^#[0-9a-f]{6}$/i.test(c || ''); const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };
  const c = [k.b, k.s, k.p2, k.t].filter(ok); const a = c.find((x) => lum(x) > 0.12 && lum(x) < 0.85) || c[0] || '#3CF5A0'; const b = c.find((x) => x !== a && lum(x) > 0.12) || '#FFFFFF'; return [a, b]; };
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').trim();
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
  const gk = pl.filter((p) => p.pos === 'GK').slice(0, 1), rest = pl.filter((p) => p.pos !== 'GK').slice(0, 10);
  const by = (pos) => rest.filter((p) => p.pos === pos);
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
  GK: [['saves', tt('تصديات', 'Saves')], ['cs', tt('شباك نظيفة', 'Clean sheets')], ['gc', tt('استقبل', 'Conceded'), true], ['bonus', tt('بونص', 'Bonus')]],
  DEF: [['dc', tt('مساهمات دفاعية', 'DefCon')], ['cs', tt('شباك نظيفة', 'Clean sheets')], ['gls', tt('أهداف', 'Goals')], ['ast', tt('صناعة', 'Assists')]],
  MID: [['gls', tt('أهداف', 'Goals')], ['ast', tt('صناعة', 'Assists')], ['xg', 'xG'], ['xa', 'xA']],
  FWD: [['gls', tt('أهداف', 'Goals')], ['ast', tt('صناعة', 'Assists')], ['xg', 'xG'], ['xa', 'xA']],
};
let AVG = null;
function posAvg() {
  if (AVG && AVG.at === ST.G.fetchedAt) return AVG;
  AVG = { at: ST.G.fetchedAt };
  for (const pos of ['GK', 'DEF', 'MID', 'FWD']) {
    const pl = ST.G.players.filter((p) => p.pos === pos && p.min >= 450), o = {};
    for (const k of ['saves', 'cs', 'gc', 'bonus', 'dc', 'gls', 'ast', 'xg', 'xa', 'total']) o[k] = pl.length ? pl.reduce((a, p) => a + p90(p[k] || 0, p.min), 0) / pl.length : 0;
    o.maxTotal = Math.max(1, ...pl.map((p) => p.total)); AVG[pos] = o;
  }
  return AVG;
}

/** بطاقة اللاعب بالأرقام حسب مركزه، وكل رقم مقارنة لكل 90 دقيقة بمعدل مركزه — الرسوم تنرسم بحركة */
function statCard(p, jersey, compact) {
  const A = posAvg()[p.pos], rows = STATS[p.pos] || STATS.MID, r = 26, c = 2 * Math.PI * r, share = Math.min(1, p.total / (A.maxTotal || 1));
  const bar = ([k, l, inv]) => { const v = p[k] || 0, me = p90(v, p.min), av = A[k] || 0, mx = Math.max(me, av, 0.0001), better = inv ? me <= av : me >= av;
    return `<div class="tc-sr"><span>${l}</span><b class="num">${k === 'xg' || k === 'xa' ? n1(v) : v}</b><div class="tc-sb"><i class="me ${better ? 'up' : ''}" style="--w:${(me / mx) * 100}%"></i><i class="av" style="--w:${(av / mx) * 100}%"></i></div><small>${n1(me)} / ${n1(av)}</small></div>`; };
  return `<div class="tc-card${compact ? ' compact' : ''}">
    <div class="tc-ch">${pShirt(p, '', jersey || '')}<div class="tc-cn"><b>${esc(p.name)}</b><small>${posL(p.pos)}${jersey ? ` · #${esc(jersey)}` : ''} · ${p.price.toFixed(1)}م · ${tt('ملكية', 'Own')} ${p.own}%</small></div>
      <div class="tc-ring"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${r}" class="tr"/><circle cx="32" cy="32" r="${r}" class="pr" style="--c:${c.toFixed(1)};--o:${(c * (1 - share)).toFixed(1)}"/></svg><b class="num">${p.total}</b><small>${tt('نقطة', 'pts')}</small></div></div>
    <div class="tc-meta"><span>${tt('دقائق', 'Min')} <b class="num">${fmt(p.min)}</b></span><span>${tt('أساسي', 'Starts')} <b class="num">${p.starts ?? '—'}</b></span><span>${tt('معدل', 'PPG')} <b class="num">${p.ppg}</b></span><span>${tt('فورمة', 'Form')} <b class="num">${p.form}</b></span></div>
    <div class="tc-srs">${rows.map(bar).join('')}</div>
    <div class="tc-leg"><span><i class="me"></i>${tt('لكل 90 دقيقة', 'Per 90')}</span><span><i class="av"></i>${tt(`معدل ${posL(p.pos)} بالدوري`, `League ${p.pos} avg`)}</span></div>
  </div>`;
}

/* ---------------- اختيار الفريق ---------------- */
function picker() {
  const teams = Object.values(ST.G.teams).filter((x) => !q || norm(x.name).includes(norm(q)) || tName(x.id).includes(q) || x.short.toLowerCase().includes(q.toLowerCase())).sort((a, b) => tName(a.id).localeCompare(tName(b.id), 'ar'));
  return `<div class="tc-pick">
    <div class="tc-pick-h"><h2>${tt('اختر فريق', 'Pick a team')}</h2>${TID ? `<button class="tc-ghost" onclick="tcPick(false)">${tt('رجوع', 'Back')}</button>` : ''}</div>
    <label class="tc-search"><svg class="i"><use href="#i-search"/></svg><input id="tcQ" value="${esc(q)}" placeholder="${tt('ابحث باسم الفريق…', 'Search team…')}" oninput="tcQ(this.value)" autocomplete="off"></label>
    <div class="tc-teams">${teams.map((x) => { const [a, b] = kit(x.id); return `<button class="tc-team${x.id === TID ? ' on' : ''}" style="--ka:${a};--kb:${b}" onclick="tcTeam(${x.id})">${crest(x.short, 40)}<b>${esc(tName(x.id))}</b><i></i></button>`; }).join('') || `<p class="tc-none">${tt('ماكو فريق بهالاسم', 'No team found')}</p>`}</div>
  </div>`;
}

export function vTactical() {
  if (!ST.G) return '';
  if (!TID || pick) return `<div class="tc-root">${picker()}</div>`;
  const [ka, kb] = kit(TID), tabs = [['take', tt('الملعب', 'Pitch')], ['players', tt('اللاعبين', 'Players')], ['goals', tt('الأهداف', 'Goals')], ['def', tt('الدفاع', 'Defence')], ['next', tt('الجاية', 'Fixtures')]];
  loadMX(TID, () => { if (ST.view === 'tactical' && (TAB === 'goals' || TAB === 'def')) window.render(); });
  return `<div class="tc-root" style="--ka:${ka};--kb:${kb}">
    <div class="tc-head"><button class="tc-club" onclick="tcPick(true)">${crest(tShort(TID), 34)}<span><b>${esc(tName(TID))}</b><small>${tt('غيّر الفريق', 'Change team')}</small></span><svg class="i tc-sw"><use href="#i-swap"/></svg></button>
      <div class="tc-tabs">${tabs.map(([k, n]) => `<button class="${TAB === k ? 'on' : ''}" onclick="tcTab('${k}')">${n}</button>`).join('')}</div></div>
    ${TAB === 'take' ? stageHTML() : TAB === 'players' ? playersHTML() : TAB === 'goals' ? goalsHTML() : TAB === 'def' ? defHTML() : nextHTML()}
  </div>`;
}

/* ---------------- المسرح ---------------- */
function stageHTML() {
  return `<div class="tc-stage" id="tcStage" data-tid="${TID}">
    <canvas class="tc-cv" id="tcCv"></canvas>
    <div class="tc-pl" id="tcPl"></div>
    <div class="tc-intro" id="tcIntro">${crest(tShort(TID), 76)}<b>${esc(tName(TID))}</b><small id="tcIntroS">${tt('نجهّز الملعب…', 'Setting up…')}</small></div>
    <div class="tc-top"><div class="tc-views">${[['top', tt('علوي', 'Top')], ['tac', tt('تكتيكي', 'Tactical')], ['p3', '3D'], ['att', tt('الهجوم', 'Attack')], ['def', tt('الدفاع', 'Defence')]].map(([k, n]) => `<button data-v="${k}" onclick="tcView('${k}')">${n}</button>`).join('')}</div></div>
    <div class="tc-cap" id="tcCap"></div>
    <div class="tc-bar"><button id="tcPlay" class="pri" onclick="tcPlay()" aria-label="${tt('تشغيل/إيقاف', 'Play/Pause')}"><svg class="i"><use href="#i-play"/></svg></button>
      <button onclick="tcReplay()" aria-label="${tt('إعادة', 'Replay')}"><svg class="i"><use href="#i-refresh"/></svg></button>
      <div class="tc-track"><input type="range" dir="ltr" id="tcScrub" min="0" max="1000" value="0" aria-label="${tt('مكان اللقطة', 'Timeline')}" oninput="tcScrub(this.value)"><small id="tcWhere"></small></div>
      <button id="tcSpd" onclick="tcSpeed()">1×</button>
      <button onclick="tcSkip()">${tt('تجاوز', 'Skip')}</button></div>
  </div>
  <p class="tc-note" id="tcSrc"></p>`;
}

/* إسقاط منظوري: نقطة على الملعب (متر) ← نقطة على الشاشة */
function project(cam, W, H, x, y, h = 0) {
  const dx = x - cam.x, dy = y - cam.y, cr = Math.cos(cam.rot), sr = Math.sin(cam.rot);
  const rx = dx * cr - dy * sr, ry = dx * sr + dy * cr, ct = Math.cos(cam.tilt), st = Math.sin(cam.tilt);
  const D = 70, Z = D - ry * st + h * ct * 0.0, f = D * cam.z * (W * 0.92 / PW);
  const zc = Math.max(8, Z);
  return { x: W / 2 + (f * rx) / zc, y: H * 0.46 + (f * (ry * ct - h * st)) / zc, s: D / zc };
}
const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2), RAD = Math.PI / 180;
const VIEWS = { top: { tilt: 0, z: 0.9, y: 52.5 }, tac: { tilt: 40, z: 1.0, y: 56 }, p3: { tilt: 60, z: 1.15, y: 60 }, att: { tilt: 55, z: 1.7, y: 30 }, def: { tilt: 55, z: 1.7, y: 80 } };

function placeXI(L) {
  const rows = L.rows, n = rows.length, P = [];
  rows.forEach((r, i) => { const y = n === 1 ? 52 : 96 - (i * (96 - 32)) / (n - 1); r.forEach((pl, j) => { const x = r.length === 1 ? PW / 2 : 10 + (j * (PW - 20)) / (r.length - 1); P.push({ ...pl, x, y, line: i }); }); });
  (L.bench || []).slice(0, 9).forEach((pl, j) => P.push({ ...pl, x: PW + 6, y: 36 + j * 4.2, line: 99, bench: true }));
  return P;
}
function buildPath(P) {
  const W = [], push = (c, hold, kind = 'cam', ref = null) => W.push({ ...c, hold, kind, ref });
  push({ x: PW / 2, y: 52, z: 0.85, tilt: 58, rot: -18 }, 0.8, 'intro');
  const XI = P.filter((p) => !p.bench), lines = [...new Set(XI.map((p) => p.line))];
  for (const li of lines) XI.filter((p) => p.line === li).forEach((p, k, row) => push({ x: p.x, y: p.y + 6.5, z: 2.4, tilt: 56, rot: (k - (row.length - 1) / 2) * -5 }, 2.2, 'player', p));
  const B = P.filter((p) => p.bench);
  if (B.length) { push({ x: PW + 2, y: 50, z: 1.6, tilt: 50, rot: 22 }, 0.4, 'bench0'); B.forEach((p) => push({ x: p.x - 1, y: p.y + 5, z: 2.6, tilt: 52, rot: 24 }, 1.8, 'player', p)); }
  push({ x: PW / 2, y: 52.5, z: 0.95, tilt: 35, rot: 0 }, 99, 'final');
  let t0 = 0; W.forEach((w, i) => { w.t0 = t0; const pv = W[i - 1]; const dist = pv ? Math.hypot(w.x - pv.x, w.y - pv.y) : 0; const travel = i ? Math.min(2.2, 0.8 + dist / 22) : 0; w.ta = t0 + travel; w.t1 = w.ta + (w.kind === 'final' ? 0 : w.hold); t0 = w.t1; });
  return { W, T: W[W.length - 1].ta };
}
/* مسار ناعم: Catmull-Rom بين النقاط حتى ما تتوقف الكاميرا بشكل حاد */
function camAt(path, time) {
  const W = path.W; let i = W.findIndex((w) => time < w.t1); if (i < 0) i = W.length - 1;
  const w = W[i], p = W[Math.max(0, i - 1)], pp = W[Math.max(0, i - 2)], nx = W[Math.min(W.length - 1, i + 1)];
  const cr = (a, b, c, d, k) => { const k2 = k * k, k3 = k2 * k; return 0.5 * (2 * b + (-a + c) * k + (2 * a - 5 * b + 4 * c - d) * k2 + (-a + 3 * b - 3 * c + d) * k3); };
  const K = ['x', 'y', 'z', 'tilt', 'rot'];
  if (time < w.ta && i > 0) { const k = ease((time - w.t0) / (w.ta - w.t0)); const o = { i, w }; K.forEach((key) => (o[key] = key === 'x' || key === 'y' ? cr(pp[key], p[key], w[key], nx[key], k) : lerp(p[key], w[key], k))); return o; }
  const dr = w.kind === 'final' ? 0 : Math.min(1, (time - w.ta) / Math.max(0.1, w.hold));
  return { x: w.x, y: w.y - dr * 0.6, z: w.z * (1 + dr * 0.035), tilt: w.tilt, rot: w.rot + dr * 1.2, i, w, hold: true };
}

function drawPitch(ctx, cam, W, H, ka) {
  ctx.clearRect(0, 0, W, H);
  // سماء الملعب: كشافات بلون النادي
  const g = ctx.createRadialGradient(W * 0.5, -H * 0.1, 10, W * 0.5, -H * 0.1, H * 1.1); g.addColorStop(0, ka + '55'); g.addColorStop(0.5, '#0B111088'); g.addColorStop(1, '#05070A'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const P = (x, y) => project(cam, W, H, x, y);
  const poly = (pts, fill) => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
  poly([P(-8, -6), P(PW + 14, -6), P(PW + 14, PL + 6), P(-8, PL + 6)], '#0F3A22');
  const N = 14; for (let i = 0; i < N; i++) { const y0 = (PL * i) / N, y1 = (PL * (i + 1)) / N; poly([P(0, y0), P(PW, y0), P(PW, y1), P(0, y1)], i % 2 ? '#1B6436' : '#1E6E3B'); }
  // إضاءة ناعمة وسط الملعب
  const c = P(PW / 2, PL / 2), gl = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, W * 0.9 * cam.z); gl.addColorStop(0, ka + '26'); gl.addColorStop(1, 'transparent'); ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,.82)'; ctx.lineWidth = Math.max(1, 1.6 * cam.z); ctx.lineJoin = 'round';
  const line = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => { const q = P(x, y); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.stroke(); };
  const rect = (x, y, w, h) => line([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]);
  const arc = (cx, cy, r, a0, a1) => { const pts = []; for (let k = 0; k <= 40; k++) { const a = a0 + ((a1 - a0) * k) / 40; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } line(pts); };
  rect(0, 0, PW, PL); line([[0, PL / 2], [PW, PL / 2]]); arc(PW / 2, PL / 2, 9.15, 0, Math.PI * 2);
  rect(PW / 2 - 20.16, 0, 40.32, 16.5); rect(PW / 2 - 9.16, 0, 18.32, 5.5); rect(PW / 2 - 20.16, PL - 16.5, 40.32, 16.5); rect(PW / 2 - 9.16, PL - 5.5, 18.32, 5.5);
  arc(PW / 2, 11, 9.15, 0.93, Math.PI - 0.93); arc(PW / 2, PL - 11, 9.15, Math.PI + 0.93, 2 * Math.PI - 0.93);
  rect(PW / 2 - 3.66, -2, 7.32, 2); rect(PW / 2 - 3.66, PL, 7.32, 2);
  // منطقة الدكة
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; rect(PW + 3, 33, 6, 40);
  const lb = P(PW + 6, 31.5); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = `700 ${Math.max(9, 11 * lb.s)}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(tt('الدكة', 'Bench'), lb.x, lb.y);
}

function mount() {
  const st = document.getElementById('tcStage'); if (!st || st._eng) return;
  const tid = +st.dataset.tid, cv = document.getElementById('tcCv'), ctx = cv.getContext('2d'), layer = document.getElementById('tcPl');
  const E = (st._eng = eng = { st, tid, t: 0, spd: 1, play: false, off: { x: 0, y: 0, z: 1 }, view: null, raf: 0, last: 0, dirty: true });
  const ka = kit(tid)[0];
  let W = 0, H = 0;
  const size = () => { const r = st.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); E.dirty = true; };
  size(); const ro = new ResizeObserver(size); ro.observe(st);
  lineupOf(tid).then((L) => {
    if (!st.isConnected) return;
    const P = placeXI(L); E.P = P; E.path = buildPath(P); E.L = L;
    layer.innerHTML = P.map((p, k) => { const pm = p.id ? PM(p.id) : null; return `<button class="tc-p${p.bench ? ' bench' : ''}" data-k="${k}" onclick="tcPlayer(${k})" style="--d:${k * 50}ms">${pm ? pShirt(pm, '', p.jersey || '') : `<i class="tc-dot">${esc(p.jersey || '')}</i>`}<span class="tc-pn">${esc(pm?.name || p.name)}</span>${pm ? `<span class="tc-pt num">${pm.total}</span>` : ''}</button>`; }).join('');
    E.els = [...layer.children];
    const src = document.getElementById('tcSrc');
    if (src) src.innerHTML = L.src === 'espn' ? `${tt('تشكيلة آخر مباراة', 'Last match XI')} ${tt('ضد', 'vs')} ${esc(tName(L.f.h === tid ? L.f.a : L.f.h))} · <span dir="ltr">${esc(L.formation || '')}</span> · ${tt('والدكة من نفس المباراة', 'bench from the same match')}` : `${tt('التشكيلة حسب الأكثر دقائق بكل مركز', 'XI by most minutes per position')} · <span dir="ltr">${esc(L.formation)}</span>`;
    const intro = document.getElementById('tcIntro');
    if (RM()) { intro.classList.add('gone'); setView('tac'); return; }
    document.getElementById('tcIntroS').textContent = tt('اضغط أي لاعب لتفاصيله', 'Tap any player for details');
    setTimeout(() => intro.classList.add('gone'), 1300);
    setTimeout(() => { if (st.isConnected) toggle(true); }, 1100);
    E.dirty = true;
  });
  // السحب اليدوي والتكبير
  let drag = null, pinch = null;
  st.addEventListener('pointerdown', (e) => { if (e.target.closest('.tc-bar,.tc-top,.tc-p,.tc-cap')) return; drag = { x: e.clientX, y: e.clientY, ox: E.off.x, oy: E.off.y, moved: false }; });
  addEventListener('pointermove', (e) => { if (!drag || pinch) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 6) return; drag.moved = true; if (E.play) toggle(false); const c = E.cur || { z: 1 }; const s = (W * 0.92 / PW) * c.z * E.off.z; E.off.x = drag.ox - dx / s; E.off.y = drag.oy - dy / s / Math.max(0.4, Math.cos((c.tilt || 0) * RAD)); E.dirty = true; });
  addEventListener('pointerup', () => { drag = null; });
  st.addEventListener('wheel', (e) => { e.preventDefault(); E.off.z = Math.max(0.6, Math.min(3, E.off.z * (e.deltaY < 0 ? 1.08 : 0.93))); E.dirty = true; }, { passive: false });
  st.addEventListener('touchstart', (e) => { if (e.touches.length === 2) pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), z: E.off.z }; }, { passive: true });
  st.addEventListener('touchmove', (e) => { if (pinch && e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); E.off.z = Math.max(0.6, Math.min(3, (pinch.z * d) / pinch.d)); if (E.play) toggle(false); E.dirty = true; } }, { passive: true });
  st.addEventListener('touchend', () => { pinch = null; }, { passive: true });

  function camNow() { const b = E.view || (E.path ? camAt(E.path, E.t) : { x: PW / 2, y: 52, z: 0.85, tilt: 58, rot: -18 }); return { ...b, x: b.x + E.off.x, y: b.y + E.off.y, z: b.z * E.off.z, tilt: b.tilt * RAD, rot: b.rot * RAD }; }
  function draw() {
    const c = camNow(); E.cur = { ...c, tilt: c.tilt / RAD };
    drawPitch(ctx, c, W, H, ka);
    if (E.P) {
      const order = E.P.map((p, k) => ({ k, q: project(c, W, H, p.x, p.y) })).sort((a, b) => a.q.s - b.q.s);
      const focusK = (() => { const b = E.view ? null : camAt(E.path, E.t); return b?.hold && b.w?.ref ? E.P.indexOf(b.w.ref) : -1; })();
      order.forEach(({ k, q }, z) => { const el = E.els[k]; if (!el) return; const s = Math.max(0.55, Math.min(1.25, 0.55 + q.s * 0.5)); const vis = q.x > -60 && q.x < W + 60 && q.y > -60 && q.y < H + 80; el.style.transform = `translate3d(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px,0) scale(${s.toFixed(3)})`; el.style.zIndex = 10 + z; el.style.visibility = vis ? '' : 'hidden'; el.classList.toggle('focus', k === focusK); });
      st.classList.toggle('touring', E.play);
      caption(focusK);
    }
    const sc = document.getElementById('tcScrub'); if (sc && E.path) sc.value = Math.round((E.t / E.path.T) * 1000);
    E.dirty = false;
  }
  let capK = -2;
  function caption(k) {
    const cap = document.getElementById('tcCap'), wh = document.getElementById('tcWhere'); if (!cap) return;
    const b = !E.view && E.path ? camAt(E.path, E.t) : null, kind = b?.w?.kind;
    if (wh) wh.textContent = kind === 'player' ? (b.w.ref.bench ? tt('الدكة', 'Bench') : [tt('الحارس', 'Goalkeeper'), tt('الدفاع', 'Defence'), tt('الوسط', 'Midfield'), tt('الوسط', 'Midfield'), tt('الهجوم', 'Attack')][Math.min(4, b.w.ref.line === 0 ? 0 : b.w.ref.line === E.L.rows.length - 1 ? 4 : b.w.ref.line === 1 ? 1 : 2)]) : kind === 'final' ? tt('الصورة الكاملة', 'Full picture') : '';
    const key = k >= 0 ? k : kind === 'final' && b?.hold ? -9 : -1;
    if (key === capK) return; capK = key;
    if (k >= 0) { const pl = E.P[k], p = pl.id ? PM(pl.id) : null; if (p) { cap.innerHTML = statCard(p, pl.jersey, true) + (pl.bench ? `<em class="tc-bt">${tt('على الدكة بآخر مباراة', 'On the bench last match')}</em>` : ''); cap.className = 'tc-cap show'; return; } }
    if (key === -9) { const D = dna(E.tid); cap.innerHTML = `<div class="tc-sum"><b>${esc(tName(E.tid))}</b><div>${[[tt('نقاط', 'Pts'), D.pts], [tt('أهداف', 'GF'), D.gf], [tt('استقبل', 'GA'), D.ga], [tt('شباك نظيفة', 'CS'), D.cs]].map(([l, v]) => `<span><b class="num">${v}</b><small>${l}</small></span>`).join('')}</div></div>`; cap.className = 'tc-cap show'; return; }
    cap.className = 'tc-cap';
  }
  function frame(now) {
    if (!st.isConnected) { cancelAnimationFrame(E.raf); ro.disconnect(); return; }
    E.raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (E.last || now)) / 1000); E.last = now;
    if (E.play && E.path) { E.t = Math.min(E.path.T, E.t + dt * E.spd); if (E.t >= E.path.T) toggle(false); E.off.x *= 0.9; E.off.y *= 0.9; E.off.z = 1 + (E.off.z - 1) * 0.9; E.dirty = true; }
    if (E.dirty || E.anim) draw();
  }
  E.raf = requestAnimationFrame(frame);
  function toggle(on) { E.play = on ?? !E.play; if (E.play) { E.view = null; if (E.path && E.t >= E.path.T) E.t = 0; } const b = document.getElementById('tcPlay'); if (b) b.innerHTML = `<svg class="i"><use href="#${E.play ? 'i-pause' : 'i-play'}"/></svg>`; E.dirty = true; }
  function setView(k) { const v = VIEWS[k]; if (!v || !E.path) return; toggle(false); const from = E.cur ? { ...E.cur } : camAt(E.path, E.t), to = { x: PW / 2, y: v.y, z: v.z, tilt: v.tilt, rot: 0 }; E.off = { x: 0, y: 0, z: 1 }; const t0 = performance.now(); E.anim = true; document.querySelectorAll('.tc-views button').forEach((b) => b.classList.toggle('on', b.dataset.v === k));
    const step = (n) => { const kk = Math.min(1, (n - t0) / 900), e = ease(kk); E.view = { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), z: lerp(from.z, to.z, e), tilt: lerp(from.tilt, to.tilt, e), rot: lerp(from.rot / (Math.abs(from.rot) > 7 ? RAD : 1), 0, e) }; if (kk < 1) requestAnimationFrame(step); else E.anim = false; E.dirty = true; }; requestAnimationFrame(step); }
  E.toggle = toggle; E.setView = setView; E.mark = () => (E.dirty = true);
}

/* ---------------- اللاعبين ---------------- */
function playersHTML() {
  const pl = ST.G.players.filter((p) => p.team === TID && (p.min > 0 || p.total > 0)), act = pl.filter((p) => p.min >= 270);
  const badge = {}, put = (p, k) => { if (p) (badge[p.id] = badge[p.id] || []).push(k); };
  put(act.filter((p) => p.pos === 'MID' || p.pos === 'FWD').sort((a, b) => b.xgi / b.min - a.xgi / a.min)[0], tt('أعلى خطورة لكل 90 (xGI)', 'Top xGI/90'));
  put(act.filter((p) => p.pos === 'DEF' || p.pos === 'GK').sort((a, b) => b.total - a.total)[0], tt('أفضل خيار دفاعي (نقاط)', 'Best defender (pts)'));
  put(act.slice().sort((a, b) => b.total / b.price - a.total / a.price)[0], tt('أفضل قيمة (نقطة/مليون)', 'Best value (pts/£m)'));
  put(act.slice().sort((a, b) => b.form - a.form)[0], tt('أعلى فورمة', 'Best form'));
  const list = pl.filter((p) => PF === 'ALL' || p.pos === PF).sort((a, b) => b.total - a.total), mx = Math.max(1, ...list.map((p) => p.total));
  const key = (p) => p.pos === 'GK' ? `${tt('تصديات', 'Sv')} ${p.saves} · ${tt('نظيفة', 'CS')} ${p.cs} · ${tt('استقبل', 'GC')} ${p.gc}` : p.pos === 'DEF' ? `${tt('دفاعية', 'DC')} ${p.dc} · ${tt('نظيفة', 'CS')} ${p.cs} · ${tt('أهداف', 'G')} ${p.gls} · ${tt('صناعة', 'A')} ${p.ast}` : `${tt('أهداف', 'G')} ${p.gls} · ${tt('صناعة', 'A')} ${p.ast} · xG ${n1(p.xg)} · xA ${n1(p.xa)}`;
  return `<section class="tc-sec">
    <div class="tc-pf">${[['ALL', tt('الكل', 'All')], ['GK', tt('حراس', 'GK')], ['DEF', tt('دفاع', 'DEF')], ['MID', tt('وسط', 'MID')], ['FWD', tt('هجوم', 'FWD')]].map(([k, n]) => `<button class="${PF === k ? 'on' : ''}" onclick="tcPF('${k}')">${n}</button>`).join('')}</div>
    <div class="tc-fl">${list.map((p, i) => `<button onclick="tcProf(${p.id})" style="--i:${i}"><span class="tc-fs">${pShirt(p)}</span><span class="tc-ft"><b>${esc(p.name)} <small>${posL(p.pos)} · ${p.price.toFixed(1)}م${p.cc ? ` <i class="${p.cc > 0 ? 'up' : 'down'}">${p.cc > 0 ? '▲' : '▼'}</i>` : ''} · ${p.own}%</small></b><small>${key(p)} · ${fmt(p.min)}′</small><span class="tc-fb"><i style="--w:${(p.total / mx) * 100}%"></i></span>${badge[p.id] ? `<span class="tc-badges">${badge[p.id].map((b) => `<em>${b}</em>`).join('')}</span>` : ''}</span><b class="num tc-fp">${p.total}<small>${tt('نقطة', 'pts')}</small></b></button>`).join('')}</div>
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
    <div class="tc-hero"><div><b class="num">${D.gf}</b><small>${tt('هدف', 'goals')}</small></div><div><b class="num">${D.p ? n1(D.gf / D.p) : '—'}</b><small>${tt('بالمباراة', 'per game')}</small></div><div><b class="num">${n1(D.xg)}</b><small>${tt('xG اللاعبين', 'Squad xG')}</small></div></div>
    ${pending.length ? `<p class="tc-note">${tt(`نجيب تفاصيل ${pending.length} مباريات (الدقيقة والصانع)…`, `Loading ${pending.length} matches…`)}</p>` : ''}
    <h3>${tt('الهدافين', 'Scorers')}<small>${tt('اضغط لكل أهدافه', 'tap for details')}</small></h3>
    <div class="tc-rank">${top.map(([id, l]) => `<button class="${GSEL === id ? 'on' : ''}" onclick="tcGsel('${id}')">${pShirt(PM(+id))}<b>${esc(PM(+id)?.name || '')}</b><span class="num">${l.length}</span><i style="--w:${(l.length / top[0][1].length) * 100}%"></i></button>`).join('') || `<p class="tc-note">${tt('ما سجّل بعد', 'No goals yet')}</p>`}</div>
    <h3>${tt('الصنّاع', 'Assisters')}</h3>
    <div class="tc-rank">${topA.map(([id, l]) => `<button class="${GSEL === id ? 'on' : ''}" onclick="tcGsel('${id}')">${pShirt(PM(+id))}<b>${esc(PM(+id)?.name || '')}</b><span class="num">${l.length}</span><i style="--w:${(l.length / topA[0][1].length) * 100}%"></i></button>`).join('') || `<p class="tc-note">—</p>`}</div>
    ${sel ? `<div class="tc-gls"><h4>${esc(PM(+GSEL)?.name || '')}: ${sel.g.length} ${tt('أهداف', 'goals')} · ${sel.a.length} ${tt('صناعة', 'assists')}</h4>${sel.g.map(gRow).join('')}${sel.a.length ? `<h4>${tt('صناعاته', 'Assists')}</h4>${sel.a.map(gRow).join('')}` : ''}</div>` : ''}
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
  const pl = ST.G.players.filter((p) => p.team === TID && p.min > 0), dcL = pl.filter((p) => p.pos !== 'GK').sort((a, b) => b.dc - a.dc).slice(0, 6), mdc = Math.max(1, ...dcL.map((p) => p.dc));
  const gk = pl.filter((p) => p.pos === 'GK').sort((a, b) => b.min - a.min);
  return `<section class="tc-sec">
    <div class="tc-hero"><div><b class="num">${D.cs}</b><small>${tt('شباك نظيفة', 'Clean sheets')}</small></div><div><b class="num">${D.ga}</b><small>${tt('استقبل', 'Conceded')}</small></div><div><b class="num">${D.p ? n1(D.ga / D.p) : '—'}</b><small>${tt('بالمباراة', 'per game')}</small></div></div>
    <h3>${tt('اللي استقبله مباراة بمباراة', 'Conceded by match')}<small>${tt('الأخضر = شباك نظيفة', 'green = clean sheet')}</small></h3>
    <div class="tc-cs" dir="ltr">${seq.map((s, i) => `<button class="${s.ga ? '' : 'cs'}" style="--h:${s.ga ? (s.ga / mx) * 100 : 100}%;--i:${i}" onclick="openMatchC(${s.f.id},${s.f.ev})"><i><b class="num">${s.ga || '✓'}</b></i>${crest(tShort(s.opp), 16)}<small>${s.f.ev}</small></button>`).join('')}</div>
    <div class="tc-split"><span>${tt('بملعبه', 'Home')} <b class="num">${D.H.ga}</b> ${tt('بـ', 'in')} ${D.H.p}</span><span>${tt('خارج', 'Away')} <b class="num">${D.A.ga}</b> ${tt('بـ', 'in')} ${D.A.p}</span></div>
    <h3>${tt('المساهمات الدفاعية', 'Defensive contributions')}<small>${tt('مدافع 10 · وسط ومهاجم 12 = نقطتين', 'DEF 10 · MID/FWD 12 = 2 pts')}</small></h3>
    <div class="tc-rank">${dcL.map((p) => `<button onclick="tcProf(${p.id})">${pShirt(p)}<b>${esc(p.name)}</b><span class="num">${p.dc}</span><i style="--w:${(p.dc / mdc) * 100}%"></i><small>${n1(p.dc90)} ${tt('لكل 90', '/90')}</small></button>`).join('')}</div>
    ${gk.length ? `<h3>${tt('الحراس', 'Goalkeepers')}</h3><div class="tc-fl">${gk.map((p) => `<button onclick="tcProf(${p.id})"><span class="tc-fs">${pShirt(p)}</span><span class="tc-ft"><b>${esc(p.name)}</b><small>${tt('تصديات', 'Saves')} ${p.saves} · ${tt('نظيفة', 'CS')} ${p.cs} · ${tt('استقبل', 'GC')} ${p.gc} · ${tt('جزاء مصدود', 'Pens saved')} ${p.ps} · ${fmt(p.min)}′</small></span><b class="num tc-fp">${p.total}<small>${tt('نقطة', 'pts')}</small></b></button>`).join('')}</div>` : ''}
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
function profile(id, jersey, bench) {
  const p = PM(id); if (!p) return;
  const { goals } = goalsOf(p.team), mine = goals.filter((g) => g.who === p.id), ast = goals.filter((g) => g.ast === p.id);
  const nx = ST.G.fxList.filter((f) => !f.fin && !f.started && (f.h === p.team || f.a === p.team) && f.ev).slice(0, 5);
  openSheet(`<div class="tc-prof" style="--ka:${kit(p.team)[0]}">
    ${statCard(p, jersey, false)}
    ${bench ? `<p class="tc-note">${tt('كان على الدكة بآخر مباراة', 'Was on the bench last match')}</p>` : ''}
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
window.tcProf = (id) => profile(id);
window.tcPlay = () => eng?.toggle();
window.tcReplay = () => { if (!eng) return; eng.t = 0; eng.off = { x: 0, y: 0, z: 1 }; eng.toggle(true); };
window.tcSkip = () => { if (!eng?.path) return; eng.view = null; eng.t = eng.path.T; eng.toggle(false); };
window.tcScrub = (v) => { if (!eng?.path) return; if (eng.play) eng.toggle(false); eng.view = null; eng.t = (v / 1000) * eng.path.T; eng.mark(); };
window.tcSpeed = () => { if (!eng) return; const S = [0.5, 1, 1.5, 2]; eng.spd = S[(S.indexOf(eng.spd) + 1) % S.length]; const b = document.getElementById('tcSpd'); if (b) b.textContent = eng.spd + '×'; };
window.tcView = (k) => eng?.setView(k);
window.tcPlayer = (k) => { if (!eng?.P) return; const pl = eng.P[k]; if (eng.play) eng.toggle(false); if (pl.id) profile(pl.id, pl.jersey, pl.bench); };

export function afterTactical() { if (TAB === 'take') requestAnimationFrame(mount); }
