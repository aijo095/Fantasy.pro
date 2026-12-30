/* =========================================================
   بطاقة نتيجة مواجهة — صورة 1080×1350 تنحفظ أو تنشارك.
   نصفين يفصلهم خط مايل: إنت يمين وخصمك يسار، قميص كابتن كل واحد، النتيجة، وأهم فروقات الجولة.
   المعاينة تميل وية الإصبع وتلمع، وبيها 3 أشكال.
   d = { gw, league, live, me:{name,mgr,pts,cap,best,diff}, him:{...}, rec:{w,d,l}|null }   (cap/best/diff = {name,team,pos,pts})
========================================================= */
import { tt } from './i18n.js';
import { esc, I, LS, toast } from './ui.js';
import { rr, loadShirt, clip, nq } from './sharecard.js';

/* K = دقة الرسم: الصورة تطلع 2160×2700 */
const K = 2, W = 1080, H = 1350, AR = '"IBM Plex Sans Arabic", system-ui, sans-serif', EN = 'Inter, "IBM Plex Sans Arabic", system-ui, sans-serif';
/* a = جهتك، b = جهة الخصم، hi = لون الفوز */
const LOOKS = {
  green: { n: ['أخضر', 'Green'], a: ['#1F6B45', '#0B3322'], b: ['#12211A', '#08110D'], hi: '#D6F26B', on: '#12210A', tx: '#FFFFFF', mu: 'rgba(255,255,255,.66)', pn: 'rgba(4,14,9,.62)', ln: 'rgba(255,255,255,.13)' },
  night: { n: ['ليلي', 'Night'], a: ['#3340A8', '#141A52'], b: ['#171A2E', '#0A0B16'], hi: '#FFC857', on: '#231700', tx: '#FFFFFF', mu: 'rgba(255,255,255,.66)', pn: 'rgba(6,7,20,.6)', ln: 'rgba(255,255,255,.13)' },
  light: { n: ['فاتح', 'Light'], a: ['#FFFFFF', '#DCEFE2'], b: ['#E3E8E4', '#CBD4CD'], hi: '#1F7A4D', on: '#FFFFFF', tx: '#10231A', mu: 'rgba(16,35,26,.68)', pn: 'rgba(255,255,255,.78)', ln: 'rgba(16,35,26,.13)' },
};
const LOSS = '#E5484D';
/* الأرقام تنرسم من اليسار حتى علامة السالب تطلع بمكانها */
const num = (c, v, x, y) => { const d = c.direction; c.direction = 'ltr'; c.fillText(String(v).replace('-', '−'), x, y); c.direction = d; };
const fit = (c, txt, max, size, w, fam, min = 24) => { do { c.font = `${w} ${size}px ${fam}`; size -= 2; } while (c.measureText(txt).width > max && size > min); return clip(c, txt, max); };

