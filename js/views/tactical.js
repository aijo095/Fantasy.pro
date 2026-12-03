/* =========================================================
   الملعب التحليلي — TACTICAL ONE TAKE
   ---------------------------------------------------------
   مصادر البيانات (كلها موجودة أصلاً بالتطبيق، بدون قاعدة بيانات جديدة):
   • الفانتازي: اللاعبين، المراكز، الدقائق، الأهداف، الصناعات، xG وxA (Opta)، الشباك النظيفة،
     التصديات، المساهمات الدفاعية، البطاقات، النقاط، السعر، الملكية، المباريات الجاية وصعوبتها،
     وإحصائيات كل مباراة (منو سجّل ومنو صنع بكل مباراة).
   • ESPN (عبر /api/lineups الموجود): تشكيلة كل مباراة وخطتها، وكل هدف بدقيقته وطريقته وصانعه،
     والتسديدات حسب منطقتها المكتوبة بالتعليق (يسار/وسط/يمين × الست/الصندوق/خارجه)،
     وإحصائيات الفريقين (استحواذ، تسديدات، تمريرات ودقتها، عرضيات، ركنيات، قطع، اعتراض، تشتيت...).
   • غير متوفر من أي مصدر عندنا: إحداثيات دقيقة للتسديدات أو الأهداف، خرائط حرارية لتحرك
     اللاعبين، مسارات التمرير، الفرص الكبيرة، المراوغات، اللمسات داخل الصندوق، التقييمات،
     الجنسية والعمر. هذي ما تنرسم أبداً، وتنكتب بوضوح بقسم «مصادر البيانات».

   الكاميرا «لقطة وحدة»: حالة الكاميرا (x,y,zoom,tilt,rot) محسوبة بإحداثيات الملعب نفسها.
   المسار نقاط حقيقية (مكان كل لاعب، منطقة الخطر، مناطق الأهداف) والزمن t هو المتغير الوحيد:
   الإيقاف يجمّد t، والإكمال يكمل من نفس t، والسحب يحرّك الكاميرا يدوياً فوق نفس الإحداثيات.
========================================================= */
import { ST, PM, tShort, tName } from '../store.js';
import { tt, t } from '../i18n.js';
import { esc, crest, KITS, openSheet, fmt } from '../ui.js';
import { pShirt } from './common.js';
import { mapFPL, espnLines } from './live.js';
import { load as loadMX, progress as mxProg, matchOf } from '../club-intel.js';

const LS = 'fp_tac_team';
const PW = 68, PL = 105, PX = 10; // أبعاد الملعب بالمتر، وكل متر = 10 بكسل على اللوح
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let TID = null, TAB = 'take', LU = {}, eng = null, pick = false, q = '', LITE = false;
try { TID = +localStorage.getItem(LS) || null; LITE = localStorage.getItem('fp_tac_lite') === '1'; } catch {}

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
      if (rows?.length) return (LU[tid] = { src: 'espn', f, formation: sd.formation, rows: rows.map((r) => r.map((e) => ({ id: M[e.id] || null, name: e.short || e.last || e.name, jersey: e.jersey, pos: e.pos }))) });
    }
  }
  const pl = ST.G.players.filter((p) => p.team === tid && p.min > 0).sort((a, b) => b.min - a.min);
  const gk = pl.filter((p) => p.pos === 'GK').slice(0, 1), rest = pl.filter((p) => p.pos !== 'GK').slice(0, 10);
  const by = (pos) => rest.filter((p) => p.pos === pos);
  const rows = [gk, by('DEF'), by('MID'), by('FWD')].filter((r) => r.length).map((r) => r.map((p) => ({ id: p.id, name: p.name, jersey: '', pos: p.pos })));
  return (LU[tid] = { src: 'min', f: null, formation: rows.slice(1).map((r) => r.length).join('-'), rows });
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

/* ---------------- الواجهة ---------------- */
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const n1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toString());
const posL = (p) => ({ GK: tt('حارس', 'GK'), DEF: tt('مدافع', 'DEF'), MID: tt('وسط', 'MID'), FWD: tt('مهاجم', 'FWD') }[p] || p);
const fdrC = (d) => ['', '#1F8A52', '#3CB371', '#8E929B', '#E8742A', '#D9443F'][d] || '#8E929B';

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
  const [ka, kb] = kit(TID), tabs = [['take', tt('اللقطة', 'One take')], ['goals', tt('الأهداف', 'Goals')], ['threat', tt('الخطورة', 'Threat')], ['dna', tt('ملف الفريق', 'Team DNA')], ['fpl', tt('الفانتازي', 'Fantasy')], ['src', tt('مصادر البيانات', 'Data')]];
  loadMX(TID, () => { if (ST.view === 'tactical' && TAB !== 'take') window.render(); });
  return `<div class="tc-root" style="--ka:${ka};--kb:${kb}">
    <div class="tc-head"><button class="tc-club" onclick="tcPick(true)">${crest(tShort(TID), 34)}<span><b>${esc(tName(TID))}</b><small>${tt('غيّر الفريق', 'Change team')}</small></span></button>
      <div class="tc-tabs">${tabs.map(([k, n]) => `<button class="${TAB === k ? 'on' : ''}" onclick="tcTab('${k}')">${n}</button>`).join('')}</div></div>
    ${TAB === 'take' ? stageHTML() : TAB === 'goals' ? goalsHTML() : TAB === 'threat' ? threatHTML() : TAB === 'dna' ? dnaHTML() : TAB === 'fpl' ? fplHTML() : srcHTML()}
  </div>`;
}

