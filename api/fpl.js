/* =========================================================
   /api/fpl — وسيط آمن لبيانات الفانتازي الرسمية
   - مسارات محددة فقط (منع إساءة الاستخدام)
   - كاش بالذاكرة + Cache-Control للـ CDN
   - يرجّع آخر نسخة محفوظة إذا موقع الفانتازي وقف
   - fresh=1 يتجاوز الكاش (محدود: مرة كل 30 ثانية لكل مسار)
========================================================= */
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { kv, kvEnabled } from './_kv.js';
const BASE = 'https://fantasy.premierleague.com/api/';
const UA = 'Mozilla/5.0 (compatible; FantasyPro/2.0)';
const ROUTES = [
  { re: /^bootstrap-static\/$/, ttl: 900 },
  { re: /^fixtures\/$/, ttl: 1800 },
  { re: /^entry\/\d{1,10}\/$/, ttl: 120 },
  { re: /^entry\/\d{1,10}\/history\/$/, ttl: 600 },
  { re: /^entry\/\d{1,10}\/transfers\/$/, ttl: 120 },
  { re: /^entry\/\d{1,10}\/event\/\d{1,2}\/picks\/$/, ttl: 300 },
  { re: /^entry\/\d{1,10}\/cup\/$/, ttl: 120 },
  { re: /^leagues-classic\/\d{1,10}\/standings\/$/, ttl: 600 },
  { re: /^leagues-h2h\/\d{1,10}\/standings\/$/, ttl: 600 },
  { re: /^leagues-h2h-matches\/league\/\d{1,10}\/$/, ttl: 120 },
  { re: /^event\/\d{1,2}\/live\/$/, ttl: 1 },
  { re: /^element-summary\/\d{1,5}\/$/, ttl: 3600 },
  { re: /^team\/set-piece-notes\/$/, ttl: 1800 },
];
const memo = new Map();
const inflight = new Map(); // طلبات المباشر المتزامنة تنتظر نفس الجلب بدل ما تكرره
/* نسخة احتياطية بقاعدة البيانات: وقت تحديث الفانتازي (الديدلاين) نرجّع آخر بيانات صحيحة بدل ما يوكف التطبيق */
const BACKUP = (k) => /^(bootstrap-static\/|fixtures\/|entry\/\d+\/(history\/|transfers\/|event\/\d+\/picks\/)?$|event\/\d+\/live\/)/.test(k);
const lastBackup = new Map();
async function saveBackup(k, data) {
  if (!kvEnabled || !BACKUP(k) || Date.now() - (lastBackup.get(k) || 0) < 600e3) return;
  lastBackup.set(k, Date.now());
  try { const z = zlib.gzipSync(JSON.stringify(data)).toString('base64'); if (z.length < 900000) await kv('SET', 'fplbk:' + k, z, 'EX', 4 * 86400); } catch {}
}
async function loadBackup(k) {
  if (!kvEnabled || !BACKUP(k)) return null;
  try { const z = await kv('GET', 'fplbk:' + k); return z ? JSON.parse(zlib.gunzipSync(Buffer.from(z, 'base64')).toString()) : null; } catch { return null; }
}
const stats = { hits: 0, misses: 0, errors: [], started: Date.now() };
const lastFresh = new Map();


