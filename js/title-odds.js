/* =========================================================
   نسبة الفوز بالدوري الكلاسيكي
   حساب مباشر بدون أرقام عشوائية: نفس البيانات تعطي نفس النسب بالضبط، والمجموع دائماً 100%.

   لكل مدرب نتوقع مجموعه بنهاية الموسم (متوسط + مجال خطأ) من:
   1. مجموعه هسة، ومنه النقاط المباشرة واللاعبين الباقين بالجولة الجارية
   2. مستواه مقابل منافسينه جولة بجولة: الجولات الأخيرة وزنها أكبر، والحظ ينشال منه (الفرق الكبير بجولات قليلة ما يعتبر مستوى)
   3. قوة تشكيلته الحالية بالأربع جولات الجاية
   4. الكروت الباقية عنده
   وبعدها نحسب احتمال إن مجموعه يطلع أعلى من الكل.
   الأرقام كلها «فرق عن معدل المجموعة»، لأن اللي يربحه الكل سوية ما يغير الترتيب.
========================================================= */
export const CHIP_VAL = { wildcard: 6, freehit: 7, bboost: 9, '3xc': 7 }; // متوسط تقريبي لربح الكرت
const NEAR = [0.6, 0.45, 0.3, 0.2]; // وزن التشكيلة الحالية بالجولات الجاية، يقل لأن الفرق تتغير بالانتقالات
const HALF = 12, TAU0 = 2.4, SD0 = 12.5, DRIFT = 0.04;
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** دالة التوزيع الطبيعي التراكمية (دقتها 1e-7) */
function Phi(z) {
  if (z < -8) return 0; if (z > 8) return 1;
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989422804014327 * Math.exp(-z * z / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - p : p;
}
/** احتمال كل واحد يكون الأعلى: Σ φᵢ(x)·Πⱼ Φⱼ(x) */
export function chanceTop(D) {
  if (D.length < 2) return D.map(() => 1);
  const best = Math.max(...D.map((d) => d.m));
  if (D.every((d) => d.s < 1e-6)) { const w = D.map((d) => (d.m === best ? 1 : 0)), n = w.reduce((a, b) => a + b, 0); return w.map((x) => x / n); }
  const E = D.map((d) => ({ m: d.m, s: Math.max(0.5, d.s) }));
  const lo = Math.max(...E.map((d) => d.m - 7 * d.s)), hi = Math.max(...E.map((d) => d.m + 7 * d.s));
  const step = Math.min((hi - lo) / 400, Math.min(...E.map((d) => d.s)) / 4), n = Math.min(4000, Math.ceil((hi - lo) / step)), h = (hi - lo) / n;
  const P = E.map(() => 0);
  for (let k = 0; k <= n; k++) {
    const x = lo + k * h, C = E.map((d) => Phi((x - d.m) / d.s)); let zero = 0, lg = 0;
    for (const c of C) if (c <= 1e-300) zero++; else lg += Math.log(c);
    if (zero > 1) continue;
    for (let i = 0; i < E.length; i++) { if (zero && C[i] > 1e-300) continue; const z = (x - E[i].m) / E[i].s; P[i] += Math.exp((zero ? lg : lg - Math.log(C[i])) - z * z / 2) / E[i].s; }
  }
  const sum = P.reduce((a, b) => a + b, 0) || 1; return P.map((p) => p / sum);
}

/**
 * ms: [{ total, hist:[{g, pts, chip}]|null, games, past:[نقاط مواسم سابقة], near:[xp]|null, left:{اللاعب:{w,xp}}|null, chips }]
 * R: الجولات الباقية بعد الجولة الحالية
 */
export function titleOdds(ms, R) {
  if (!ms.length) return [];
  // --- المستوى: فرق كل جولة عن معدل المجموعة، بعد ما نشيل أثر الكرت
  const H = ms.filter((m) => m.hist?.length), gw = {};
  const adj = (x) => x.pts - (x.chip && x.chip !== 'wildcard' ? CHIP_VAL[x.chip] || 0 : 0);
  H.forEach((m) => m.hist.forEach((x) => (gw[x.g] ||= []).push(adj(x))));
  const last = Math.max(0, ...Object.keys(gw).map(Number)), mean = Object.fromEntries(Object.entries(gw).map(([g, a]) => [g, avg(a)]));
  const S = ms.map(() => null);
  ms.forEach((m, i) => {
    if (!m.hist?.length) return; let sw = 0, sw2 = 0, sd = 0;
    const d = m.hist.filter((x) => gw[x.g].length > 1).map((x) => ({ w: 0.5 ** ((last - x.g) / HALF), v: adj(x) - mean[x.g] })); if (!d.length) return;
    d.forEach((x) => { sw += x.w; sw2 += x.w * x.w; sd += x.w * x.v; }); const mu = sd / sw;
    S[i] = { mu, k: sw2 / (sw * sw), ss: d.reduce((a, x) => a + (x.v - mu) ** 2, 0), n: d.length };
  });
  const ok = S.filter(Boolean), dof = ok.reduce((a, s) => a + s.n - 1, 0), pooled = (ok.reduce((a, s) => a + s.ss, 0) + 40 * SD0 ** 2) / (dof + 40);
  // المدربين اللي ما جبنا سجلهم: معدلهم من مجموعهم بالجدول
  const rate = (m) => m.total / Math.max(1, m.games), ref = avg(H.length ? H.map(rate) : ms.map(rate));
  ms.forEach((m, i) => { if (!S[i]) S[i] = { mu: rate(m) - ref, k: 1 / Math.max(1, m.games), ss: 0, n: 1 }; });
  S.forEach((s) => { s.v = (s.ss + 14 * pooled) / (s.n - 1 + 14); });
  const mom = ok.length > 2 ? ok.reduce((a, s) => a + s.mu ** 2, 0) / (ok.length - 1) - avg(ok.map((s) => s.v * s.k)) : TAU0 ** 2;
  const tau2 = clamp((10 * TAU0 ** 2 + ok.length * Math.max(0, mom)) / (10 + ok.length), 1.2 ** 2, 4 ** 2);
  const pastAvg = ms.map((m) => (m.past?.length ? avg(m.past) : null)), pRef = avg(pastAvg.filter((x) => x != null));
  S.forEach((s, i) => { const prior = pastAvg[i] == null ? 0 : clamp(((pastAvg[i] - pRef) / 38) * 0.25, -2, 2), B = tau2 / (tau2 + s.v * s.k); s.post = prior + B * (s.mu - prior); s.pv = tau2 * (1 - B); });
  // --- الباقي من الجولة الجارية: اللاعب المشترك بين الكل يلغي نفسه
  const L = ms.filter((m) => m.left), own = {};
  L.forEach((m) => Object.entries(m.left).forEach(([id, x]) => { const o = (own[id] ||= { w: 0, xp: x.xp }); o.w += x.w / L.length; }));
  const base = Object.values(own).reduce((a, o) => a + o.w * o.xp, 0);
  const nearRef = NEAR.map((_, k) => avg(ms.filter((m) => m.near?.[k] != null).map((m) => m.near[k])));
  const chipRef = avg(ms.map((m) => m.chips || 0));
  const D = ms.map((m, i) => {
    const s = S[i]; let mu = m.total, v = 0;
    if (m.left) { let e = 0; for (const id in own) { const w = m.left[id]?.w || 0; e += w * own[id].xp; v += (w - own[id].w) ** 2 * (3 * own[id].xp + 1); } mu += e; } else mu += base;
    let skillW = 0; for (let k = 0; k < R; k++) { const w = k < NEAR.length && m.near?.[k] != null ? NEAR[k] : 0; skillW += 1 - w; if (w) mu += w * clamp(m.near[k] - nearRef[k], -12, 12); }
    mu += skillW * s.post + (R ? (m.chips || 0) - chipRef : 0);
    v += R * s.v + skillW ** 2 * s.pv + (DRIFT * R ** 3) / 3;
    return { m: mu, s: Math.sqrt(v) };
  });
  const P = chanceTop(D), perGw = avg(Object.values(H.reduce((o, m) => { m.hist.forEach((x) => (o[x.g] ||= []).push(x.pts)); return o; }, {})).map(avg)) || ref;
  return P.map((p, i) => ({ p: p * 100, fin: Math.round(D[i].m + R * perGw), sd: D[i].s, skill: S[i].post }));
}

/** تقريب لأعداد صحيحة مجموعها 100 بالضبط (أكبر البواقي) */
export function round100(a) {
  const s = a.reduce((x, y) => x + y, 0); if (!(s > 0)) return a.map(() => 0);
  const v = a.map((x) => (x / s) * 100), f = v.map(Math.floor); let left = 100 - f.reduce((x, y) => x + y, 0);
  v.map((x, i) => [x - f[i], i]).sort((x, y) => y[0] - x[0] || x[1] - y[1]).forEach(([, i]) => { if (left > 0) { f[i]++; left--; } });
  return f;
}