/* ---------- المسرح (اللقطة الوحدة) ---------- */
function stageHTML() {
  return `<div class="tc-stage" id="tcStage" data-tid="${TID}">
    <div class="tc-sky"><i class="fl l"></i><i class="fl r"></i></div>
    <div class="tc-cam" id="tcCam"><div class="tc-plane" id="tcPlane" style="width:${PW * PX}px;height:${PL * PX}px">
      <svg class="tc-lines" viewBox="0 0 ${PW} ${PL}" aria-hidden="true"><g fill="none" stroke="rgba(255,255,255,.78)" stroke-width=".28">
        <rect x="1" y="1" width="${PW - 2}" height="${PL - 2}"/><line x1="1" y1="${PL / 2}" x2="${PW - 1}" y2="${PL / 2}"/><circle cx="${PW / 2}" cy="${PL / 2}" r="9.15"/>
        <rect x="${PW / 2 - 20.16}" y="1" width="40.32" height="16.5"/><rect x="${PW / 2 - 9.16}" y="1" width="18.32" height="5.5"/>
        <rect x="${PW / 2 - 20.16}" y="${PL - 17.5}" width="40.32" height="16.5"/><rect x="${PW / 2 - 9.16}" y="${PL - 6.5}" width="18.32" height="5.5"/>
        <path d="M${PW / 2 - 7.3} 17.5 A9.15 9.15 0 0 0 ${PW / 2 + 7.3} 17.5"/><path d="M${PW / 2 - 7.3} ${PL - 17.5} A9.15 9.15 0 0 1 ${PW / 2 + 7.3} ${PL - 17.5}"/>
        <rect x="${PW / 2 - 3.66}" y="-1" width="7.32" height="2"/></g><g fill="rgba(255,255,255,.85)"><circle cx="${PW / 2}" cy="${PL / 2}" r=".4"/><circle cx="${PW / 2}" cy="12" r=".35"/><circle cx="${PW / 2}" cy="${PL - 12}" r=".35"/></g></svg>
      <div class="tc-zones" id="tcZones"></div>
      <div class="tc-pl" id="tcPl"></div>
    </div></div>
    <div class="tc-vig"></div>
    <div class="tc-intro" id="tcIntro">${crest(tShort(TID), 76)}<b>${esc(tName(TID))}</b><small>${tt('موسم', 'Season')} ${seasonLbl()}</small></div>
    <div class="tc-cap" id="tcCap"></div>
    <div class="tc-ctl">
      <div class="tc-views">${[['top', tt('علوي', 'Top')], ['tac', tt('تكتيكي', 'Tactical')], ['p3', '3D'], ['att', tt('هجوم', 'Attack')], ['def', tt('دفاع', 'Defence')]].map(([k, n]) => `<button data-v="${k}" onclick="tcView('${k}')">${n}</button>`).join('')}</div>
      <div class="tc-bar"><button id="tcPlay" onclick="tcPlay()" aria-label="${tt('تشغيل/إيقاف', 'Play/Pause')}"><svg class="i"><use href="#i-play"/></svg></button>
        <button onclick="tcReplay()" aria-label="${tt('إعادة', 'Replay')}"><svg class="i"><use href="#i-refresh"/></svg></button>
        <input type="range" dir="ltr" id="tcScrub" min="0" max="1000" value="0" aria-label="${tt('مكان اللقطة', 'Timeline')}" oninput="tcScrub(this.value)">
        <button id="tcSpd" onclick="tcSpeed()">1×</button>
        <button onclick="tcSkip()" aria-label="${tt('تجاوز', 'Skip')}">${tt('تجاوز', 'Skip')}</button></div>
      <small class="tc-hint">${tt('اسحب الملعب للتحرك يدوياً · اضغط أي لاعب لملفه', 'Drag to move · tap a player for his profile')}</small>
    </div>
  </div>
  <div class="tc-below" id="tcBelow"></div>`;
}
const seasonLbl = () => { const y = new Date(ST.G.events[0]?.deadline || Date.now()).getFullYear(); return `${y}/${String(y + 1).slice(2)}`; };

/* ---------- محرّك الكاميرا ---------- */
const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const VIEWS = { top: { tilt: 0, z: 0.62, y: 52.5 }, tac: { tilt: 38, z: 0.7, y: 55 }, p3: { tilt: 58, z: 0.82, y: 58 }, att: { tilt: 52, z: 1.05, y: 26 }, def: { tilt: 52, z: 1.05, y: 80 } };

function placeXI(L) {
  const rows = L.rows, n = rows.length, P = [];
  rows.forEach((r, i) => { const y = n === 1 ? 52 : 97 - (i * (97 - 30)) / (n - 1); r.forEach((pl, j) => { const x = r.length === 1 ? PW / 2 : 9 + (j * (PW - 18)) / (r.length - 1); P.push({ ...pl, x, y, line: i }); }); });
  return P;
}
function buildPath(P, D) {
  const W = []; const push = (c, hold, kind = 'cam', ref = null) => W.push({ ...c, hold, kind, ref });
  push({ x: PW / 2, y: 54, z: 0.5, tilt: 62, rot: -14 }, 1.2, 'intro');
  push({ x: PW / 2, y: 70, z: 0.72, tilt: 50, rot: -6 }, 0.6);
  const lines = [...new Set(P.map((p) => p.line))];
  for (const li of lines) {
    const row = P.filter((p) => p.line === li);
    row.forEach((p, k) => push({ x: p.x, y: p.y + 4, z: 1.75, tilt: 55, rot: (k - (row.length - 1) / 2) * -4 }, 1.7, 'player', p));
    if (li !== lines[lines.length - 1]) push({ x: PW / 2, y: row[0].y - 6, z: 1.0, tilt: 50, rot: 0 }, 0.35, 'line');
  }
  push({ x: PW / 2, y: 18, z: 1.35, tilt: 60, rot: 0 }, 2.2, 'threat');
  push({ x: PW / 2, y: 9, z: 1.7, tilt: 40, rot: 0 }, 2.0, 'goals');
  push({ x: PW / 2, y: 52.5, z: 0.6, tilt: 30, rot: 0 }, 99, 'final');
  let tt0 = 0; W.forEach((w, i) => { w.t0 = tt0; const travel = i ? (w.kind === 'player' && W[i - 1].kind === 'player' ? 1.0 : 1.6) : 0; w.ta = tt0 + travel; w.t1 = w.ta + (w.kind === 'final' ? 0 : w.hold); tt0 = w.t1; });
  return { W, T: W[W.length - 1].ta };
}
function camAt(path, time) {
  const W = path.W; let i = W.findIndex((w) => time < w.t1); if (i < 0) i = W.length - 1;
  const w = W[i], p = W[Math.max(0, i - 1)];
  if (time < w.ta && i > 0) { const k = ease((time - w.t0) / (w.ta - w.t0)); return { x: lerp(p.x, w.x, k), y: lerp(p.y, w.y, k), z: lerp(p.z, w.z, k), tilt: lerp(p.tilt, w.tilt, k), rot: lerp(p.rot, w.rot, k), i, w }; }
  const drift = w.kind === 'final' ? 0 : Math.min(1, (time - w.ta) / Math.max(0.1, w.hold)); // دفع خفيف أثناء التوقف حتى ما تبين الكاميرا واقفة
  return { x: w.x, y: w.y - drift * 0.8, z: w.z * (1 + drift * 0.04), tilt: w.tilt, rot: w.rot, i, w, hold: true };
}

