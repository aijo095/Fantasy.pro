/* =========================================================
   سجل موسمك الكامل: تشكيلتك بكل جولة من أول الموسم (مو آخر كم جولة).
   أي رقم مكتوب «بالموسم» أو «عندك كذا جولة» لازم يطلع من هنا.
   القاعدة: إذا ناقصة ولو جولة وحدة، ما نعرض رقم ناقص — نرجّع missing والواجهة تكول ما كملت.
   الجولة اللي ثبّتها الفانتازي (checked) تنحفظ بالتلفون للأبد وما تنجلب مرة ثانية.
========================================================= */
import { ST } from './store.js';
import * as FPL from './fpl.js';
import { LS } from './ui.js';

const KEY = (id) => `fp_season_log_v1_${id}`;
const ev = (g) => ST.G.events.find((e) => e.id === g);
const pack = (d) => ({ chip: d.active_chip || null, p: d.picks.map((x) => [x.element, x.multiplier, x.position, x.is_captain ? 1 : x.is_vice_captain ? 2 : 0]) });
async function pool(items, n, fn) { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) { const x = q.shift(); try { await fn(x); } catch {} } })); }
const read = (id) => { const c = LS.get(KEY(id)); return { picks: c?.picks || {}, pts: c?.pts || {} }; };
let BUSY = null, FULL = null;

/** تشكيلاتك بكل جولات الموسم (ويّاها الجولة الجارية) */
export async function seasonPicks() {
  const id = ST.E?.entry?.id; if (!id || !ST.G) return null;
  const gws = (ST.E.hist?.current || []).map((h) => h.event).sort((a, b) => a - b);
  if (BUSY?.id === id) return BUSY.p;
  const run = (async () => {
    const c = read(id), out = {}; let add = false;
    gws.forEach((g) => { if (c.picks[g]) out[g] = c.picks[g]; });
    await pool(gws.filter((g) => !out[g]), 4, async (g) => {
      const d = g === ST.E.gw && ST.E.picks?.picks ? ST.E.picks : await FPL.fetchPicks(id, g); if (!d?.picks?.length) return;
      out[g] = pack(d); if (ev(g)?.checked) { c.picks[g] = out[g]; add = true; }
    });
    if (add) LS.set(KEY(id), { ...read(id), picks: c.picks });
    return { id, gws, picks: out, missing: gws.filter((g) => !out[g]) };
  })();
  BUSY = { id, p: run }; try { return await run; } finally { BUSY = null; }
}

/** قراراتك ويا لاعب من تشكيلاتك الفعلية. rows = سجل اللاعب الرسمي (نقاطه بكل جولة) */
export async function decisions(pid, rows) {
  const S = await seasonPicks(); if (!S) return null; if (S.missing.length) return { missing: S.missing };
  const pts = {}; (rows || []).forEach((r) => (pts[r.round] = (pts[r.round] || 0) + r.total_points));
  if (ST.live && ST.liveRawGW && !ev(ST.liveRawGW)?.checked && ST.live[pid]) pts[ST.liveRawGW] = ST.live[pid].total_points || 0;
  const d = { from: null, bought: [], sold: [], owned: 0, xi: 0, bench: 0, pts: 0, capN: 0, capPts: 0, fhIn: [], fhOut: [] };
  let had = null;
  S.gws.forEach((g) => {
    const P = S.picks[g], x = P.p.find((y) => y[0] === pid), v = pts[g] || 0;
    if (x) { d.owned++; x[2] <= 11 ? d.xi++ : d.bench++; d.pts += v * x[1]; if (x[3] === 1) { d.capN++; d.capPts += v * x[1]; } }
    // الفري هت تشكيلة مؤقتة: ما نحسبها بيع ولا شراء
    if (P.chip === 'freehit') { if (x && !had) d.fhIn.push(g); if (!x && had) d.fhOut.push(g); return; }
    if (x && had === null) d.from = g; else if (x && !had) d.bought.push(g); else if (!x && had) d.sold.push(g);
    had = !!x;
  });
  return d;
}

/** سجل الموسم للمربع المتفاعل: كل الجولات المنتهية + نقاط لاعبيك واللاعبين اللي بدّلتهم */
export async function ensureSeason() {
  const S = await seasonPicks(); if (!S || S.missing.length) return null;
  const c = read(S.id), fin = S.gws.filter((g) => ev(g)?.fin), pts = {}; let add = false;
  const ids = new Set((ST.E.transfers || []).flatMap((t) => [t.element_in, t.element_out])); Object.values(S.picks).forEach((P) => P.p.forEach((x) => ids.add(x[0])));
  await pool(fin, 2, async (g) => {
    if (c.pts[g]) { pts[g] = c.pts[g]; return; }
    const l = await FPL.loadLive(g), o = {}; if (!l?.elements?.length) return;
    l.elements.forEach((e) => { if (ids.has(e.id) && e.stats.total_points) o[e.id] = [e.stats.total_points]; }); pts[g] = o;
    if (ev(g)?.checked) { c.pts[g] = o; add = true; }
  });
  if (add) LS.set(KEY(S.id), { ...read(S.id), pts: c.pts });
  if (fin.some((g) => !pts[g])) return null;
  return (FULL = { id: S.id, picks: Object.fromEntries(fin.map((g) => [g, S.picks[g]])), pts });
}
export const seasonFull = () => (FULL && FULL.id === ST.E?.entry?.id ? FULL : null);

/* العدد والمعدود بالعربي */
const plural = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`);
export const gwWord = (n) => plural(n, 'جولة وحدة', 'جولتين', 'جولات', 'جولة');
export const ptWord = (n) => plural(n, 'نقطة وحدة', 'نقطتين', 'نقاط', 'نقطة');
export const timesWord = (n) => plural(n, 'مرة وحدة', 'مرتين', 'مرات', 'مرة');
