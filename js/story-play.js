/* =========================================================
   شرائح تفاعلية جديدة للمربع المتغير («موسمك»)
   كل شريحة إلها أزرار داخلها تبدّل محتواها بمكانها (بدون ما تطلع من المربع)،
   وتتبدّل شريحتين منها كل جولة حسب الدور، حتى كل جولة تطلع زوايا ثانية:
   - بديل ذكي: تختار لاعب من أضعف 3 بتشكيلتك ← أحسن بديل بنفس المركز ضمن ميزانيتك
   - شريط المباريات: مباريات أنديتك لـ 5 جولات بثلاث عدسات (صعوبة / فرص تسجيل / خطر على دفاعك)
   - توقّع كابتنك: تحدّي صغير قبل الإغلاق، ونتيجته تنحسب من نقاطه الحقيقية بعد الجولة
   - بصمة تشكيلتك: شكد تشبه الأغلبية، مع قائمتين (فريدين / الأكثر تملكاً)
   كل الأرقام حقيقية من بيانات الفانتازي، والتوقعات من نموذج التطبيق نفسه وتنكتب إنها توقع.
========================================================= */
import { ST, PM, tName, tShort } from './store.js';
import { tt } from './i18n.js';
import { esc } from './ui.js';
import { fixturesFor, xp } from './engine.js';
import { sellPrice10 } from './solver.js';
import { league as ciLeague } from './club-intel.js';
import { loadLive } from './fpl.js';

const SK = 'fp_sy_play';
const ld = () => { try { return JSON.parse(localStorage.getItem(SK)) || {}; } catch { return {}; } };
const sv = (o) => { try { localStorage.setItem(SK, JSON.stringify(o)); } catch {} };
export const SX = { swp: 0, tkr: 'fdr', dif: 'u' };
/* مكان المباراة تحت اسم الخصم: بيت وH = بأرضه، طائرة وA = برا. الرسم والحرف مرسومين سوية بنفس الارتفاع (0–10) حتى يبقون على خط واحد بأي خط أو جهاز */
const HA_H = '<path transform="translate(-1.18 -1.76) scale(.588)" d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/><path d="M15 0h2v4h3.6V0h2v10h-2V5.9H17V10h-2z"/>';
const HA_A = '<path transform="translate(.1 -1) scale(.5)" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/><path fill-rule="evenodd" d="M17.6 0h2.4l3.6 10h-2.2l-.75-2.2h-3.7L16.2 10H14zM18.8 2.4 17.55 6.1h2.5z"/>';
const HA = (home) => `<span class="ha ${home ? 'h' : 'a'}" role="img" aria-label="${home ? tt('بأرضه', 'Home') : tt('برا', 'Away')}"><svg viewBox="0 0 24 10" aria-hidden="true">${home ? HA_H : HA_A}</svg></span>`;
const N = (v) => `<bdi dir="ltr" class="num">${v}</bdi>`;
const r1 = (v) => Math.round(v * 10) / 10;
const xp3 = (p, g) => { let s = 0; for (let i = 0; i < 3; i++) if (g + i <= (ST.G.lastGW || 38)) s += xp(p, g + i); return r1(s); };
const chips = (key, opts) => `<div class="syp-ch" role="tablist">${opts.map(([v, l]) => `<button type="button" role="tab" data-sx="${key}:${v}" class="${String(SX[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;

