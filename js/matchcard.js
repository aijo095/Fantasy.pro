/* =========================================================
   بطاقة نتيجة مواجهة — صورة 1080×1350 تنحفظ أو تنشارك.
   نصفين يفصلهم خط مايل: إنت يمين وخصمك يسار، قميص كابتن كل واحد، النتيجة، وأهم فروقات الجولة.
   المعاينة تميل وية الإصبع وتلمع، وبيها 3 أشكال.
   d = { gw, league, live, me:{name,mgr,pts,cap,best,diff}, him:{...}, rec:{w,d,l}|null }   (cap/best/diff = {name,team,pos,pts})
========================================================= */
import { tt } from './i18n.js';
import { esc, I, LS, toast } from './ui.js';
import { rr, loadShirt, clip, nq } from './sharecard.js';

const W = 1080, H = 1350, AR = '"IBM Plex Sans Arabic", system-ui, sans-serif', EN = 'Inter, "IBM Plex Sans Arabic", system-ui, sans-serif';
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

async function draw(d, look) {
  const L = LOOKS[look] || LOOKS.green;
  try { await Promise.all([`700 60px ${AR}`, `600 30px ${AR}`, `500 30px ${AR}`].map((f) => document.fonts.load(f, 'فوز')).concat([document.fonts.load('800 180px Inter', '0'), document.fonts.load('600 30px Inter', 'A')])); } catch {}
  const [sa, sb] = await Promise.all([d.me, d.him].map((s) => (s.cap ? loadShirt(s.cap.team, s.cap.pos) : null)));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'); c.direction = 'rtl'; c.textBaseline = 'alphabetic';
  const grad = (cols, x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g; };
  // النصفين
  const tX = 640, bX = 372; // الخط المايل من فوك لجوه
  c.fillStyle = grad(L.b, 0, 0, 260, H); c.fillRect(0, 0, W, H);
  c.beginPath(); c.moveTo(tX, 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(bX, H); c.closePath(); c.save(); c.clip(); c.fillStyle = grad(L.a, W, 0, 620, H); c.fillRect(0, 0, W, H);
  c.globalAlpha = look === 'light' ? 0.35 : 0.07; c.fillStyle = '#fff'; for (let i = 0; i < 9; i += 2) { const x = tX + 30 + i * 74; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 74, 0); c.lineTo(x + 74 + (bX - tX), H); c.lineTo(x + (bX - tX), H); c.fill(); } c.restore();
  c.save(); c.strokeStyle = L.hi; c.lineWidth = 5; c.shadowColor = L.hi; c.shadowBlur = look === 'light' ? 0 : 26; c.beginPath(); c.moveTo(tX, -10); c.lineTo(bX, H + 10); c.stroke(); c.restore();
  // العنوان
  c.textAlign = 'right'; c.fillStyle = L.tx; c.fillText(fit(c, d.league, 372, 38, 700, AR, 27), W - 60, 88);
  c.fillStyle = L.mu; c.font = `500 28px ${AR}`; c.fillText(tt(`الجولة ${d.gw}`, `Gameweek ${d.gw}`), W - 60, 130);
  if (d.live) { c.textAlign = 'left'; c.font = `700 28px ${AR}`; const x = 60, t = tt('مباشر', 'Live'), w = c.measureText(t).width + 62; rr(c, x, 58, w, 52, 26); c.fillStyle = LOSS; c.fill(); c.beginPath(); c.arc(x + 26, 84, 7, 0, 7); c.fillStyle = '#fff'; c.fill(); c.fillText(t, x + 42, 94); }
  // الطرفين
  const diff = d.me.pts - d.him.pts, side = (s, im, x, win) => {
    const sz = 268; c.save(); c.shadowColor = `rgba(0,0,0,${look === 'light' ? 0.24 : 0.5})`; c.shadowBlur = 44; c.shadowOffsetY = 24; if (im) c.drawImage(im, x - sz / 2, 168, sz, sz); c.restore();
    c.textAlign = 'center'; c.fillStyle = L.tx; c.fillText(fit(c, s.name, 400, 44, 700, AR), x, 502);
    if (s.mgr) { c.fillStyle = L.mu; c.fillText(fit(c, s.mgr, 380, 27, 500, AR, 20), x, 542); }
    c.fillStyle = win ? L.hi : L.tx; c.globalAlpha = win || !diff ? 1 : 0.62; c.font = `800 204px ${EN}`; num(c, s.pts, x, 732); c.globalAlpha = 1;
  };
  side(d.me, sa, 806, diff > 0); side(d.him, sb, 262, diff < 0);
  // النتيجة
  const n = nq(Math.abs(diff)), txt = d.live ? (diff > 0 ? tt(`متقدم بفارق ${n}`, `Leading by ${diff}`) : diff < 0 ? tt(`متأخر بفارق ${n}`, `Behind by ${-diff}`) : tt('متعادلين هسة', 'Level')) : diff > 0 ? tt(`فوز بفارق ${n}`, `Won by ${diff}`) : diff < 0 ? tt(`خسارة بفارق ${n}`, `Lost by ${-diff}`) : tt('تعادل', 'Draw');
  c.font = `700 40px ${AR}`; const pw = c.measureText(txt).width + 92; c.save(); c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = 24; c.shadowOffsetY = 10; rr(c, W / 2 - pw / 2, 782, pw, 82, 41); c.fillStyle = diff > 0 ? L.hi : diff < 0 ? LOSS : '#EEF2EF'; c.fill(); c.restore();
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

let cur = null, blob = null, url = '', seq = 0;
const file = () => new File([blob], `fantasy-pro-gw${cur?.gw || ''}-h2h.png`, { type: 'image/png' });
const canShare = () => { try { return !!navigator.canShare?.({ files: [new File([new Blob(['x'])], 'x.png', { type: 'image/png' })] }); } catch { return false; } };
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const lookNow = () => { const l = LS.get('fp_mcard', 'green'); return LOOKS[l] ? l : 'green'; };

export function matchCardHTML(d) {
  cur = d; const l = lookNow(), sh = canShare();
  return `<div class="mcd"><div class="mcd-st"><div class="mcd-c" id="mcdCard" data-l="${l}"><img id="mcdImg" alt="${esc(tt(`نتيجة الجولة ${d.gw}: ${d.me.name} ${d.me.pts}، ${d.him.name} ${d.him.pts}`, `GW${d.gw}: ${d.me.name} ${d.me.pts}, ${d.him.name} ${d.him.pts}`))}" draggable="false"><i class="mcd-g" aria-hidden="true"></i></div></div>
    <div class="mcd-l" role="radiogroup" aria-label="${tt('شكل البطاقة', 'Card style')}">${Object.entries(LOOKS).map(([k, x]) => `<button role="radio" aria-checked="${k === l}" data-k="${k}" onclick="mcLook('${k}')"><i style="background:linear-gradient(105deg,${x.b[0]} 47%,${x.hi} 47% 53%,${x.a[0]} 53%)"></i>${tt(...x.n)}</button>`).join('')}</div>
    <div class="mcd-b"><button class="btn btn-p" id="mcdSave" disabled onclick="mcSave()">${I('i-download')}${tt('احفظ صورة', 'Save image')}</button>${sh ? `<button class="btn btn-g" id="mcdShare" disabled onclick="mcShare()">${I('i-send')}${tt('مشاركة', 'Share')}</button>` : ''}</div>
    ${isIOS() && sh ? `<p class="mut mcd-h">${tt('اضغط «احفظ صورة» واختار «حفظ الصورة» من القائمة، أو اضغط مطولاً على البطاقة.', 'Tap Save image, then choose Save Image, or long-press the card.')}</p>` : ''}</div>`;
}
export async function paintCard(first = false) {
  const my = ++seq, cv = await draw(cur, lookNow()), b = await new Promise((r) => cv.toBlob(r, 'image/png')); if (my !== seq) return;
  const img = document.getElementById('mcdImg'), card = document.getElementById('mcdCard'); if (!img || !b) return;
  blob = b; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); img.src = url; await img.decode?.().catch(() => {});
  ['mcdSave', 'mcdShare'].forEach((i) => { const x = document.getElementById(i); if (x) x.disabled = false; });
  card.classList.add('on'); if (first) { bindTilt(card); setTimeout(() => card.classList.add('shine'), 520); }
}
/* الميلان: البطاقة تتبع الإصبع، ومن ترفعه ترجع بنعومة */
function bindTilt(card) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let raf = 0; const st = card.parentElement;
  const set = (e) => { const r = st.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { card.classList.add('drag'); card.style.transform = `rotateX(${((0.5 - y) * 14).toFixed(2)}deg) rotateY(${((x - 0.5) * 18).toFixed(2)}deg) scale(1.015)`; card.querySelector('.mcd-g').style.transform = `translate(${((x - 0.5) * 70).toFixed(1)}%,${((y - 0.5) * 50).toFixed(1)}%)`; }); };
  const off = () => { cancelAnimationFrame(raf); card.classList.remove('drag'); card.style.transform = ''; };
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
