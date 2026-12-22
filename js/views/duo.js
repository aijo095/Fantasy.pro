/* =========================================================
   مقارنة جولة وحدة بينك وبين خصم: جدول أرقام الجولة + انتقالات وتشكيلة كل واحد بالملعب.
   تنفتح بس من سجل «نتائج المواجهات» بورقة الخصم (rivals.js).
   الطرف x = { name, calc, picks, tr, ex, chip, bump }  (ex = أرقام الجولة الرسمية من الفانتازي)
========================================================= */
import { PM } from '../store.js';
import { tt } from '../i18n.js';
import { esc, I, fmt } from '../ui.js';
import { pShirt } from './common.js';
import { pitchHTML } from './team.js';

export const DUO = { v: 'both', re: null };
if (typeof window !== 'undefined') window.duoTab = (v) => { DUO.v = v; DUO.re?.(); };
const CH = () => ({ wildcard: tt('وايلد كارد', 'Wildcard'), freehit: tt('فري هت', 'Free Hit'), bboost: tt('بنش بوست', 'Bench Boost'), '3xc': tt('تربل كابتن', 'Triple Captain'), manager: tt('المدير المساعد', 'Assistant Manager') });
const N = (v) => `<bdi dir="ltr" class="num">${v}</bdi>`;
const sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);

const benchPts = (c, ex) => (c?.rows ? c.rows.filter((r) => !((r.m > 0 && !r.subOut) || r.subIn)).reduce((a, r) => a + r.pts, 0) : ex?.points_on_bench ?? null);
const trNet = (x, ptsOf) => (x.tr || []).reduce((a, t) => a + (ptsOf(t.element_in) || 0) - (ptsOf(t.element_out) || 0), 0);
const capOf = (x) => { const p = x.picks?.picks?.find((q) => q.is_captain); if (!p) return null; const r = x.calc?.rows?.find((q) => q.id === p.element), m = Math.max(1, r ? r.m : p.multiplier); return { n: PM(p.element)?.name || '?', v: (r?.pts || 0) * m }; };

/** جدول المقارنة: يمينك انت، يسارك هو، والأحسن بكل سطر معلّم */
export function cmpHTML(a, b, ptsOf) {
  const R = [], add = (l, x, y, f = String, low = false) => { if (x == null && y == null) return; const w = x == null || y == null || x === y ? 0 : low == null ? 0 : (low ? x < y : x > y) ? 1 : 2; R.push(`<div class="duo-r"><span class="${w === 1 ? 'on' : ''}">${x == null ? '—' : N(f(x))}</span><small>${l}</small><span class="${w === 2 ? 'on' : ''}">${y == null ? '—' : N(f(y))}</span></div>`); };
  add(tt('نقاط الجولة', 'GW points'), a.calc?.total, b.calc?.total);
  const ca = capOf(a), cb = capOf(b);
  if (ca && cb) R.push(`<div class="duo-r"><span class="${ca.v > cb.v ? 'on' : ''}">${N(ca.v)}<i>${esc(ca.n)}</i></span><small>${tt('الكابتن', 'Captain')}</small><span class="${cb.v > ca.v ? 'on' : ''}">${N(cb.v)}<i>${esc(cb.n)}</i></span></div>`);
  add(tt('نقاط الدكة', 'Bench points'), benchPts(a.calc, a.ex), benchPts(b.calc, b.ex));
  const cnt = (x) => (x.tr?.length || x.ex?.event_transfers) ?? x.tr?.length ?? null;
  add(tt('عدد الانتقالات', 'Transfers'), cnt(a), cnt(b), String, null);
  if (a.tr?.length || b.tr?.length) add(tt('ربح الانتقالات', 'Transfer gain'), a.tr?.length ? trNet(a, ptsOf) : null, b.tr?.length ? trNet(b, ptsOf) : null, sg);
  const ha = a.ex?.event_transfers_cost || 0, hb = b.ex?.event_transfers_cost || 0; if (ha || hb) add(tt('الخصم', 'Hit'), ha, hb, (v) => (v ? '−' + v : '0'), true);
  if (a.chip || b.chip) R.push(`<div class="duo-r"><span>${a.chip ? CH()[a.chip] || a.chip : '—'}</span><small>${tt('الورقة', 'Chip')}</small><span>${b.chip ? CH()[b.chip] || b.chip : '—'}</span></div>`);
  add(tt('ترتيب الجولة', 'GW rank'), a.ex?.rank || null, b.ex?.rank || null, fmt, true);
  add(tt('الترتيب العام', 'Overall rank'), a.ex?.overall_rank || null, b.ex?.overall_rank || null, fmt, true);
  if (a.reg || b.reg) add(a.reg?.name && (!b.reg || a.reg.name === b.reg.name) || !a.reg ? tt(`ترتيب ${esc((a.reg || b.reg).name)}`, `${esc((a.reg || b.reg).name)} rank`) : tt('ترتيب الدولة', 'Country rank'), a.reg?.rank ?? null, b.reg?.rank ?? null, fmt, true);
  return `<section class="rv3-sec"><h5>${I('i-compare')}${tt('مقارنة الجولة', 'Gameweek comparison')}</h5><div class="duo-t"><div class="duo-r hd"><b class="me">${tt('إنت', 'You')}</b><small></small><b class="him">${esc(b.name)}</b></div>${R.join('')}</div></section>`;
}
export const tabsHTML = (b) => `<div class="duo-tabs" role="tablist">${[['both', tt('الاثنين', 'Both')], ['me', tt('تشكيلتي', 'Mine')], ['him', tt('تشكيلته', 'His')]].map(([v, l]) => `<button type="button" role="tab" aria-selected="${DUO.v === v}" class="${DUO.v === v ? 'on' : ''}" onclick="duoTab('${v}')">${l}</button>`).join('')}</div>`;