function mount() {
  const st = document.getElementById('tcStage'); if (!st || st._eng) return;
  const tid = +st.dataset.tid, plane = document.getElementById('tcPlane'), cam = document.getElementById('tcCam');
  const E = (st._eng = eng = { st, tid, t: 0, spd: 1, play: false, off: { x: 0, y: 0, z: 1 }, view: null, raf: 0, last: 0 });
  lineupOf(tid).then((L) => {
    if (!st.isConnected) return;
    const P = placeXI(L), D = dna(tid), G = goalsOf(tid);
    E.P = P; E.path = buildPath(P, D); E.L = L;
    const gp = {}; G.goals.forEach((g) => { if (g.who) gp[g.who] = (gp[g.who] || 0) + 1; });
    document.getElementById('tcPl').innerHTML = P.map((p, k) => { const pm = p.id ? PM(p.id) : null; return `<button class="tc-p" style="left:${p.x * PX}px;top:${p.y * PX}px;--d:${k * 60}ms" data-k="${k}" onclick="tcPlayer(${k})"><span class="tc-pb">${pm ? pShirt(pm, '', p.jersey) : `<i class="tc-dot">${esc(p.jersey || '')}</i>`}</span><span class="tc-pn">${esc(pm?.name || p.name)}</span>${pm ? `<span class="tc-pt"><b>${pm.total}</b>${gp[pm.id] ? `<em>⚽${gp[pm.id]}</em>` : ''}</span>` : ''}</button>`; }).join('');
    // مناطق الخطر من التسديدات والأهداف (حسب وصف التعليق) على نص الهجوم
    const Z = zonesSVG(D); document.getElementById('tcZones').innerHTML = Z;
    document.getElementById('tcBelow').innerHTML = belowHTML(L, D, P, G);
    const intro = document.getElementById('tcIntro');
    if (RM() || LITE) { intro.classList.add('gone'); setView('tac'); return; }
    setTimeout(() => intro.classList.add('gone'), 1400);
    setTimeout(() => { if (st.isConnected) toggle(true); }, 900);
    apply(camAt(E.path, 0));
  });
  // السحب اليدوي: يوقف اللقطة ويحرك الكاميرا فوق إحداثيات الملعب
  let drag = null;
  st.addEventListener('pointerdown', (e) => { if (e.target.closest('.tc-ctl,.tc-p')) return; drag = { x: e.clientX, y: e.clientY, ox: E.off.x, oy: E.off.y }; st.setPointerCapture?.(e.pointerId); });
  st.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 6 && E.play) toggle(false); const c = E.cur || { z: 1 }; const s = PX * c.z * E.off.z; E.off.x = drag.ox - dx / s; E.off.y = drag.oy - dy / s; render1(); });
  st.addEventListener('pointerup', () => { drag = null; });
  st.addEventListener('wheel', (e) => { e.preventDefault(); E.off.z = Math.max(0.5, Math.min(2.6, E.off.z * (e.deltaY < 0 ? 1.08 : 0.93))); render1(); }, { passive: false });
  let pinch = null;
  st.addEventListener('touchstart', (e) => { if (e.touches.length === 2) pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), z: E.off.z }; }, { passive: true });
  st.addEventListener('touchmove', (e) => { if (pinch && e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); E.off.z = Math.max(0.5, Math.min(2.6, pinch.z * d / pinch.d)); if (E.play) toggle(false); render1(); } }, { passive: true });
  st.addEventListener('touchend', () => { pinch = null; }, { passive: true });

  function apply(c) {
    E.cur = c;
    const W = st.clientWidth, H = st.clientHeight, z = c.z * E.off.z;
    const x = (c.x + E.off.x) * PX, y = (c.y + E.off.y) * PX;
    cam.style.transform = `translate3d(${W / 2}px,${H * 0.56}px,0) rotateX(${c.tilt}deg) rotateZ(${c.rot}deg) scale(${z}) translate3d(${-x}px,${-y}px,0)`;
    plane.style.setProperty('--tilt', c.tilt + 'deg'); plane.style.setProperty('--rot', c.rot + 'deg');
    // مؤثر الإضاءة يتبع الكاميرا (بارالاكس)
    st.style.setProperty('--px', ((c.x - PW / 2) / PW).toFixed(3)); st.style.setProperty('--py', ((c.y - PL / 2) / PL).toFixed(3));
    caption(c);
    const sc = document.getElementById('tcScrub'); if (sc && E.path) sc.value = Math.round((E.t / E.path.T) * 1000);
  }
  function render1() { if (E.path) apply(E.view ? E.view : camAt(E.path, E.t)); }
  function caption(c) {
    const cap = document.getElementById('tcCap'); if (!cap) return;
    const w = c.w; let html = '';
    if (c.hold && w?.kind === 'player' && w.ref) html = capPlayer(w.ref);
    else if (c.hold && w?.kind === 'threat') { const D = dna(E.tid); html = `<b>${tt('منطقة الخطر', 'Danger zone')}</b><span>${tt('تسديدات', 'Shots')} <i class="num">${D.shots || '—'}</i> · ${tt('على المرمى', 'On target')} <i class="num">${D.sot || '—'}</i> · xG <i class="num">${n1(D.xg)}</i></span>`; }
    else if (c.hold && w?.kind === 'goals') { const D = dna(E.tid); html = `<b>${tt('مناطق الأهداف', 'Where goals come from')}</b><span>${tt('أهداف', 'Goals')} <i class="num">${D.gf}</i> · ${tt('من داخل الصندوق', 'Inside the box')} <i class="num">${(D.glZ.bl || 0) + (D.glZ.bc || 0) + (D.glZ.br || 0) + (D.glZ.sl || 0) + (D.glZ.sc || 0) + (D.glZ.sr || 0)}</i> · ${tt('جزاء', 'Pens')} <i class="num">${D.glZ.pc || 0}</i></span>`; }
    else if (w?.kind === 'final' && c.hold) { const D = dna(E.tid); html = `<b>${esc(tName(E.tid))}</b><span>${D.w}${tt('ف', 'W')} ${D.d}${tt('ت', 'D')} ${D.l}${tt('خ', 'L')} · ${tt('أهداف', 'GF')} <i class="num">${D.gf}</i>–<i class="num">${D.ga}</i> · ${tt('شباك نظيفة', 'CS')} <i class="num">${D.cs}</i></span>`; }
    if (cap._h !== html) { cap._h = html; cap.classList.toggle('show', !!html); if (html) cap.innerHTML = html; }
    document.querySelectorAll('.tc-p').forEach((b) => b.classList.toggle('focus', !!(c.hold && w?.ref && +b.dataset.k === E.P.indexOf(w.ref))));
  }
  function frame(now) {
    E.raf = requestAnimationFrame(frame);
    if (!st.isConnected) { cancelAnimationFrame(E.raf); return; }
    const dt = Math.min(0.05, (now - (E.last || now)) / 1000); E.last = now;
    if (E.play && E.path) { E.t = Math.min(E.path.T, E.t + dt * E.spd); if (E.t >= E.path.T) toggle(false); }
    // الإزاحة اليدوية ترجع بهدوء لمن تشتغل اللقطة
    if (E.play) { E.off.x *= 0.92; E.off.y *= 0.92; E.off.z = 1 + (E.off.z - 1) * 0.92; }
    if (E.play || E.anim) render1();
  }
  E.raf = requestAnimationFrame(frame);
  function toggle(on) { E.play = on ?? !E.play; if (E.play) { E.view = null; if (E.path && E.t >= E.path.T) E.t = 0; } const b = document.getElementById('tcPlay'); if (b) b.innerHTML = `<svg class="i"><use href="#${E.play ? 'i-pause' : 'i-play'}"/></svg>`; st.classList.toggle('playing', E.play); render1(); }
  function setView(k) { const v = VIEWS[k]; if (!v || !E.path) return; toggle(false); const from = E.cur || camAt(E.path, E.t), to = { x: PW / 2, y: v.y, z: v.z, tilt: v.tilt, rot: 0 }; const t0 = performance.now(); E.off = { x: 0, y: 0, z: 1 }; E.anim = true; document.querySelectorAll('.tc-views button').forEach((b) => b.classList.toggle('on', b.dataset.v === k));
    const step = (n) => { const kk = Math.min(1, (n - t0) / 900), e = ease(kk); E.view = { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), z: lerp(from.z, to.z, e), tilt: lerp(from.tilt, to.tilt, e), rot: lerp(from.rot, to.rot, e) }; if (kk < 1) requestAnimationFrame(step); else E.anim = false; render1(); }; requestAnimationFrame(step); }
  E.toggle = toggle; E.setView = setView; E.render1 = render1;
}