/** المسرح المشترك: الخطوط، النصفين والخط المايل، واسم الدوري. يرجع { cv, c, L, look } */
async function stage(d, look, sub) {
  const L = LOOKS[look] || LOOKS.green;
  try { await Promise.all([`700 60px ${AR}`, `600 30px ${AR}`, `500 30px ${AR}`].map((f) => document.fonts.load(f, 'فوز')).concat([document.fonts.load('800 180px Inter', '0'), document.fonts.load('600 30px Inter', 'A')])); } catch {}
  const cv = document.createElement('canvas'); cv.width = W * K; cv.height = H * K; const c = cv.getContext('2d'); c.scale(K, K); c.imageSmoothingQuality = 'high'; c.direction = 'rtl'; c.textBaseline = 'alphabetic';
  const grad = (cols, x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g; };
  // النصفين
  const tX = 640, bX = 372; // الخط المايل من فوك لجوه
  c.fillStyle = grad(L.b, 0, 0, 260, H); c.fillRect(0, 0, W, H);
  c.beginPath(); c.moveTo(tX, 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(bX, H); c.closePath(); c.save(); c.clip(); c.fillStyle = grad(L.a, W, 0, 620, H); c.fillRect(0, 0, W, H);
  c.globalAlpha = look === 'light' ? 0.35 : 0.07; c.fillStyle = '#fff'; for (let i = 0; i < 9; i += 2) { const x = tX + 30 + i * 74; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 74, 0); c.lineTo(x + 74 + (bX - tX), H); c.lineTo(x + (bX - tX), H); c.fill(); } c.restore();
  c.save(); c.strokeStyle = L.hi; c.lineWidth = 5; c.shadowColor = L.hi; c.shadowBlur = look === 'light' ? 0 : 26 * K; c.beginPath(); c.moveTo(tX, -10); c.lineTo(bX, H + 10); c.stroke(); c.restore();
  // العنوان
  c.textAlign = 'right'; c.fillStyle = L.tx; c.fillText(fit(c, d.league, 372, 38, 700, AR, 27), W - 60, 88);
  c.fillStyle = L.mu; c.font = `500 28px ${AR}`; c.fillText(sub, W - 60, 130);
  if (d.live) { c.textAlign = 'left'; c.font = `700 28px ${AR}`; const x = 60, t = tt('مباشر', 'Live'), w = c.measureText(t).width + 62; rr(c, x, 58, w, 52, 26); c.fillStyle = LOSS; c.fill(); c.beginPath(); c.arc(x + 26, 84, 7, 0, 7); c.fillStyle = '#fff'; c.fill(); c.fillText(t, x + 42, 94); }
  return { cv, c, L };
}