/* حالة الجولة من نسخة bootstrap المحفوظة بالذاكرة: done (خلصت ونقاطها انعتمدت) / future (قبل الإغلاق) / live */
function evState(n) {
  const b = memo.get('bootstrap-static/')?.d; const e = b?.events?.find((x) => x.id === n); if (!e) return null;
  if (e.finished && e.data_checked) return 'done';
  if (e.deadline_time && new Date(e.deadline_time) > Date.now()) return 'future';
  return 'live';
}
/* فيه مباراة شغالة هسة؟ (من مواعيد الانطلاق، فما يتأخر حتى لو النسخة المحفوظة قديمة) — null = ما نعرف */
function matchNow() {
  const b = memo.get('bootstrap-static/')?.d, cur = b?.events?.find((e) => e.is_current)?.id; if (!cur) return null;
  const fx = memo.get(`fixtures/?event=${cur}`)?.d || (memo.get('fixtures/')?.d || []).filter((f) => f.event === cur);
  if (!Array.isArray(fx) || !fx.length) return null;
  const now = Date.now(); return fx.some((f) => (f.started || (f.kickoff_time && new Date(f.kickoff_time) <= now)) && !f.finished);
}
const RANKY = /^(leagues-classic\/\d+\/standings|leagues-h2h\/\d+\/standings|entry\/\d+|entry\/\d+\/history)\/$/;
const untilDeadline = (n) => { const e = memo.get('bootstrap-static/')?.d?.events?.find((x) => x.id === n); return e?.deadline_time ? new Date(e.deadline_time) - Date.now() : 0; };
function send(res, code, data, ttl = 0) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', ttl ? `public, s-maxage=${ttl}, stale-while-revalidate=${ttl <= 3 ? 1 : ttl <= 10 ? 3 : Math.min(ttl, 60)}` : 'no-store');
  const body = JSON.stringify(data);
  if (code === 200) {
    // بصمة للمحتوى: إذا التطبيق عنده نفس النسخة يرجعله 304 بدون أي بيانات
    const tag = '"' + crypto.createHash('md5').update(body).digest('base64url').slice(0, 16) + '"';
    res.setHeader('ETag', tag);
    const inm = (res.req?.headers?.['if-none-match'] || '').split(',').map((x) => x.trim().replace(/^W\//, ''));
    if (inm.includes(tag)) { res.statusCode = 304; res.setHeader("Cache-Control", "private, no-store"); return res.end(); } // الـ 304 ما ينحفظ بالـ CDN
  }
  res.end(body);
}
/* المباشر المخفف: نشيل اللاعبين اللي ما لعبوا ولا عندهم أي رقم (التطبيق يرجّعهم أصفار) */
const isZero = (v) => v === 0 || v === false || v == null || (typeof v === 'string' && /^0(\.0+)?$/.test(v));
function slimLive(d) {
  if (!d || !Array.isArray(d.elements) || d.slim) return d;
  let zero = null; const els = [];
  for (const e of d.elements) {
    const st = e.stats || {};
    const quiet = Object.values(st).every(isZero) && (e.explain || []).every((x) => (x.stats || []).every((r) => isZero(r.value) && isZero(r.points)));
    if (quiet) { if (!zero) zero = st; } else els.push(e);
  }
  return zero ? { slim: 1, zero, elements: els } : d;
}
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
function slimBootstrap(b) {
  return {
    total_players: b.total_players,
    chips: (b.chips || []).map((c) => pick(c, ['name', 'number', 'start_event', 'stop_event', 'chip_type'])),
    teams: b.teams.map((t) => pick(t, ['id', 'name', 'short_name', 'strength', 'code', 'strength_overall_home', 'strength_overall_away'])),
    events: b.events.map((e) => pick(e, ['id', 'deadline_time', 'is_current', 'is_next', 'finished', 'data_checked', 'average_entry_score', 'highest_score', 'top_element', 'most_captained', 'chip_plays'])),
    elements: b.elements.map((e) => pick(e, ['id', 'code', 'web_name', 'first_name', 'second_name', 'team', 'element_type', 'now_cost', 'form', 'points_per_game', 'ep_next', 'total_points', 'selected_by_percent', 'status', 'chance_of_playing_next_round', 'news', 'goals_scored', 'assists', 'clean_sheets', 'minutes', 'starts', 'yellow_cards', 'red_cards', 'saves', 'bonus', 'bps', 'goals_conceded', 'cost_change_event', 'cost_change_start', 'transfers_in_event', 'transfers_out_event', 'expected_goals', 'expected_assists', 'expected_goal_involvements', 'ict_index', 'threat', 'creativity', 'defensive_contribution', 'defensive_contribution_per_90', 'expected_goals_conceded', 'starts_per_90', 'penalties_order', 'corners_and_indirect_freekicks_order', 'direct_freekicks_order', 'price_change_percent', 'price_change_hourly_rate', 'price_change_projections', 'price_change_locked_until', 'price_change_calibrating'])),
  };
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://local');
  if (url.searchParams.get('status') === '1') {
    const entries = [...memo.entries()].map(([k, v]) => ({ path: k, age: Math.round((Date.now() - v.t) / 1000) })).sort((a, b) => a.age - b.age).slice(0, 40);
    return send(res, 200, { ok: true, mock: process.env.FPL_MOCK === '1', aiCoach: !!(process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY), aiKeys: { claude: !!process.env.ANTHROPIC_API_KEY, gemini: !!process.env.GEMINI_API_KEY }, env: process.env.VERCEL_ENV || 'local', commit: (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7), uptime: Math.round((Date.now() - stats.started) / 1000), cache: { size: memo.size, hits: stats.hits, misses: stats.misses, entries }, errors: stats.errors.slice(0, 15), now: Date.now() });
  }
  let path = (url.searchParams.get('path') || '').replace(/^\/+/, '');
  if (path && !path.endsWith('/')) path += '/';
  const route = ROUTES.find((r) => r.re.test(path));
  if (!route) return send(res, 400, { error: 'مسار غير مسموح' });

  let qs = '';
  const page = parseInt(url.searchParams.get('page') || '1', 10);
  if ((path.startsWith('leagues-classic') || path.startsWith('leagues-h2h/')) && page > 1) qs = `?page_standings=${Math.min(page, 1000)}`;
  const ev = parseInt(url.searchParams.get('event') || '0', 10);
  if (path.startsWith('leagues-h2h-matches')) { const en = parseInt(url.searchParams.get('entry') || '0', 10); qs = `?page=${Math.min(page, 100)}${ev >= 1 && ev <= 38 ? `&event=${ev}` : ''}${en > 0 && en < 1e10 ? `&entry=${en}` : ''}`; } // entry: مواجهة مدرب واحد بالكأس (حتى الكأس العام بملايين المواجهات)
  let ttl = route.ttl;
  if (path === 'fixtures/' && ev >= 1 && ev <= 38) { qs = `?event=${ev}`; ttl = 1; }
  // الجولات اللي خلصت ما تتغير: نحفظها يوم كامل، والجاية ما بيها نتائج لحد الإغلاق
  { const evN = ev || +((path.match(/^(?:event|entry\/\d+\/event)\/(\d{1,2})\//) || [])[1] || 0); const stt = evN ? evState(evN) : null;
    if (stt === 'done' && (qs.includes('event=') || /\/(live|picks)\/$/.test(path))) ttl = 86400;
    else if (stt === 'future' && (path === 'fixtures/' || /\/live\/$/.test(path))) ttl = Math.max(60, Math.min(1800, Math.round(untilDeadline(evN) / 1000))); }
  // الترتيب والنقاط: سريع إذا أكو مباراة تنلعب، وكل ساعة إذا ماكو
  if (RANKY.test(path)) { const m = matchNow(); const ck = memo.get('bootstrap-static/')?.d?.events?.find((e) => e.is_current)?.data_checked; ttl = m === false ? (ck === false ? 180 : 3600) : /standings/.test(path) ? 30 : /history/.test(path) ? 120 : 60; } // بين المباريات وقبل ما يثبّت الفانتازي الجولة: الترتيب يتحدث، فنخليه 3 دقائق بدل ساعة
  const key = path + qs;
  let fresh = url.searchParams.get('fresh') === '1';
  if (fresh) { const lf = lastFresh.get(key) || 0; if (Date.now() - lf < (ttl <= 2 ? 900 : ttl <= 20 ? 4000 : 30000)) fresh = false; else lastFresh.set(key, Date.now()); } // المباشر: تحديث كل ~3 ثواني
  const cdn = url.searchParams.get('fresh') === '1' && ttl < 86400 ? Math.min(ttl, 20) : ttl; // طلب «الجديد» ما ينحفظ بشبكة التوزيع أكثر من 20 ثانية (جان ينحفظ لحد ساعة)
  const hit = memo.get(key);
  if (!fresh && hit && Date.now() - hit.t < ttl * 1000) { stats.hits++; return send(res, 200, hit.d, cdn); }
  stats.misses++;
  try {
    let data;
    if (process.env.FPL_MOCK === '1') {
      if (process.env.FPL_MOCK_DOWN === '1') throw Object.assign(new Error('mock updating'), { updating: true });
      const { mockFPL } = await import('./_mock.js');
      data = mockFPL(path, { page, event: ev });
      if (data == null) return send(res, 404, { error: 'غير موجود' });
    } else {
      // المباشر (نقاط اللاعبين وأحداث المباريات): نتجاوز كاش موقع الفانتازي نفسه حتى نوصل للنسخة الأحدث فوراً
      const isLive = ttl <= 2 && (/\/live\/$/.test(path) || qs.includes('event='));
      const upUrl = BASE + key + (isLive ? (qs ? '&' : '?') + '_=' + Date.now() : '');
      let pr = isLive ? inflight.get(key) : null;
      if (!pr) { pr = fetch(upUrl, { headers: { 'User-Agent': UA, Accept: 'application/json', ...(isLive ? { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } : {}) }, cache: 'no-store' }); if (isLive) { inflight.set(key, pr); pr.finally(() => inflight.delete(key)).catch(() => {}); } }
      const r = (await pr).clone();
      if (r.status === 404) return send(res, 404, { error: 'غير موجود — تأكد من الرقم' });
      if (r.status === 503 || !r.ok) throw Object.assign(new Error('upstream ' + r.status), { updating: r.status === 503 });
      const txt = await r.text();
      try { data = JSON.parse(txt); } catch { throw Object.assign(new Error('upstream updating'), { updating: true }); }
    }
    if (path === 'bootstrap-static/') data = slimBootstrap(data);
    if (/^event\/\d+\/live\/$/.test(path)) data = slimLive(data);
    memo.set(key, { t: Date.now(), d: data });
    if (memo.size > 500) memo.delete(memo.keys().next().value);
    await saveBackup(key, data);
    return send(res, 200, data, cdn);
  } catch (e) {
    stats.errors.unshift({ t: Date.now(), path: key, msg: String(e.message || e) }); stats.errors.length = Math.min(stats.errors.length, 30);
    res.setHeader('X-FP-Stale', '1');
    if (hit) return send(res, 200, hit.d, 20);
    const bk = await loadBackup(key);
    if (bk) { memo.set(key, { t: Date.now() - ttl * 1000, d: bk }); return send(res, 200, bk, 20); }
    res.removeHeader('X-FP-Stale');
    if (e.updating) return send(res, 503, { error: 'موقع الفانتازي يتحدّث حالياً (وقت الإغلاق) — راح نحاول تلقائياً' });
    return send(res, 502, { error: 'تعذّر الاتصال بموقع الفانتازي — حاول بعد شوية' });
  }
}