/** طرف واحد: عنوانه ونقاطه، انتقالاته (سعر ونقاط كل لاعب)، وتشكيلته بالملعب */
export function sideHTML(x, me, g, ptsOf, solo = false) {
  const hit = x.ex?.event_transfers_cost || 0, tr = x.tr || [], net = trNet(x, ptsOf), chipWk = x.chip === 'freehit' || x.chip === 'wildcard';
  const s = (id, cost, cls, l) => { const q = PM(id); return `<div class="side ${cls}"><span class="sh">${q ? pShirt(q) : ''}</span><div><small>${l}${cost ? ` ${N((cost / 10).toFixed(1))}` : ''}</small><b>${esc(q?.name || '?')}</b></div><strong class="num">${ptsOf(id) || 0}</strong></div>`; };
  return `<div class="duo-side ${me ? 'me' : 'him'}">${solo ? '' : `<div class="duo-h"><b>${me ? tt('تشكيلتك', 'Your team') : tt(`تشكيلة ${esc(x.name)}`, `${esc(x.name)}'s team`)}</b>${x.chip ? `<em>${CH()[x.chip] || x.chip}</em>` : ''}<strong>${N(x.calc?.total ?? '—')}</strong></div>`}
    <section class="rv3-sec"><h5>${I('i-swap')}${me ? tt('انتقالاتك بالجولة', 'Your transfers') : tt('انتقالاته بالجولة', 'His transfers')}${tr.length ? `<small class="${net > 0 ? 'up' : net < 0 ? 'dn' : ''}">${tt('الربح', 'Gain')} ${N(sg(net))}</small>` : ''}${hit ? `<small class="dn">${tt('خصم', 'Hit')} ${N('−' + hit)}</small>` : ''}</h5>
    ${tr.length ? `<div class="rv3-trs">${tr.map((t, i) => `<div class="rv3-tr" style="--d:${i * 70}ms">${s(t.element_in, t.element_in_cost, 'in', tt('اشترى', 'Bought'))}<span class="ar">${I('i-swap')}</span>${s(t.element_out, t.element_out_cost, 'out', tt('باع', 'Sold'))}</div>`).join('')}</div>` : `<p class="rv3-none">${chipWk ? (me ? tt('استخدمت ورقة بهالجولة', 'Played a chip') : tt('استخدم ورقة بهالجولة', 'Played a chip')) : !x.tr ? (x.ex?.event_transfers ? tt(`${me ? 'سويت' : 'سوى'} انتقالات (${x.ex.event_transfers}) بس ما وصلت تفاصيلها، ارجع وافتحها مرة ثانية`, `${x.ex.event_transfers} transfers — details not loaded`) : tt('ما گدرنا نجيب الانتقالات، ارجع وافتحها مرة ثانية', 'Could not load transfers')) : me ? tt('ما سويت انتقالات بهالجولة', 'No transfers this GW') : tt('ما سوى انتقالات بهالجولة', 'No transfers this GW')}</p>`}</section>
    ${x.calc ? `<section class="rv3-sec rv3-tp">${pitchHTML(x.calc, g, { bump: x.bump || {} })}</section>` : `<p class="rv3-none">${tt('ما وصلت التشكيلة لهالجولة', 'Lineup not available')}</p>`}</div>`;
}
/** الجولة المعتمدة: المجموع الرسمي من الفانتازي (بعد الخصم) حتى يطابق سجل المواجهات */
export function official(calc, ex, ev) { if (calc && ev?.checked && ex?.points != null) calc.total = ex.points - (ex.event_transfers_cost || 0); return calc; }
/** المقارنة كاملة: جدول + أزرار + الطرفين */
export const duoHTML = (a, b, g, ptsOf) => `${cmpHTML(a, b, ptsOf)}${tabsHTML(b)}${DUO.v !== 'him' ? sideHTML(a, true, g, ptsOf) : ''}${DUO.v !== 'me' ? sideHTML(b, false, g, ptsOf) : ''}`;