async function drawMatch(d, look) {
  const [sa, sb] = await Promise.all([d.me, d.him].map((s) => (s.cap ? loadShirt(s.cap.team, s.cap.pos) : null)));
  const { cv, c, L } = await stage(d, look, tt(`الجولة ${d.gw}`, `Gameweek ${d.gw}`));
  // الطرفين
  const diff = d.me.pts - d.him.pts, side = (s, im, x, win) => {
    const sz = 268; c.save(); c.shadowColor = `rgba(0,0,0,${look === 'light' ? 0.24 : 0.5})`; c.shadowBlur = 44 * K; c.shadowOffsetY = 24 * K; if (im) c.drawImage(im, x - sz / 2, 168, sz, sz); c.restore();
    c.textAlign = 'center'; c.fillStyle = L.tx; c.fillText(fit(c, s.name, 400, 44, 700, AR), x, 502);
    if (s.mgr) { c.fillStyle = L.mu; c.fillText(fit(c, s.mgr, 380, 27, 500, AR, 20), x, 542); }
    c.fillStyle = win ? L.hi : L.tx; c.globalAlpha = win || !diff ? 1 : 0.62; c.font = `800 204px ${EN}`; num(c, s.pts, x, 732); c.globalAlpha = 1;
  };
  side(d.me, sa, 806, diff > 0); side(d.him, sb, 262, diff < 0);
  // النتيجة
  const n = nq(Math.abs(diff)), txt = d.live ? (diff > 0 ? tt(`متقدم بفارق ${n}`, `Leading by ${diff}`) : diff < 0 ? tt(`متأخر بفارق ${n}`, `Behind by ${-diff}`) : tt('متعادلين هسة', 'Level')) : diff > 0 ? tt(`فوز بفارق ${n}`, `Won by ${diff}`) : diff < 0 ? tt(`خسارة بفارق ${n}`, `Lost by ${-diff}`) : tt('تعادل', 'Draw');
  c.font = `700 40px ${AR}`; const pw = c.measureText(txt).width + 92; c.save(); c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = 24 * K; c.shadowOffsetY = 10 * K; rr(c, W / 2 - pw / 2, 782, pw, 82, 41); c.fillStyle = diff > 0 ? L.hi : diff < 0 ? LOSS : '#EEF2EF'; c.fill(); c.restore();
  c.textAlign = 'center'; c.fillStyle = diff > 0 ? L.on : diff < 0 ? '#fff' : '#17241D'; c.fillText(txt, W / 2, 837);
  // أهم الفروقات
  const rows = [[tt('الكابتن', 'Captain'), 'cap'], [tt('نجم الجولة', 'Top scorer'), 'best'], [tt('أحسن فرق', 'Best differential'), 'diff']].filter(([, k]) => d.me[k] || d.him[k]);
  const py = 902, rh = 98, ph = rows.length * rh; rr(c, 48, py, W - 96, ph, 34); c.fillStyle = L.pn; c.fill(); c.strokeStyle = L.ln; c.lineWidth = 2; c.stroke();
  rows.forEach(([l, k], i) => {
    const y = py + i * rh; if (i) { c.beginPath(); c.moveTo(84, y); c.lineTo(W - 84, y); c.strokeStyle = L.ln; c.stroke(); }
    c.textAlign = 'center'; c.fillStyle = L.mu; c.font = `500 27px ${AR}`; c.fillText(l, W / 2, y + 59);
    const a = d.me[k]?.pts ?? -99, b = d.him[k]?.pts ?? -99;
    [[d.me[k], W - 84, 'right', a > b, -1], [d.him[k], 84, 'left', b > a, 1]].forEach(([p, x, al, up, dir]) => {
      c.textAlign = al; if (!p) { c.fillStyle = L.mu; c.font = `600 30px ${EN}`; c.fillText('—', x, y + 60); return; }
      c.fillStyle = up ? L.hi : L.tx; c.font = `800 42px ${EN}`; const vw = Math.max(58, c.measureText(String(p.pts).replace('-', '−')).width); num(c, p.pts, x, y + 64);
      c.fillStyle = L.tx; c.fillText(fit(c, p.name, 252, 31, 600, EN, 22), x + dir * (vw + 18), y + 60);
    });
  });
  // السجل والتذييل
  if (d.rec) {
    const t = tt(`السجل بينكم: فزت ${d.rec.w}، تعادل ${d.rec.d}، خسرت ${d.rec.l}`, `Head-to-head: ${d.rec.w}W ${d.rec.d}D ${d.rec.l}L`), y = py + ph + 14;
    c.font = `600 28px ${AR}`; c.textAlign = 'center'; const w = c.measureText(t).width + 64; rr(c, W / 2 - w / 2, y, w, 58, 29); c.fillStyle = L.pn; c.fill(); c.strokeStyle = L.ln; c.lineWidth = 2; c.stroke(); c.fillStyle = L.tx; c.fillText(t, W / 2, y + 39);
  }
  c.textAlign = 'right'; c.fillStyle = L.tx; c.font = `700 27px ${AR}`; c.fillText(tt('فانتازي برو', 'Fantasy Pro'), W - 60, 1314);
  c.direction = 'ltr'; c.textAlign = 'left'; c.fillStyle = L.mu; c.font = `500 22px ${EN}`; c.fillText('fantasy-pro-aijo0.vercel.app', 60, 1313);
  return cv;
}

/** عدد + معدود بالعربي: مواجهة وحدة، مواجهتين، 5 مواجهات، 12 مواجهة */
const cnt = (n, one, two, many) => (n === 1 ? `${one} وحدة` : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? `${n} ${many}` : `${n} ${one}`);

/* بطاقة كل المواجهات — ملعب ليلي بقياس الريلز والستوري 9:16 (2160×3840).
   الكتابة كلها بين 230 و1650 من 1920، لأن أزرار الريلز تغطي أعلى الصورة وأسفلها.
   part: all = الصورة كاملة، bg = بدون الأرقام الكبيرة، num = الأرقام وحدها (للحركة بالمعاينة) */
