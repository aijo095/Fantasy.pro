/* =========================================================
   طبقة «بريميوم» — تشتغل فقط لما html فيه class="lux"
   الخلفية الحيّة · المغناطيس · الانتقال السائل · البارالاكس · الضبابية · الاهتزاز
========================================================= */
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const on = () => root.classList.contains('lux');
root.classList.add('lux');

/* ---------- 24 خلفية جزيئات وخطوط ---------- */
const cv = document.createElement('canvas'); cv.id = 'lux-bg'; document.body.prepend(cv);
const ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, P = [];
const ACC = () => (getComputedStyle(root).getPropertyValue('--acc-rgb') || '52,211,153').trim().replace(/\s+/g, '');
function size() {
  DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const n = Math.round(Math.min(46, (W * H) / 15000));
  P = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .22, vy: (Math.random() - .5) * .22, r: Math.random() * 1.4 + .5, c: Math.random() < .7 ? ACC() : '96,165,250' }));
}
size(); addEventListener('resize', size); addEventListener('fp-theme', size);
let last = 0;
function paint() {
  const ox = tx * 14, oy = ty * 14 - scrollY * .04;
  ctx.clearRect(0, 0, W, H);
  for (const p of P) {
    if (!reduced) { p.x += p.vx; p.y += p.vy; }
    if (p.x < -20) p.x = W + 20; if (p.x > W + 20) p.x = -20; if (p.y < -20) p.y = H + 20; if (p.y > H + 20) p.y = -20;
  }
  ctx.lineWidth = .6;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const a = P[i], b = P[j], dx = a.x - b.x, dy = a.y - b.y, d = dx * dx + dy * dy;
    if (d < 13000) { ctx.strokeStyle = `rgba(${a.c},${(1 - d / 13000) * .16})`; ctx.beginPath(); ctx.moveTo(a.x + ox, a.y + oy); ctx.lineTo(b.x + ox, b.y + oy); ctx.stroke(); }
  }
  for (const p of P) { ctx.fillStyle = `rgba(${p.c},.55)`; ctx.beginPath(); ctx.arc(p.x + ox, p.y + oy, p.r, 0, 7); ctx.fill(); }
}
/* ---------- خلفيات حيّة إضافية: نجوم · أمواج · أضواء · حرير (تختارها بالإعدادات) ---------- */
const MODE = () => root.getAttribute('data-bg') || 'live';
const R = Math.random;
let FX = { m: '' };
function fxBuild() {
  const m = MODE(), a = ACC(); FX = { m, a, b: '96,165,250', light: !!root.getAttribute('data-ui') };
  if (m === 'stars') { FX.st = Array.from({ length: Math.round(Math.min(120, (W * H) / 6500)) }, () => ({ x: R() * W, y: R() * H, r: R() * 1.3 + 0.35, ph: R() * 6.28, sp: 0.5 + R() * 1.5, c: R() < 0.7 ? a : FX.light ? FX.b : '200,215,255', d: 0.02 + R() * 0.05 })); FX.shot = null; FX.next = 2500; }
  if (m === 'glow') FX.bk = Array.from({ length: 13 }, () => ({ x: R() * W, y: R() * H, r: 38 + R() * 95, vx: (R() - 0.5) * 0.14, vy: -(0.06 + R() * 0.16), c: R() < 0.62 ? a : FX.b, al: 0.07 + R() * 0.1, ph: R() * 6.28 }));
}
function fxStars(t) {
  for (const p of FX.st) {
    if (!reduced) { p.y -= p.d; if (p.y < -4) { p.y = H + 4; p.x = R() * W; } }
    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.001 * p.sp + p.ph)), al = (FX.light ? 0.7 : 0.8) * tw;
    ctx.fillStyle = `rgba(${p.c},${al.toFixed(3)})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    if (p.r > 1.35 && tw > 0.85) { ctx.strokeStyle = `rgba(${p.c},${(al * 0.35).toFixed(3)})`; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(p.x - p.r * 3.5, p.y); ctx.lineTo(p.x + p.r * 3.5, p.y); ctx.moveTo(p.x, p.y - p.r * 3.5); ctx.lineTo(p.x, p.y + p.r * 3.5); ctx.stroke(); }
  }
  if (reduced) return;
  // شهاب يعبر كل كم ثانية
  if (!FX.shot && t > FX.next) { const sx = W * (0.3 + R() * 0.7); FX.shot = { x: sx, y: -10, vx: -(4 + R() * 2.5), vy: 2.6 + R() * 1.5, life: 0 }; }
  const s = FX.shot; if (s) {
    s.x += s.vx; s.y += s.vy; s.life++;
    const len = 14, g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * len, s.y - s.vy * len);
    g.addColorStop(0, `rgba(${FX.light ? FX.a : '255,255,255'},.85)`); g.addColorStop(1, `rgba(${FX.a},0)`);
    ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * len, s.y - s.vy * len); ctx.stroke();
    if (s.y > H * 0.7 || s.x < -60) { FX.shot = null; FX.next = t + 4000 + R() * 5000; }
  }
}
function fxWaves(t) {
  const L = [[0.62, 26, 0.0042, 0.00042, 0.07], [0.7, 32, 0.0033, -0.00034, 0.09], [0.78, 22, 0.0051, 0.00052, 0.11], [0.86, 18, 0.0038, -0.00028, 0.13]];
  L.forEach(([base, amp, k, sp, al], i) => {
    const y0 = H * base, c = i % 2 ? FX.b : FX.a; ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 12; x += 12) ctx.lineTo(x, y0 + Math.sin(x * k + t * sp + i * 1.7) * amp + Math.sin(x * k * 2.3 - t * sp * 1.6 + i) * amp * 0.35);
    ctx.lineTo(W, H); ctx.closePath();
    const g = ctx.createLinearGradient(0, y0 - amp, 0, H); g.addColorStop(0, `rgba(${c},${al * (FX.light ? 0.8 : 1)})`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = `rgba(${c},${al * 2.6})`; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= W + 12; x += 12) { const y = y0 + Math.sin(x * k + t * sp + i * 1.7) * amp + Math.sin(x * k * 2.3 - t * sp * 1.6 + i) * amp * 0.35; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
  });
  // لمعة خفيفة فوك
  const g2 = ctx.createRadialGradient(W * 0.5, -H * 0.05, 0, W * 0.5, -H * 0.05, W * 0.9); g2.addColorStop(0, `rgba(${FX.a},.08)`); g2.addColorStop(1, `rgba(${FX.a},0)`); ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H * 0.5);
}
function fxGlow(t) {
  ctx.globalCompositeOperation = FX.light ? 'source-over' : 'lighter';
  for (const p of FX.bk) {
    if (!reduced) { p.x += p.vx + Math.sin(t * 0.0004 + p.ph) * 0.12; p.y += p.vy; if (p.y < -p.r) { p.y = H + p.r; p.x = R() * W; } if (p.x < -p.r) p.x = W + p.r; if (p.x > W + p.r) p.x = -p.r; }
    const pulse = 0.75 + 0.25 * Math.sin(t * 0.0008 + p.ph), al = p.al * pulse * (FX.light ? 0.9 : 1);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
    g.addColorStop(0, `rgba(${p.c},${al.toFixed(3)})`); g.addColorStop(0.55, `rgba(${p.c},${(al * 0.45).toFixed(3)})`); g.addColorStop(1, `rgba(${p.c},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    // حافة لامعة مثل فقاعة ضوء
    ctx.strokeStyle = `rgba(${p.c},${(al * 0.9).toFixed(3)})`; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.62, 0, 7); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}
