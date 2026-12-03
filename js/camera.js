/* =========================================================
   انتقال «الكاميرا» بين الصفحات: كأن الكاميرا تتحرك بين طبقات واجهة وحدة
   • قسم جديد: الصفحة الحالية ترجع لورا وتخفت، والجديدة تجي من قدّام
   • رجوع: العكس (الحالية تقرب للكاميرا وتختفي، والسابقة تطلع من ورا)
   • تنقّل بين أقسام الشريط السفلي: الكاميرا تلف يمين/يسار مع عمق خفيف
   كله transform + opacity بس (بدون blur) حتى يبقى سلس 60 إطار، والطبقة القديمة
   مقصوصة على حجم الشاشة حتى ما تصير طبقة ضخمة على الجهاز
========================================================= */
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const BN = ['home', 'team', 'season', 'players', 'more'];
const MAIN = new Set(['home', 'team', 'season', 'players']);
let cur = null; // الانتقال الشغال حالياً (حتى نقطعه إذا انضغط قسم ثاني بسرعة)

function finish() {
  if (!cur) return;
  cur.anims.forEach((a) => { try { a.cancel(); } catch {} });
  cur.wrap?.remove();
  const v = document.getElementById('view');
  if (v) { v.style.maxHeight = ''; v.style.overflow = ''; v.style.transformOrigin = ''; v.style.willChange = ''; }
  document.documentElement.classList.remove('cam-run');
  clearTimeout(cur.to); cur = null;
}

/** قبل الرسم: نصوّر الصفحة الحالية كطبقة. kind = fwd | back */
export function camPrep(prev, next, kind = 'fwd') {
  finish();
  const v = document.getElementById('view');
  if (!v || !prev || prev === next || RM() || !v.childNodes.length || document.querySelector('.ov')) return null;
  const r = v.getBoundingClientRect(), H = innerHeight;
  const wrap = document.createElement('div');
  wrap.className = 'cam-old'; wrap.setAttribute('aria-hidden', 'true');
  wrap.style.cssText = `position:fixed;top:0;left:${r.left}px;width:${r.width}px;height:${H}px;overflow:hidden;pointer-events:none;z-index:20;contain:strict`;
  const inner = v.cloneNode(true);
  inner.removeAttribute('id'); inner.id = 'view'; // نخلي نفس الـ id حتى تبقى تنسيقات #view (العنصر الحقيقي يبقى الأول بالصفحة)
  inner.classList.remove('fx-first');
  inner.style.cssText = `position:absolute;left:0;right:0;top:${r.top}px;margin:0`;
  inner.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
  wrap.appendChild(inner);
  // نوع الحركة: بين أقسام الشريط السفلي = لفّة جانبية، غيرها = عمق
  let mode = kind;
  if (kind === 'fwd' && MAIN.has(next) && (MAIN.has(prev) || prev === 'more' || next === 'more')) mode = 'pan';
  const dir = Math.sign(BN.indexOf(next) - BN.indexOf(prev)) || 1;
  return { wrap, mode, dir, prevTop: r.top };
}

/** بعد الرسم: نشغّل الحركة */
export function camPlay(c) {
  if (!c) return;
  const v = document.getElementById('view'); if (!v) return;
  document.body.appendChild(c.wrap); // بعد #view الحقيقي حتى getElementById يرجع الحقيقي
  document.documentElement.classList.add('cam-run');
  const H = innerHeight, r = v.getBoundingClientRect();
  // الصفحة الجديدة: نقصّها على الشاشة أثناء الحركة (طبقة صغيرة = سلاسة)
  if (scrollY < 2) { v.style.maxHeight = H + 'px'; v.style.overflow = 'hidden'; }
  v.style.transformOrigin = `50% ${Math.round(scrollY + H / 2 - (r.top + scrollY))}px`;
  v.style.willChange = 'transform,opacity';
  const rtl = document.documentElement.dir === 'rtl' ? -1 : 1, s = c.dir * rtl;
  const E_OUT = 'cubic-bezier(.55,0,.75,.4)', E_IN = 'cubic-bezier(.16,1,.3,1)';
  let O, N, dO, dN, delay = 0;
  if (c.mode === 'pan') {
    O = [{ transform: 'translate3d(0,0,0) scale(1)', opacity: 1 }, { transform: `translate3d(${-s * 14}%,0,0) scale(.94)`, opacity: 0 }];
    N = [{ transform: `translate3d(${s * 14}%,0,0) scale(.94)`, opacity: 0 }, { opacity: 1, offset: 0.55 }, { transform: 'translate3d(0,0,0) scale(1)', opacity: 1 }];
    dO = 380; dN = 560; delay = 40;
  } else if (c.mode === 'back') {
    O = [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.08)', opacity: 0 }];
    N = [{ transform: 'scale(.92)', opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: 'scale(1)', opacity: 1 }];
    dO = 340; dN = 540;
  } else {
    O = [{ transform: 'translate3d(0,0,0) scale(1)', opacity: 1 }, { transform: 'translate3d(0,-1.5%,0) scale(.9)', opacity: 0 }];
    N = [{ transform: 'scale(1.08)', opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: 'scale(1)', opacity: 1 }];
    dO = 400; dN = 600; delay = 50;
  }
  const anims = [
    c.wrap.animate(O, { duration: dO, easing: E_OUT, fill: 'forwards' }),
    v.animate(N, { duration: dN, delay, easing: E_IN, fill: 'backwards' }),
  ];
  // الخلفية الحيّة تتحرك شوية عكس الكاميرا (عمق/بارالاكس)
  const bg = document.getElementById('lux-bg');
  if (bg) anims.push(bg.animate(c.mode === 'pan' ? [{ transform: `translate3d(${s * 2.5}%,0,0) scale(1.05)` }, { transform: 'none' }] : [{ transform: `scale(${c.mode === 'back' ? 0.96 : 1.05})` }, { transform: 'none' }], { duration: 900, easing: E_IN }));
  cur = { anims, wrap: c.wrap, to: setTimeout(finish, Math.max(dO, dN + delay) + 60) };
  try { navigator.vibrate?.(4); } catch {}
}
