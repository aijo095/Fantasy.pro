/* =========================================================
   طبقة الإيماءات اللمسية — تخلي التطبيق يتصرف مثل تطبيق هاتف أصيل
   1) سحب وإفلات اللاعبين بملعب الخطة (أساسي ↔ دكة، وترتيب الدكة) مع اهتزاز خفيف
   2) الضغط المطوّل على اللاعب: قائمة عائمة (كابتن، نائب، تبديل، إحصائياته)
   (السحب للتحديث وسحب الأوراق لتحت للإغلاق موجودين بـ motion.js و ui2.js)
   القاعدة: لمسة عادية = نفس السلوك القديم، والتمرير ما يتعطّل أبد.
========================================================= */
import { tt } from './i18n.js';
import { esc } from './ui.js';
import { ST, PM } from './store.js';

const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const haptic = (p = 10) => { try { navigator.vibrate?.(p); } catch {} };

/* ---------- 1+2) لاعبين ملعب الخطة: رفع ← سحب، أو ضغط مطوّل ← قائمة ---------- */
const LIFT = 230, MENU = 560, SLOP = 9;
let G = null; // { el, id, x0, y0, t, lifted, dragging, ghost, timer, menuT, over }
const planCard = (t) => { const el = t.closest?.('.pl[data-pid]'); return el && /pitchTap\(/.test(el.getAttribute('onclick') || '') && window.__teamSwap ? el : null; };

function clearG() {
  if (!G) return;
  clearTimeout(G.timer); clearTimeout(G.menuT);
  cancelAnimationFrame(raf); raf = 0;
  G.ghost?.remove(); G.el.classList.remove('g-lift', 'g-src');
  document.querySelectorAll('.g-can,.g-over,.g-no').forEach((e) => e.classList.remove('g-can', 'g-over', 'g-no'));
  document.documentElement.classList.remove('g-dragging');
  G = null;
}
function lift() {
  if (!G) return; G.lifted = true; haptic(8);
  G.el.classList.add('g-lift'); document.documentElement.classList.add('g-dragging');
  const S = window.__teamSwap; G.T = [];
  document.querySelectorAll('#view .pl[data-pid]').forEach((e) => { const b = +e.dataset.pid; if (b === G.id || !planCard(e)) return; const ok = S.can(G.id, b); e.classList.add(ok ? 'g-can' : 'g-no'); if (ok) G.T.push({ e, r: e.getBoundingClientRect() }); });
  // نجهّز النسخة الطايرة من هسه حتى أول حركة تكون سلسة بدون تأخير
  const r = G.el.getBoundingClientRect(), gh = G.el.cloneNode(true);
  gh.removeAttribute('onclick'); gh.classList.remove('g-lift'); gh.classList.add('g-ghost');
  gh.style.cssText = `position:fixed;left:0;top:0;width:${r.width}px;height:${r.height}px;margin:0;z-index:999;pointer-events:none;opacity:0;transform:translate3d(${r.left}px,${r.top}px,0)`;
  G.dx = G.x0 - r.left; G.dy = G.y0 - r.top; G.ghost = gh; document.body.appendChild(gh);
  G.menuT = setTimeout(() => { if (G && !G.dragging) { const { el, id } = G; clearG(); haptic([6, 40, 10]); quickMenu(el, id); } }, MENU - LIFT);
}
function startDrag() { G.dragging = true; clearTimeout(G.menuT); G.ghost.style.opacity = '1'; G.el.classList.add('g-src'); }
// الحركة تتحدّث مرة وحدة بكل إطار، وفحص الهدف بالحساب (بدون elementFromPoint) حتى ما يتقطّع
let raf = 0;
function frame() {
  raf = 0; if (!G?.dragging) return;
  const { x, y } = G.p;
  G.ghost.style.transform = `translate3d(${x - G.dx}px,${y - G.dy}px,0) scale(1.08)`;
  let ok = null; for (const t of G.T) { const r = t.r; if (x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6) { ok = t.e; break; } }
  if (ok !== G.over) { G.over?.classList.remove('g-over'); ok?.classList.add('g-over'); if (ok) haptic(5); G.over = ok; }
}
function moveDrag(x, y) { G.p = { x, y }; if (!raf) raf = requestAnimationFrame(frame); }
document.addEventListener('touchstart', (e) => {
  if (e.touches.length > 1) return clearG();
  const el = planCard(e.target); if (!el) return;
  const t = e.touches[0];
  G = { el, id: +el.dataset.pid, x0: t.clientX, y0: t.clientY, lifted: false, dragging: false };
  G.timer = setTimeout(lift, LIFT);
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!G) return;
  const t = e.touches[0], dx = t.clientX - G.x0, dy = t.clientY - G.y0;
  if (!G.lifted) { if (Math.hypot(dx, dy) > SLOP) clearG(); return; } // تمرير عادي
  if (e.cancelable) e.preventDefault();
  if (!G.dragging && Math.hypot(dx, dy) > 4) startDrag();
  if (G.dragging) moveDrag(t.clientX, t.clientY);
}, { passive: false });
const endTouch = (e) => {
  if (!G) return;
  if (G.dragging) {
    const a = G.id, b = G.over ? +G.over.dataset.pid : null; e.preventDefault?.();
    G.el.dataset.gEat = '1'; clearG();
    if (b) { haptic([8, 30, 12]); window.__teamSwap.swap(a, b); }
    setTimeout(() => document.querySelectorAll('[data-g-eat]').forEach((x) => delete x.dataset.gEat), 400);
  } else if (G.lifted) { G.el.dataset.gEat = '1'; clearG(); setTimeout(() => document.querySelectorAll('[data-g-eat]').forEach((x) => delete x.dataset.gEat), 400); }
  else clearG();
};
document.addEventListener('touchend', endTouch); document.addEventListener('touchcancel', () => clearG());
// بعد سحب أو رفع، نبلع النقرة حتى ما تنفتح صفحة اللاعب
document.addEventListener('click', (e) => { const el = e.target.closest?.('[data-g-eat]'); if (el) { e.stopPropagation(); e.preventDefault(); delete el.dataset.gEat; } }, true);
// الماوس: كلك يمين على اللاعب يفتح نفس القائمة
document.addEventListener('contextmenu', (e) => { const el = planCard(e.target); if (!el) return; e.preventDefault(); quickMenu(el, +el.dataset.pid); });

