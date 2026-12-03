/* الرئيسية: المهم بس — وضعك الحالي + خطواتك الجاية */
import { runChecks } from './check.js';
import { ST, PM, tShort } from '../store.js';
import { t, tt } from '../i18n.js';
import { esc, I, fmt, fmtTime } from '../ui.js';
import { projected, analyze, captainRank, suggestions, xp, avail, dgwBgw, fixturesFor } from '../engine.js';
import * as FPL from '../fpl.js';
import { upcoming } from '../fpl.js';
import { pShirt } from './common.js';
import { storyHTML, afterStory } from './story.js';
import { pricePredict, liveRankEstimate } from '../predict.js';
import { officialRank } from '../store.js';
import { liveCalc, rankImpact } from '../live-engine.js';

let cdT = null;
function tick() {
  const el = document.getElementById('cd'); if (!el) return clearInterval(cdT);
  const U = upcoming(ST.G), d = U.deadline ? new Date(U.deadline) : null; if (!d) { el.innerHTML = '<div><b>—</b></div>'; return; }
  // الجولة اللي جان يعدّ إلها انتهى موعدها؟ ننقل العدّاد للجولة اللي بعدها ونحدّث البيانات
  if (el.dataset.gw && +el.dataset.gw !== U.gw) { const lbl = document.getElementById('cdLbl'); if (lbl) lbl.innerHTML = `${t('deadline')} ${t('gw')} ${U.gw}<span class="mut" style="font-size:12px">${fmtTime(U.deadline)}</span>`; window.loadAll?.(true); }
  el.dataset.gw = U.gw;
  let ms = Math.max(0, d - new Date()); const D = Math.floor(ms / 864e5); ms %= 864e5; const H = Math.floor(ms / 36e5); ms %= 36e5; const M = Math.floor(ms / 6e4), S = Math.floor((ms % 6e4) / 1e3);
  const vals = [D, H, M, S].map((x) => String(x).padStart(2, '0'));
  if (el.children.length !== 4) el.innerHTML = [t('days'), t('hours'), t('mins'), t('secs')].map((l) => `<div><b></b><span>${l}</span></div>`).join('');
  [...el.querySelectorAll('b')].forEach((b, i) => { if (b.textContent !== vals[i]) { b.textContent = vals[i]; b.classList.remove('tick'); void b.offsetWidth; b.classList.add('tick'); } });
}
export function liveTeamPoints() {
  const { E, live } = ST; if (!live || !E.picks || E.gw !== ST.G.cur || ST.liveRawGW !== ST.G.cur) return null;
  const evCur = ST.G.events.find((e) => e.id === ST.G.cur); if (evCur?.fin) return null;
  const fx = ST.G.fx[ST.G.cur] || []; if (!fx.some((f) => f.started)) return null; // الجولة بدت: نحسب مباشر لحد ما الفانتازي يعتمدها نهائياً
  return liveCalc(E.picks, ST.G.cur)?.total ?? null;
}
function actions() {
  const P = ST.plan, G = ST.G; if (!P) return [];
  const out = [], a = analyze(P, esc), cap = captainRank(P, 1)[0];
  if (cap && cap.id !== P.cap) out.push({ ic: 'i-crown', col: 'var(--gold)', h: tt('غيّر الكابتن', 'Change captain'), d: `${esc(cap.name)} ${xp(cap)} xP ${tt('بدل', 'vs')} ${esc(PM(P.cap).name)} ${xp(PM(P.cap))}`, b: [tt('اجعله كابتن', 'Make captain'), `setCap(${cap.id});render()`] });
  else if (cap) out.push({ ic: 'i-crown', col: 'var(--gold)', h: tt('الكابتن مضبوط', 'Captain set'), d: `${esc(cap.name)} — ${tt('أعلى متوقع بفريقك', 'highest xP in your team')} (${xp(cap)})`, ok: 1 });
  if (a.opt - a.cur >= 1) out.push({ ic: 'i-pitch', col: 'var(--info)', h: tt(`تشكيلتك تضيّع ${(a.opt - a.cur).toFixed(1)} نقطة`, `Lineup leaves ${(a.opt - a.cur).toFixed(1)} pts`), d: tt('في لاعبين بالدكة متوقعهم أعلى من الأساسيين', 'Bench players project higher than starters'), b: [tt('رتّبها', 'Fix it'), "bestLineup();go('team')"] });
  const risk = P.xi.map(PM).filter((p) => avail(p) < 1);
  if (risk.length) out.push({ ic: 'i-alert', col: 'var(--warn)', h: tt(`${risk.length} لاعب أساسي غير مضمون`, `${risk.length} doubtful starters`), d: risk.map((p) => `${esc(p.name)} ${Math.round(avail(p) * 100)}%`).join(' · '), b: [tt('شوف الفريق', 'View team'), "go('team')"] });
  const s = suggestions(P, 1)[0];
  if (s) out.push({ ic: 'i-swap', col: 'var(--acc)', h: tt('أفضل انتقال متاح', 'Best transfer'), d: `<span class="mv" dir="ltr">${esc(s.o.name)}<i class="mv-a">→</i><b>${esc(s.c.name)}</b></span> · <bdi dir="ltr">+${s.g} xP/3</bdi>`, b: [tt('جرّبه بالمختبر', 'Test in lab'), `labPreset(${s.o.id},${s.c.id})`] });
  const pf = P.squad.map(PM).map((p) => [p, pricePredict(p)]).filter((x) => x[1].prog <= -70).sort((a, b) => a[1].prog - b[1].prog);
  if (pf.length) out.push({ ic: 'i-down', col: 'var(--bad)', h: tt(`${pf.length} من لاعبينك سعره ممكن ينزل`, `${pf.length} of your players may drop in price`), d: pf.slice(0, 3).map(([p, r]) => `${esc(p.name)} ${r.prog}%`).join(' · ') + (pricePredict(pf[0][0]).official ? '' : tt(' (تقدير)', ' (estimate)')), b: [t('prices'), "go('prices')"] });
  const dg = dgwBgw(G.next, Math.min(G.lastGW, G.next + 3)).find((x) => x.dbl.length);
  if (dg) out.push({ ic: 'i-bolt', col: 'var(--violet)', h: tt(`جولة مزدوجة GW${dg.gw}`, `Double GW${dg.gw}`), d: dg.dbl.map(tShort).join('، ') + tt(' — وقت مناسب للأوراق', ' — chip opportunity'), b: [t('chips'), "go('chips')"] });
  return out.slice(0, 4);
}
export function vHome() {
  if (document.documentElement.getAttribute('data-ui') === 'cast') return vHomeC();
  if (HOME2()) return vHome2();
  const { G, E, plan } = ST, en = E.entry, hist = E.hist.current || [], last = hist[hist.length - 1], prev = hist[hist.length - 2];
  const ev = G.events.find((e) => e.id === G.cur), livePts = liveTeamPoints();
  const gwPts = livePts ?? last?.points ?? en.summary_event_points, diff = ev?.avg ? gwPts - ev.avg : null;
  const mv = last && prev ? prev.overall_rank - last.overall_rank : 0;
  const priv = (en.leagues?.classic || []).filter((l) => l.league_type === 'x').sort((x, y) => x.entry_rank / x.rank_count - y.entry_rank / y.rank_count);
  const news = plan ? plan.squad.map(PM).filter((p) => p.news) : [];
  const A = actions(), recent = hist.slice(-10), mx = Math.max(1, ...recent.map((h) => Math.max(h.points, G.events.find((e) => e.id === h.event)?.avg || 0)));
  let ckBanner = '';
  try { const C = runChecks(), bad = C.filter((c) => c.lvl === 'bad').length, warn = C.filter((c) => c.lvl === 'warn').length, hrs = upcoming(G).deadline ? (new Date(upcoming(G).deadline) - Date.now()) / 36e5 : 99;
    if (bad || warn || hrs < 48) ckBanner = `<button class="ck-banner ${bad ? 'bad' : warn ? 'warn' : 'ok'}" onclick="go('check')">${I(bad || warn ? 'i-alert' : 'i-check', 'i', 'width:18px;height:18px')}<span><b>${bad ? tt(`${bad} مشاكل بفريقك قبل الإغلاق`, `${bad} issues before deadline`) : warn ? tt(`${warn} تنبيهات تحتاج انتباهك`, `${warn} warnings`) : tt('فريقك جاهز للجولة', 'Team ready')}</b><small>${tt('افحص الفريق قبل الديدلاين', 'Deadline check')}${hrs > 0 && hrs < 48 ? ' · ' + tt(`باقي ${Math.floor(hrs)} ساعة`, `${Math.floor(hrs)}h left`) : ''}</small></span>${I('i-chev', 'chev')}</button>`; } catch {}
  return ckBanner + `<section class="hero">
    <div class="flex between"><div style="min-width:0"><div class="mut" style="font-size:13px">${t('gw')} ${G.cur} ${livePts != null ? `<span class="livebadge">${tt('مباشر', 'Live')}</span>` : ''}</div><div class="big-num" style="font-size:44px;line-height:1.1"><span class="count" data-v="${gwPts ?? ''}">${gwPts ?? '—'}</span><span class="mut" style="font-size:14px;font-weight:500"> ${tt('نقطة', 'pts')}</span></div>${diff != null ? `<div class="${diff >= 0 ? 'up' : 'down'}" style="font-size:13px">${diff >= 0 ? '+' : ''}${diff} ${tt('عن المعدل', 'vs average')} (${ev.avg})</div>` : ''}</div>
    <div class="flex" style="gap:6px"><button class="icon-btn" onclick="openShareCard(${G.cur})" aria-label="share" title="${tt('شارك جولتك', 'Share your GW')}">${I('i-send')}</button><button class="btn btn-g btn-sm" onclick="seasonGo(${G.cur})">${tt('تفاصيل', 'Details')}${I('i-chev', 'chev')}</button></div></div>
    <div class="kpis"><div><small>${t('total')}</small><b>${fmt(en.summary_overall_points)}</b></div>${(() => { const R0 = officialRank(); return `<div><small>${t('overall')}</small><b style="font-size:18px">${R0.rank ? fmt(R0.rank) : '—'}</b>${R0.move ? `<em class="${R0.move > 0 ? 'up' : 'down'}"> ${R0.move > 0 ? '▲' : '▼'} ${fmt(Math.abs(R0.move))}</em>` : ''}</div>`; })()}<div><small>${tt('المتوقع GW', 'Proj. GW')}${G.next}</small><b>${plan ? projected(plan) : '—'}</b></div></div>
   </section>
   <div class="card tap" style="margin-top:10px;padding:12px 14px" onclick="go('team')"><div class="flex between"><span class="flex" style="font-size:13.5px">${I('i-clock', 'i', 'width:17px;height:17px;color:var(--acc)')}<span class="flex" id="cdLbl" style="gap:6px">${t('deadline')} ${t('gw')} ${upcoming(G).gw ?? '—'}<span class="mut" style="font-size:12px">${fmtTime(upcoming(G).deadline)}</span></span></span></div><div class="cd" id="cd" style="margin-top:8px"></div></div>

   <div class="sec"><h2>${I('i-target')}${tt('خطوتك الجاية', 'Your next moves')}</h2></div>
   <div class="list">${A.map((x) => `<div class="row"><div class="pbig" style="background:color-mix(in srgb, ${x.col} 14%, transparent);color:${x.col}">${I(x.ok ? 'i-check' : x.ic, 'i', 'width:19px;height:19px')}</div><div class="info"><b>${x.h}</b><span style="white-space:normal">${x.d}</span></div>${x.b ? `<button class="btn btn-g btn-sm" onclick="${x.b[1]}">${x.b[0]}</button>` : ''}</div>`).join('')}</div>

   <button class="sbar" style="width:100%;max-width:none;margin-top:12px;height:48px" onclick="go('search')">${I('i-sparkle')}<span>${tt('اسأل المساعد: منو أكابتن؟ شنو أبيع؟ شلون موسمي؟', 'Ask: who to captain? who to sell? how is my season?')}</span></button>

   <div class="sec"><h2>${I('i-history')}${tt('آخر الجولات', 'Recent gameweeks')}</h2><button class="more" onclick="go('season')">${t('season')}${I('i-chev', 'chev')}</button></div>
   <div class="card"><div style="display:flex;align-items:flex-end;gap:6px;height:110px;direction:ltr">${recent.map((h) => { const a = G.events.find((e) => e.id === h.event)?.avg || 0; return `<button onclick="seasonGo(${h.event})" style="flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:3px;position:relative" aria-label="GW${h.event}"><span class="num" style="font-size:11px;font-weight:600">${h.points}</span><i style="width:100%;max-width:26px;height:${(h.points / mx) * 72}%;border-radius:5px 5px 2px 2px;background:${h.points >= a ? 'var(--acc)' : 'var(--s3)'}"></i><span class="num mut" style="font-size:10.5px">${h.event}</span></button>`; }).join('')}</div><div class="flex" style="gap:12px;font-size:12px;margin-top:8px;color:var(--mut)"><span class="flex" style="gap:5px"><i style="width:10px;height:10px;border-radius:3px;background:var(--acc)"></i>${tt('فوق المعدل', 'Above avg')}</span><span class="flex" style="gap:5px"><i style="width:10px;height:10px;border-radius:3px;background:var(--s3)"></i>${tt('تحت المعدل', 'Below avg')}</span></div></div>

   ${priv.length ? `<div class="sec"><h2>${I('i-trophy')}${t('leagues')}</h2><button class="more" onclick="go('leagues')">${tt('الكل', 'All')}${I('i-chev', 'chev')}</button></div><div class="list">${priv.slice(0, 3).map((l) => `<div class="row tap" onclick="go('leagues')"><div class="pbig" style="background:var(--s3);font-family:var(--num)">${l.entry_rank}</div><div class="info"><b>${esc(l.name)}</b><span>${tt('من', 'of')} ${fmt(l.rank_count)}</span></div>${l.entry_last_rank && l.entry_rank !== l.entry_last_rank ? `<span class="${l.entry_rank < l.entry_last_rank ? 'up' : 'down'}" style="font-size:13px">${l.entry_rank < l.entry_last_rank ? '▲' : '▼'} ${Math.abs(l.entry_last_rank - l.entry_rank)}</span>` : ''}</div>`).join('')}</div>` : ''}

   ${news.length ? `<div class="sec"><h2>${I('i-alert')}${tt('أخبار لاعبينك', 'Your player news')}</h2></div><div class="list">${news.map((p) => `<div class="row tap" onclick="openPlayer(${p.id})"><div class="mini">${pShirt(p)}</div><div class="info"><b>${esc(p.name)}</b><span style="white-space:normal;color:var(--warn)">${esc(p.news)}</span></div></div>`).join('')}</div>` : ''}
   <div class="updated">${t('updated')}: ${fmtTime(new Date(ST.G.fetchedAt).toISOString())}</div>`;
}
/* ---------- الرئيسية المرتبة ---------- */
const HOME2 = () => true; // صارت للكل
function vHome2() {
  const { G, E, plan } = ST, en = E.entry, hist = E.hist.current || [], last = hist[hist.length - 1];
  const ev = G.events.find((e) => e.id === G.cur), livePts = liveTeamPoints();
  const gwPts = livePts ?? last?.points ?? en.summary_event_points, diff = ev?.avg ? gwPts - ev.avg : null;
  const priv = (en.leagues?.classic || []).filter((l) => l.league_type === 'x').sort((x, y) => x.entry_rank / x.rank_count - y.entry_rank / y.rank_count);
  const news = plan ? plan.squad.map(PM).filter((p) => p.news) : [];
  const A = actions().slice(0, 3), recent = hist.slice(-8);
  const mx = Math.max(1, ...recent.map((h) => Math.max(h.points, G.events.find((e) => e.id === h.event)?.avg || 0)));
  const R0 = officialRank(), U = upcoming(G);
  let ck = '';
  try { const C = runChecks(), bad = C.filter((c) => c.lvl === 'bad').length, warn = C.filter((c) => c.lvl === 'warn').length;
    if (bad || warn) ck = `<button class="h2-ck ${bad ? 'bad' : 'warn'}" onclick="go('check')">${I('i-alert', 'i')}<span>${bad ? tt(`${bad} مشاكل بفريقك قبل الإغلاق`, `${bad} issues before deadline`) : tt(`${warn} تنبيهات بفريقك`, `${warn} warnings`)}</span>${I('i-chev', 'chev')}</button>`; } catch {}
  const stat = (lbl, val, sub = '') => `<div class="h2-st"><small>${lbl}</small><b class="num">${val}</b>${sub}</div>`;
  return `<div class="h2">
    ${ck}
    <section class="h2-hero"><span class="gw-mark" aria-hidden="true">${G.cur}</span>
      <div class="h2-top"><span>${t('gw')} ${G.cur}${livePts != null ? `<i class="h2-live">${tt('مباشر', 'Live')}</i>` : ''}</span><div class="h2-acts"><button onclick="openShareCard(${G.cur})" aria-label="share">${I('i-send', 'i')}</button><button onclick="seasonGo(${G.cur})">${tt('التفاصيل', 'Details')}${I('i-chev', 'chev')}</button></div></div>
      <div class="h2-pts"><b class="num count" data-v="${gwPts ?? ''}">${gwPts ?? '—'}</b><span>${tt('نقطة هالجولة', 'pts this GW')}</span></div>
      ${diff != null ? `<div class="h2-avg ${diff >= 0 ? 'up' : 'down'}"><bdi dir="ltr">${diff >= 0 ? '+' : ''}${diff}</bdi> ${tt('عن المعدل', 'vs avg')} <span>(${ev.avg})</span></div>` : ''}
      <div class="h2-stats">
        ${stat(t('total'), fmt(en.summary_overall_points))}
        ${stat(t('overall'), R0.rank ? fmt(R0.rank) : '—', R0.move ? `<em class="${R0.move > 0 ? 'up' : 'down'}">${R0.move > 0 ? '▲' : '▼'} ${fmt(Math.abs(R0.move))}</em>` : '')}
        ${stat(`${tt('متوقع', 'Proj.')} GW${G.next}`, plan ? projected(plan) : '—')}
      </div>
    </section>

    <button class="h2-dl" onclick="go('team')">${I('i-clock', 'i')}<span class="h2-dlt" id="cdLbl">${t('deadline')} ${t('gw')} ${U.gw ?? '—'}<small>${fmtTime(U.deadline)}</small></span><div class="cd h2-cd" id="cd"></div></button>

    ${storyHTML({ livePts })}

    ${A.length ? `<h3 class="h2-h">${tt('خطوتك الجاية', 'Your next moves')}</h3>
    <div class="h2-list">${A.map((x) => `<button class="h2-act" ${x.b ? `onclick="${x.b[1]}"` : 'disabled'}><span class="h2-ic" style="--c:${x.col}">${I(x.ok ? 'i-check' : x.ic, 'i')}</span><span class="h2-tx"><b>${x.h}</b><small>${x.d}</small></span>${x.b ? `<em>${x.b[0]}</em>` : ''}</button>`).join('')}</div>` : ''}

    <button class="h2-ask" onclick="go('search')">${I('i-sparkle', 'i')}<span>${tt('اسأل المساعد: منو أكابتن؟ شنو أبيع؟', 'Ask: who to captain? who to sell?')}</span></button>

    <div class="h2-hrow"><h3 class="h2-h">${tt('آخر الجولات', 'Recent gameweeks')}</h3><button onclick="go('season')">${t('season')}${I('i-chev', 'chev')}</button></div>
    <div class="h2-card"><div class="h2-chart" dir="ltr">${recent.map((h) => { const a = G.events.find((e) => e.id === h.event)?.avg || 0, up = h.points >= a; return `<button onclick="seasonGo(${h.event})" aria-label="GW${h.event}"><span class="v num">${h.points}</span><span class="bar"><i class="${up ? 'up' : ''}" style="height:${Math.max(4, (h.points / mx) * 100)}%"></i><s style="bottom:${(a / mx) * 100}%"></s></span><span class="g num">${h.event}</span></button>`; }).join('')}</div>
      <div class="h2-leg"><span><i class="up"></i>${tt('فوق المعدل', 'Above avg')}</span><span><i></i>${tt('تحت المعدل', 'Below avg')}</span><span><s></s>${tt('معدل الجولة', 'GW average')}</span></div></div>

    ${priv.length ? `<div class="h2-hrow"><h3 class="h2-h">${t('leagues')}</h3><button onclick="go('leagues')">${tt('الكل', 'All')}${I('i-chev', 'chev')}</button></div>
    <div class="h2-card h2-lg">${priv.slice(0, 3).map((l) => `<button onclick="go('leagues')"><b class="num">${fmt(l.entry_rank)}</b><span><span class="n">${esc(l.name)}</span><small>${tt('من', 'of')} ${fmt(l.rank_count)}</small></span>${l.entry_last_rank && l.entry_rank !== l.entry_last_rank ? `<em class="${l.entry_rank < l.entry_last_rank ? 'up' : 'down'}">${l.entry_rank < l.entry_last_rank ? '▲' : '▼'} ${Math.abs(l.entry_last_rank - l.entry_rank)}</em>` : ''}</button>`).join('')}</div>` : ''}

    ${news.length ? `<h3 class="h2-h">${tt('أخبار لاعبينك', 'Your player news')}</h3><div class="h2-card h2-nw">${news.slice(0, 4).map((p) => `<button onclick="openPlayer(${p.id})"><span class="mini">${pShirt(p)}</span><span><b>${esc(p.name)}</b><small>${esc(p.news)}</small></span></button>`).join('')}</div>` : ''}
    <div class="updated">${t('updated')}: ${fmtTime(new Date(ST.G.fetchedAt).toISOString())}</div>
  </div>`;
}
/* =========================================================
   الرئيسية بواجهة «بثّ» — بروح رسومات البث الرياضي:
   لوحة نتيجة (scorebug) سودا · أشرطة مقارنة مثل Sofascore · شريط مباريات متحرك مثل
   شريط الأخبار بالتلفزيون · عدّاد بلوحات قلّابة · دليل الأداء (form guide) للجولات
========================================================= */
function vHomeC() {
  const { G, E, plan } = ST, en = E.entry, hist = E.hist.current || [], last = hist[hist.length - 1];
  const ev = G.events.find((e) => e.id === G.cur), livePts = liveTeamPoints();
  const gwPts = livePts ?? last?.points ?? en.summary_event_points ?? 0, avg = ev?.avg || 0, top = Math.max(ev?.top || 0, gwPts, avg, 1);
  const R0 = officialRank(), U = upcoming(G), A = actions().slice(0, 3);
  const priv = (en.leagues?.classic || []).filter((l) => l.league_type === 'x').sort((x, y) => x.entry_rank / x.rank_count - y.entry_rank / y.rank_count);
  const news = plan ? plan.squad.map(PM).filter((p) => p.news) : [];
  const recent = hist.slice(-10);
  const bar = (k, label, v, cls) => `<div class="c-bar ${cls}"><span>${label}</span><i style="--w:${Math.max(3, (v / top) * 100)}%;--k:${k}"></i><b class="num">${v || '—'}</b></div>`;
  const fx = (G.fx[G.cur] || []).concat(ev?.fin ? G.fx[G.next] || [] : []).filter((f) => f.ko).sort((a, b) => new Date(a.ko) - new Date(b.ko));
  const cell = (f) => { const live = f.started && !f.fin; return `<button class="c-tk${live ? ' live' : ''}" onclick="openMatchC(${f.id},${f.ev})"><b>${esc(tShort(f.h))}</b><span class="num" dir="ltr">${f.started ? `${f.hs ?? 0}–${f.as ?? 0}` : new Date(f.ko).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span><b>${esc(tShort(f.a))}</b>${live ? `<em>${f.min ? f.min + '′' : tt('مباشر', 'Live')}</em>` : f.fin ? `<em class="ft">${tt('انتهت', 'FT')}</em>` : ''}</button>`; };
  const tick = fx.slice(0, 12).map(cell).join('<i class="c-sep" aria-hidden="true"></i>');
  const quick = [['i-crown', tt('الكابتن', 'Captain'), "go('captains')"], ['i-swap', tt('انتقالات', 'Transfers'), "go('market')"], ['i-check', tt('افحص الفريق', 'Check team'), "go('check')"], ['i-live', tt('المباشر', 'Live'), "go('live')"], ['i-sparkle', tt('المساعد', 'Assistant'), "go('search')"]];
  let ck = '';
  try { const C = runChecks(), bad = C.filter((c) => c.lvl === 'bad').length, warn = C.filter((c) => c.lvl === 'warn').length;
    if (bad || warn) ck = `<button class="c-alert${bad ? ' bad' : ''}" onclick="go('check')"><span class="c-alert-t">${bad ? tt('تنبيه عاجل', 'Urgent') : tt('تنبيه', 'Alert')}</span><span>${bad ? tt(`${bad} مشاكل بفريقك قبل الإغلاق`, `${bad} issues before deadline`) : tt(`${warn} تنبيهات بفريقك`, `${warn} warnings`)}</span>${I('i-chev', 'chev')}</button>`; } catch {}
  return `<div class="c-home">
    ${ck}
    <section class="c-bug">
      <div class="c-bug-top"><span class="c-tag">${t('gw')} ${G.cur}</span>${livePts != null ? `<span class="c-live"><i></i>${tt('مباشر', 'Live')}</span>` : `<span class="c-st">${ev?.fin ? tt('نهائي', 'Final') : tt('جارية', 'In progress')}</span>`}<button class="c-det" onclick="seasonGo(${G.cur})">${tt('التفاصيل', 'Details')}${I('i-chev', 'chev')}</button></div>
      <div class="c-bug-main">
        <div class="c-pts"><b class="num count" data-v="${gwPts}">${gwPts}</b><span>${tt('نقطة', 'pts')}</span></div>
        <div class="c-bars">${bar(0, tt('أنت', 'You'), gwPts, 'me')}${bar(1, tt('المعدل', 'Average'), avg, 'avg')}${bar(2, tt('الأعلى', 'Highest'), ev?.top || 0, 'top')}</div>
      </div>
      <div class="c-third">
        <div><small>${t('total')}</small><b class="num">${fmt(en.summary_overall_points)}</b></div>
        <div><small>${t('overall')}</small><b class="num">${R0.rank ? fmt(R0.rank) : '—'}</b>${R0.move ? `<em class="${R0.move > 0 ? 'up' : 'down'}">${R0.move > 0 ? '▲' : '▼'}${fmt(Math.abs(R0.move))}</em>` : ''}</div>
        <div><small>${tt('متوقع', 'Proj.')} ${G.next}</small><b class="num">${plan ? projected(plan) : '—'}</b></div>
      </div>
    </section>

    ${tick ? `<div class="c-ticker" aria-label="${tt('المباريات', 'Matches')}"><span class="c-tk-lbl">${tt('المباريات', 'Matches')}</span><div class="c-tk-w"><div class="c-tk-r">${tick}<i class="c-sep" aria-hidden="true"></i>${tick}</div></div></div>` : ''}

    <button class="c-dl" onclick="go('team')"><span class="c-dl-l" id="cdLbl">${t('deadline')} ${t('gw')} ${U.gw ?? '—'}<small>${fmtTime(U.deadline)}</small></span><div class="cd c-cd" id="cd"></div></button>

    <nav class="c-quick">${quick.map(([ic, n, on], i) => `<button onclick="${on}" style="--i:${i}">${I(ic, 'i')}<span>${n}</span></button>`).join('')}</nav>

    ${storyHTML({ livePts })}

    ${A.length ? `<h3 class="c-h"><span>${tt('خطوتك الجاية', 'Your next moves')}</span></h3>
    <div class="c-acts">${A.map((x, i) => `<button class="c-act" style="--c:${x.col};--i:${i}" ${x.b ? `onclick="${x.b[1]}"` : 'disabled'}><span class="c-ic">${I(x.ok ? 'i-check' : x.ic, 'i')}</span><span class="c-tx"><b>${x.h}</b><small>${x.d}</small></span>${x.b ? `<em>${x.b[0]}</em>` : ''}</button>`).join('')}</div>` : ''}

    <h3 class="c-h"><span>${tt('دليل الأداء', 'Form guide')}</span><button onclick="go('season')">${t('season')}${I('i-chev', 'chev')}</button></h3>
    <div class="c-form" dir="ltr">${recent.map((h, i) => { const a = G.events.find((e) => e.id === h.event)?.avg || 0, d = h.points - a; return `<button class="${d >= 10 ? 'w2' : d >= 0 ? 'w' : 'l'}" style="--i:${i}" onclick="seasonGo(${h.event})"><b class="num">${h.points}</b><small>${h.event}</small></button>`; }).join('')}</div>
    <div class="c-key"><span><i class="w2"></i>${tt('فوق المعدل بـ10+', '10+ above avg')}</span><span><i class="w"></i>${tt('فوق المعدل', 'Above avg')}</span><span><i class="l"></i>${tt('تحت المعدل', 'Below avg')}</span></div>

    <div class="c-duo">
      ${priv[0] ? `<button class="c-tile" onclick="go('leagues')"><small>${t('leagues')}</small><b class="num">${fmt(priv[0].entry_rank)}</b><span>${esc(priv[0].name)} · ${tt('من', 'of')} ${fmt(priv[0].rank_count)}</span></button>` : ''}
      <button class="c-tile${news.length ? ' warn' : ''}" onclick="go('${news.length ? 'news' : 'players'}')"><small>${tt('أخبار لاعبينك', 'Player news')}</small><b class="num">${news.length}</b><span>${news.length ? news.slice(0, 2).map((p) => esc(p.name)).join('، ') : tt('ماكو أخبار مقلقة', 'No worrying news')}</span></button>
    </div>
    <div class="updated">${t('updated')}: ${fmtTime(new Date(ST.G.fetchedAt).toISOString())}</div>
  </div>`;
}
export function afterHome() {
  clearInterval(cdT); tick(); cdT = setInterval(tick, 1000); try { afterStory(); } catch {}
  if (!ST.live && ST.G.cur) FPL.loadLive(ST.G.cur).then((l) => { ST.live = Object.fromEntries(l.elements.map((x) => [x.id, x.stats])); ST.liveRaw = l.elements; ST.liveRawGW = ST.G.cur; if (ST.view === 'home' && liveTeamPoints() != null) window.render(); }).catch(() => {});
}
