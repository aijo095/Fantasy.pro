/* =========================================================
   واجهة «بثّ»: هيكل تنقّل بروح البث الرياضي (يشتغل بس لمن data-ui=cast)
   • شريط سفلي أسود بعرض الشاشة، والمؤشر شريطة برتقالية مائلة تنزلق بين الأقسام
   • «القائمة»: شاشة سودا تنمسح من تحت لفوك (مثل رسومات التلفزيون)، والأقسام
     كقائمة بخط كبير مجمّعة، تدخل وحدة ورا الثانية
   باقي الواجهات ما تتأثر: إذا الواجهة مو بثّ كل شي ينشال
========================================================= */
const R = document.documentElement;
const isOn = () => R.getAttribute('data-ui') === 'cast';
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const TABS = [['home', 'i-home'], ['team', 'i-pitch'], ['season', 'i-season'], ['players', 'i-users'], ['menu', 'i-list']];
const ar = () => (R.lang || 'ar').startsWith('ar');
const lbl = (v) => (v === 'menu' ? (ar() ? 'القائمة' : 'Menu') : document.querySelector(`#bnav [data-v="${v}"] .bl`)?.textContent || document.querySelector(`#side .nb[data-v="${v}"] span`)?.textContent || v);
const ico = (id) => `<svg class="i"><use href="#${id}"/></svg>`;
let bar = null, menu = null, mo = null;
const curView = () => document.getElementById('view')?.dataset.view || 'home';

function paint() {
  if (!bar) return;
  R.classList.remove('c-hide');
  const v = curView(), main = TABS.findIndex(([k]) => k === v), idx = main >= 0 ? main : 4;
  bar.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === idx));
  bar.style.setProperty('--x', idx);
}
function build() {
  if (bar || !document.getElementById('bnav')) return;
  if (!document.getElementById('i-list')) { const s = document.querySelector('svg[aria-hidden] symbol')?.parentNode; if (s) s.insertAdjacentHTML('beforeend', '<symbol id="i-list" viewBox="0 0 24 24"><path d="M4 6.5h16"/><path d="M4 12h16"/><path d="M4 17.5h10"/></symbol>'); }
  bar = document.createElement('nav');
  bar.id = 'cbar'; bar.setAttribute('aria-label', ar() ? 'التنقل' : 'Navigation');
  bar.innerHTML = `<i class="cb-ind" aria-hidden="true"></i>${TABS.map(([v, i]) => `<button type="button" ${v === 'menu' ? 'onclick="castMenu()"' : `onclick="go('${v}')"`} aria-label="${lbl(v)}">${ico(i)}<span>${lbl(v)}</span></button>`).join('')}`;
  document.body.appendChild(bar);
  const view = document.getElementById('view');
  if (view) { mo = new MutationObserver(paint); mo.observe(view, { attributes: true, attributeFilter: ['data-view'] }); }
  paint();
}
function kill() { mo?.disconnect(); mo = null; bar?.remove(); bar = null; closeMenu(true); }

function groups() {
  const out = []; let g = null;
  document.querySelectorAll('#side > *').forEach((el) => {
    if (el.classList.contains('grp')) { g = { t: el.textContent.trim(), items: [] }; out.push(g); }
    else if (el.classList.contains('nb') && g) g.items.push({ v: el.dataset.v, n: el.querySelector('span')?.textContent.trim() || el.dataset.v, i: (el.querySelector('use')?.getAttribute('href') || '#i-grid').slice(1) });
  });
  return out.filter((x) => x.items.length);
}
function openMenu() {
  if (!isOn() || menu) return;
  const v = curView(); let k = 0;
  menu = document.createElement('div');
  menu.id = 'cmenu'; menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-modal', 'true');
  menu.innerHTML = `<div class="cm-in">
    <header class="cm-hd"><span class="cm-tag">${ar() ? 'كل الأقسام' : 'All sections'}</span><button type="button" class="cm-x" onclick="castMenu(false)" aria-label="${ar() ? 'إغلاق' : 'Close'}">${ico('i-x')}</button></header>
    <button type="button" class="cm-search" onclick="castGo('search')">${ico('i-search')}<span>${ar() ? 'ابحث أو اسأل أي شي…' : 'Search or ask anything…'}</span></button>
    ${groups().map((g) => `<section class="cm-g"><h3>${g.t}</h3>${g.items.map((x) => `<button type="button" class="cm-r${x.v === v ? ' on' : ''}" style="--k:${k++}" onclick="castGo('${x.v}')"><span class="cm-ic">${ico(x.i)}</span><b>${x.n}</b>${ico('i-chev')}</button>`).join('')}</section>`).join('')}
  </div>`;
  document.body.appendChild(menu); R.classList.add('cm-open');
  requestAnimationFrame(() => menu?.classList.add('show'));
  menu._prev = window.__backHook;
  window.__backHook = (pop) => { if (menu) { closeMenu(); return true; } return menu?._prev ? menu._prev(pop) : false; };
  try { navigator.vibrate?.(6); } catch {}
}
function closeMenu(instant) {
  if (!menu) return;
  const m = menu; menu = null; R.classList.remove('cm-open'); window.__backHook = m._prev;
  if (instant || RM()) { m.remove(); return; }
  m.classList.remove('show'); m.classList.add('hide'); setTimeout(() => m.remove(), 380);
}
window.castMenu = (open = true) => (open && !menu ? openMenu() : closeMenu());
window.castGo = (v) => { closeMenu(); window.go?.(v); };

/* تفاعل التمرير: الشريط العلوي ينكمش، والسفلي يختفي لمن تنزل ويرجع لمن تصعد */
let lastY = 0, ticking = false;
addEventListener('scroll', () => {
  if (!isOn() || ticking) return; ticking = true;
  requestAnimationFrame(() => {
    const y = scrollY, d = y - lastY;
    R.classList.toggle('c-mini', y > 40);
    if (Math.abs(d) > 6) R.classList.toggle('c-hide', d > 0 && y > 160 && !menu);
    lastY = y; ticking = false;
  });
}, { passive: true });
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest?.('#cbar button'); if (!b || RM()) return;
  const r = document.createElement('i'); r.className = 'ripple'; b.appendChild(r); setTimeout(() => r.remove(), 600);
}, { passive: true });
function sync() { if (isOn()) { build(); paint(); } else { kill(); R.classList.remove('c-mini', 'c-hide'); } }
window.addEventListener('fp-theme', () => setTimeout(sync, 0));
const boot = setInterval(() => { if (document.querySelector('#bnav button')) { clearInterval(boot); sync(); } }, 400);