const RH = 1920, HI = '#DDFB74', BAD = '#FF8A80', MU = 'rgba(255,255,255,.72)', LN = 'rgba(255,255,255,.16)', PL = { hi: HI, tx: '#fff', mu: 'rgba(255,255,255,.5)' };
async function drawSeries(d, look, part = 'all') {
  try { await Promise.all([[`700 60px ${AR}`, 'فوز'], [`600 30px ${AR}`, 'فوز'], [`500 30px ${AR}`, 'فوز'], ['800 180px Inter', '0'], ['600 30px Inter', 'A']].map(([f, t]) => document.fonts.load(f, t))); } catch {}
  const cv = document.createElement('canvas'); cv.width = W * K; cv.height = RH * K; const c = cv.getContext('2d'); c.scale(K, K); c.direction = 'rtl'; c.textBaseline = 'alphabetic';
  const lin = (cols, y0, y1, x0 = 0, x1 = 0) => { const g = c.createLinearGradient(x0, y0, x1, y1); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g; };
  const glow = (x, y, R, cols) => { const g = c.createRadialGradient(x, y, 0, x, y, R); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2); };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // ثابت: نفس الجمهور بكل رسمة
  const done = d.rows.filter((x) => !x.live), w = done.filter((x) => x.me > x.him).length, l = done.filter((x) => x.me < x.him).length, dr = done.length - w - l, sum = (k) => done.reduce((q, x) => q + x[k], 0);
  // القائمة تتقسم أعمدة حسب العدد (1 إلى 38)، واللي يبقى من المساحة للأرقام الكبيرة
  const n = d.rows.length, cols = n <= 5 ? 1 : n <= 12 ? 2 : n <= 21 ? 3 : 4, per = Math.ceil(n / cols), rh = Math.min(cols === 1 ? 90 : 76, 430 / per), ph = per * rh + 174, py = 1610 - ph, hz = 700;
  const top = hz + 62, base = py - 52, P = (u, v) => { const z = 1 / (1 + (1 - v) * 1.9), s = (z - 1 / 2.9) / (1 - 1 / 2.9); return [W / 2 + (u - 0.5) * (640 + s * 1500), hz + s * (RH - hz + 260)]; };
  const cv0 = (() => { let a = 0, z = 1; const my = (top + base) / 2 + 8; for (let i = 0; i < 24; i++) { const m = (a + z) / 2; P(0.5, m)[1] < my ? (a = m) : (z = m); } return a; })(); // دائرة الوسط بين الرقمين
  if (part !== 'num') {
    c.fillStyle = lin(['#040910', '#081624', '#0D2A40', '#0F3450'], 0, hz + 10); c.fillRect(0, 0, W, RH);
    // المدرجات والجمهور
    for (let i = 0; i < 5200; i++) { const t = Math.sqrt(rnd()), y = 400 + t * (hz - 404), x = rnd() * W, near = (y - 400) / (hz - 400); c.fillStyle = `hsla(${[210, 42, 0, 140][(rnd() * 4) | 0]},${20 + rnd() * 40}%,${38 + rnd() * 46}%,${(0.06 + rnd() * 0.3) * (0.35 + near * 0.65)})`; c.beginPath(); c.arc(x, y, 1.4 + near * 2.4 + rnd(), 0, 7); c.fill(); }
    for (const y of [492, 590]) { c.fillStyle = 'rgba(4,10,18,.5)'; c.fillRect(0, y, W, 5); }
    const g = c.createLinearGradient(0, 360, 0, hz); [[0, 'rgba(6,16,27,0)'], [0.35, 'rgba(6,16,27,.45)'], [0.62, 'rgba(6,16,27,.6)'], [1, 'rgba(6,16,27,.12)']].forEach(([o, k]) => g.addColorStop(o, k)); c.fillStyle = g; c.fillRect(0, 360, W, hz - 360);
    for (let i = 0; i < 22; i++) { const x = rnd() * W, y = i % 3 ? 604 + rnd() * 84 : 412 + rnd() * 42; glow(x, y, 7 + rnd() * 5, ['rgba(255,255,255,.95)', 'rgba(255,255,255,.25)', 'rgba(255,255,255,0)']); } // فلاشات
    // الكشافات
    for (const fx of [120, 400, 680, 960]) for (let q = 0; q < 2; q++) for (let k = 0; k < 4; k++) { const x = fx - 45 + k * 30, y = 118 + q * 30; glow(x, y, 128, ['rgba(255,255,255,.4)', 'rgba(180,215,255,.09)', 'rgba(0,0,0,0)']); }
    c.fillStyle = '#fff'; for (const fx of [120, 400, 680, 960]) for (let q = 0; q < 2; q++) for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(fx - 45 + k * 30, 118 + q * 30, 9, 0, 7); c.fill(); }
    // الأرضية
    c.fillStyle = '#0C4427'; c.fillRect(0, hz, W, RH - hz); c.fillStyle = lin(['rgba(255,255,255,.2)', 'rgba(255,255,255,0)'], hz, hz + 8); c.fillRect(0, hz, W, 8);
    const poly = (a) => { c.beginPath(); a.forEach((p, i) => { const q = P(...p); if (i) c.lineTo(...q); else c.moveTo(...q); }); c.closePath(); };
    for (let i = 0; i < 12; i++) { poly([[i / 12, 0], [(i + 1) / 12, 0], [(i + 1) / 12, 1], [i / 12, 1]]); c.fillStyle = i % 2 ? '#1C8A4C' : '#167A41'; c.fill(); }
    c.strokeStyle = 'rgba(255,255,255,.74)'; c.lineWidth = 5; c.lineJoin = 'round'; poly([[0.02, 0.03], [0.98, 0.03], [0.98, 0.99], [0.02, 0.99]]); c.stroke(); c.beginPath(); c.moveTo(...P(0.5, 0.03)); c.lineTo(...P(0.5, 1)); c.stroke();
    const [cx, cy] = P(0.5, cv0); c.beginPath(); c.ellipse(cx, cy, 112, 92, 0, 0, 7); c.stroke();
    if (dr) { c.fillStyle = '#167A41'; c.beginPath(); c.ellipse(cx, cy, 109, 89, 0, 0, 7); c.fill(); }
    c.fillStyle = lin(['rgba(255,255,255,.14)', 'rgba(0,0,0,0)', 'rgba(0,0,0,.3)', 'rgba(0,0,0,.66)'], hz, RH); c.fillRect(0, hz, W, RH - hz);
    c.textAlign = 'center'; if (dr) { c.fillStyle = '#fff'; c.font = `800 66px ${EN}`; num(c, dr, cx, cy + 14); c.fillStyle = 'rgba(255,255,255,.82)'; c.font = `600 27px ${AR}`; c.fillText(tt('تعادل', 'draws'), cx, cy + 54); }
    // العنوان والاسمين
    c.fillStyle = '#fff'; c.fillText(fit(c, d.league, 860, 54, 700, AR), W / 2, 296); c.fillStyle = MU; c.font = `500 32px ${AR}`; c.fillText(d.kind === 'h' ? tt(cnt(done.length, 'مواجهة', 'مواجهتين', 'مواجهات'), `${done.length} meetings`) : tt(`${cnt(done.length, 'جولة', 'جولتين', 'جولات')} وجه لوجه`, `${done.length} gameweeks`), W / 2, 348);
    [[d.me, 822], [d.him, 258]].forEach(([s, x]) => { c.save(); c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = 18 * K; c.fillStyle = '#fff'; c.fillText(fit(c, s.name, 450, 58, 700, AR), x, 520); c.fillStyle = 'rgba(255,255,255,.82)'; if (s.mgr) c.fillText(fit(c, s.mgr, 440, 31, 500, AR, 22), x, 568); c.restore(); });
  }
  if (part !== 'bg') { // كم مرة فاز كل واحد: المتقدم بلون الفوز
    let sz = Math.min(500, (base - top) / 0.73); c.font = `800 ${sz}px ${EN}`; const mw = Math.max(c.measureText(String(w)).width, c.measureText(String(l)).width); if (mw > 318) sz *= 318 / mw;
    const by = (top + base) / 2 + sz * 0.364; c.textAlign = 'center'; [[w, 830, w > l], [l, 250, l > w]].forEach(([v, x, on]) => { c.font = `800 ${sz}px ${EN}`; c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 30 * K; c.shadowOffsetY = 18 * K; c.fillStyle = on ? lin(['#FFFFFF', '#F2FFC4', '#D3F552'], by - sz * 0.73, by) : w === l ? lin(['#FFFFFF', '#E3EFE7'], by - sz * 0.73, by) : lin(['#DCE6E0', '#A9BDB1'], by - sz * 0.73, by); num(c, v, x, by); c.restore(); });
    if (part === 'num') return cv;
  }
  // اللوحة: النتائج والمجموع
  rr(c, 54, py, W - 108, ph, 42); c.fillStyle = 'rgba(5,24,14,.93)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 2; c.stroke();
  const lw = (W - 108) / cols, fs = Math.min(cols === 1 ? 52 : cols === 2 ? 38 : cols === 3 ? 30 : 26, rh * 0.62), small = Math.min(cols === 1 ? 34 : cols === 2 ? 27 : 22, rh * 0.5);
  d.rows.forEach((x, i) => {
    const col = Math.floor(i / per), k = i % per, xr = W - 54 - col * lw, y = py + 14 + k * rh, by = y + rh / 2 + fs * 0.36, R = x.live ? 'live' : x.me > x.him ? 'w' : x.me < x.him ? 'l' : 'd', kc = R === 'w' ? HI : R === 'd' ? 'rgba(255,255,255,.7)' : BAD;
    if (k) { c.beginPath(); c.moveTo(xr - 28, y); c.lineTo(xr - lw + 28, y); c.strokeStyle = 'rgba(255,255,255,.09)'; c.lineWidth = 1.5; c.stroke(); }
    if (col && !k) { c.beginPath(); c.moveTo(xr, py + 26); c.lineTo(xr, py + 14 + per * rh - 10); c.strokeStyle = LN; c.lineWidth = 1.5; c.stroke(); }
    c.textAlign = 'right'; c.fillStyle = MU; c.font = `500 ${small}px ${AR}`; c.fillText(cols > 2 ? tt(`ج${x.gw}`, `GW${x.gw}`) : tt(`الجولة ${x.gw}`, `GW${x.gw}`), xr - (cols === 1 ? 44 : cols === 2 ? 32 : 24), by - 1);
    pair(c, PL, x.me, x.him, cols === 1 ? W / 2 : xr - lw * (cols === 2 ? 0.63 : 0.6), by, fs);
    if (cols === 1) { c.textAlign = 'left'; c.fillStyle = kc; c.font = `700 34px ${AR}`; c.fillText({ w: tt('فوز', 'Win'), l: tt('خسارة', 'Loss'), d: tt('تعادل', 'Draw'), live: tt('جارية', 'Live') }[R], 98, by - 2); } else { c.beginPath(); c.arc(xr - lw + (cols === 2 ? 38 : 26), y + rh / 2, cols === 2 ? 9 : 7, 0, 7); c.fillStyle = kc; c.fill(); }
  });
  const sy = py + 14 + per * rh + 10, av = (k) => (sum(k) / Math.max(1, done.length)).toFixed(1).replace('.0', ''), big = [...done].sort((p, q) => (w >= l ? q.me - q.him - (p.me - p.him) : q.him - q.me - (p.him - p.me)))[0], bd = big ? Math.abs(big.me - big.him) : 0, cw = (W - 108) / 3;
  c.beginPath(); c.moveTo(98, sy); c.lineTo(W - 98, sy); c.strokeStyle = LN; c.lineWidth = 2; c.stroke();
  [[tt('المجموع', 'Total'), sum('me'), sum('him')], [tt('المعدل', 'Average'), av('me'), av('him')], [w >= l ? tt('أكبر فوز إلك', 'Your biggest win') : tt('أكبر فوز إله', 'His biggest win'), null]].forEach(([lb, m, h], i) => {
    const x = W - 54 - cw * (i + 0.5); c.textAlign = 'center'; c.fillStyle = MU; c.font = `500 28px ${AR}`; c.fillText(lb, x, sy + 54);
    if (m != null) pair(c, PL, m, h, x, sy + 112, 42); else { c.fillStyle = '#fff'; c.font = `800 42px ${EN}`; num(c, bd ? '+' + bd : '—', x, sy + 112); }
  });
  c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = `700 32px ${AR}`; c.fillText(tt('فانتازي برو', 'Fantasy Pro'), W - 72, 1670); c.direction = 'ltr'; c.textAlign = 'left'; c.fillStyle = 'rgba(255,255,255,.62)'; c.font = `500 24px ${EN}`; c.fillText('fantasy-pro-aijo0.vercel.app', 72, 1669);
  return cv;
}
/** رقمين يمين (إنت) ويسار (هو) بينهم شخطة، والأعلى بلون الفوز */
function pair(c, L, a, b, x, y, fs) {
  c.font = `800 ${fs}px ${EN}`; const g = fs * 0.42; c.fillStyle = L.mu; c.textAlign = 'center'; c.fillText('-', x, y);
  c.fillStyle = +a > +b ? L.hi : L.tx; c.textAlign = 'left'; num(c, a, x + g, y); c.fillStyle = +b > +a ? L.hi : L.tx; c.textAlign = 'right'; num(c, b, x - g, y);
}