function capPlayer(pl) {
  const p = pl.id ? PM(pl.id) : null; if (!p) return `<b>${esc(pl.name)}</b><span>${tt('ما لكينا هذا اللاعب بالفانتازي', 'Not found in FPL data')}</span>`;
  const att = p.pos === 'GK' ? `${tt('تصديات', 'Saves')} <i class="num">${p.saves}</i> · ${tt('شباك نظيفة', 'CS')} <i class="num">${p.cs}</i>` : p.pos === 'DEF' ? `${tt('شباك نظيفة', 'CS')} <i class="num">${p.cs}</i> · ${tt('مساهمات دفاعية', 'DefCon')} <i class="num">${p.dc}</i> · ${tt('أهداف', 'G')} <i class="num">${p.gls}</i>` : `${tt('أهداف', 'G')} <i class="num">${p.gls}</i> · ${tt('صناعة', 'A')} <i class="num">${p.ast}</i> · xGI <i class="num">${n1(p.xgi)}</i>`;
  return `<div class="tc-capp">${pShirt(p, '', pl.jersey)}<div><b>${esc(p.name)} <small>${posL(p.pos)}${pl.jersey ? ` · #${esc(pl.jersey)}` : ''}</small></b><span>${att}</span><span>${tt('نقاط', 'Pts')} <i class="num">${p.total}</i> · ${tt('دقائق', 'Min')} <i class="num">${fmt(p.min)}</i></span></div></div>`;
}

/* مناطق التسديد والأهداف على نص الهجوم (المناطق مكتوبة بالتعليق، مو إحداثيات) */
const ZR = { sl: [PW / 2 - 9.16, 1, 6.1, 5.5], sc: [PW / 2 - 3.06, 1, 6.12, 5.5], sr: [PW / 2 + 3.06, 1, 6.1, 5.5], bl: [PW / 2 - 20.16, 6.5, 11, 11], bc: [PW / 2 - 9.16, 6.5, 18.32, 11], br: [PW / 2 + 9.16, 6.5, 11, 11], ol: [5, 17.5, 15.2, 12], oc: [PW / 2 - 13.8, 17.5, 27.6, 12], or: [PW / 2 + 18.8, 17.5, 15.2, 12], pc: [PW / 2 - 2, 10, 4, 4] };
function zonesSVG(D) {
  const mx = Math.max(1, ...Object.values(D.shZ));
  return `<svg viewBox="0 0 ${PW} ${PL}" aria-hidden="true">${Object.entries(ZR).map(([k, [x, y, w, h]]) => { const s = D.shZ[k] || 0, g = D.glZ[k] || 0; if (!s && !g) return ''; return `<rect class="tc-z" x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2" style="--a:${(0.15 + 0.6 * (s / mx)).toFixed(2)}"/>${g ? `<text x="${x + w / 2}" y="${y + h / 2 + 1.2}" class="tc-zt">${g}</text>` : ''}`; }).join('')}</svg>`;
}

function belowHTML(L, D, P, G) {
  const src = L.src === 'espn' ? `${tt('تشكيلة آخر مباراة', 'Last match XI')}: ${tt('ضد', 'vs')} ${esc(tName(L.f.h === TID ? L.f.a : L.f.h))} · <span dir="ltr">${esc(L.formation || '')}</span>` : `${tt('ما توفرت تشكيلة رسمية، فهذي الأكثر دقائق بكل مركز', 'No official XI found — most minutes per position')} · <span dir="ltr">${esc(L.formation)}</span>`;
  return `<p class="tc-note">${src}</p>
    <div class="tc-kpis">${[[tt('مباريات', 'Played'), D.p], [tt('نقاط', 'Pts'), D.pts], [tt('أهداف', 'GF'), D.gf], [tt('استقبل', 'GA'), D.ga], [tt('شباك نظيفة', 'CS'), D.cs], ['xG', n1(D.xg)]].map(([l, v]) => `<div><b class="num">${v}</b><small>${l}</small></div>`).join('')}</div>
    ${!mxProg.running ? '' : `<p class="tc-note">${tt('نجيب تفاصيل المباريات من ESPN…', 'Loading match details…')} ${mxProg.done}/${mxProg.total}</p>`}`;
}

