/* =========================================================
   فتح الإشعار بمكانه: الخبر ← الخبر نفسه، الهدف ← المباراة واللاعب، السعر ← اللاعب بقائمة الأسعار…
   المكان ينعرف من وسم الإشعار (نفس الوسم اللي يرسله السيرفر بـ api/notify.js أو يسويه التطبيق بـ notify.js)،
   فيشتغل على الإشعارات القديمة المحفوظة بالجرس هم، ونفس الطريق من إشعار التلفون ومن الجرس.
========================================================= */
import { ST, PM, saveNotifs } from './store.js';
import { toast } from './ui.js';
import { tt } from './i18n.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(f, ms = 8000) { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) return null; await wait(120); } }
/** يمرّر للعنصر ويضوّي عليه لحظة حتى تعرف وينه */
export async function spotlight(find, ms) {
  const el = await until(find, ms); if (!el) return false;
  await wait(260); const e = find() || el; e.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  e.classList.remove('spot'); void e.offsetWidth; e.classList.add('spot'); setTimeout(() => (find() || e).classList.remove('spot'), 2600);
  return true;
}
const visible = (sel, root = document) => [...root.querySelectorAll(sel)].find((e) => e.offsetParent) || null;

/* ---------- مباراة ---------- */
const findFx = (id) => { for (const g in ST.G.fx) { const f = ST.G.fx[g].find((x) => x.id === id); if (f) return { f, g: +g }; } return null; };
/** مباراة نادي اللاعب بهالجولة. إذا عنده مباراتين ناخذ اللي جانت شغالة وقت الإشعار */
function fxFor(pid, gw, at) {
  const p = PM(pid), L = (ST.G.fx[gw] || []).filter((f) => p && (f.h === p.team || f.a === p.team)).sort((a, b) => new Date(a.ko) - new Date(b.ko));
  return L.filter((f) => f.ko && new Date(f.ko) <= (at || Date.now())).pop() || L[0] || null;
}
async function match(f, gw, pid) {
  if (!f || !window.openMatchC) return window.go('live');
  window.openMatchC(f.id, gw);
  if (pid) { const p = PM(pid); if (p && p.team === f.a) window.mcSideSet?.('a', f.id, gw); spotlight(() => visible(`#mcBody [onclick*="playerGW(${pid},"]`), 5000); }
}
/* ---------- خبر صحيفة ---------- */
const clean = (s) => String(s || '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/^[^\p{L}\p{N}«"“(]+/u, '').trim();
async function sha16(s) { try { const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16); } catch { return ''; } }
async function article(hash, n) {
  const N = await import('./views/news.js'); N.showFeed(null); window.go('news');
  const feed = await until(() => N.feedList(), 9000); if (ST.view !== 'news') return;
  let it = feed && ((n.link && feed.find((x) => x.link === n.link)) || feed.find((x) => clean(x.titleAr) === clean(n.title) || clean(x.title) === clean(n.title)));
  if (!it && feed && hash) for (const x of feed) if ((await sha16(x.link)) === hash) { it = x; break; }
  // الخبر القديم يطلع من قائمة الصحف بعد مدة: نعرضه من الإشعار نفسه حتى ما تضيع
  N.showFeed(it ? { link: it.link } : { gone: true, title: clean(n.title), src: clean((n.body || '').split('\n')[0]), at: n.t, link: n.link || '' });
  spotlight(() => document.querySelector('.nw-card.nw-pin'), 3000);
}