/* 1) بديل ذكي */
function sSwap() {
  const g = ST.G.next, xi = (ST.plan?.xi || []).map(PM).filter(Boolean), sq = (ST.plan?.squad || []).map(PM).filter(Boolean);
  if (!g || xi.length < 11) return null;
  const weak = xi.filter((p) => p.pos !== 'GK').map((p) => ({ p, v: xp3(p, g) })).sort((a, b) => a.v - b.v).slice(0, 3);
  if (!weak.length) return null;
  const i = Math.min(+SX.swp || 0, weak.length - 1), W = weak[i], bank = ST.plan?.bank || 0, have = new Set(sq.map((p) => p.id));
  const budget = bank + sellPrice10(W.p.id) / 10;
  const alts = ST.G.players.filter((c) => c.pos === W.p.pos && !have.has(c.id) && c.st === 'a' && c.price <= budget + 1e-9 && sq.filter((q) => q.team === c.team && q.id !== W.p.id).length < 3)
    .map((c) => ({ c, v: xp3(c, g) })).sort((a, b) => b.v - a.v).slice(0, 2);
  const fx = (p) => { const xs = []; for (let k = 0; k < 3; k++) fixturesFor(p.team, g + k).forEach((f) => xs.push(`<i class="d${Math.min(5, Math.max(1, f.fdr || 3))}">${esc(tShort(f.opp))}${HA(f.home)}</i>`)); return `<span class="syp-fx">${xs.join('') || '—'}</span>`; };
  const row = (p, v, tag, up) => `<li><b>${esc(p.name)} <em>${esc(tag)}</em></b><span class="${up ? 'up' : ''}" dir="ltr">${v}</span><small>${tt(`${N(p.price.toFixed(1))}م · فورمة ${N(p.form)}`, `£${p.price.toFixed(1)}m · form ${p.form}`)}</small>${fx(p)}</li>`;
  const best = alts[0], gain = best ? r1(best.v - W.v) : 0;
  return { k: 'swp', col: 'var(--c-lav)', ic: 'swap', h: tt('بديل ذكي لتشكيلتك', 'Smart swap'), sub: tt('اختار لاعب من أضعف 3 عندك حسب توقع نقاطهم بالـ3 جولات الجاية', 'Pick one of your 3 weakest (next 3 GWs)'), to: "go('market')", toL: tt('السوق', 'Market'),
    body: `${chips('swp', weak.map((w, j) => [j, esc(w.p.name)]))}<ul class="sy-px syp-sw">${row(W.p, W.v, tt('عندك', 'yours'), false)}${alts.map((a) => row(a.c, a.v, tt('بديل', 'option'), a.v > W.v)).join('')}</ul>
      <p class="sy-note ${gain > 0 ? 'up' : ''}">${!best ? tt(`ما اكو بديل بنفس المركز ضمن ميزانيتك (${budget.toFixed(1)}م)`, `No option within £${budget.toFixed(1)}m`) : gain > 0 ? tt(`تبديله بـ ${esc(best.c.name)} يزيد توقعك ${N('+' + gain)} نقطة بالـ3 جولات. الميزانية ${N(budget.toFixed(1))}م (البنك + سعر بيعه)`, `+${gain} pts over 3 GWs`) : tt(`${esc(W.p.name)} يبقى أحسن من البدائل ضمن ميزانيتك، خلّيه`, `Keep him`)}</p>` };
}

/* 2) شريط المباريات بثلاث عدسات */
function sTicker() {
  const g = ST.G.next, sq = (ST.plan?.squad || []).map(PM).filter(Boolean); if (!g || !sq.length) return null;
  const T = ciLeague() || {}, lens = SX.tkr, n = Math.min(5, (ST.G.lastGW || 38) - g + 1); if (n < 2) return null;
  const cnt = {}; sq.forEach((p) => (cnt[p.team] = (cnt[p.team] || 0) + 1));
  const teams = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a]).slice(0, 6);
  const tm = Object.values(T).filter((A) => A.p >= 3);
  const lv = (f) => { // 1 سهل ← 5 صعب حسب العدسة
    if (lens === 'fdr' || !tm.length || !T[f.opp]?.p) return f.fdr || 3;
    const k = lens === 'att' ? 'ga' : 'gf', xs = tm.map((A) => A[k] / A.p).sort((a, b) => a - b), v = T[f.opp][k] / T[f.opp].p, q = xs.findIndex((x) => x >= v) / Math.max(1, xs.length - 1);
    return lens === 'att' ? 5 - Math.round(q * 4) : 1 + Math.round(q * 4);
  };
  const rows = teams.map((t) => { let s = 0, c = 0; const cells = []; for (let k = 0; k < n; k++) { const fs = fixturesFor(t, g + k); if (!fs.length) cells.push('<i class="d0">—</i>'); fs.forEach((f) => { const d = lv(f); s += d; c++; cells.push(`<i class="d${d}">${esc(tShort(f.opp))}${HA(f.home)}</i>`); }); } return { t, avg: c ? s / c : 9, cells }; });
  const best = [...rows].sort((a, b) => a.avg - b.avg)[0], worst = [...rows].sort((a, b) => b.avg - a.avg)[0];
  const L = { fdr: tt('صعوبة الفانتازي', 'FDR'), att: tt('فرص تسجيل', 'Attack'), def: tt('خطر على دفاعك', 'Defence') };
  const why = { fdr: tt('الألوان من تصنيف الفانتازي الرسمي للصعوبة', 'Official FDR colours'), att: tt('أخضر = الخصم يستقبل هواية أهداف (فرصة لمهاجميك)', 'Green = leaky opponent'), def: tt('أخضر = الخصم يسجّل قليل (فرصة شباك نظيفة)', 'Green = blunt opponent') };
  return { k: 'tkr', col: 'var(--c-mint)', ic: 'clock', h: tt(`مباريات أنديتك من الجولة ${g}`, `Your clubs from GW ${g}`), sub: why[lens], to: "go('team')", toL: tt('فريقي', 'My team'),
    body: `${chips('tkr', Object.entries(L))}<div class="syp-tk" style="--n:${n}"><div class="syp-tkh"><span></span>${Array.from({ length: n }, (_, k) => `<b>${tt('ج', 'GW')}${g + k}</b>`).join('')}</div>${rows.map((r) => `<div class="syp-tkr"><span>${esc(tShort(r.t))}<small>×${cnt[r.t]}</small></span><div>${r.cells.join('')}</div></div>`).join('')}</div>
      <p class="sy-note">${best && worst && best.t !== worst.t ? tt(`أسهل مسار: ${esc(tName(best.t))}، وأصعبه: ${esc(tName(worst.t))}`, `Easiest: ${esc(tName(best.t))}, hardest: ${esc(tName(worst.t))}`) : ''}</p>` };
}