/* ---------- الأهداف ---------- */
let GSEL = null;
function goalsHTML() {
  const { goals, pending } = goalsOf(TID), D = dna(TID);
  const by = {}; goals.forEach((g) => { const k = g.who ? 'p' + g.who : g.og ? 'og' : 'n' + (g.whoName || '?'); (by[k] = by[k] || { k, id: g.who, name: g.who ? PM(g.who)?.name : g.og ? tt('أهداف عكسية للخصم', 'Opponent own goals') : g.whoName || tt('غير معروف', 'Unknown'), list: [] }).list.push(g); });
  const sc = Object.values(by).sort((a, b) => b.list.length - a.list.length);
  const HOW = { h: tt('رأسية', 'Header'), l: tt('بالقدم اليسرى', 'Left foot'), r: tt('بالقدم اليمنى', 'Right foot'), p: tt('ضربة جزاء', 'Penalty'), og: tt('عكسي', 'Own goal'), o: tt('أخرى', 'Other') };
  const AT = { k: tt('من ركنية', 'From a corner'), f: tt('من كرة ثابتة', 'Set piece'), x: tt('هجمة مرتدة', 'Fast break'), t: tt('تمريرة بينية', 'Through ball'), c: tt('عرضية', 'Cross'), hp: tt('تمريرة رأسية', 'Headed pass'), a: tt('لعب مفتوح', 'Open play') };
  const typeC = {}; goals.filter((g) => g.ok).forEach((g) => { const k = g.how === 'p' ? 'pen' : g.how === 'og' ? 'og' : g.at === 'k' || g.at === 'f' ? 'set' : 'open'; typeC[k] = (typeC[k] || 0) + 1; });
  const sel = GSEL && by[GSEL] ? by[GSEL] : null;
  const row = (g) => `<button class="tc-gl" onclick="openMatchC(${g.f.id},${g.f.ev})"><span class="tc-gm num">${g.min != null ? `${g.min}′${g.ad ? `+${g.ad}` : ''}` : '—'}</span><span class="tc-gx"><b>${g.who ? esc(PM(g.who)?.name || '') : g.og ? `${tt('عكسي', 'OG')}${g.ogName ? ` · ${esc(g.ogName)}` : ''}` : esc(g.whoName || '—')}</b><small>${crest(tShort(g.opp), 14)} ${tt('ضد', 'vs')} ${esc(tName(g.opp))} · ${new Date(g.f.ko).toLocaleDateString('ar-IQ', { day: 'numeric', month: 'short' })}${g.ast || g.astName ? ` · ${tt('صناعة', 'Assist')} ${esc(g.ast ? PM(g.ast)?.name : g.astName)}` : ''}</small></span><span class="tc-gt">${g.ok ? `${HOW[g.how] || ''}${g.at && AT[g.at] && g.how !== 'p' ? ` · ${AT[g.at]}` : ''}` : tt('التفاصيل بالطريق', 'Details loading')}</span></button>`;
  const mx = Math.max(1, ...D.bk);
  return `<section class="tc-sec"><div class="tc-big"><b class="num">${D.gf}</b><span>${tt('هدف هذا الموسم', 'goals this season')} · ${tt('بالمباراة', 'per game')} <i class="num">${D.p ? n1(D.gf / D.p) : '—'}</i></span></div>
    ${pending.length ? `<p class="tc-note">${tt(`تفاصيل ${pending.length} مباريات (الدقيقة والصانع) بعدها تنجاب من ESPN`, `${pending.length} matches still loading`)}</p>` : ''}
    <h3>${tt('توزيع الأهداف على الدقائق', 'Goals by minute')}</h3>
    <div class="tc-bk">${D.bk.map((v, i) => `<div><i style="--h:${(v / mx) * 100}%"><b class="num">${v}</b></i><small>${i * 15}–${i * 15 + 15}</small></div>`).join('')}</div>
    <div class="tc-split"><span>${tt('الشوط الأول', '1st half')} <b class="num">${D.h1[0]}</b></span><span>${tt('الشوط الثاني', '2nd half')} <b class="num">${D.h2[0]}</b></span></div>
    <h3>${tt('نوع الأهداف', 'Goal types')}</h3>
    <div class="tc-chips">${[['open', tt('لعب مفتوح', 'Open play')], ['set', tt('كرات ثابتة', 'Set pieces')], ['pen', tt('ضربات جزاء', 'Penalties')], ['og', tt('عكسية', 'Own goals')]].map(([k, n]) => `<span>${n} <b class="num">${typeC[k] || 0}</b></span>`).join('')}</div>
    <h3>${tt('الهدافين', 'Scorers')} <small>${tt('اضغط على لاعب لكل أهدافه', 'Tap for every goal')}</small></h3>
    <div class="tc-scorers">${sc.map((s) => `<button class="${GSEL === s.k ? 'on' : ''}" onclick="tcGsel('${s.k}')">${s.id ? pShirt(PM(s.id)) : '<i class="tc-dot">OG</i>'}<b>${esc(s.name || '')}</b><span class="num">${s.list.length}</span></button>`).join('')}</div>
    ${sel ? `<div class="tc-gls"><h4>${esc(sel.name)} · ${sel.list.length} ${tt('أهداف', 'goals')}</h4>${sel.list.map(row).join('')}</div>` : ''}
    <h3>${tt('كل الأهداف بالتسلسل', 'Season timeline')}</h3>
    <div class="tc-gls">${goals.slice().reverse().map(row).join('') || `<p class="tc-note">${tt('ما سجّل أهداف بعد', 'No goals yet')}</p>`}</div>
    <p class="tc-note">${tt('مواقع الأهداف الدقيقة (إحداثيات) ما يوفرها أي مصدر عندنا، فما نرسمها. المنطقة بقسم «الخطورة» مأخوذة من وصف التعليق.', 'Exact goal coordinates aren’t available from our sources, so we don’t draw them.')}</p></section>`;
}