function quickMenu(el, id) {
  closeMenu(); const p = PM(id); if (!p) return;
  const S = window.__teamSwap, inXI = S.inXI(id), P = ST.plan;
  const items = [
    inXI && P.cap !== id && ['setCap', 'i-crown', tt('اجعله كابتن', 'Make captain')],
    inXI && P.vc !== id && P.cap !== id && ['setVC', 'i-star', tt('اجعله نائب الكابتن', 'Make vice')],
    ['startSwap', 'i-swap', inXI ? tt('بدّله مع لاعب', 'Swap with…') : tt('دخّله للتشكيلة', 'Bring on…')],
    ['openPlayer', 'i-chart', tt('إحصائياته', 'Stats')],
  ].filter(Boolean);
  const m = document.createElement('div'); m.className = 'g-menu'; m.setAttribute('role', 'menu');
  m.innerHTML = `<div class="g-mh"><b>${esc(p.name)}</b><small>${inXI ? tt('أساسي', 'Starter') : tt('بالدكة', 'Bench')}</small></div>${items.map(([fn, ic, l]) => `<button role="menuitem" type="button" data-fn="${fn}"><svg class="i"><use href="#${ic}"/></svg>${l}</button>`).join('')}`;
  const bd = document.createElement('div'); bd.className = 'g-bd';
  document.body.append(bd, m);
  const r = el.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
  let top = r.bottom + 8; if (top + mh > innerHeight - 90) top = Math.max(12, r.top - mh - 8);
  m.style.left = `${Math.min(innerWidth - mw - 10, Math.max(10, r.left + r.width / 2 - mw / 2))}px`; m.style.top = `${top}px`;
  m.style.transformOrigin = `${r.left + r.width / 2 - parseFloat(m.style.left)}px ${top > r.top ? 0 : mh}px`;
  // نثبّت الحالة الأولى قبل ما نبدي الحركة (إطارين) حتى الدخول يطلع سلس دائماً
  void m.offsetWidth; requestAnimationFrame(() => requestAnimationFrame(() => { m.classList.add('in'); bd.classList.add('in'); }));
  el.classList.add('g-focus');
  // النقرة اللي تجي مع رفع الإصبع بعد الضغط المطوّل ما تسكّر القائمة
  const t0 = Date.now(), close = () => { if (Date.now() - t0 > 450) closeMenu(); };
  bd.addEventListener('click', close); bd.addEventListener('touchstart', close, { passive: true });
  m.addEventListener('click', (ev) => { const b = ev.target.closest('button[data-fn]'); if (!b) return; haptic(6); close(); window[b.dataset.fn]?.(id); if (b.dataset.fn === 'setCap' || b.dataset.fn === 'setVC') window.render(); });
  m.querySelector('button')?.focus({ preventScroll: true });
}
function closeMenu() {
  document.querySelectorAll('.g-focus').forEach((e) => e.classList.remove('g-focus'));
  document.querySelectorAll('.g-menu,.g-bd').forEach((e) => { e.classList.remove('in'); e.classList.add('out'); setTimeout(() => e.remove(), RM() ? 0 : 200); });
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
addEventListener('scroll', () => document.querySelector('.g-menu') && closeMenu(), { passive: true });

/* ---------- 4) الجداول: تثبيت عمود الاسم مع تمرير أفقي ناعم ---------- */
// جداول الترتيب (أول عمود #) يتثبت فيها الرقم والاسم، وباقي الجداول يتثبت أول عمود
function tagTables() {
  document.querySelectorAll('#view .scroll-x > table.tbl:not([data-gs]), .ov .scroll-x > table.tbl:not([data-gs])').forEach((tb) => {
    tb.dataset.gs = (tb.querySelector('th')?.textContent || '').trim() === '#' ? '2' : '1';
    const box = tb.parentElement; box.classList.add('g-xs');
    const upd = () => { const max = box.scrollWidth - box.clientWidth, s = Math.abs(box.scrollLeft); box.dataset.edge = max <= 2 ? 'none' : s < 2 ? 'start' : s >= max - 2 ? 'end' : 'mid'; };
    box.addEventListener('scroll', upd, { passive: true }); upd();
  });
}
let tq = 0; new MutationObserver(() => { cancelAnimationFrame(tq); tq = requestAnimationFrame(tagTables); }).observe(document.body, { childList: true, subtree: true });

/* ---------- 5) الشريط السفلي: الأيقونة تقفز بدائرة زجاجية فوك الشريط وترجع لمكانها ---------- */
// نفس تصميم الشريط ولونه؛ الدائرة تاخذ خلفيته نفسها، والأيقونة الأصلية تختفي لحظة وترجع بنبضة
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('#bnav button'); if (!b || RM()) return;
  const bi = b.querySelector('.bi'), nav = document.getElementById('bnav'); if (!bi || !nav) return;
  document.querySelectorAll('.nav-pop').forEach((x) => x.remove());
  const r = bi.getBoundingClientRect(), cs = getComputedStyle(nav), D = 54;
  const pop = document.createElement('div'); pop.className = 'nav-pop'; pop.setAttribute('aria-hidden', 'true');
  pop.innerHTML = bi.innerHTML;
  pop.style.cssText = `left:${r.left + r.width / 2 - D / 2}px;top:${r.top + r.height / 2 - D / 2}px;width:${D}px;height:${D}px;background-color:${cs.backgroundColor};color:var(--acc)`;
  document.body.appendChild(pop);
  const up = -Math.min(74, r.top - 12);
  // الشريط ممكن يكبر أو يصغر وقت الحركة (لمن يكون مصغّر): الدائرة تلحق مكان الأيقونة لحظة بلحظة
  const v = b.dataset.v, t0 = performance.now();
  const follow = () => { if (!pop.isConnected) return; const nb = document.querySelector(`#bnav button[data-v="${v}"] .bi`) || bi, q = nb.getBoundingClientRect();
    pop.style.left = `${q.left + q.width / 2 - D / 2}px`; pop.style.top = `${q.top + q.height / 2 - D / 2}px`; if (performance.now() - t0 < 900) requestAnimationFrame(follow); };
  requestAnimationFrame(follow);
  pop.animate([
    { transform: 'translate3d(0,0,0) scale(.45)', opacity: 0, easing: 'cubic-bezier(.2,.9,.3,1.25)' },
    { transform: `translate3d(0,${up}px,0) scale(1)`, opacity: 1, offset: 0.38, easing: 'linear' },
    { transform: `translate3d(0,${up}px,0) scale(1)`, opacity: 1, offset: 0.56, easing: 'cubic-bezier(.55,0,.75,.3)' },
    { transform: 'translate3d(0,2px,0) scale(.55)', opacity: 0.95, offset: 0.9, easing: 'ease-out' },
    { transform: 'translate3d(0,0,0) scale(.5)', opacity: 0 },
  ], { duration: 860, easing: 'linear' }).onfinish = () => pop.remove();
  // الأيقونة الأصلية: تختفي وقت الطيران وترجع بنبضة لمن توصل الدائرة
  (bi.querySelector('svg') || bi).animate([
    { opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.6)', offset: 0.18 },
    { opacity: 0, transform: 'scale(.6)', offset: 0.86 }, { opacity: 1, transform: 'scale(1.2)', offset: 0.94 }, { opacity: 1, transform: 'scale(1)' },
  ], { duration: 860, easing: 'linear' });
  haptic(6);
  // لمّا توصل الدائرة لأعلى نقطة: «سماء» تتناثر منها قطرات ماء، وباقي الواجهات حلقة ضوء وشرارات
  setTimeout(() => { if (pop.isConnected) burst(pop.getBoundingClientRect()); }, 300);
}, true);