const draw = (d, look, part) => (d.rows ? drawSeries(d, look, part) : drawMatch(d, look));
const toBlob = (cv, t = 'image/png') => new Promise((r) => cv.toBlob((b) => { cv.width = cv.height = 0; r(b); }, t, 0.95)); // نفرّغ الكانفس فوراً حتى ما يثقل على ذاكرة التلفون

let cur = null, blob = null, url = '', seq = 0;
const file = () => new File([blob], cur?.rows ? 'fantasy-pro-h2h.jpg' : `fantasy-pro-gw${cur?.gw || ''}-h2h.png`, { type: blob.type });
const canShare = () => { try { return !!navigator.canShare?.({ files: [new File([new Blob(['x'])], 'x.png', { type: 'image/png' })] }); } catch { return false; } };
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const lookNow = () => { const l = LS.get('fp_mcard', 'green'); return LOOKS[l] ? l : 'green'; };

export function matchCardHTML(d) {
  cur = d; const l = lookNow(), sh = canShare();
  return `<div class="mcd${d.rows ? ' tall' : ''}"><div class="mcd-st"><div class="mcd-c" id="mcdCard" data-l="${l}"><img id="mcdImg" alt="${esc(d.rows ? tt(`سجل كل المواجهات بين ${d.me.name} و${d.him.name}`, `All meetings: ${d.me.name} v ${d.him.name}`) : tt(`نتيجة الجولة ${d.gw}: ${d.me.name} ${d.me.pts}، ${d.him.name} ${d.him.pts}`, `GW${d.gw}: ${d.me.name} ${d.me.pts}, ${d.him.name} ${d.him.pts}`))}" draggable="false"><span class="mcd-ly" id="mcdLy" aria-hidden="true"></span><i class="mcd-g" aria-hidden="true"></i></div></div>
    ${d.rows ? '' : `<div class="mcd-l" role="radiogroup" aria-label="${tt('شكل البطاقة', 'Card style')}">${Object.entries(LOOKS).map(([k, x]) => `<button role="radio" aria-checked="${k === l}" data-k="${k}" onclick="mcLook('${k}')"><i style="background:linear-gradient(105deg,${x.b[0]} 47%,${x.hi} 47% 53%,${x.a[0]} 53%)"></i>${tt(...x.n)}</button>`).join('')}</div>`}
    <div class="mcd-b"><button class="btn btn-p" id="mcdSave" disabled onclick="mcSave()">${I('i-download')}${tt('احفظ صورة', 'Save image')}</button>${sh ? `<button class="btn btn-g" id="mcdShare" disabled onclick="mcShare()">${I('i-send')}${tt('مشاركة', 'Share')}</button>` : ''}</div>
    ${isIOS() && sh ? `<p class="mut mcd-h">${tt('اضغط «احفظ صورة» واختار «حفظ الصورة» من القائمة، أو اضغط مطولاً على البطاقة.', 'Tap Save image, then choose Save Image, or long-press the card.')}</p>` : ''}</div>`;
}
export async function paintCard(first = false) {
  document.getElementById('mcdCard')?.classList.remove('ly'); const my = ++seq, look = lookNow(), b = await toBlob(await draw(cur, look), cur.rows ? 'image/jpeg' : 'image/png'); if (my !== seq) return;
  const img = document.getElementById('mcdImg'), card = document.getElementById('mcdCard'); if (!img || !b) return;
  blob = b; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); img.src = url; await img.decode?.().catch(() => {});
  ['mcdSave', 'mcdShare'].forEach((i) => { const x = document.getElementById(i); if (x) x.disabled = false; });
  card.classList.add('on'); if (first) { bindTilt(card); setTimeout(() => card.classList.add('shine'), 520); }
  if (cur.rows) layers(my, look);
}
/* طبقتين للحركة: الملعب، والأرقام الكبيرة فوكه تتحرك أكثر وتلمع. من البطاقة ثابتة تنشاف الصورة الكاملة نفسها */
let lyUrls = [];
async function layers(my, look) {
  const box = document.getElementById('mcdLy'); if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return; box.innerHTML = '';
  const bg = await toBlob(await draw(cur, look, 'bg'), 'image/jpeg'); if (my !== seq) return; const cr = await toBlob(await draw(cur, look, 'num')); if (my !== seq || !bg || !cr || !box.isConnected) return;
  lyUrls.forEach((u) => URL.revokeObjectURL(u)); lyUrls = [URL.createObjectURL(bg), URL.createObjectURL(cr)];
  box.innerHTML = `<img src="${lyUrls[0]}" alt=""><span class="mcd-cr"><img src="${lyUrls[1]}" alt=""><i style="-webkit-mask-image:url(${lyUrls[1]});mask-image:url(${lyUrls[1]})"><b></b></i></span>`;
  await Promise.all([...box.querySelectorAll('img')].map((x) => x.decode?.().catch(() => {}))); if (my === seq) document.getElementById('mcdCard')?.classList.add('ly');
}
/* الميلان: البطاقة تتبع الإصبع، ومن ترفعه ترجع بنعومة */
function bindTilt(card) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let raf = 0; const st = card.parentElement;
  const set = (e) => { const r = st.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { card.classList.add('drag'); card.style.transform = `rotateX(${((0.5 - y) * 14).toFixed(2)}deg) rotateY(${((x - 0.5) * 18).toFixed(2)}deg) scale(1.015)`; card.querySelector('.mcd-g').style.transform = `translate(${((x - 0.5) * 70).toFixed(1)}%,${((y - 0.5) * 50).toFixed(1)}%)`; const cr = card.querySelector('.mcd-cr'); if (cr) { cr.style.transform = `translate(${((x - 0.5) * 16).toFixed(1)}px,${((y - 0.5) * 12).toFixed(1)}px) scale(1.012)`; cr.querySelector('b').style.transform = `translateX(${((x - 0.5) * 130).toFixed(1)}%)`; } }); };
  const off = () => { cancelAnimationFrame(raf); card.classList.remove('drag'); card.style.transform = ''; const cr = card.querySelector('.mcd-cr'); if (cr) cr.style.transform = ''; };
  st.addEventListener('pointerdown', set); st.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.pressure > 0 || e.buttons) set(e); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((k) => st.addEventListener(k, off));
}
Object.assign(window, {
  mcLook: (k) => { if (k === lookNow()) return; LS.set('fp_mcard', k); document.querySelectorAll('.mcd-l button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.k === k))); paintCard(); },
  mcShare: async () => { if (!blob) return; try { await navigator.share({ files: [file()] }); } catch (e) { if (e?.name !== 'AbortError') toast(tt('ما كدرنا نفتح المشاركة، استخدم «احفظ صورة»', 'Share failed, use Save image')); } },
  mcSave: () => {
    if (!blob) return; if (isIOS() && canShare()) return window.mcShare(); // بالآيفون الحفظ بالصور يمر من قائمة المشاركة
    const a = document.createElement('a'); a.href = url; a.download = file().name; document.body.append(a); a.click(); a.remove(); toast(tt('انحفظت الصورة', 'Image saved'));
  },
});
