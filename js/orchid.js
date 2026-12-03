/* =========================================================
   واجهة «أوركيد»: هيكل تنقّل جديد كلياً (يشتغل بس لمن data-ui=orchid)
   • جزيرة عائمة بدل الشريط السفلي: 4 أقسام + زر «المركز» الذهبي بالنص
   • «المركز»: شاشة كاملة تنفتح بدائرة من الزر، بيها كل أقسام التطبيق
     كبلاطات مجمّعة، والدخول للقسم يكبّر بلاطته وتختفي الشاشة
   الواجهات الثانية ما تتأثر: إذا الواجهة مو أوركيد كل شي ينشال
========================================================= */
const R = document.documentElement;
const isOn = () => R.getAttribute('data-ui') === 'orchid';
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const DOCK = [['home', 'i-home'], ['team', 'i-pitch'], ['hub', 'i-grid'], ['season', 'i-season'], ['players', 'i-users']];
const lbl = (v) => document.querySelector(`#bnav [data-v="${v}"] .bl`)?.textContent || document.querySelector(`#side .nb[data-v="${v}"] span`)?.textContent || v;
const ico = (id) => `<svg class="i"><use href="#${id}"/></svg>`;
const ar = () => (document.documentElement.lang || 'ar').startsWith('ar');
let dock = null, hub = null, mo = null;

function curView() { return document.getElementById('view')?.dataset.view || 'home'; }
function paintDock() {
  if (!dock) return;
  const v = curView();
  dock.querySelectorAll('button[data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  const hb = dock.querySelector('.od-hub'); hb.classList.toggle('on', !DOCK.some(([k]) => k === v && k !== 'hub'));
}
function buildDock() {
  if (dock || !document.getElementById('bnav')) return;
  dock = document.createElement('nav');
  dock.id = 'odock'; dock.setAttribute('aria-label', ar() ? 'التنقل' : 'Navigation');
  dock.innerHTML = DOCK.map(([v, i]) => v === 'hub'
    ? `<button class="od-hub" type="button" aria-label="${ar() ? 'كل الأقسام' : 'All sections'}" onclick="orchidHub()"><span>${ico('i-grid')}</span></button>`
    : `<button type="button" data-v="${v}" aria-label="${lbl(v)}" onclick="go('${v}')">${ico(i)}<em>${lbl(v)}</em></button>`).join('');
  document.body.appendChild(dock);
  const view = document.getElementById('view');
  if (view) { mo = new MutationObserver(paintDock); mo.observe(view, { attributes: true, attributeFilter: ['data-view'] }); }
  paintDock();
}
function killDock() { mo?.disconnect(); mo = null; dock?.remove(); dock = null; closeHub(true); }

/* ---------- المركز ---------- */
function groups() {
  const out = []; let g = null;
  document.querySelectorAll('#side > *').forEach((el) => {
    if (el.classList.contains('grp')) { g = { t: el.textContent.trim(), items: [] }; out.push(g); }
    else if (el.classList.contains('nb') && g) { const use = el.querySelector('use')?.getAttribute('href') || '#i-grid'; g.items.push({ v: el.dataset.v, n: el.querySelector('span')?.textContent.trim() || el.dataset.v, i: use.slice(1) }); }
  });
  return out.filter((x) => x.items.length);
}
function openHub() {
  if (!isOn() || hub) return;
  const btn = dock?.querySelector('.od-hub'), r = btn?.getBoundingClientRect(), cx = r ? r.left + r.width / 2 : innerWidth / 2, cy = r ? r.top + r.height / 2 : innerHeight - 40;
  const v = curView(), name = document.getElementById('tbTitle')?.textContent || '';
  hub = document.createElement('div');
  hub.id = 'ohub'; hub.setAttribute('role', 'dialog'); hub.setAttribute('aria-modal', 'true');
  let k = 0;
  hub.innerHTML = `<div class="oh-in">
    <header class="oh-hd"><div><small>${ar() ? 'أهلاً' : 'Hello'} ${name ? `<b>${name}</b>` : ''}</small><h2>${ar() ? 'وين تريد تروح؟' : 'Where to?'}</h2></div><button class="oh-x" type="button" aria-label="${ar() ? 'إغلاق' : 'Close'}" onclick="orchidHub(false)">${ico('i-x')}</button></header>
    <button class="oh-search" type="button" onclick="orchidGo('search',this)">${ico('i-search')}<span>${ar() ? 'ابحث أو اسأل أي شي…' : 'Search or ask anything…'}</span></button>
    ${groups().map((g) => `<section class="oh-g"><h3>${g.t}</h3><div class="oh-grid">${g.items.map((x) => `<button class="oh-t${x.v === v ? ' on' : ''}" type="button" style="--k:${k++}" onclick="orchidGo('${x.v}',this)"><span class="oh-ic">${ico(x.i)}</span><span class="oh-n">${x.n}</span></button>`).join('')}</div></section>`).join('')}
  </div>`;
  hub.style.setProperty('--cx', cx + 'px'); hub.style.setProperty('--cy', cy + 'px');
  document.body.appendChild(hub); R.classList.add('oh-open');
  requestAnimationFrame(() => hub?.classList.add('show'));
  // زر الرجوع / سحبة الرجوع تسكّر المركز
  const prevHook = window.__backHook;
  hub._prev = prevHook;
  window.__backHook = (pop) => { if (hub) { closeHub(); return pop ? true : true; } return prevHook ? prevHook(pop) : false; };
  try { navigator.vibrate?.(8); } catch {}
}
function closeHub(instant) {
  if (!hub) return;
  const h = hub; hub = null; R.classList.remove('oh-open');
  window.__backHook = h._prev;
  if (instant || RM()) { h.remove(); return; }
  h.classList.remove('show'); h.classList.add('hide');
  setTimeout(() => h.remove(), 420);
}
window.orchidHub = (open = true) => (open && !hub ? openHub() : closeHub());
window.orchidGo = (v, el) => {
  if (!hub) return window.go?.(v);
  el?.classList.add('go');
  hub.classList.add('leaving');
  setTimeout(() => { closeHub(true); window.go?.(v); }, RM() ? 0 : 260);
};

function sync() { if (isOn()) { buildDock(); paintDock(); } else killDock(); }
window.addEventListener('fp-theme', () => setTimeout(sync, 0));
// الهيكل يتبنى بعد ما ينرسم التطبيق (الشريط السفلي يتبنى بعد تسجيل الدخول)
const boot = setInterval(() => { if (document.querySelector('#bnav button')) { clearInterval(boot); sync(); } }, 400);