/* ---------- الخطورة ---------- */
function threatHTML() {
  const D = dna(TID), conv = D.shots ? pct(D.gf, D.shots) : null;
  const pl = ST.G.players.filter((p) => p.team === TID && p.min > 0).sort((a, b) => b.xgi - a.xgi).slice(0, 8), mxg = Math.max(0.1, ...pl.map((p) => Math.max(p.xg + p.xa, p.gls + p.ast)));
  const zl = { s: tt('الست ياردات', 'Six-yard box'), b: tt('داخل الصندوق', 'In the box'), o: tt('خارج الصندوق', 'Outside the box'), p: tt('جزاء', 'Penalty') };
  const zs = ['s', 'b', 'o'].map((d) => [d, ['l', 'c', 'r'].reduce((a, s) => a + (D.shZ[d + s] || 0), 0), ['l', 'c', 'r'].reduce((a, s) => a + (D.glZ[d + s] || 0), 0)]);
  return `<section class="tc-sec">
    <div class="tc-kpis">${[[tt('أهداف', 'Goals'), D.gf], ['xG', n1(D.xg)], [tt('تسديدات', 'Shots'), D.shots || '—'], [tt('على المرمى', 'On target'), D.sot || '—'], [tt('تحويل الفرص', 'Conversion'), conv != null ? conv + '%' : '—'], [tt('أهداف/مباراة', 'Goals/game'), D.p ? n1(D.gf / D.p) : '—']].map(([l, v]) => `<div><b class="num">${v}</b><small>${l}</small></div>`).join('')}</div>
    <p class="tc-note">${tt(`التسديدات من ${D.nm} مباراة توفرت تفاصيلها من ESPN، وxG مجموع لاعبي الفريق من الفانتازي.`, `Shots from ${D.nm} matches with ESPN detail; xG is the FPL sum for the squad.`)}</p>
    <h3>${tt('من وين يسدد ويسجّل', 'Where they shoot & score')}</h3>
    <div class="tc-mini">${zonesSVG(D).replace('<svg viewBox="0 0 68 105"', `<svg viewBox="0 0 ${PW} 32"`)}<svg class="tc-mini-l" viewBox="0 0 ${PW} 32" aria-hidden="true"><g fill="none" stroke="rgba(255,255,255,.6)" stroke-width=".3"><rect x="${PW / 2 - 20.16}" y="1" width="40.32" height="16.5"/><rect x="${PW / 2 - 9.16}" y="1" width="18.32" height="5.5"/><line x1="1" y1="1" x2="${PW - 1}" y2="1"/></g></svg></div>
    <div class="tc-zrows">${zs.map(([d, s, g]) => `<div><span>${zl[d]}</span><i style="--w:${pct(s, D.shots || 1)}%"></i><b class="num">${s}</b><em>${g} ${tt('هدف', 'G')}</em></div>`).join('')}<div><span>${zl.p}</span><i style="--w:0%"></i><b class="num">${D.shZ.pc || 0}</b><em>${D.glZ.pc || 0} ${tt('هدف', 'G')}</em></div></div>
    <p class="tc-note">${tt('المناطق مأخوذة من نص التعليق (يسار/وسط/يمين × الست/الصندوق/خارجه)، مو إحداثيات دقيقة — فالخريطة تقريبية بالمناطق فقط.', 'Zones come from commentary text, not coordinates.')}</p>
    <h3>${tt('الأهداف مقابل المتوقع لكل لاعب', 'Actual vs expected (G+A)')}</h3>
    <div class="tc-xg">${pl.map((p) => `<button onclick="openPlayer(${p.id})"><span>${esc(p.name)}</span><div><i class="x" style="--w:${((p.xg + p.xa) / mxg) * 100}%"></i><i class="a" style="--w:${((p.gls + p.ast) / mxg) * 100}%"></i></div><b class="num">${p.gls + p.ast}<small>/${n1(p.xg + p.xa)}</small></b></button>`).join('')}</div>
    <div class="tc-key"><span><i class="a"></i>${tt('أهداف + صناعة', 'G + A')}</span><span><i class="x"></i>${tt('المتوقع xG + xA', 'xG + xA')}</span></div>
  </section>`;
}

/* ---------- ملف الفريق ---------- */
function dnaHTML() {
  const D = dna(TID), a = D.avg, seq = D.seq, mx = Math.max(1, ...seq.map((s) => Math.max(s.gf, s.ga)));
  const st = (l, v, u = '') => `<div><small>${l}</small><b class="num">${v == null ? '—' : n1(v) + u}</b></div>`;
  const last = (k) => { const s = seq.slice(-k); return s.length ? `${s.filter((x) => x.r === 'w').length}-${s.filter((x) => x.r === 'd').length}-${s.filter((x) => x.r === 'l').length}` : '—'; };
  return `<section class="tc-sec">
    <div class="tc-form" dir="ltr">${seq.slice(-10).map((s) => `<button class="${s.r}" onclick="openMatchC(${s.f.id},${s.f.ev})">${crest(tShort(s.opp), 18)}<b class="num">${s.gf}-${s.ga}</b></button>`).join('')}</div>
    <div class="tc-kpis">${[[tt('فوز', 'W'), D.w], [tt('تعادل', 'D'), D.d], [tt('خسارة', 'L'), D.l], [tt('فارق', 'GD'), (D.gf - D.ga > 0 ? '+' : '') + (D.gf - D.ga)], [tt('نسبة الفوز', 'Win %'), pct(D.w, D.p) + '%'], [tt('شباك نظيفة', 'CS'), D.cs]].map(([l, v]) => `<div><b class="num">${v}</b><small>${l}</small></div>`).join('')}</div>
    <h3>${tt('مباراة بمباراة', 'Match by match')}</h3>
    <div class="tc-mbm" dir="ltr">${seq.map((s, i) => `<button onclick="openMatchC(${s.f.id},${s.f.ev})" style="--i:${i}" title="${esc(tName(s.opp))} ${s.gf}-${s.ga}"><i class="f" style="--h:${(s.gf / mx) * 100}%"></i><i class="g" style="--h:${(s.ga / mx) * 100}%"></i><small>${s.f.ev}</small></button>`).join('')}</div>
    <div class="tc-key"><span><i class="a"></i>${tt('سجّل', 'Scored')}</span><span><i class="g"></i>${tt('استقبل', 'Conceded')}</span></div>
    <h3>${tt('بملعبه وخارجه', 'Home vs away')}</h3>
    <div class="tc-ha">${[['H', tt('بملعبه', 'Home')], ['A', tt('خارج ملعبه', 'Away')]].map(([k, n]) => { const V = D[k]; return `<div><b>${n}</b><span>${V.w}-${V.d}-${V.l}</span><small>${tt('أهداف', 'Goals')} ${V.gf}–${V.ga} · ${tt('نقاط/مباراة', 'PPG')} ${V.p ? n1((V.w * 3 + V.d) / V.p) : '—'}</small></div>`; }).join('')}</div>
    <div class="tc-split"><span>${tt('آخر 5', 'Last 5')} <b dir="ltr">${last(5)}</b></span><span>${tt('آخر 10', 'Last 10')} <b dir="ltr">${last(10)}</b></span><span>${tt('الشوط الأول', '1st half')} <b class="num">${D.h1[0]}–${D.h1[1]}</b></span><span>${tt('الثاني', '2nd half')} <b class="num">${D.h2[0]}–${D.h2[1]}</b></span></div>
    <h3>${tt('معدلات المباراة', 'Per-match averages')} <small>${tt(`من ${D.nS} مباراة (ESPN)`, `from ${D.nS} matches`)}</small></h3>
    <div class="tc-grid">${st(tt('استحواذ', 'Possession'), a('poss'), '%')}${st(tt('تسديدات', 'Shots'), a('sh'))}${st(tt('على المرمى', 'On target'), a('sot'))}${st(tt('دقة التمرير', 'Pass acc.'), a('pas') ? (a('pasA') / a('pas')) * 100 : null, '%')}${st(tt('عرضيات', 'Crosses'), a('crs'))}${st(tt('ركنيات', 'Corners'), a('cor'))}${st(tt('قطع ناجح', 'Tackles won'), a('tklA'))}${st(tt('اعتراضات', 'Interceptions'), a('int'))}${st(tt('تشتيت', 'Clearances'), a('clr'))}${st(tt('أخطاء', 'Fouls'), a('fou'))}${st(tt('تسلل', 'Offsides'), a('off'))}${st(tt('تصديات', 'Saves'), a('sav'))}</div>
  </section>`;
}