/** n = إشعار من الجرس { key, title, body, t, link } */
export async function openNotif(n) {
  const k = String(n.key || '').replace(/^push_/, ''), push = String(n.key || '').startsWith('push_'), go = window.go; let m;
  if (document.querySelector('.ov')) window.closeSheet?.(true);
  const P = (id) => PM(+id);
  if ((m = /^nw_(\w+)$/.exec(k))) return article(m[1], n);
  if ((push && (m = /^st_(\d+)_/.exec(k))) || (m = /^inj_(\d+)_/.exec(k))) { // إصابة أو إيقاف أو رجوع
    const id = +m[1], N = await import('./views/news.js'); N.showFpl(); go('news');
    if (!(await spotlight(() => visible(`.nw-list .nw-card[onclick="openPlayer(${id})"]`), 5000)) && ST.view === 'news' && P(id)) window.openPlayer(id);
    return;
  }
  if ((m = /^(?:pc|pr|wpr)_(\d+)_/.exec(k))) { const id = +m[1]; window.prTab?.(ST.plan?.squad?.includes(id) || ST.watch?.has(id) ? 'mine' : 'done'); go('prices'); if (!(await spotlight(() => visible(`#view [onclick*="openPlayer(${id})"]`), 2500)) && P(id)) window.openPlayer(id); return; }
  if (/^pp_/.test(k)) return go('prices');
  if ((m = /^lu_(\d+)$/.exec(k)) || (!push && (m = /^st_(\d+)$/.exec(k)))) { const x = findFx(+m[1]); return x ? match(x.f, x.g) : go('live'); }
  if ((m = /^ko_([\d_]+)$/.exec(k))) { const ids = m[1].split('_').map(Number), x = ids.length === 1 && findFx(ids[0]); return x ? match(x.f, x.g) : go('live'); }
  // أحداث اللاعبين: السيرفر يكتب الجولة أول، والتطبيق يكتب اللاعب أول
  if ((m = /^(?:g2|a2|y|sub)_(\d+)_(\d+)_/.exec(k)) || (m = /^var_\w+?_(\d+)_(\d+)_/.exec(k)) || (push && (m = /^r_(\d+)_(\d+)$/.exec(k)))) return match(fxFor(+m[2], +m[1], n.t), +m[1], +m[2]);
  if ((m = /^fix_\w+?_(\d+)_(\d+)_(\d+)_/.exec(k))) { const id = PM(+m[3]) ? +m[3] : +m[2]; return match(fxFor(id, +m[1], n.t), +m[1], id); }
  if ((m = /^(?:g|a)_(\d+)_(\d+)_\d+$/.exec(k)) || (!push && (m = /^r_(\d+)_(\d+)$/.exec(k)))) return match(fxFor(+m[1], +m[2], n.t), +m[2], +m[1]);
  if ((m = /^done_(\d+)/.exec(k))) return window.seasonGo ? window.seasonGo(+m[1]) : go('season');
  if (/^dl\d+_/.test(k)) return go('check');
  if ((m = /^lg_(\d+)_/.exec(k))) return window.openLeague ? window.openLeague(+m[1]) : go('leagues');
  const h = /#([\w-]+)/.exec(n.act || '')?.[1] || /go\('(\w+)'\)/.exec(n.act || '')?.[1]; if (h) go(h); else if (ST.view === 'notifs') window.render(); else go('notifs');
}

/* ---------- ضغطة على إشعار التلفون نفسه ---------- */
let pend = null, last = '';
/** sw.js يحفظ الضغطة بصندوق الوارد، فتوصل حتى لو التطبيق جان مسكّر */
export function queueClick(d) { const id = `${d.tag}|${d.at}`; if (id === last) return; last = id; pend = d; flushClick(); }
export function flushClick() {
  if (!pend || !window.__ready || !ST.G || !ST.profile) return; const d = pend; pend = null; if (Date.now() - d.at > 5 * 60e3) return;
  const key = `push_${d.tag}`, n = ST.notifs.find((x) => x.key === key); if (n && !n.read) { n.read = true; saveNotifs(); window.dispatchEvent(new Event('fp-notif')); }
  openNotif(n ? { link: d.link, ...n } : { key, title: d.title, body: d.body, t: d.at, link: d.link, act: String(d.url || '') }).catch(() => toast(tt('ما كدرنا نفتح الإشعار', 'Could not open this')));
}
