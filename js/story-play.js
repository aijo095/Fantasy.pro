/* =========================================================
   كتالوج الشرائح التفاعلية للمربع المتغير («موسمك») + شجرة الاختيار
   كل شريحة إلها أزرار داخلها تبدّل محتواها بمكانها. الشجرة تختار 3 بكل مرحلة من الأسبوع:
   - المرحلة: بداية الأسبوع (تخطيط وسوق) ← قبل الإغلاق بـ3 أيام ← آخر 24 ساعة (تشكيلة ومخاطر)
   - الحاجة: ورقة قربت تنتهي، لاعب على حافة الإيقاف، جولة مزدوجة قريبة… ترفع شريحتها
   - الجِدّة: اللي انعرضت قريب تنزل، واللي ما انعرضت أبد تتقدم
   - الاهتمام: اللي تضغط عليها أكثر تتقدم (من محرك التعلّم بـ story-discover.js)
   - التوسّع: كل ميزة إلها جولة انفتاح (from)، فالمربع يكبر لوحده كل ما تقدم الموسم وتوفرت بيانات تكفيها
   كل الأرقام حقيقية من بيانات الفانتازي، والتوقعات من نموذج التطبيق نفسه وتنكتب إنها توقع.
========================================================= */
import { ST, PM, tName, tShort } from './store.js';
import { tt } from './i18n.js';
import { esc } from './ui.js';
import { fixturesFor, xp, bestXI, avgFdr, dgwBgw } from './engine.js';
import { sellPrice10 } from './solver.js';
import { league as ciLeague } from './club-intel.js';
import { chipStatus } from './fpl.js';
import { slideK } from './story-discover.js';
import * as PS from './intel/stats.js';

const SK = 'fp_sy_play';
const ld = () => { try { return JSON.parse(localStorage.getItem(SK)) || {}; } catch { return {}; } };
const sv = (o) => { try { localStorage.setItem(SK, JSON.stringify(o)); } catch {} };
export const SX = { swp: 0, tkr: 'fdr', dif: 'u', pln: 0, chp: '', swg: 'up', mkt: 'in', rsk: '', src: 'all', rac: 's', mon: 'd', con: 'hi', val: 'MID', run: 'me' };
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
  const row = (p, v, tag, up) => `<li${GO(`openPlayer(${p.id})`)}><b>${esc(p.name)} <em>${esc(tag)}</em></b><span class="${up ? 'up' : ''}" dir="ltr">${v}</span><small>${tt(`${N(p.price.toFixed(1))}م · فورمة ${N(p.form)}`, `£${p.price.toFixed(1)}m · form ${p.form}`)}</small>${fx(p)}</li>`;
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
    body: `${chips('tkr', Object.entries(L))}<div class="syp-tk" style="--n:${n}"><div class="syp-tkh"><span></span>${Array.from({ length: n }, (_, k) => `<b>${tt('ج', 'GW')}${g + k}</b>`).join('')}</div>${rows.map((r) => `<div class="syp-tkr"${GO(`clubAI(${r.t})`)}><span>${esc(tShort(r.t))}<small>×${cnt[r.t]}</small></span><div>${r.cells.join('')}</div></div>`).join('')}</div>
      <p class="sy-note">${best && worst && best.t !== worst.t ? tt(`أسهل مسار: ${esc(tName(best.t))}، وأصعبه: ${esc(tName(worst.t))}`, `Easiest: ${esc(tName(best.t))}, hardest: ${esc(tName(worst.t))}`) : ''}</p>` };
}