/* ---------- الفانتازي ---------- */
function fplHTML() {
  const pl = ST.G.players.filter((p) => p.team === TID), G = ST.G;
  const nx = G.fxList.filter((f) => !f.fin && !f.started && (f.h === TID || f.a === TID) && f.ev).slice(0, 4);
  const act = pl.filter((p) => p.min >= 270);
  const badge = {}, put = (p, k) => { if (p) (badge[p.id] = badge[p.id] || []).push(k); };
  put(act.filter((p) => p.pos === 'MID' || p.pos === 'FWD').sort((a, b) => b.xgi / b.min - a.xgi / a.min)[0], tt('أفضل خيار هجومي (xGI لكل 90)', 'Best attacking (xGI/90)'));
  put(act.filter((p) => p.pos === 'DEF' || p.pos === 'GK').sort((a, b) => b.total - a.total)[0], tt('أفضل خيار دفاعي (النقاط)', 'Best defensive (points)'));
  put(act.slice().sort((a, b) => b.total / b.price - a.total / a.price)[0], tt('أفضل قيمة (نقاط لكل مليون)', 'Best value (pts/£m)'));
  put(act.slice().sort((a, b) => b.form - a.form)[0], tt('الأعلى فورمة', 'Best form'));
  put(act.slice().sort((a, b) => b.threat - a.threat)[0], tt('الأكثر خطورة (Threat)', 'Most threatening'));
  const list = pl.filter((p) => p.min > 0).sort((a, b) => b.total - a.total);
  return `<section class="tc-sec">
    <h3>${tt('مبارياته الجاية', 'Next fixtures')}</h3>
    <div class="tc-next">${nx.map((f) => { const h = f.h === TID, o = h ? f.a : f.h, d = h ? f.hd : f.ad; return `<div style="--c:${fdrC(d)}">${crest(tShort(o), 24)}<b>${esc(tShort(o))}</b><small>${h ? tt('بملعبه', 'H') : tt('خارج', 'A')} · ${f.ev}</small><i>${d}</i></div>`; }).join('') || `<p class="tc-note">—</p>`}</div>
    <h3>${tt('اللاعبين للفانتازي', 'Players for FPL')} <small>${tt('كل وسم مكتوب أساسه', 'each badge shows its basis')}</small></h3>
    <div class="tc-fl">${list.map((p) => `<button onclick="openPlayer(${p.id})"><span class="tc-fs">${pShirt(p)}</span><span class="tc-ft"><b>${esc(p.name)} <small>${posL(p.pos)} · ${p.price.toFixed(1)}${p.cc ? ` <i class="${p.cc > 0 ? 'up' : 'down'}">${p.cc > 0 ? '▲' : '▼'}</i>` : ''}</small></b><small>${tt('نقاط', 'Pts')} ${p.total} · ${tt('معدل', 'PPG')} ${p.ppg} · ${tt('فورمة', 'Form')} ${p.form} · ${tt('ملكية', 'Own')} ${p.own}%</small>${badge[p.id] ? `<span class="tc-badges">${badge[p.id].map((b) => `<em>${b}</em>`).join('')}</span>` : ''}</span><b class="num tc-fp">${p.total}</b></button>`).join('')}</div>
    <p class="tc-note">${tt('الوسوم وصف لأرقام اللاعب (مو توصية شراء أو بيع لوحدها). اللاعبين اللي لعبوا أقل من 270 دقيقة ما ينحسبون بالوسوم.', 'Badges describe numbers, not buy/sell advice. Players under 270 min are excluded.')}</p>
  </section>`;
}

/* ---------- مصادر البيانات ---------- */
function srcHTML() {
  const ok = [[tt('الفانتازي (رسمي)', 'FPL (official)'), tt('اللاعبين، المراكز، الدقائق، المشاركات الأساسية، الأهداف، الصناعات، xG وxA وxGI (Opta)، التهديد والإبداع، الشباك النظيفة، المستقبلة، التصديات، المساهمات الدفاعية، البطاقات، النقاط، السعر وتغيره، الملكية، المباريات الجاية وصعوبتها، ومنو سجّل ومنو صنع بكل مباراة.', 'Players, minutes, starts, G/A, xG/xA/xGI, threat & creativity, CS, saves, defensive contributions, cards, points, price, ownership, fixtures & FDR, per-match scorers/assisters.')],
    ['ESPN', tt('تشكيلة كل مباراة وخطتها، كل هدف بدقيقته وطريقته وصانعه، التسديدات حسب المنطقة المكتوبة بالتعليق، وإحصائيات الفريقين (استحواذ، تسديدات، تمريرات ودقتها، عرضيات، ركنيات، قطع، اعتراض، تشتيت، أخطاء).', 'Lineups & formation, every goal with minute/type/assist, shots by commentary zone, team stats.')]];
  const no = [tt('إحداثيات دقيقة للتسديدات والأهداف', 'Exact shot/goal coordinates'), tt('خرائط حرارية لتحرك اللاعبين ومسارات التمرير', 'Player heatmaps & pass maps'), tt('الفرص الكبيرة والتمريرات المفتاحية للاعب', 'Big chances & key passes per player'), tt('المراوغات واللمسات داخل الصندوق والكرات الهوائية', 'Dribbles, touches in box, aerials'), tt('تسديدات كل لاعب لوحده', 'Shots per player'), tt('xGA (المتوقع ضد الفريق)', 'xGA'), tt('تقييمات اللاعبين، الجنسية، العمر', 'Ratings, nationality, age')];
  return `<section class="tc-sec"><h3>${tt('شنو نعرض ومن وين', 'What we show & where from')}</h3>
    ${ok.map(([n, d]) => `<div class="tc-src ok"><b>${n}</b><p>${d}</p></div>`).join('')}
    <h3>${tt('غير متوفر — فما نرسمه', 'Not available — so not drawn')}</h3>
    <div class="tc-src no"><ul>${no.map((x) => `<li>${x}</li>`).join('')}</ul></div>
    <p class="tc-note">${tt('تفاصيل المباريات المنتهية تنحفظ بجهازك، فما تنطلب مرة ثانية. آخر تحديث للفانتازي:', 'Finished-match details are cached on your device. FPL last updated:')} ${new Date(ST.G.fetchedAt).toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}</p>
    <label class="tc-lite"><input type="checkbox" ${LITE ? 'checked' : ''} onchange="tcLite(this.checked)"> ${tt('وضع خفيف (بدون جولة كاميرا) للأجهزة الضعيفة', 'Lite mode (no camera tour)')}</label></section>`;
}

