/* =========================================================
   بطاقة نتيجة مواجهة — صورة 1080×1350 تنحفظ أو تنشارك.
   نصفين يفصلهم خط مايل: إنت يمين وخصمك يسار، قميص كابتن كل واحد، النتيجة، وأهم فروقات الجولة.
   المعاينة تميل وية الإصبع وتلمع، وبيها 3 أشكال.
   d = { gw, league, live, me:{name,mgr,pts,cap,best,diff}, him:{...}, rec:{w,d,l}|null }   (cap/best/diff = {name,team,pos,pts})
========================================================= */
import { tt } from './i18n.js';
import { esc, I, LS, toast } from './ui.js';
import { rr, loadShirt, clip, nq } from './sharecard.js';
import { drawCrest } from './crest.js';

/* K = دقة الرسم: الصورة تطلع 2160×2700 */
const K = 2, W = 1080, H = 1350, AR = '"IBM Plex Sans Arabic", system-ui, sans-serif', EN = 'Inter, "IBM Plex Sans Arabic", system-ui, sans-serif';
/* a = جهتك، b = جهة الخصم، hi = لون الفوز */
const LOOKS = {
  green: { n: ['أخضر', 'Green'], ca: ['#2FA36B', '#07311F'], cb: ['#3B4A55', '#10171C'], a: ['#1F6B45', '#0B3322'], b: ['#12211A', '#08110D'], hi: '#D6F26B', on: '#12210A', tx: '#FFFFFF', mu: 'rgba(255,255,255,.66)', pn: 'rgba(4,14,9,.62)', ln: 'rgba(255,255,255,.13)' },
  night: { n: ['ليلي', 'Night'], ca: ['#5465F0', '#12174F'], cb: ['#45506A', '#0F1322'], a: ['#3340A8', '#141A52'], b: ['#171A2E', '#0A0B16'], hi: '#FFC857', on: '#231700', tx: '#FFFFFF', mu: 'rgba(255,255,255,.66)', pn: 'rgba(6,7,20,.6)', ln: 'rgba(255,255,255,.13)' },
  light: { n: ['فاتح', 'Light'], ca: ['#2FA36B', '#07311F'], cb: ['#55636E', '#1B252C'], a: ['#FFFFFF', '#DCEFE2'], b: ['#E3E8E4', '#CBD4CD'], hi: '#1F7A4D', on: '#FFFFFF', tx: '#10231A', mu: 'rgba(16,35,26,.68)', pn: 'rgba(255,255,255,.78)', ln: 'rgba(16,35,26,.13)' },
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

/* بطاقة كل المواجهات: السجل بأرقام كبيرة، المجموع والمعدل وأكبر فوز، ونتيجة كل جولة. القائمة تتقسم أعمدة حسب العدد (من 1 إلى 38) */
async function drawSeries(d, look, part = 'all') {
  const done = d.rows.filter((x) => !x.live), w = done.filter((x) => x.me > x.him).length, l = done.filter((x) => x.me < x.him).length, dr = done.length - w - l, sum = (k) => done.reduce((q, x) => q + x[k], 0);
  const g0 = d.rows[0].gw, g1 = d.rows[d.rows.length - 1].gw, h2h = d.kind === 'h';
  const { cv, c, L } = await stage({ ...d, live: false }, look, h2h ? tt(cnt(done.length, 'مواجهة', 'مواجهتين', 'مواجهات'), `${done.length} meetings`) : tt(`${cnt(done.length, 'جولة', 'جولتين', 'جولات')} وجه لوجه`, `${done.length} gameweeks`));
  // القائمة أول، لأن المساحة اللي تبقى تروح للقمصان
  const n = d.rows.length, cols = n <= 5 ? 1 : n <= 12 ? 2 : n <= 21 ? 3 : 4, per = Math.ceil(n / cols), rh = Math.min(cols === 1 ? 92 : 78, 384 / per), ph = per * rh + 20, py = 1268 - ph, dy = Math.min(230, 404 - ph);
  const sz = 176 + dy * 0.6, y0 = 160, bt = sz - 6; // bt = وين يخلص الشعار ويبدي الاسم
  const crest = (k, s, x, win, col) => drawCrest(k, x, y0 + sz * 0.52, sz * 0.62, { name: s.name, metal: win || w === l ? 'gold' : 'steel', col, top: win }, K);
  if (part === 'crest') { const o = document.createElement('canvas'); o.width = W * K; o.height = H * K; const k = o.getContext('2d'); k.scale(K, K); crest(k, d.me, 812, w > l, L.ca); crest(k, d.him, 262, l > w, L.cb); return o; } // الشعارين وحدهم، للحركة
  const side = (s, col, x, win, v, lbl) => {
    if (part === 'all') crest(c, s, x, win, col);
    const b = y0 + bt; c.textAlign = 'center'; c.fillStyle = L.tx; c.fillText(fit(c, s.name, 400, 42, 700, AR), x, b + 54); if (s.mgr) { c.fillStyle = L.mu; c.fillText(fit(c, s.mgr, 380, 25, 500, AR, 20), x, b + 90); }
    c.fillStyle = win ? L.hi : L.tx; c.globalAlpha = win || w === l ? 1 : 0.62; c.font = `800 186px ${EN}`; num(c, v, x, b + 252); c.globalAlpha = 1; c.fillStyle = L.mu; c.font = `600 28px ${AR}`; c.fillText(lbl, x, b + 296);
  };
  side(d.me, L.ca, 812, w > l, w, tt('فوز إلك', 'wins')); side(d.him, L.cb, 262, l > w, l, tt('فوز إله', 'wins'));
  const b0 = y0 + bt; if (dr) { const cx = 640 - 268 * ((b0 + 190) / H); c.beginPath(); c.arc(cx, b0 + 190, 62, 0, 7); c.fillStyle = L.b[0]; c.fill(); c.strokeStyle = L.hi; c.lineWidth = 4; c.stroke(); c.textAlign = 'center'; c.fillStyle = L.tx; c.font = `800 46px ${EN}`; num(c, dr, cx, b0 + 196); c.font = `600 21px ${AR}`; c.fillStyle = L.mu; c.fillText(tt('تعادل', 'draws'), cx, b0 + 226); }
  // الخلاصة
  const txt = w > l ? tt(`السجل إلك: ${w} مقابل ${l}`, `You lead ${w}-${l}`) : l > w ? tt(`السجل إله: ${l} مقابل ${w}`, `He leads ${l}-${w}`) : tt('السجل متعادل بينكم', 'All square'), yy = b0 + 324;
  c.font = `700 36px ${AR}`; const pw = c.measureText(txt).width + 84; c.save(); c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = 22 * K; c.shadowOffsetY = 9 * K; rr(c, W / 2 - pw / 2, yy, pw, 72, 36); c.fillStyle = w > l ? L.hi : l > w ? LOSS : '#EEF2EF'; c.fill(); c.restore();
  c.textAlign = 'center'; c.fillStyle = w > l ? L.on : l > w ? '#fff' : '#17241D'; c.fillText(txt, W / 2, yy + 49);
  // المجموع والمعدل وأكبر فوز
  const sy = yy + 92, sh = Math.max(96, py - 18 - sy), cw = (W - 96) / 3, av = (k) => (sum(k) / Math.max(1, done.length)).toFixed(1).replace('.0', ''), big = [...done].sort((p, q) => (w >= l ? q.me - q.him - (p.me - p.him) : q.him - q.me - (p.him - p.me)))[0], bd = big ? Math.abs(big.me - big.him) : 0;
  const box = Math.min(sh, 112), oy = sy + (sh - box) / 2;
  rr(c, 48, oy - 4, W - 96, box, 28); c.fillStyle = L.pn; c.fill(); c.strokeStyle = L.ln; c.lineWidth = 2; c.stroke();
  [[tt('مجموع النقاط', 'Total points'), sum('me'), sum('him')], [h2h ? tt('المعدل بالمواجهة', 'Average') : tt('المعدل بالجولة', 'Average'), av('me'), av('him')], [bd ? (w >= l ? tt('أكبر فوز إلك', 'Your biggest win') : tt('أكبر فوز إله', 'His biggest win')) : tt('أكبر فوز', 'Biggest win'), null]].forEach(([lb, m, h], i) => {
    const x = W - 48 - cw * (i + 0.5); if (i) { c.beginPath(); c.moveTo(x + cw / 2, oy + 16); c.lineTo(x + cw / 2, oy + box - 12); c.strokeStyle = L.ln; c.lineWidth = 2; c.stroke(); }
    c.textAlign = 'center'; c.fillStyle = L.mu; c.font = `500 24px ${AR}`; c.fillText(lb, x, oy + 34);
    if (m == null) { c.fillStyle = L.tx; c.font = `800 38px ${EN}`; if (bd) { const v = '+' + bd, g = tt(`بالجولة ${big.gw}`, `GW${big.gw}`), vw = c.measureText(v).width; c.font = `600 24px ${AR}`; const gw = c.measureText(g).width, R = x + (vw + gw + 12) / 2; c.textAlign = 'right'; c.font = `800 38px ${EN}`; num(c, v, R, oy + 82); c.fillStyle = L.mu; c.font = `600 24px ${AR}`; c.fillText(g, R - vw - 12, oy + 80); } else c.fillText('—', x, oy + 82); return; }
    pair(c, L, m, h, x, oy + 82, 38);
  });
  // نتيجة كل جولة
  rr(c, 48, py, W - 96, ph, 32); c.fillStyle = L.pn; c.fill(); c.strokeStyle = L.ln; c.lineWidth = 2; c.stroke();
  const lw = (W - 96) / cols, fs = Math.min(cols === 1 ? 38 : cols === 2 ? 34 : cols === 3 ? 29 : 25, rh * 0.62), small = Math.min(cols === 1 ? 27 : cols === 2 ? 25 : 21, rh * 0.5);
  d.rows.forEach((x, i) => {
    const col = Math.floor(i / per), k = i % per, xr = W - 48 - col * lw, y = py + 10 + k * rh, by = y + rh / 2 + fs * 0.36, R = x.live ? 'live' : x.me > x.him ? 'w' : x.me < x.him ? 'l' : 'd', kc = R === 'w' ? L.hi : R === 'd' ? L.mu : LOSS;
    if (k) { c.beginPath(); c.moveTo(xr - 24, y); c.lineTo(xr - lw + 24, y); c.strokeStyle = L.ln; c.lineWidth = 1.5; c.stroke(); }
    if (col && !k) { c.beginPath(); c.moveTo(xr, py + 18); c.lineTo(xr, py + ph - 18); c.strokeStyle = L.ln; c.stroke(); }
    c.textAlign = 'right'; c.fillStyle = L.mu; c.font = `600 ${small}px ${AR}`; c.fillText(cols > 2 ? tt(`ج${x.gw}`, `GW${x.gw}`) : tt(`الجولة ${x.gw}`, `GW${x.gw}`), xr - (cols > 2 ? 22 : 32), by - 1);
    pair(c, L, x.me, x.him, cols === 1 ? W / 2 : xr - lw * (cols === 2 ? 0.63 : 0.6), by, fs);
    if (cols === 1) { const t = { w: tt('فوز', 'Win'), l: tt('خسارة', 'Loss'), d: tt('تعادل', 'Draw'), live: tt('جارية', 'Live') }[R]; c.font = `700 26px ${AR}`; const tw = c.measureText(t).width + 40, tx = xr - lw + 28, ty = y + rh / 2 - 24; rr(c, tx, ty, tw, 48, 24); c.fillStyle = kc; c.globalAlpha = R === 'd' ? 0.25 : 1; c.fill(); c.globalAlpha = 1; c.textAlign = 'center'; c.fillStyle = R === 'w' ? L.on : R === 'd' ? L.tx : '#fff'; c.fillText(t, tx + tw / 2, ty + 33); } else { c.beginPath(); c.arc(xr - lw + (cols === 2 ? 36 : 24), y + rh / 2, cols === 2 ? 9 : 7, 0, 7); c.fillStyle = kc; c.fill(); }
  });
  c.direction = 'rtl'; c.textAlign = 'right'; c.fillStyle = L.tx; c.font = `700 27px ${AR}`; c.fillText(tt('فانتازي برو', 'Fantasy Pro'), W - 60, 1318);
  c.textAlign = 'center'; c.fillStyle = L.mu; c.font = `500 24px ${AR}`; if (g1 > g0) c.fillText(tt(`من الجولة ${g0} إلى ${g1}`, `GW${g0} to GW${g1}`), W / 2, 1317);
  c.direction = 'ltr'; c.textAlign = 'left'; c.font = `500 20px ${EN}`; c.fillText('fantasy-pro-aijo0.vercel.app', 60, 1316);
  return cv;
}
/** رقمين يمين (إنت) ويسار (هو) بينهم شخطة، والأعلى بلون الفوز */
function pair(c, L, a, b, x, y, fs) {
  c.font = `800 ${fs}px ${EN}`; const g = fs * 0.42; c.fillStyle = L.mu; c.textAlign = 'center'; c.fillText('-', x, y);
  c.fillStyle = +a > +b ? L.hi : L.tx; c.textAlign = 'left'; num(c, a, x + g, y); c.fillStyle = +b > +a ? L.hi : L.tx; c.textAlign = 'right'; num(c, b, x - g, y);
}

const draw = (d, look, part) => (d.rows ? drawSeries(d, look, part) : drawMatch(d, look));
const toBlob = (cv, t = 'image/png') => new Promise((r) => cv.toBlob((b) => { cv.width = cv.height = 0; r(b); }, t)); // نفرّغ الكانفس فوراً حتى ما يثقل على ذاكرة التلفون

let cur = null, blob = null, url = '', seq = 0;
const file = () => new File([blob], cur?.rows ? 'fantasy-pro-h2h.png' : `fantasy-pro-gw${cur?.gw || ''}-h2h.png`, { type: 'image/png' });
const canShare = () => { try { return !!navigator.canShare?.({ files: [new File([new Blob(['x'])], 'x.png', { type: 'image/png' })] }); } catch { return false; } };
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const lookNow = () => { const l = LS.get('fp_mcard', 'green'); return LOOKS[l] ? l : 'green'; };

export function matchCardHTML(d) {
  cur = d; const l = lookNow(), sh = canShare();
  return `<div class="mcd"><div class="mcd-st"><div class="mcd-c" id="mcdCard" data-l="${l}"><img id="mcdImg" alt="${esc(d.rows ? tt(`سجل كل المواجهات بين ${d.me.name} و${d.him.name}`, `All meetings: ${d.me.name} v ${d.him.name}`) : tt(`نتيجة الجولة ${d.gw}: ${d.me.name} ${d.me.pts}، ${d.him.name} ${d.him.pts}`, `GW${d.gw}: ${d.me.name} ${d.me.pts}, ${d.him.name} ${d.him.pts}`))}" draggable="false"><span class="mcd-ly" id="mcdLy" aria-hidden="true"></span><i class="mcd-g" aria-hidden="true"></i></div></div>
    <div class="mcd-l" role="radiogroup" aria-label="${tt('شكل البطاقة', 'Card style')}">${Object.entries(LOOKS).map(([k, x]) => `<button role="radio" aria-checked="${k === l}" data-k="${k}" onclick="mcLook('${k}')"><i style="background:linear-gradient(105deg,${x.b[0]} 47%,${x.hi} 47% 53%,${x.a[0]} 53%)"></i>${tt(...x.n)}</button>`).join('')}</div>
    <div class="mcd-b"><button class="btn btn-p" id="mcdSave" disabled onclick="mcSave()">${I('i-download')}${tt('احفظ صورة', 'Save image')}</button>${sh ? `<button class="btn btn-g" id="mcdShare" disabled onclick="mcShare()">${I('i-send')}${tt('مشاركة', 'Share')}</button>` : ''}</div>
    ${isIOS() && sh ? `<p class="mut mcd-h">${tt('اضغط «احفظ صورة» واختار «حفظ الصورة» من القائمة، أو اضغط مطولاً على البطاقة.', 'Tap Save image, then choose Save Image, or long-press the card.')}</p>` : ''}</div>`;
}
export async function paintCard(first = false) {
  document.getElementById('mcdCard')?.classList.remove('ly'); const my = ++seq, look = lookNow(), b = await toBlob(await draw(cur, look)); if (my !== seq) return;
  const img = document.getElementById('mcdImg'), card = document.getElementById('mcdCard'); if (!img || !b) return;
  blob = b; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); img.src = url; await img.decode?.().catch(() => {});
  ['mcdSave', 'mcdShare'].forEach((i) => { const x = document.getElementById(i); if (x) x.disabled = false; });
  card.classList.add('on'); if (first) { bindTilt(card); setTimeout(() => card.classList.add('shine'), 520); }
  if (cur.rows) layers(my, look);
}
/* طبقتين للحركة: الخلفية بدون الشعارات، والشعارات فوكها تتحرك أكثر وتلمع لمعة معدن. من البطاقة ثابتة تنشاف الصورة الكاملة نفسها */
let lyUrls = [];
async function layers(my, look) {
  const box = document.getElementById('mcdLy'); if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return; box.innerHTML = '';
  const bg = await toBlob(await draw(cur, look, 'bg'), 'image/jpeg'); if (my !== seq) return; const cr = await toBlob(await draw(cur, look, 'crest')); if (my !== seq || !bg || !cr || !box.isConnected) return;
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