/* 3) بصمة تشكيلتك */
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
      <ul class="sy-px">${list.map((p) => `<li${GO(`openPlayer(${p.id})`)}><b>${esc(p.name)} <em>${esc(tShort(p.team))}</em></b><span class="${p.own < 10 ? 'up' : ''}" dir="ltr">${p.own.toFixed(1)}%</span><small>${p.own < 10 ? tt('إذا سجّل، تتقدم على أغلب المدربين', 'Gains ground when he returns') : p.own >= 30 ? tt('يحميك: نقاطه يجيبها أغلب منافسينك', 'Shield: most rivals own him') : tt('تملك متوسط', 'Mid ownership')}</small></li>`).join('')}</ul>
      ${missing.length ? `<p class="sy-note">${tt(`الأكثر تملكاً وما عندك: ${missing.map((p) => `${esc(p.name)} (${p.own.toFixed(0)}%)`).join('، ')}`, `Popular you lack: ${missing.map((p) => esc(p.name)).join(', ')}`)}</p>` : ''}` };
}

/* ---------- أدوات مشتركة ---------- */
const squad = () => (ST.plan?.squad || []).map(PM).filter(Boolean);
const GO = (to) => ` data-go="${to}" role="button" tabindex="0"`;
const pl = (p) => ({ h: esc(p.name) + club(p), go: `openPlayer(${p.id})` }), cl = (t) => ({ h: esc(tName(t)), go: `clubAI(${t})` });
const li = (i, t, big, tone, sub, extra = '') => `<li${t.go ? GO(t.go) : ''} style="--d:${80 + i * 60}ms"><b>${t.h || t}</b><span class="${tone || ''}" dir="ltr">${big}</span><small>${sub}</small>${extra}</li>`;
const ul = (xs) => `<ul class="sy-px">${xs.join('')}</ul>`;
const club = (p) => ` <em>${esc(tShort(p.team))}</em>`;
const cell = (f) => `<i class="d${Math.min(5, Math.max(1, f.fdr || 3))}">${esc(tShort(f.opp))}${HA(f.home)}</i>`;
const path = (t, g, n) => { const xs = []; for (let k = 0; k < n && g + k <= (ST.G.lastGW || 38); k++) { const fs = fixturesFor(t, g + k); xs.push(fs.length ? fs.map(cell).join('') : '<i class="d0">—</i>'); } return `<span class="syp-fx">${xs.join('')}</span>`; };
/* أعمدة: [{l, v, on, tone, txt}] */
const cols = (xs) => { const mx = Math.max(...xs.map((x) => Math.abs(x.v)), 0.1); return `<div class="syp-cols">${xs.map((x, i) => `<div class="${x.on ? 'on' : ''} ${x.v < 0 ? 'neg' : ''}"><b dir="ltr">${x.txt ?? x.v}</b><i style="--h:${Math.max(4, Math.round((Math.abs(x.v) / mx) * 100))};--d:${i * 50}ms"></i><small>${x.l}</small></div>`).join('')}</div>`; };
const kf = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
const pick1 = (key, L) => { if (!L.some(([v]) => String(v) === String(SX[key]))) SX[key] = L[0][0]; return SX[key]; };
const hist = () => (ST.E?.hist?.current || []).filter((h) => ST.G.events.find((e) => e.id === h.event)?.fin);
const gwL = (g) => `${tt('ج', 'GW')}${g}`;

/* 4) خطة 3 جولات: أحسن 11 من لاعبيك أنفسهم بكل جولة */
function sPlan() {
  const g = ST.G.next, sq = squad(); if (!g || sq.length !== 15) return null;
  const G3 = [0, 1, 2].map((k) => g + k).filter((x) => x <= (ST.G.lastGW || 38)), gw = G3[Math.min(+SX.pln || 0, G3.length - 1)];
  const B = bestXI(sq.map((p) => p.id), gw), now = new Set((ST.plan.xi || []).map(Number)), xi = B.xi.map(PM), tot = xi.reduce((a, p) => a + xp(p, gw), 0);
  const cur = [...now].map(PM).filter(Boolean).reduce((a, p) => a + xp(p, gw), 0), gain = r1(tot - cur), ins = xi.filter((p) => !now.has(p.id));
  const line = (pos) => `<div>${xi.filter((p) => p.pos === pos).map((p) => `<span class="${now.has(p.id) ? '' : 'in'}"${GO(`openPlayer(${p.id})`)}>${esc(p.name)}<small dir="ltr">${r1(xp(p, gw))}</small></span>`).join('')}</div>`;
  const none = sq.filter((p) => !fixturesFor(p.team, gw).length);
  return { k: 'pln', col: 'var(--c-mint)', ic: 'shirt', h: tt('خطة جولاتك الثلاث', 'Your 3-GW plan'), sub: tt('أحسن 11 من لاعبيك أنفسهم بكل جولة، والرقم توقع التطبيق للاعب', 'Best XI from your own squad per GW'), to: "go('team')", toL: tt('رتّب تشكيلتك', 'Set line-up'),
    body: `${chips('pln', G3.map((x, i) => [i, tt(`الجولة ${x}`, `GW ${x}`)]))}<div class="syp-pitch">${['GK', 'DEF', 'MID', 'FWD'].map(line).join('')}</div>
      <p class="sy-note ${ins.length && gain >= 0.1 ? 'up' : ''}">${ins.length && gain >= 0.1 ? tt(`دخّل ${ins.map((p) => esc(p.name)).join('، ')} ويزيد توقعك ${N('+' + gain)} عن أساسييك الحاليين`, `Start ${ins.map((p) => esc(p.name)).join(', ')} for +${gain}`) : tt('أساسييك الحاليين هم أحسن خيار لهالجولة', 'Your current XI is already the best')}${none.length ? tt(`. بدون مباراة: ${none.map((p) => esc(p.name)).join('، ')}`, `. No fixture: ${none.map((p) => esc(p.name)).join(', ')}`) : ''}</p>` };
}

/* 5) توقيت الأوراق: بأي جولة الورقة تجيب أكثر من تشكيلتك الحالية */
const chipN = () => ({ bboost: tt('بنش بوست', 'Bench Boost'), '3xc': tt('تربل كابتن', 'Triple Captain'), wildcard: tt('وايلد كارد', 'Wildcard'), freehit: tt('فري هت', 'Free Hit') });
const chipOpen = () => { try { return chipStatus(ST.G, ST.E?.hist || {}).filter((c) => c.open && c.left > 0); } catch { return []; } };
function sChips() {
  const g = ST.G.next, sq = squad(), O = chipOpen(), C = O.filter((c) => c.name === 'bboost' || c.name === '3xc'); if (!g || sq.length !== 15 || !C.length) return null;
  const NM = chipN(), key = pick1('chp', C.map((c) => [c.name])), c = C.find((x) => x.name === key), stop = Math.min(c.stop || 38, ST.G.lastGW || 38), end = Math.min(stop, g + 5); if (end < g) return null;
  const xs = []; for (let w = g; w <= end; w++) { const B = bestXI(sq.map((p) => p.id), w), top = PM(B.cap); xs.push({ w, v: r1(key === 'bboost' ? B.bench.reduce((a, id) => a + xp(PM(id), w), 0) : xp(top, w)), top }); }
  const b = [...xs].sort((a, z) => z.v - a.v)[0], left = stop - g + 1, rest = O.filter((x) => x.name !== key).map((x) => NM[x.name] || x.name);
  return { k: 'chp', col: 'var(--c-gold)', ic: 'bolt', h: tt('توقيت أوراقك', 'Chip timing'), sub: key === 'bboost' ? tt('العمود = النقاط المتوقعة من دكتك بكل جولة', 'Expected bench points per GW') : tt('العمود = النقاط المتوقعة لأحسن لاعب عندك (الزيادة من الورقة)', 'Expected points of your best player'), to: "go('chips')", toL: tt('الأوراق', 'Chips'),
    body: `${chips('chp', C.map((x) => [x.name, NM[x.name]]))}${cols(xs.map((x) => ({ l: gwL(x.w), v: x.v, on: x.w === b.w })))}
      <p class="sy-note up">${tt(`أعلى توقع بالجولة ${b.w}: ${N('+' + b.v)}${key === '3xc' ? ` من ${esc(b.top.name)}` : ''}`, `Best in GW ${b.w}: +${b.v}`)}</p>
      <p class="sy-note ${left <= 3 ? 'dn' : ''}">${left <= 6 ? tt(`الورقة تنتهي بعد الجولة ${stop}، باقي ${left === 1 ? 'جولة وحدة' : left === 2 ? 'جولتين' : `${left} جولات`}`, `Expires after GW ${stop}`) : tt(`صالحة لحد الجولة ${stop}`, `Valid until GW ${stop}`)}${rest.length ? tt(`. وعندك بعد: ${rest.join('، ')}`, `. Also left: ${rest.join(', ')}`) : ''}</p>` };
}

/* 6) انعطاف المباريات: منو تسهل مبارياته (تشتري منه بدري) ومنو تصعب */
function sSwing() {
  const g = ST.G.next, last = ST.G.lastGW || 38; if (!g || g < 5 || g + 3 > last) return null;
  const own = new Set(squad().map((p) => p.team)), X = Object.keys(ST.G.teams).map(Number).map((t) => ({ t, a: avgFdr(t, g - 4, 4), b: avgFdr(t, g, 4) })).filter((x) => x.a && x.b).map((x) => ({ ...x, d: x.a - x.b }));
  const up = X.filter((x) => x.d > 0.2).sort((a, z) => z.d - a.d).slice(0, 3), dn = X.filter((x) => own.has(x.t) && x.d < -0.2).sort((a, z) => a.d - z.d).slice(0, 3);
  const L = [up.length && ['up', tt('تسهل', 'Easier')], dn.length && ['dn', tt('تصعب على أنديتك', 'Harder (yours)')]].filter(Boolean); if (!L.length) return null;
  const v = pick1('swg', L), ids = new Set((ST.plan?.squad || []).map(Number));
  const row = (x, i) => { const mine = squad().filter((p) => p.team === x.t), best = v === 'up' ? ST.G.players.filter((p) => p.team === x.t && p.st === 'a' && !ids.has(p.id)).sort((a, z) => xp3(z, g) - xp3(a, g))[0] : null;
    return li(i, cl(x.t), `${x.a.toFixed(1)} → ${x.b.toFixed(1)}`, v === 'up' ? 'up' : 'dn', v === 'up' ? tt(`${mine.length ? `عندك منه ${mine.map((p) => esc(p.name)).join('، ')}. ` : ''}${best ? `أحسن خيار منه: ${esc(best.name)} (${N(best.price.toFixed(1))}م)` : ''}`, best ? `Best pick: ${esc(best.name)}` : '') : tt(`عندك منه: ${mine.map((p) => esc(p.name)).join('، ')}`, `You own: ${mine.map((p) => esc(p.name)).join(', ')}`), path(x.t, g, 4)); };
  return { k: 'swg', col: 'var(--c-sky)', ic: 'wave', h: tt('انعطاف المباريات', 'Fixture swings'), sub: tt('معدل صعوبة آخر 4 جولات مقابل الـ4 الجاية (1 سهل، 5 صعب)', 'Avg difficulty: last 4 vs next 4'), to: "go('market')", toL: tt('السوق', 'Market'),
    body: `${chips('swg', L)}${ul((v === 'up' ? up : dn).map(row))}` };
}

/* 7) نبض السوق: وين رايحين المدربين هالجولة */
function sMarket() {
  const P = ST.G.players.filter((p) => p.tin || p.tout), sq = squad(); if (P.length < 20) return null;
  const own = new Set(sq.map((p) => p.id)), v = SX.mkt, net = (p) => p.tin - p.tout;
  const xs = v === 'in' ? [...P].sort((a, b) => net(b) - net(a)).slice(0, 4) : v === 'out' ? [...P].sort((a, b) => net(a) - net(b)).slice(0, 4) : [...sq].sort((a, b) => Math.abs(net(b)) - Math.abs(net(a))).slice(0, 4);
  const mx = Math.max(1, ...xs.map((p) => Math.abs(net(p)))), sold = sq.filter((p) => net(p) < 0).sort((a, b) => net(a) - net(b))[0];
  const row = (p, i) => { const n = net(p), w = p.st !== 'a' ? tt('مصاب أو مشكوك بيه', 'injury doubt') : ''; return li(i, pl(p), `${n >= 0 ? '+' : '−'}${kf(Math.abs(n))}`, n >= 0 ? 'up' : 'dn', `${own.has(p.id) && v !== 'me' ? tt('عندك · ', 'Yours · ') : ''}${tt(`${N(p.price.toFixed(1))}م · فورمة ${N(p.form)} · تملك ${N(p.own.toFixed(1) + '%')}`, `£${p.price.toFixed(1)}m · form ${p.form} · ${p.own}%`)}${w ? ` · ${w}` : ''}`, `<i class="syp-ln ${n >= 0 ? '' : 'neg'}" style="--w:${Math.round((Math.abs(n) / mx) * 100)}%"></i>`); };
  return { k: 'mkt', col: 'var(--c-teal)', ic: 'pulse', h: tt('نبض السوق', 'Market pulse'), sub: tt('صافي المدربين اللي اشتروا أو باعوا اللاعب هالجولة', 'Net managers in/out this GW'), to: "go('market')", toL: tt('السوق', 'Market'),
    body: `${chips('mkt', [['in', tt('يشتروهم', 'Buying')], ['out', tt('يبيعوهم', 'Selling')], ['me', tt('لاعبيك', 'Yours')]])}${ul(xs.map(row))}${v === 'me' && sold ? `<p class="sy-note">${tt(`أكثر لاعب ينباع من تشكيلتك ${esc(sold.name)}. البيع الكثير ممكن ينزّل سعره`, `Most sold of yours: ${esc(sold.name)}`)}</p>` : ''}` };
}

/* 8) رادار المخاطر: إيقافات قريبة، دقائق غير مضمونة، إصابات */
const banAt = (g) => (g <= 19 ? 5 : g <= 32 ? 10 : 15);
const riskOf = () => { const g = ST.G.next, sq = squad(), T = ciLeague() || {}, lim = banAt(g);
  return { yc: sq.filter((p) => p.yc === lim - 1 || p.yc === lim - 2).sort((a, b) => b.yc - a.yc).slice(0, 4), lim,
    min: sq.filter((p) => p.starts != null && T[p.team]?.p >= 5 && p.st === 'a').map((p) => ({ p, n: T[p.team].p, r: p.starts / T[p.team].p })).filter((x) => x.r < 0.75).sort((a, b) => a.r - b.r).slice(0, 4),
    inj: sq.filter((p) => p.st !== 'a').sort((a, b) => (a.chance ?? 0) - (b.chance ?? 0)).slice(0, 4) }; };
function sRisk() {
  const g = ST.G.next; if (!g) return null; const R = riskOf(), xiS = new Set((ST.plan?.xi || []).map(Number)), where = (p) => (xiS.has(p.id) ? tt('أساسي عندك', 'In your XI') : tt('بدكتك', 'On your bench'));
  const L = [R.inj.length && ['inj', tt(`غيابات (${R.inj.length})`, `Absences (${R.inj.length})`)], R.yc.length && ['yc', tt(`إنذارات (${R.yc.length})`, `Bookings (${R.yc.length})`)], R.min.length && ['min', tt(`دقائق (${R.min.length})`, `Minutes (${R.min.length})`)]].filter(Boolean); if (!L.length) return null;
  const v = pick1('rsk', L), games = R.lim === 5 ? tt('مباراة وحدة', 'one match') : R.lim === 10 ? tt('مباراتين', 'two matches') : tt('3 مباريات', 'three matches'), till = R.lim === 5 ? 19 : R.lim === 10 ? 32 : 38;
  const rows = v === 'yc' ? R.yc.map((p, i) => li(i, pl(p), `${p.yc}/${R.lim}`, p.yc === R.lim - 1 ? 'dn' : '', `${where(p)} · ${p.yc === R.lim - 1 ? tt(`إنذار واحد يوقفه ${games}`, `One more: ${games} ban`) : tt('باقيله إنذارين', 'Two away')}`))
    : v === 'min' ? R.min.map((x, i) => li(i, pl(x.p), `${x.p.starts}/${x.n}`, x.r < 0.5 ? 'dn' : '', `${where(x.p)} · ${tt('بدأ أساسي من مباريات ناديه', 'Starts of club games')}`))
      : R.inj.map((p, i) => li(i, pl(p), `${p.chance ?? 0}%`, (p.chance ?? 0) < 50 ? 'dn' : '', `${where(p)} · ${p.st === 's' ? tt('موقوف', 'Suspended') : p.st === 'i' ? tt('مصاب', 'Injured') : p.st === 'd' ? tt('مشكوك بمشاركته', 'Doubtful') : tt('غير متاح', 'Unavailable')}`));
  return { k: 'rsk', col: 'var(--c-coral)', ic: 'shield', h: tt('رادار المخاطر', 'Risk radar'), sub: v === 'yc' ? tt(`${R.lim} إنذارات بالدوري لحد الجولة ${till} = إيقاف ${games}`, `${R.lim} bookings by GW ${till} = ${games} ban`) : v === 'min' ? tt('لاعبين دقايقهم مو مضمونة بتشكيلتك', 'Rotation risks in your squad') : tt('النسبة = فرصة مشاركته حسب الفانتازي', 'Chance of playing (FPL)'), to: "go('team')", toL: tt('فريقي', 'My team'),
    body: `${chips('rsk', L)}${ul(rows)}` };
}

/* 9) من وين تجي النقاط */
const PG = { GK: 10, DEF: 6, MID: 5, FWD: 4 }, PC = { GK: 4, DEF: 4, MID: 1, FWD: 0 };
function sSource() {
  const v = SX.src, ps = squad().filter((p) => v === 'all' || (v === 'DEF' ? p.pos === 'DEF' || p.pos === 'GK' : p.pos === v)); if (ps.length < 2) return null;
  const S = { g: 0, a: 0, c: 0, b: 0, o: 0 }, tot = ps.reduce((x, p) => x + p.total, 0); if (tot < 60) return null;
  ps.forEach((p) => { S.g += p.gls * PG[p.pos]; S.a += p.ast * 3; S.c += (p.cs || 0) * PC[p.pos]; S.b += p.bonus || 0; }); S.o = Math.max(0, tot - S.g - S.a - S.c - S.b);
  const L = [['g', tt('أهداف', 'Goals'), 'var(--c-mint)'], ['a', tt('صناعات', 'Assists'), 'var(--c-sky)'], ['c', tt('شباك نظيفة', 'Clean sheets'), 'var(--c-lav)'], ['b', tt('بونص', 'Bonus'), 'var(--c-gold)'], ['o', tt('مشاركة ومساهمات دفاعية وغيرها', 'Minutes, defensive & other'), 'var(--c-peach)']], sum = S.g + S.a + S.c + S.b + S.o, pc = (x) => Math.round((x / sum) * 100);
  const top = L.slice(0, 4).sort((a, b) => S[b[0]] - S[a[0]])[0];
  return { k: 'src', col: 'var(--c-sky)', ic: 'bars', h: tt('من وين تجي نقاط لاعبيك', 'Where your points come from'), sub: tt('كل نقاط لاعبيك الحاليين بالموسم، حتى قبل ما تشتريهم', 'Season points of your current players'), to: "go('players')", toL: tt('إحصاءات اللاعبين', 'Player stats'),
    body: `${chips('src', [['all', tt('الكل', 'All')], ['DEF', tt('الدفاع والحراسة', 'Defence')], ['MID', tt('الوسط', 'Midfield')], ['FWD', tt('الهجوم', 'Attack')]])}<div class="syp-stack">${L.filter((x) => pc(S[x[0]]) > 0).map((x) => `<i style="--c2:${x[2]};flex:${S[x[0]]}"></i>`).join('')}</div>
      <ul class="syp-leg">${L.map((x) => `<li><i style="--c2:${x[2]}"></i>${x[1]}<b dir="ltr">${pc(S[x[0]])}%</b><small dir="ltr">${S[x[0]]}</small></li>`).join('')}</ul><p class="sy-note">${tt(`أكبر مصدر بعد المشاركة: ${top[1]} بـ ${N(S[top[0]])} نقطة`, `Biggest source: ${top[1]}`)}</p>` };
}

/* 10) سباق الموسم: على هالمعدل وين توصل */
function sRace() {
  const H = hist(); if (H.length < 6) return null; const last = ST.G.lastGW || 38, tot = H.at(-1).total_points, left = last - H.at(-1).event; if (left < 1) return null;
  const net = (h) => h.points - (h.event_transfers_cost || 0), all = H.reduce((a, h) => a + net(h), 0) / H.length, l5 = H.slice(-5).reduce((a, h) => a + net(h), 0) / Math.min(5, H.length), v = SX.rac, rate = v === 's' ? all : l5, end = Math.round(tot + rate * left);
  const past = (ST.E?.hist?.past || []).slice(-3), best = [...(ST.E?.hist?.past || [])].sort((a, b) => b.total_points - a.total_points)[0];
  const xs = [...past.map((p) => ({ l: esc(String(p.season_name).slice(2)), v: p.total_points })), { l: tt('هسه', 'Now'), v: tot }, { l: tt('متوقع', 'Pace'), v: end, on: true }];
  const need = best && best.total_points > tot ? r1((best.total_points - tot) / left) : 0;
  return { k: 'rac', col: 'var(--c-lav)', ic: 'flag', h: tt('سباق موسمك', 'Season pace'), sub: tt(`إذا بقيت على نفس المعدل بالـ${left} جولة الباقية`, `If you keep this rate for ${left} GWs`), to: "go('season')", toL: tt('موسمك', 'Season'),
    body: `${chips('rac', [['s', tt('معدل الموسم', 'Season rate')], ['l', tt('معدل آخر 5', 'Last-5 rate')]])}${cols(xs)}<p class="sy-note">${tt(`معدلك ${N(rate.toFixed(1))} بالجولة، يعني تنهي الموسم بحدود ${N(end)}`, `${rate.toFixed(1)}/GW → ~${end}`)}</p>
      ${best ? `<p class="sy-note ${end >= best.total_points ? 'up' : ''}">${end >= best.total_points ? tt(`أعلى من أحسن موسم إلك (${N(best.total_points)} بموسم ${N(best.season_name)})`, `Beats your best season (${best.total_points})`) : tt(`حتى تعدّي أحسن موسم إلك (${N(best.total_points)}) تحتاج ${N(need)} بالجولة`, `Need ${need}/GW to beat your best (${best.total_points})`)}</p>` : ''}` };
}

/* 11) موسمك شهر بشهر */
function sMonths() {
  const H = hist(), M = new Map(); H.forEach((h) => { const e = ST.G.events.find((x) => x.id === h.event); if (!e?.deadline) return; const d = new Date(e.deadline), k = d.getFullYear() * 12 + d.getMonth(), o = M.get(k) || { d, n: 0, p: 0, a: 0 }; o.n++; o.p += h.points - (h.event_transfers_cost || 0); o.a += e.avg || 0; M.set(k, o); });
  const X = [...M.values()].filter((o) => o.n >= 2); if (X.length < 3) return null; const v = SX.mon, val = (o) => r1(v === 'd' ? (o.p - o.a) / o.n : o.p / o.n), nm = (d) => tt(String(d.getMonth() + 1), String(d.getMonth() + 1));
  const s = [...X].sort((a, b) => val(b) - val(a)), full = (d) => d.toLocaleDateString(tt('ar-IQ', 'en-GB'), { month: 'long' });
  return { k: 'mon', col: 'var(--c-peach)', ic: 'recap', h: tt('موسمك شهر بشهر', 'Month by month'), sub: v === 'd' ? tt('فرقك عن معدل كل المدربين بالجولة الوحدة', 'Your edge over the average per GW') : tt('معدل نقاطك بالجولة بكل شهر', 'Your points per GW each month'), to: "go('season')", toL: tt('موسمك', 'Season'),
    body: `${chips('mon', [['d', tt('الفرق عن المعدل', 'Vs average')], ['p', tt('نقاطك', 'Points')]])}${cols(X.map((o) => ({ l: tt(`شهر ${nm(o.d)}`, full(o.d).slice(0, 3)), v: val(o), txt: v === 'd' && val(o) > 0 ? '+' + val(o) : val(o), on: o === s[0] })))}<p class="sy-note">${tt(`أحسن شهر إلك ${full(s[0].d)}، وأضعف شهر ${full(s.at(-1).d)}`, `Best: ${full(s[0].d)}, weakest: ${full(s.at(-1).d)}`)}</p>` };
}

/* 12) تقويم المزدوجة والفارغة */
const calX = () => { const g = ST.G.next; if (!g) return []; try { return dgwBgw(g, Math.min(ST.G.lastGW || 38, g + 9)); } catch { return []; } };
function sCalendar() {
  const X = calX(), sq = squad(); if (!X.length || !sq.length) return null;
  const rows = X.slice(0, 4).map((x, i) => { const d = sq.filter((p) => x.dbl.includes(p.team)), b = sq.filter((p) => x.blank.includes(p.team)), nm = (ps) => ps.slice(0, 4).map((p) => esc(p.name)).join('، ') + (ps.length > 4 ? '…' : '');
    return li(i, tt(`الجولة ${x.gw}`, `GW ${x.gw}`), `${x.dbl.length ? `${d.length}×2` : `${15 - b.length}/15`}`, x.dbl.length ? 'up' : b.length > 3 ? 'dn' : '', [x.dbl.length ? tt(`مزدوجة لـ ${x.dbl.map((t) => esc(tName(t))).join('، ')}. ${d.length ? `عندك: ${nm(d)}` : 'ما عندك منهم أحد'}`, `Double: ${x.dbl.map(tShort).join(', ')}`) : '', x.blank.length ? tt(`فارغة لـ ${x.blank.map((t) => esc(tName(t))).join('، ')}. ${b.length ? `يغيب عندك: ${nm(b)}` : 'ما تأثر على تشكيلتك'}`, `Blank: ${x.blank.map(tShort).join(', ')}`) : ''].filter(Boolean).join('<br>')); });
  return { k: 'cal', col: 'var(--c-gold)', ic: 'clock', h: tt('تقويم الجولات الخاصة', 'Double & blank calendar'), sub: tt('الجولات المزدوجة والفارغة المعلنة وتأثيرها على تشكيلتك', 'Announced doubles and blanks'), to: "go('chips')", toL: tt('الأوراق', 'Chips'), body: ul(rows) };
}

/* 13) ثبات لاعبيك بآخر 8 جولات */
function sSteady() {
  const W = PS.gws(); if (W.length < 5) return null;
  const X = squad().filter((p) => p.pos !== 'GK').map((p) => { const R = PS.rows(p.id), pl = R.filter((r) => r.min > 0); return { p, R, n: pl.length, ok: pl.filter((r) => r.pts >= 5).length, avg: pl.reduce((a, r) => a + r.pts, 0) / (pl.length || 1) }; }).filter((x) => x.n >= 4); if (X.length < 4) return null;
  const v = SX.con, s = X.sort((a, b) => (v === 'hi' ? b.ok / b.n - a.ok / a.n || b.avg - a.avg : a.ok / a.n - b.ok / b.n || a.avg - b.avg)).slice(0, 4);
  return { k: 'con', col: 'var(--c-teal)', ic: 'pulse', h: tt('ثبات لاعبيك', 'Player consistency'), sub: tt(`كم مرة جابوا 5 نقاط أو أكثر بآخر ${W.length} جولات`, `5+ point games in the last ${W.length}`), to: "go('players')", toL: tt('إحصاءات اللاعبين', 'Player stats'),
    body: `${chips('con', [['hi', tt('الأثبت', 'Steady')], ['lo', tt('المتذبذبين', 'Streaky')]])}${ul(s.map((x, i) => li(i, pl(x.p), `${x.ok}/${x.n}`, x.ok / x.n >= 0.5 ? 'up' : x.ok / x.n <= 0.2 ? 'dn' : '', tt(`معدله ${N(x.avg.toFixed(1))} بالمباراة اللي يلعبها`, `${x.avg.toFixed(1)} per appearance`), `<span class="syp-dots" dir="ltr">${x.R.map((r) => `<i class="${!r.min ? 'no' : r.pts >= 8 ? 'x' : r.pts >= 5 ? 'g' : ''}">${r.min ? r.pts : '–'}</i>`).join('')}</span>`)))}` };
}

/* 14) القيمة مقابل السعر */
function sValue() {
  const v = SX.val, sq = squad().filter((p) => p.pos === v), T = ciLeague() || {}; if (!sq.length) return null; const vpm = (p) => p.total / p.price;
  const all = ST.G.players.filter((p) => p.pos === v && p.min >= 90 * Math.max(3, (T[p.team]?.p || 6) / 2)).sort((a, b) => vpm(b) - vpm(a)); if (all.length < 10) return null;
  const rk = (p) => all.findIndex((x) => x.id === p.id) + 1, top = all.find((p) => !sq.includes(p) && p.st === 'a');
  return { k: 'val', col: 'var(--c-mint)', ic: 'coin', h: tt('قيمة لاعبيك مقابل سعرهم', 'Value for money'), sub: tt('نقاط الموسم لكل مليون، وترتيبه بين لاعبي مركزه', 'Season points per £m and positional rank'), to: "go('market')", toL: tt('السوق', 'Market'),
    body: `${chips('val', [['DEF', tt('الدفاع', 'Defence')], ['MID', tt('الوسط', 'Midfield')], ['FWD', tt('الهجوم', 'Attack')]])}${ul([...sq].sort((a, b) => vpm(b) - vpm(a)).map((p, i) => { const r = rk(p); return li(i, pl(p), vpm(p).toFixed(1), r && r <= 15 ? 'up' : !r || r > all.length * 0.6 ? 'dn' : '', `${tt(`${N(p.total)} نقطة بـ ${N(p.price.toFixed(1))}م`, `${p.total} pts at £${p.price.toFixed(1)}m`)}${r ? tt(` · ترتيبه ${N(r)} من ${N(all.length)}`, ` · ${r}/${all.length}`) : ''}`); }))}${top ? `<p class="sy-note">${tt(`أعلى قيمة ما عندك: ${esc(top.name)} (${N(vpm(top).toFixed(1))} نقطة لكل مليون)`, `Best you lack: ${esc(top.name)}`)}</p>` : ''}` };
}

/* 15) آخر المشوار: صعوبة كل الباقي من الموسم */
function sRunIn() {
  const g = ST.G.next, last = ST.G.lastGW || 38, n = last - g + 1; if (!g || n < 2) return null; const own = new Set(squad().map((p) => p.team));
  const X = Object.keys(ST.G.teams).map(Number).map((t) => ({ t, v: avgFdr(t, g, n) })).filter((x) => x.v).sort((a, b) => a.v - b.v); X.forEach((x, i) => (x.r = i + 1));
  const v = SX.run, s = (v === 'me' ? X.filter((x) => own.has(x.t)) : X).slice(0, 5);
  return { k: 'run', col: 'var(--c-coral)', ic: 'flag', h: tt('آخر المشوار', 'The run-in'), sub: tt(`معدل صعوبة كل الباقي (${n} جولات)، والترتيب من الأسهل`, `Avg difficulty of the last ${n} GWs`), to: "go('market')", toL: tt('السوق', 'Market'),
    body: `${chips('run', [['me', tt('أنديتك', 'Your clubs')], ['all', tt('أسهل الدوري', 'Easiest')]])}${ul(s.map((x, i) => li(i, cl(x.t), x.v.toFixed(1), x.r <= 6 ? 'up' : x.r >= 15 ? 'dn' : '', tt(`ترتيبه ${N(x.r)} من ${N(X.length)}${own.has(x.t) ? `، وعندك منه ${N(squad().filter((p) => p.team === x.t).length)}` : ''}`, `${x.r}/${X.length}`), path(x.t, g, Math.min(5, n)))))}` };
}

/* ---------- الشجرة: الكتالوج ---------- */
/* from = الجولة اللي تنفتح بيها الميزة. w = [بداية الأسبوع، قبل 3 أيام، آخر 24 ساعة]. need = حاجة فريقك الآن (0–1) */
const CAT = {
  pln: { f: sPlan, from: 1, w: [0.8, 1, 1.35] },
  chp: { f: sChips, from: 1, w: [1, 1, 1], need: () => { const g = ST.G.next, c = chipOpen().filter((x) => x.name === 'bboost' || x.name === '3xc'); const left = Math.min(...c.map((x) => (x.stop || 38) - g + 1)); return left <= 3 ? 1 : left <= 6 ? 0.5 : 0; } },
  swg: { f: sSwing, from: 5, w: [1.25, 1, 0.7] },
  mkt: { f: sMarket, from: 1, w: [1.1, 1.1, 0.8] },
  rsk: { f: sRisk, from: 1, w: [0.8, 1.1, 1.35], need: () => { const R = riskOf(), xi = new Set((ST.plan?.xi || []).map(Number)); return R.inj.some((p) => xi.has(p.id)) ? 0.8 : R.yc.some((p) => p.yc === R.lim - 1 && xi.has(p.id)) ? 0.5 : 0; } },
  swp: { f: sSwap, from: 1, w: [1.1, 1, 0.8] },
  tkr: { f: sTicker, from: 1, w: [1.1, 1, 0.7] },
  dif: { f: sDiff, from: 1, w: [0.9, 1, 1] },
  cal: { f: sCalendar, from: 1, w: [1.2, 1.1, 0.8], need: () => (calX().length ? 0.6 : 0) },
  src: { f: sSource, from: 18, w: [1, 1, 0.8] },
  rac: { f: sRace, from: 19, w: [1.1, 0.9, 0.7] },
  mon: { f: sMonths, from: 20, w: [1.1, 0.9, 0.7] },
  con: { f: sSteady, from: 22, w: [1, 1.1, 1] },
  val: { f: sValue, from: 24, w: [1.2, 1, 0.7] },
  run: { f: sRunIn, from: 29, w: [1.3, 1.1, 0.8], need: () => 0.3 },
};
export const CATALOG = Object.keys(CAT);
const build1 = (k) => { try { return CAT[k]?.f() || null; } catch { return null; } };
const phase = () => { const e = ST.G.events?.find((x) => x.id === ST.G.next), h = e ? (new Date(e.deadline) - Date.now()) / 36e5 : 99; return h > 72 ? 0 : h > 24 ? 1 : 2; };
const PER_PHASE = 3;
/* الاختيار يثبت طول المرحلة، وبعدها الشجرة تختار من جديد */
export function playSlides(live) {
  const g = ST.G.next; if (live || !g || !ST.plan?.squad?.length) return [];
  const ph = phase(), key = `${ST.E?.entry?.id || 0}:${g}:${ph}`, S = ld(), seen = S.seen || {}, first = S.first || {}, seq = S.seq || 0;
  const mark = (s) => { if (first[s.k] === g) s.nw = true; return s; };
  let ks = S.key === key ? (S.ks || []).filter((k) => CAT[k]) : [], out = ks.map(build1).filter(Boolean);
  if (S.key === key && out.length === PER_PHASE) return out.map(mark);
  const have = new Set(out.map((s) => s.k)), sc = (k) => { const C = CAT[k]; let need = 0; try { need = C.need ? C.need() : 0; } catch {} const ago = seen[k] == null ? null : seq + 1 - seen[k];
    return (C.w[ph] + (Number.isFinite(need) ? need : 0)) * slideK(k) * (ago == null ? 2.2 : [0.3, 0.3, 0.45, 0.65, 0.9, 1.2, 1.5][Math.min(ago, 6)] ?? 1); };
  const pool = CATALOG.filter((k) => !have.has(k) && g >= CAT[k].from).map((k) => ({ k, v: sc(k) })).sort((a, b) => b.v - a.v);
  for (const c of pool) { if (out.length >= PER_PHASE) break; const s = build1(c.k); if (s) out.push(s); }
  const n = S.key === key ? seq : seq + 1; out.forEach((s) => { if (first[s.k] == null) first[s.k] = g; seen[s.k] = n; });
  sv({ key, ks: out.map((s) => s.k), seen, first, seq: n });
  return out.map(mark);
}
export function playBuild(k) { return build1(k); }
/* ضغطة على زر داخل الشريحة */
export function playSet(key, val) { SX[key] = val; }