function burst(r) {
  const ui = document.documentElement.getAttribute('data-ui') || 'def';
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2, layer = document.createElement('div');
  layer.className = 'nav-fx'; layer.setAttribute('aria-hidden', 'true'); document.body.appendChild(layer);
  const add = (cls, x, y, size) => { const d = document.createElement('i'); d.className = cls; d.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px`; layer.appendChild(d); return d; };
  // حلقة تموّج تطلع من الدائرة
  add('fx-ring', cx, cy, r.width).animate([{ transform: 'scale(1)', opacity: 0.55 }, { transform: 'scale(1.9)', opacity: 0 }], { duration: 560, easing: 'cubic-bezier(.2,.7,.3,1)' });
  const N = ui === 'sky' ? 12 : 9;
  for (let i = 0; i < N; i++) {
    const a = -Math.PI / 2 + (i / N - 0.5) * Math.PI * 1.7 + (Math.random() - 0.5) * 0.35; // مروحة لفوك وللجوانب
    const dist = 26 + Math.random() * 30, dx = Math.cos(a) * dist, dy = Math.sin(a) * dist;
    if (ui === 'sky') {
      // قطرة ماء: تنطلق، توصل لأعلى قوسها، وتنزل بالجاذبية وتختفي
      const sz = 5 + Math.random() * 5, d = add('fx-drop', cx, cy, sz), fall = 34 + Math.random() * 26, rot = (a * 180) / Math.PI + 90;
      d.animate([
        { transform: `translate(0,0) rotate(${rot}deg) scale(.4)`, opacity: 0 },
        { transform: `translate(${dx * 0.7}px,${dy * 0.7}px) rotate(${rot}deg) scale(1)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${dx}px,${dy}px) rotate(180deg) scale(1)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx * 1.15}px,${dy + fall}px) rotate(180deg) scale(.7)`, opacity: 0 },
      ], { duration: 760 + Math.random() * 220, easing: 'cubic-bezier(.25,.6,.4,1)' });
    } else {
      // شرارة ضوء صغيرة تلمع وتختفي
      const sz = 3 + Math.random() * 3, d = add('fx-spark', cx, cy, sz);
      d.animate([
        { transform: 'translate(0,0) scale(.3)', opacity: 0 },
        { transform: `translate(${dx * 0.8}px,${dy * 0.8}px) scale(1.2)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${dx}px,${dy}px) scale(.2)`, opacity: 0 },
      ], { duration: 560 + Math.random() * 180, easing: 'cubic-bezier(.2,.7,.3,1)' });
    }
  }
  setTimeout(() => layer.remove(), 1100);
}
