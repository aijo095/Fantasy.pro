/* =========================================================
   فلوس الانتقالات مثل الفانتازي الرسمي — مصدر واحد لسعر البيع ورصيد الانتقالات بكل التطبيق.
   سعر البيع: إذا صعد السعر بعد ما اشتريته تاخذ نص الربح مقرّب لتحت، وإذا نزل تبيع بالسعر الحالي.
========================================================= */
import { ST } from './store.js';

const now10 = (id) => Math.round((ST.G.PM[id]?.price || 0) * 10);
/** لاعبي فريقك الفعليين (بدون انتقالات الخطة). اللي مو منهم ينباع بنفس سعر شرائه */
const mine = (id) => { const E = ST.E, src = E?.basePicks || E?.picks; return !!src?.picks?.some((p) => p.element === id) || (E?.pending || []).some((t) => t.element_in === id); };

/** سعر البيع بالعُشر */
export function sellPrice10(id) {
  const p = ST.G.PM[id]; if (!p) return 0; const now = now10(id); if (!mine(id)) return now;
  // شراء الفري هت مؤقت وما يغيّر سعر شرائك الأصلي
  const fh = new Set((ST.E.hist?.chips || []).filter((c) => c.name === 'freehit').map((c) => c.event));
  const tr = (ST.E.transfers || []).filter((t) => t.element_in === id && !fh.has(t.event)).sort((a, b) => new Date(b.time) - new Date(a.time))[0];
  const buy = tr ? tr.element_in_cost : Math.round((p.price - (p.ccs || 0)) * 10);
  return now <= buy ? now : buy + Math.floor((now - buy) / 2);
}
/** سعر البيع بالمليون */
export const sellM = (id) => sellPrice10(id) / 10;

/** يضبط رصيد الخطة من الفريق الرسمي: المجاني = رصيدك الرسمي ناقص المسجّل، والبنك بسعر البيع.
    ينعاد مع كل تغيير وكل فتح، فما يبقى رقم قديم محفوظ */
export function settlePlan(P, base) {
  if (!P || !base) return P; const free = P.chip === 'wildcard' || P.chip === 'freehit', T = P.transfers || [];
  T.forEach((x, i) => { x.cost = free || i < base.ft ? 0 : 4; });
  P.ft = free ? base.ft : Math.max(0, base.ft - T.length);
  let bank = Math.round(base.bank * 10), sq = [...base.squad], ok = true;
  T.forEach((x) => { if (!sq.includes(x.out)) { ok = false; return; } bank += (base.squad.includes(x.out) ? sellPrice10(x.out) : now10(x.out)) - now10(x.in); sq = sq.map((y) => (y === x.out ? x.in : y)); });
  if (ok && sq.length === P.squad.length && sq.every((y) => P.squad.includes(y))) P.bank = bank / 10;
  return P;
}