/* ---------- الأوامر ---------- */
window.tcPick = (on) => { pick = !!on; window.render(); };
window.tcQ = (v) => { q = v; const pos = document.getElementById('tcQ')?.selectionStart; window.render(); const i = document.getElementById('tcQ'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch {} } };
window.tcTeam = (id) => { TID = id; pick = false; q = ''; TAB = 'take'; GSEL = null; try { localStorage.setItem(LS, id); } catch {} window.render(); window.scrollTo(0, 0); };
window.tcTab = (k) => { TAB = k; window.render(); };
window.tcGsel = (k) => { GSEL = GSEL === k ? null : k; window.render(); };
window.tcLite = (v) => { LITE = v; try { localStorage.setItem('fp_tac_lite', v ? '1' : '0'); } catch {} };
window.tcPlay = () => eng?.toggle();
window.tcReplay = () => { if (!eng) return; eng.t = 0; eng.off = { x: 0, y: 0, z: 1 }; eng.toggle(true); };
window.tcSkip = () => { if (!eng?.path) return; eng.t = eng.path.T; eng.toggle(false); };
window.tcScrub = (v) => { if (!eng?.path) return; if (eng.play) eng.toggle(false); eng.view = null; eng.t = (v / 1000) * eng.path.T; eng.render1(); };
window.tcSpeed = () => { if (!eng) return; const S = [0.5, 1, 1.5, 2]; eng.spd = S[(S.indexOf(eng.spd) + 1) % S.length]; const b = document.getElementById('tcSpd'); if (b) b.textContent = eng.spd + '×'; };
window.tcView = (k) => eng?.setView(k);
window.tcPlayer = (k) => {
  if (!eng?.P) return; const pl = eng.P[k]; if (eng.play) eng.toggle(false);
  const p = pl.id ? PM(pl.id) : null; if (!p) return;
  const { goals } = goalsOf(TID), mine = goals.filter((g) => g.who === p.id), ast = goals.filter((g) => g.ast === p.id);
  const nx = ST.G.fxList.filter((f) => !f.fin && !f.started && (f.h === p.team || f.a === p.team) && f.ev).slice(0, 4);
  const s = (l, v) => `<div><b class="num">${v}</b><small>${l}</small></div>`;
  const gl = (g, lbl) => `<button class="tc-gl" onclick="closeSheet();setTimeout(()=>openMatchC(${g.f.id},${g.f.ev}),200)"><span class="tc-gm num">${g.min != null ? `${g.min}′` : '—'}</span><span class="tc-gx"><b>${tt('ضد', 'vs')} ${esc(tName(g.opp))}</b><small>${new Date(g.f.ko).toLocaleDateString('ar-IQ', { day: 'numeric', month: 'short' })}${lbl ? ` · ${lbl}` : ''}</small></span></button>`;
  openSheet(`<div class="tc-prof" style="--ka:${kit(p.team)[0]}">
    <div class="tc-ph">${pShirt(p, '', pl.jersey)}<div><h3>${esc(p.full || p.name)}</h3><small>${posL(p.pos)}${pl.jersey ? ` · #${esc(pl.jersey)}` : ''} · ${esc(tName(p.team))}</small></div></div>
    <h4>${tt('المشاركة', 'Playing time')}</h4><div class="tc-grid">${s(tt('دقائق', 'Minutes'), fmt(p.min))}${s(tt('أساسي', 'Starts'), p.starts ?? '—')}${s(tt('دقائق/أساسي', 'Min/start'), p.starts ? Math.round(p.min / p.starts) : '—')}</div>
    <h4>${tt('هجوم', 'Attack')}</h4><div class="tc-grid">${s(tt('أهداف', 'Goals'), p.gls)}${s(tt('صناعة', 'Assists'), p.ast)}${s('xG', n1(p.xg))}${s('xA', n1(p.xa))}${s(tt('تهديد', 'Threat'), Math.round(p.threat))}${s(tt('إبداع', 'Creativity'), Math.round(p.creativity))}</div>
    <h4>${tt('دفاع', 'Defence')}</h4><div class="tc-grid">${s(tt('مساهمات دفاعية', 'DefCon'), p.dc)}${s(tt('شباك نظيفة', 'CS'), p.cs)}${s(tt('استقبل', 'Conceded'), p.gc)}${p.pos === 'GK' ? s(tt('تصديات', 'Saves'), p.saves) : ''}${s(tt('صفراء', 'Yellow'), p.yc)}${s(tt('حمراء', 'Red'), p.rc)}</div>
    <h4>${tt('الفانتازي', 'Fantasy')}</h4><div class="tc-grid">${s(tt('نقاط', 'Points'), p.total)}${s(tt('معدل', 'PPG'), p.ppg)}${s(tt('فورمة', 'Form'), p.form)}${s(tt('سعر', 'Price'), p.price.toFixed(1))}${s(tt('ملكية', 'Owned'), p.own + '%')}${s('BPS', p.bps)}</div>
    <div class="tc-next">${nx.map((f) => { const h = f.h === p.team, o = h ? f.a : f.h, d = h ? f.hd : f.ad; return `<div style="--c:${fdrC(d)}">${crest(tShort(o), 20)}<b>${esc(tShort(o))}</b><small>${f.ev}</small><i>${d}</i></div>`; }).join('')}</div>
    ${mine.length ? `<h4>${tt('أهدافه هدف هدف', 'Every goal')} (${mine.length})</h4>${mine.map((g) => gl(g, g.ast || g.astName ? `${tt('صناعة', 'Assist')} ${esc(g.ast ? PM(g.ast)?.name : g.astName)}` : '')).join('')}` : ''}
    ${ast.length ? `<h4>${tt('صناعاته', 'Assists')} (${ast.length})</h4>${ast.map((g) => gl(g, `${tt('سجّل', 'Scorer')} ${esc(g.who ? PM(g.who)?.name : g.whoName || '')}`)).join('')}` : ''}
    <button class="btn tc-full" onclick="closeSheet();setTimeout(()=>openPlayer(${p.id}),200)">${tt('ملفه الكامل بالتطبيق', 'Full player page')}</button>
  </div>`);
};

export function afterTactical() { if (TAB === 'take') requestAnimationFrame(mount); }