function fxSilk(t) {
  const N = 18, bands = [[0.3, FX.a, 1], [0.68, FX.b, -1]];
  ctx.lineWidth = 1;
  for (const [cy, c, dir] of bands) for (let i = 0; i < N; i++) {
    const f = i / N, al = (0.04 + 0.14 * Math.sin(f * Math.PI)) * (FX.light ? 1.1 : 1);
    ctx.strokeStyle = `rgba(${c},${al.toFixed(3)})`; ctx.beginPath();
    for (let x = -10; x <= W + 10; x += 10) {
      const y = H * cy + (f - 0.5) * 70 + Math.sin(x * 0.0045 + t * 0.00028 * dir + f * 2.2) * 55 + Math.sin(x * 0.011 - t * 0.0004 * dir + f * 5) * 14 * (0.4 + f);
      x === -10 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
const FXF = { stars: fxStars, waves: fxWaves, glow: fxGlow, silk: fxSilk };
function frame(t = performance.now()) {
  const m = MODE();
  if (m === 'live' || !FXF[m]) return paint();
  if (FX.m !== m) fxBuild();
  ctx.clearRect(0, 0, W, H); FXF[m](t);
}
addEventListener('resize', () => { FX.m = ''; }); addEventListener('fp-theme', () => { FX.m = ''; if (reduced) requestAnimationFrame(frame); });
function draw(t) {
  requestAnimationFrame(draw);
  if (!on() || document.hidden || t - last < 33) return; last = t;
  frame(t);
}
if (reduced) { requestAnimationFrame(frame); addEventListener('resize', () => requestAnimationFrame(frame)); } else requestAnimationFrame(draw); // تقليل الحركة: صورة ثابتة بدل رسم مستمر

let tx = 0, ty = 0; // الميلان ملغي بطلب المستخدم

/* ---------- 27 ضبابية تتغير مع التمرير ---------- */
let tbb = -1;
addEventListener('scroll', () => {
  const v = Math.round(Math.min(26, 6 + scrollY / 12));
  if (v !== tbb) { tbb = v; root.style.setProperty('--tbb', v + 'px'); }
}, { passive: true });

/* ---------- 30 اهتزاز خفيف (آيفون iOS 18+ عبر مفتاح مخفي · أندرويد عبر vibrate) ---------- */
const hapL = document.createElement('label'); hapL.className = 'lux-hap'; hapL.setAttribute('aria-hidden', 'true');
const hapI = document.createElement('input'); hapI.type = 'checkbox'; hapI.setAttribute('switch', ''); hapI.tabIndex = -1;
hapL.appendChild(hapI); document.body.appendChild(hapL);
function haptic() {
  if (!on()) return;
  try { if (navigator.vibrate) { navigator.vibrate(8); return; } } catch {}
  try { hapL.click(); } catch {}
}
window.luxHaptic = haptic;

/* ---------- 23 مغناطيس + 30 لمعة ونبضة ---------- */
const MAG = '.btn, .icon-btn, .tbtn, .seg button, .chips2 button, .bnav button, .av';
let mag = null;
document.addEventListener('pointerdown', (e) => {
  if (!on()) return;
  const b = e.target.closest?.(MAG);
  if (b) { mag = b; b.classList.add('mag', 'mag-on'); pull(b, e); }
  const pop = e.target.closest?.('.bnav button, .tabs2 button, .mc-tabs button');
  if (pop) { pop.classList.remove('pop'); void pop.offsetWidth; pop.classList.add('pop'); setTimeout(() => pop.classList.remove('pop'), 420); }
  const sh = e.target.closest?.('.btn-p'); // اللمعة للزر الرئيسي بس، مو لكل بطاقة
  if (sh && !reduced) { const s = document.createElement('i'); s.className = 'lux-shine'; if (getComputedStyle(sh).position === 'static') sh.style.position = 'relative'; sh.appendChild(s); setTimeout(() => s.remove(), 650); }
  if (e.target.closest?.('button, .tap, .row, .card.tap, a')) haptic();
}, { passive: true, capture: true });
function pull(b, e) {
  const r = b.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  const k = Math.min(1, 60 / Math.max(r.width, r.height));
  b.style.translate = `${(dx * .35 * k).toFixed(1)}px ${(dy * .35 * k).toFixed(1)}px`;
}
document.addEventListener('pointermove', (e) => {
  if (!mag) return;
  const r = mag.getBoundingClientRect(), out = e.clientX < r.left - 30 || e.clientX > r.right + 30 || e.clientY < r.top - 30 || e.clientY > r.bottom + 30;
  if (out) { release(); return; } pull(mag, e);
}, { passive: true });
function release() { if (!mag) return; const b = mag; mag = null; b.classList.remove('mag-on'); b.style.translate = ''; setTimeout(() => b.classList.remove('mag'), 520); }
document.addEventListener('pointerup', release, { passive: true });
document.addEventListener('pointercancel', release, { passive: true });