/* 3) توقّع كابتنك — تحدّي، والنتيجة من نقاطه الحقيقية */
const BK = [[0, 5, '0–5'], [6, 11, '6–11'], [12, 99, '12+']], LV = {};
function resolvePreds() {
  const S = ld(), P = S.pred || {}, cur = ST.G.cur, ev = ST.G.events?.find((e) => e.id === cur);
  const p = P[cur]; if (!p || p.res != null || !ev?.fin) return S;
  const L = ST.liveRawGW === cur && ST.live ? ST.live : LV[cur];
  if (!L) { if (!LV['_' + cur]) { LV['_' + cur] = 1; loadLive(cur).then((l) => { LV[cur] = Object.fromEntries((l.elements || []).map((x) => [x.id, x.stats])); if (ST.view === 'home') window.render?.(); }).catch(() => { LV['_' + cur] = 0; }); } return S; }
  const pts = L[p.cap]?.total_points; if (pts == null) return S;
  p.pts = pts * 2; p.res = BK[p.b] && pts >= BK[p.b][0] && pts <= BK[p.b][1] ? 1 : 0; S.pred = P; sv(S); return S;
}
function sPredict() {
  const g = ST.G.next, cap = PM(ST.plan?.cap); const S = resolvePreds(), P = S.pred || {};
  const done = Object.values(P).filter((x) => x.res != null), hit = done.filter((x) => x.res).length;
  const rec = done.length ? tt(`سجلّك: صح ${N(hit)} من ${N(done.length)}`, `Record: ${hit}/${done.length}`) : tt('أول توقع إلك', 'Your first call');
  const last = P[ST.G.cur]; const lastL = last?.res != null ? `<p class="sy-note ${last.res ? 'up' : 'dn'}">${tt(`الجولة ${ST.G.cur}: توقعت ${BK[last.b][2]} لـ ${esc(PM(last.cap)?.name || '')} وجاب ${N(last.pts)} — ${last.res ? 'صح' : 'ما صح'}`, `GW${ST.G.cur}: ${last.res ? 'right' : 'wrong'}`)}</p>` : '';
  if (!g || !cap) return lastL ? { k: 'prd', col: 'var(--c-gold)', ic: 'crown', h: tt('توقّع كابتنك', 'Captain call'), sub: rec, to: "go('team')", toL: tt('فريقي', 'My team'), body: lastL } : null;
  const mine = P[g], f = fixturesFor(cap.team, g), model = r1(xp(cap, g) * 2);
  const opts = BK.map(([, , l], j) => `<button type="button" data-sx="prd:${j}" class="${mine?.b === j ? 'on' : ''}">${l}</button>`).join('');
  return { k: 'prd', col: 'var(--c-gold)', ic: 'crown', h: tt(`توقّع نقاط ${cap.name} بالجولة ${g}`, `Call ${cap.name}'s GW${g} points`), sub: tt(`ضد ${f.map((x) => tName(x.opp)).join(' و') || '—'} — النقاط مضروبة ×2 كابتن. ${rec}`, `Captain points ×2. ${rec}`), to: "go('team')", toL: tt('فريقي', 'My team'),
    body: `<div class="syp-ch syp-pr">${opts}</div><p class="sy-note">${mine ? tt(`ثبّتت توقعك ${BK[mine.b][2]}. تكدر تغيّره لحد الإغلاق، والنتيجة تطلع هنا بعد ما تخلص الجولة. توقع التطبيق: ${N(model)}`, `Locked ${BK[mine.b][2]}. App model: ${model}`) : tt('اختار وحدة، والنتيجة تنحسب من نقاطه الحقيقية بعد الجولة', 'Pick a range')}</p>${lastL}` };
}

/* 4) بصمة تشكيلتك */
function sDiff() {
  const xi = (ST.plan?.xi || []).map(PM).filter(Boolean); if (xi.length < 11) return null;
  const avg = xi.reduce((a, p) => a + p.own, 0) / xi.length, uniq = xi.filter((p) => p.own < 10), tmpl = xi.filter((p) => p.own >= 30);
  const top15 = [...ST.G.players].sort((a, b) => b.own - a.own).slice(0, 15), have = new Set((ST.plan?.squad || []).map(Number)), sim = top15.filter((p) => have.has(p.id)).length;
  const missing = top15.filter((p) => !have.has(p.id)).slice(0, 2);
  const list = (SX.dif === 'u' ? [...xi].sort((a, b) => a.own - b.own) : [...xi].sort((a, b) => b.own - a.own)).slice(0, 4);
  const pct = Math.round((sim / 15) * 100);
  return { k: 'dif', col: 'var(--c-coral)', ic: 'star', h: tt('بصمة تشكيلتك', 'Your team’s fingerprint'), sub: tt(`عندك ${sim} من أكثر 15 لاعب تملكاً، ومعدل تملك أساسييك ${avg.toFixed(1)}%`, `${sim}/15 template · avg ${avg.toFixed(1)}%`), to: "go('market')", toL: tt('السوق', 'Market'),
    body: `<div class="syp-meter"><i style="--w:${pct}%"></i><span>${tt('مختلف', 'Unique')}</span><b>${N(pct + '%')}</b><span>${tt('مثل الأغلبية', 'Template')}</span></div>
      ${chips('dif', [['u', tt(`الفريدين (${uniq.length})`, `Differentials (${uniq.length})`)], ['t', tt(`الأكثر تملكاً (${tmpl.length})`, `Template (${tmpl.length})`)]])}
      <ul class="sy-px">${list.map((p) => `<li><b>${esc(p.name)} <em>${esc(tShort(p.team))}</em></b><span class="${p.own < 10 ? 'up' : ''}" dir="ltr">${p.own.toFixed(1)}%</span><small>${p.own < 10 ? tt('إذا سجّل، تتقدم على أغلب المدربين', 'Gains ground when he returns') : p.own >= 30 ? tt('يحميك: نقاطه يجيبها أغلب منافسينك', 'Shield: most rivals own him') : tt('تملك متوسط', 'Mid ownership')}</small></li>`).join('')}</ul>
      ${missing.length ? `<p class="sy-note">${tt(`الأكثر تملكاً وما عندك: ${missing.map((p) => `${esc(p.name)} (${p.own.toFixed(0)}%)`).join('، ')}`, `Popular you lack: ${missing.map((p) => esc(p.name)).join(', ')}`)}</p>` : ''}` };
}

const PLAY = [sSwap, sTicker, sPredict, sDiff];
/* شريحتين بكل جولة بالدور (والتوقع يطلع دائماً إذا عنده نتيجة جديدة) */
export function playSlides(live) {
  if (live) { const p = sPredict(); return p && /sy-note (up|dn)/.test(p.body) ? [p] : []; }
  const g = ST.G.next || ST.G.cur || 1, off = g % PLAY.length, out = [];
  for (let i = 0; i < PLAY.length && out.length < 2; i++) { let s = null; try { s = PLAY[(off + i) % PLAY.length](); } catch {} if (s) out.push(s); }
  return out;
}
export function playBuild(k) { const f = { swp: sSwap, tkr: sTicker, prd: sPredict, dif: sDiff }[k]; try { return f ? f() : null; } catch { return null; } }
/* ضغطة على زر داخل الشريحة */
export function playSet(key, val) {
  if (key === 'prd') { const g = ST.G.next, cap = ST.plan?.cap; if (!g || !cap) return; const S = ld(); S.pred = S.pred || {}; S.pred[g] = { b: +val, cap, at: Date.now() };
    Object.keys(S.pred).filter((x) => +x < g - 10).forEach((x) => delete S.pred[x]); sv(S); return; }
  SX[key] = key === 'swp' ? +val : val;
}
