/* =========================================================
   /api/notify — محرك الإشعارات. ينطلب من scripts/notify-loop.mjs أول ما يصير أي حدث (ثواني)، وبفحص دوري احتياط
   يقارن بيانات الفانتازي بآخر لقطة محفوظة ويرسل لكل مشترك:
   • قرب الإغلاق (24 ساعة / ساعة وحدة)   • إصابة أو غياب لاعب من فريقه
   • تغيّر سعر لاعب عنده أو بقائمة مراقبته • توقع صعود/نزول السعر الليلة
   • هدف / صناعة / طرد للاعبينه مباشرة  • بداية مباريات لاعبينه
   • تبديلات لاعبينه: لاعب دكة نزل، أو أساسي طلع (بالدقيقة)
   • نهاية الجولة: نقاطه وترتيبه
   • التشكيلة الرسمية لمباريات لاعبينه (منو أساسي/دكة/برا) أول ما تنعلن
   الطلب آمن للتكرار: كل تنبيه له مفتاح ما يتكرر، وفي قفل يمنع التشغيل المتزامن
========================================================= */
import { kv, kvPipe, getJ, setJ, kvEnabled, send } from './_kv.js';
import { sendPush, goneKey } from './_webpush.js';
const CLUB_AR = { ARS: 'آرسنال', AVL: 'أستون فيلا', BOU: 'بورنموث', BRE: 'برينتفورد', BHA: 'برايتون', BUR: 'بيرنلي', CHE: 'تشيلسي', COV: 'كوفنتري', CRY: 'كريستال بالاس', EVE: 'إيفرتون', FUL: 'فولهام', HUL: 'هال سيتي', IPS: 'إبسويتش', LEE: 'ليدز', LIV: 'ليفربول', MCI: 'مانشستر سيتي', MUN: 'مانشستر يونايتد', NEW: 'نيوكاسل', NFO: 'نوتنغهام فورست', SUN: 'سندرلاند', TOT: 'توتنهام', WHU: 'وست هام', WOL: 'وولفرهامبتون', LEI: 'ليستر', SOU: 'ساوثهامبتون',
  // أندية التشامبيونشيب (أي واحد منها يصعد يطلع اسمه صحيح)
  BIR: 'برمنغهام', BLA: 'بلاكبيرن', BOL: 'بولتون', BRI: 'بريستول سيتي', CAR: 'كارديف', CHA: 'تشارلتون', DER: 'ديربي كاونتي', LIN: 'لينكولن', MID: 'ميدلزبره', MIL: 'ميلوول', NOR: 'نوريتش', POR: 'بورتسموث', PNE: 'بريستون', QPR: 'كوينز بارك رينجرز', SHU: 'شيفيلد يونايتد', STK: 'ستوك سيتي', SWA: 'سوانزي', WAT: 'واتفورد', WBA: 'وست بروميتش', WRE: 'ريكسهام', OXF: 'أكسفورد', SHW: 'شيفيلد وينزداي', LUT: 'لوتون' };
/* تنسيق الإشعار: سطر عنوان واضح، وتحته سطور مرتبة (المباراة والدقيقة، النقاط، المجموع) */
const LN = (...x) => x.filter(Boolean).join('\n');
// كل سطر يبدأ بعلامة اتجاه عربي (RLM) حتى الآيفون يرصف السطور كلها من اليمين، حتى لو السطر يبدأ باسم لاعب إنگليزي
const RTL = (t) => String(t || '').split('\n').map((x) => (x && !x.startsWith('\u200F') ? '\u200F' + x : x)).join('\n');
const NUM = (n) => Number(n).toLocaleString('en');
const PTS_G = { 1: 6, 2: 6, 3: 5, 4: 4 }; // نقاط الهدف حسب المركز
const ptsWord = (n) => { const a = Math.abs(n); return a === 1 ? 'نقطة' : a <= 10 && a >= 2 ? 'نقاط' : 'نقطة'; };
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);
import { newsAr } from '../js/newsar.js';
import { fetchFeeds, h as trHash, translate } from './news.js';
import crypto from 'node:crypto';
import { getLineup, scoreboard } from './lineups.js';

export const config = { maxDuration: 60 };
const LOOP = 2; // رقم نسخة الحلقة: إذا زاد، الحلقة القديمة تسلّم للجديدة
const BASE = 'https://fantasy.premierleague.com/api/';
const UA = 'Mozilla/5.0 (compatible; FantasyPro/2.0)';
const fpl = async (p) => { const r = await fetch(BASE + p, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); if (!r.ok) throw new Error(`fpl ${r.status} ${p}`); return r.json(); };

/* ربط لاعبي ESPN بلاعبي الفانتازي بالاسم (نفس منطق صفحة المباشر) */
const nrm = (x) => String(x || '').replace(/[ıİ]/g, 'i').replace(/[łŁ]/g, 'l').replace(/[đĐð]/g, 'd').replace(/[æÆ]/g, 'ae').replace(/[œŒ]/g, 'oe').replace(/[øØ]/g, 'o').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const lastTok = (x) => nrm(String(x || '').trim().split(/\s+/).pop());
function mapFPL(players, pool) {
  const used = new Set(), out = {};
  const full = (p) => `${p.first_name} ${p.second_name}`;
  const tests = [
    (e, p) => nrm(full(p)) === nrm(e.name),
    (e, p) => nrm(p.web_name) === nrm(e.name) || nrm(p.web_name) === nrm(e.last) || nrm(p.web_name) === nrm(e.short),
    (e, p) => lastTok(full(p)) === lastTok(e.name) && nrm(full(p))[0] === nrm(e.name)[0],
    (e, p) => nrm(e.name).endsWith(nrm(p.web_name)) && nrm(p.web_name).length >= 4,
    (e, p) => lastTok(full(p)) === lastTok(e.name),
    (e, p) => nrm(e.name).includes(nrm(p.web_name)) && nrm(p.web_name).length >= 4,
  ];
  tests.forEach((t) => players.forEach((e) => { if (out[e.id]) return; const m = pool.filter((p) => !used.has(p.id) && t(e, p)); if (m.length === 1) { out[e.id] = m[0].id; used.add(m[0].id); } }));
  return out;
}
const ST_AR = { i: 'مصاب', s: 'موقوف', d: 'مشكوك بمشاركته', u: 'غير متاح', n: 'غير مؤهل' };


/* بيانات اللعبة الثقيلة (كل اللاعبين والأسعار) تنحفظ 10 دقايق بدل ما تنحمل بكل فحص — الفحص المباشر يصير خفيف وسريع */
let BOOT = null;
const DONE = new Set(), LU = new Set();
/** يشغّل f على كل العناصر، n بنفس الوقت (حتى مئات المشتركين يوصلهم سوية مو واحد ورا الثاني) */
const pool = async (L, n, f) => { let i = 0; await Promise.all(Array.from({ length: Math.min(n, L.length) }, async () => { while (i < L.length) await f(L[i++]); })); };
/* مباريات الجولة. الفانتازي يوقف خدماته تقريباً ساعة بعد إغلاق الجولة (نفس وقت إعلان التشكيلات!)، فنحتفظ بنسخة ونشتغل عليها لحد ما يرجع */
const FXS = new Map();
async function getFx(gw) {
  const m = FXS.get(gw) || {};
  try { const d = (await fpl(`fixtures/?event=${gw}`)).map((f) => pickO(f, ['id', 'event', 'started', 'finished', 'finished_provisional', 'kickoff_time', 'team_h', 'team_a', 'team_h_score', 'team_a_score']));
    if (!m.saved || Date.now() - m.saved > 1800e3) { m.saved = Date.now(); await setJ('cache:fx:' + gw, d, 9 * 86400).catch(() => {}); }
    FXS.set(gw, { ...m, d }); return d;
  } catch { const d = m.d || (await getJ('cache:fx:' + gw).catch(() => null)) || []; return d.map((f) => ({ ...f })); }
}
// فترة الفحص حسب الوضع (نفس اللي بـ GitHub) — نستخدمها بدل أقفال Redis للأشياء الدورية
const PER = { match: 30e3, live: 60e3, idle: 300e3 };
const every = (ms, mode) => Date.now() % ms < (PER[mode] || 30e3) + 3e3;
const SLIM_E = ['id', 'web_name', 'first_name', 'second_name', 'team', 'element_type', 'status', 'chance_of_playing_next_round', 'now_cost', 'news', 'selected_by_percent', 'price_change_percent', 'price_change_projections', 'price_change_locked_until', 'transfers_in_event', 'transfers_out_event', 'cost_change_event'];
const pickO = (o, ks) => Object.fromEntries(ks.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
async function getBoot(want) {
  const now = Date.now(), max = want ? 15e3 : 600e3; // want = الحلقة شافت تغيير بالأسعار أو الإصابات، فنجيب النسخة الجديدة فوراً
  if (BOOT && now - BOOT.at < max) return { b: BOOT.b, fresh: false };
  const k = await getJ('cache:boot2').catch(() => null);
  if (k?.b && now - k.at < max) { BOOT = k; return { b: k.b, fresh: false }; }
  let raw; try { raw = await fpl('bootstrap-static/'); } catch (e) { const old = BOOT || k; if (old?.b) return { b: old.b, fresh: false }; throw e; } // الفانتازي موقّف للتحديث: نكمل على آخر نسخة
  const b = { elements: raw.elements.map((e) => pickO(e, SLIM_E)), teams: raw.teams.map((t) => ({ id: t.id, short_name: t.short_name })), events: raw.events.map((e) => pickO(e, ['id', 'is_current', 'is_next', 'deadline_time', 'finished', 'data_checked', 'average_entry_score', 'highest_score'])), total_players: raw.total_players };
  BOOT = { at: now, b }; await setJ('cache:boot2', BOOT, 3 * 86400).catch(() => {});
  return { b, fresh: true };
}

export default async function handler(req, res) {
  if (!kvEnabled) return send(res, 200, { ok: false, reason: 'no kv' });
  const u = new URL(req.url, 'http://x');
  const force = u.searchParams.get('force') === process.env.NOTIFY_KEY && !!process.env.NOTIFY_KEY;
  const log = { users: 0, sent: 0, gone: 0, events: [], mode: 'live' };
  try {
    const t00 = Date.now(), want = { boot: u.searchParams.has('boot'), news: u.searchParams.has('news') };
    const { b: boot, fresh: bootFresh } = await getBoot(want.boot);
    const P = Object.fromEntries(boot.elements.map((e) => [e.id, e]));
    const T = Object.fromEntries(boot.teams.map((t) => [t.id, t.short_name]));
    // من وقت الإغلاق نفسه، حتى الجولة تتبدل بنفس اللحظة ولو الفانتازي موقّف
    const evs0 = boot.events.filter((e) => e.deadline_time), cur = evs0.filter((e) => new Date(e.deadline_time) <= Date.now()).pop(), next = evs0.find((e) => new Date(e.deadline_time) > Date.now());
    const name = (id) => P[id]?.web_name || '#' + id;

    /* ---------- 1) تغيّرات اللاعبين (حالة + سعر) ---------- */
    const snapP = bootFresh ? await getJ('snap:players') : null; // نقارن الحالة والسعر بس لما تتحدث بيانات اللعبة (كل ~10 دقايق)
    const nh = (t) => (t ? crypto.createHash('md5').update(t).digest('hex').slice(0, 8) : '');
    const nowP = Object.fromEntries(boot.elements.map((e) => [e.id, [e.status, e.chance_of_playing_next_round ?? 100, e.now_cost, nh(e.news)]]));
    const statusCh = new Map(), priceCh = new Map();
    if (snapP) for (const [id, v] of Object.entries(nowP)) {
      const o = snapP[id]; if (!o) continue;
      if ((v[0] !== o[0] || v[1] < o[1]) && v[0] !== 'a') statusCh.set(+id, v);
      if (v[0] === 'a' && o[0] !== 'a') statusCh.set(+id, v); // رجع جاهز
      if (o[3] !== undefined && v[3] && v[3] !== o[3] && !statusCh.has(+id)) statusCh.set(+id, v); // تحديث نص الخبر (مثلاً موعد الرجوع)
      if (v[2] !== o[2]) priceCh.set(+id, v[2] - o[2]);
    }
    if (bootFresh) await setJ('snap:players', nowP);
    log.events.push(`status:${statusCh.size} price:${priceCh.size}`);

    /* ---------- 2) المباشر: أهداف/صناعات/طرد + بداية المباريات ---------- */
    let liveEv = new Map(), liveCx = new Map(), liveFix = [], subEv = [], kick = [], gwDone = false, FXA = []; const pulseCh = [], ESC = {};
    if (cur) {
      const fx = await getFx(cur.id); FXA = fx;
      // بداية المباراة من ESPN (الفانتازي يتأخر بتعليمها)
      { const due = fx.filter((f) => !f.started && f.kickoff_time && Date.now() >= new Date(f.kickoff_time) - 60e3 && Date.now() - new Date(f.kickoff_time) < 3 * 36e5);
        for (const day of new Set(due.map((f) => new Date(new Date(f.kickoff_time) - 5 * 36e5).toISOString().slice(0, 10).replace(/-/g, '')))) { const sb = await scoreboard(day, 1000).catch(() => []);
          for (const f of due) { const m = sb.find((x) => x.h === T[f.team_h] && x.a === T[f.team_a]); if (m?.st === 'in') f.started = true; } } }
      const anyLive = fx.some((f) => f.started && !f.finished_provisional) || fx.some((f) => f.finished_provisional && !f.finished);
      // وضع الفحص: سريع وقت المباريات وقبلها بساعتين ونص (حتى ما يتأخر أي حدث)، وهادئ بباقي الأوقات
      const soonKO = fx.some((f) => !f.started && f.kickoff_time && new Date(f.kickoff_time) - Date.now() < 2.5 * 36e5);
      const soonDL = next && new Date(next.deadline_time) - Date.now() < 2 * 36e5 && new Date(next.deadline_time) > Date.now();
      log.mode = anyLive ? 'match' : soonKO || soonDL ? 'live' : 'idle';
      const fxSnap = (await getJ('snap:fx:' + cur.id)) || null;
      const fxNow = Object.fromEntries(fx.map((f) => [f.id, f.started ? 1 : 0]));
      if (fxSnap) kick = fx.filter((f) => f.started && !fxSnap[f.id] && !f.finished_provisional);
      if (!fxSnap || JSON.stringify(fxSnap) !== JSON.stringify(fxNow)) await setJ('snap:fx:' + cur.id, fxNow, 9 * 86400);
      if (anyLive || kick.length) {
        const live = await fpl(`event/${cur.id}/live/`).catch(() => null);
        const snapL = await getJ('snap:live:' + cur.id);
        const nowL = live ? {} : { ...(snapL || {}) };
        for (const el of live?.elements || []) { const s = el.stats; if (s.minutes || s.goals_scored || s.assists || s.red_cards || s.yellow_cards) nowL[el.id] = [s.goals_scored, s.assists, s.red_cards, s.total_points, s.clean_sheets || 0, s.bonus || 0, s.yellow_cards || 0]; }
        if (snapL) for (const [id, v] of Object.entries(nowL)) { const o = snapL[id] || [0, 0, 0, 0, 0, 0, 0], oy = snapL[id] ? (o.length >= 7 ? o[6] : v[6]) : 0; if (v[0] > o[0] || v[1] > o[1] || v[2] > o[2] || v[6] > oy) liveEv.set(+id, { g: v[0] - o[0], a: v[1] - o[1], r: v[2] - o[2], y: Math.max(0, v[6] - oy), pts: v[3] });
          // الفار لغى هدف/صناعة: الرقم بالفانتازي نزل عن اللقطة السابقة
          if (snapL[id] && (v[0] < o[0] || v[1] < o[1])) { const p0 = liveCx.get(+id) || {}; liveCx.set(+id, { ...p0, g: Math.max(p0.g || 0, o[0] - v[0]), gOld: Math.max(p0.gOld || 0, v[0] < o[0] ? o[0] : 0), a: Math.max(p0.a || 0, o[1] - v[1]), aOld: Math.max(p0.aOld || 0, v[1] < o[1] ? o[1] : 0), pts: v[3] }); }
          // لسجل «نبض الجولة» (حتى لو التطبيق مسكّر)
          const full = o.length >= 6 || !snapL[id];
          if (v[0] > o[0]) pulseCh.push({ id: +id, k: 'goal', v: v[0] }); if (v[1] > o[1]) pulseCh.push({ id: +id, k: 'assist', v: v[1] }); if (v[2] > o[2]) pulseCh.push({ id: +id, k: 'red', v: v[2] });
          if (full && v[4] > (o[4] || 0)) pulseCh.push({ id: +id, k: 'cs', v: v[4] }); if (full && o.length >= 6 && v[4] < o[4]) pulseCh.push({ id: +id, k: 'csl', v: v[4] }); if (full && v[5] > (o[5] || 0)) pulseCh.push({ id: +id, k: 'bonus', v: v[5], n: v[5] - (o[5] || 0) }); }
        if (!snapL || JSON.stringify(snapL) !== JSON.stringify(nowL)) await setJ('snap:live:' + cur.id, nowL, 9 * 86400);
        for (const [id, e] of liveEv) Object.assign(e, { gc: (nowL[id] || [])[0] || 0, ac: (nowL[id] || [])[1] || 0, yc: (nowL[id] || [])[6] || 0 });

        /* إشعارات أسرع: الفانتازي يتأخر دقايق بتسجيل الهدف، فناخذ الأهداف والصناعات والطرد من ESPN أول بأول
           (نفس مفتاح الإشعار، فلمن يوصل الفانتازي ما يتكرر) */
        try {
          const liveFx = fx.filter((f) => f.started && !f.finished_provisional && f.kickoff_time);
          let snapE = (await getJ('snap:espn:' + cur.id)) || null;
          // أول مباراة بالجولة توها بدأت: كل حدث بيها جديد، فما نضيّع هدف الدقايق الأولى
          if (!snapE && liveFx.length && liveFx.every((f) => Date.now() - new Date(f.kickoff_time) < 10 * 6e4)) snapE = {};
          const nowE = { ...(snapE || {}) };
          const LR = await Promise.all(liveFx.map((f) => getLineup(new Date(f.kickoff_time), T[f.team_h], T[f.team_a], { maxAge: 1500 }).catch(() => null)));
          for (const [i, f] of liveFx.entries()) {
            const r = LR[i];
            const d = r?.code === 200 ? r.d : null; if (!d?.sides || d.state === 'pre') continue;
            if (d.score && d.score.h != null && d.score.a != null) ESC[f.id] = d.score;
            const M = {};
            for (const [k, team] of [['h', f.team_h], ['a', f.team_a]]) if (d.sides[k]?.players?.length) Object.assign(M, mapFPL(d.sides[k].players, boot.elements.filter((x) => x.team === team)));
            // التبديلات: نفس اللقطة (بدون أي طلب زايد). أول مرة نشوف المباراة نحفظ بس، حتى ما نرسل تبديلات قديمة
            { const sk = 's:' + f.id, old = snapE && snapE[sk], ids = Object.fromEntries(['h', 'a'].flatMap((k) => (d.sides[k]?.players || []).map((x) => [x.id, x])));
              const list = (d.subs || []).filter((x) => x.in && x.out), nm = (e) => (M[e] ? name(M[e]) : ids[e]?.last || ids[e]?.name || '');
              nowE[sk] = [...new Set([...(old || []), ...list.map((x) => x.in + '-' + x.out)])];
              if (old) for (const x of list) { if (old.includes(x.in + '-' + x.out)) continue;
                const from = list.find((y) => y.in === x.out && y !== x); // الخارج كان هو نفسه نازل بديل؟
                subEv.push({ fid: f.id, in: M[x.in] || null, out: M[x.out] || null, inN: nm(x.in), outN: nm(x.out), at: x.at, inj: x.injury, started: !from && !!ids[x.out]?.starter,
                  pout: (nowL[M[x.out]] || [])[3] ?? null }); } }
            const cnt = {}; const add = (eid, i, at) => { const pid = M[eid]; if (!pid) return; const c = cnt[pid] || (cnt[pid] = [0, 0, 0, null, 0]); c[i]++; if (at) c[3] = at.txt || null; };
            (d.goals || []).forEach((g) => { add(g.id, 0, g.at); if (g.ast) add(g.ast, 1, g.at); });
            (d.reds || []).forEach((x) => add(x.id, 2, x.at));
            (d.yellows || []).forEach((x) => add(x.id, 4, x.at));
            // اللاعب اللي انلغى هدفه الوحيد يختفي من القائمة، فنرجعه بأرقام صفر حتى نكشف الإلغاء
            if (snapE) for (const k of Object.keys(snapE)) if (k.startsWith(f.id + ':')) { const pid = k.split(':')[1]; if (!cnt[pid]) cnt[pid] = [0, 0, 0, null, 0]; }
            for (const [pid, c] of Object.entries(cnt)) {
              const k = f.id + ':' + pid, o = (snapE && snapE[k]) || [0, 0, 0, 0];
              // إلغاء بالفار: العدد نزل بـ ESPN والفانتازي ما مأكد الهدف (حتى ما نرسل إلغاء غلط إذا ESPN تذبذب)
              if (snapE && snapE[k]) { const fg = (nowL[pid] || [])[0] || 0, fa = (nowL[pid] || [])[1] || 0, lg = c[0] < o[0] && fg < o[0] ? o[0] - Math.max(c[0], fg) : 0, la = c[1] < o[1] && fa < o[1] ? o[1] - Math.max(c[1], fa) : 0;
                if (lg > 0 || la > 0) { const p0 = liveCx.get(+pid) || {}; liveCx.set(+pid, { ...p0, g: Math.max(p0.g || 0, lg), gOld: Math.max(p0.gOld || 0, lg ? o[0] : 0), a: Math.max(p0.a || 0, la), aOld: Math.max(p0.aOld || 0, la ? o[1] : 0), pts: (nowL[pid] || [])[3] ?? null, fast: true }); } }
              nowE[k] = [c[0], c[1], c[2], c[4]];
              if (!snapE) continue; // أول فحص بعد التشغيل: نحفظ بس حتى ما نرسل أحداث قديمة
              const oy = snapE[k] ? (o.length >= 4 ? o[3] : c[4]) : 0; // لقطة قديمة بدون إنذارات: نعتبرها أساس حتى ما نرسل إنذارات قديمة
              const dg = c[0] - o[0], da = c[1] - o[1], dr = c[2] - o[2], dy = c[4] - oy; if (dg <= 0 && da <= 0 && dr <= 0 && dy <= 0) continue;
              const prev = liveEv.get(+pid) || { g: 0, a: 0, r: 0, y: 0, pts: (nowL[pid] || [])[3] ?? null, gc: 0, ac: 0, yc: 0 };
              liveEv.set(+pid, { ...prev, g: Math.max(prev.g, dg), a: Math.max(prev.a, da), r: Math.max(prev.r, dr), y: Math.max(prev.y || 0, dy), gc: Math.max(prev.gc, c[0]), ac: Math.max(prev.ac, c[1]), yc: Math.max(prev.yc || 0, c[4]), fast: true, at: c[3] });
            }
          }
          if (liveFx.length && (!snapE || JSON.stringify(snapE) !== JSON.stringify(nowE))) await setJ('snap:espn:' + cur.id, nowE, 9 * 86400);
        } catch {}
      }
      if (cur.finished && !DONE.has(cur.id)) { gwDone = !!(await kv('SET', 'snap:done:' + cur.id, '1', 'NX', 'EX', 30 * 86400)); DONE.add(cur.id); }
      // تعديل رسمي: هدف/صناعة انشال من لاعب وانضاف للاعب ثاني بنفس المباراة بنفس الفحص ← إشعار «تعديل» بدل «الفار لغى» و«هدف»
      const fxOf = (pid) => FXA.find((x) => x.started && (x.team_h === P[pid]?.team || x.team_a === P[pid]?.team));
      for (const [from, cx] of liveCx) for (const [kind, nk, ok] of [['g', 'g', 'gOld'], ['a', 'a', 'aOld']]) {
        if (!(cx[nk] > 0)) continue; const f = fxOf(from); if (!f) continue;
        const to = [...liveEv.keys()].find((id) => id !== from && (liveEv.get(id)[nk] || 0) > 0 && fxOf(id)?.id === f.id);
        if (!to) continue;
        const ev = liveEv.get(to); liveFix.push({ kind, from, to, old: cx[ok], newC: kind === 'g' ? ev.gc : ev.ac, fid: f.id, fast: ev.fast || cx.fast, ptsTo: ev.pts, ptsFrom: cx.pts });
        cx[nk] = 0; ev[nk] = 0; ev[kind === 'g' ? 'fixG' : 'fixA'] = true;
      }
      log.events.push(`live:${liveEv.size} var:${liveCx.size} fix:${liveFix.length} sub:${subEv.length} kick:${kick.length} done:${gwDone}`);
    }


    /* ---------- 2ب) التشكيلات الرسمية: نفحص المباريات اللي باقي عليها ≤ 90 دقيقة لحد ما تنعلن ---------- */
    const luNew = [];
    try {
      const evs = [cur, next].filter(Boolean), seenF = new Set();
      for (const e of evs) {
        const fxs = e === cur ? FXA : await getFx(e.id);
        for (const f of fxs) {
          if (seenF.has(f.id) || f.started || !f.kickoff_time) continue; seenF.add(f.id);
          const mins = (new Date(f.kickoff_time) - Date.now()) / 6e4; if (mins > 95 || mins < -15) continue;
          if (LU.has(f.id) || (await kv('GET', 'lu:done:' + f.id))) { LU.add(f.id); continue; }
          const r = await getLineup(new Date(f.kickoff_time), T[f.team_h], T[f.team_a], { maxAge: 1500 }).catch(() => null);
          const sd = r?.code === 200 ? r.d?.sides : null;
          if (!sd?.h?.players?.filter((x) => x.starter).length || sd.h.players.filter((x) => x.starter).length < 11 || (sd.a?.players || []).filter((x) => x.starter).length < 11) continue;
          const side = (k, team) => { const pl = sd[k].players, M = mapFPL(pl, boot.elements.filter((x) => x.team === team)); return { st: pl.filter((x) => x.starter).map((x) => M[x.id]).filter(Boolean), bn: pl.filter((x) => !x.starter).map((x) => M[x.id]).filter(Boolean), team }; };
          const L = { id: f.id, h: side('h', f.team_h), a: side('a', f.team_a), ko: f.kickoff_time };
          await kv('SET', 'lu:done:' + f.id, '1', 'EX', 3 * 86400); LU.add(f.id);
          await setJ('lu:fx:' + f.id, L, 3 * 86400);
          luNew.push(L);
        }
      }
      if (luNew.length) log.events.push(`lineups:${luNew.length}`);
    } catch {}

    /* ---------- 3) توقع الأسعار الليلة (مرة باليوم، المسا) ---------- */
    const total = boot.total_players || 10e6;
    const hourUTC = new Date().getUTCHours();
    const predictTime = hourUTC >= 17 && hourUTC <= 22;
    const pred = new Map();
    if (predictTime) for (const e of boot.elements) {
      if (e.price_change_percent != null && e.price_change_percent !== '') { // توقع الفانتازي الرسمي
        const nx = (e.price_change_projections || []).find((x) => +x.offset === 0), v = nx ? +nx.projected_percent : +e.price_change_percent;
        if (!e.price_change_locked_until && v >= 100) pred.set(e.id, 1); else if (!e.price_change_locked_until && v <= -100) pred.set(e.id, -1);
        continue;
      }
      const owners = Math.max(1, (parseFloat(e.selected_by_percent) / 100) * total), net = (e.transfers_in_event || 0) - (e.transfers_out_event || 0);
      let thr = Math.max(15000, owners * 0.06); if (net < 0 && e.status !== 'a') thr *= 0.55; if (e.cost_change_event) thr *= 1.25;
      const prog = (net / thr) * 100; if (prog >= 95) pred.set(e.id, 1); else if (prog <= -95) pred.set(e.id, -1);
    }
    const day = new Date().toISOString().slice(0, 10);

    /* ---------- 3ب) أخبار المصادر (BBC/Guardian/Sky) كل ~10 دقايق ---------- */
    let freshNews = [], feedTotal = -1;
    if (want.news || every(600e3, log.mode)) {
      try {
        const { items, ok } = await fetchFeeds(); feedTotal = items.length; log.feedSrc = ok;
        const seen = new Set((await getJ('snap:feeds')) || []), first = !seen.size;
        const names = boot.elements.filter((e) => (e.web_name || '').length >= 4).map((e) => [e.id, new RegExp(`\\b${e.web_name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')]);
        for (const x of items) {
          if (seen.has(x.link)) continue; seen.add(x.link);
          if (first || x.cat === 'other' || Date.now() - x.at > 6 * 36e5) continue;
          const txt = `${x.title} ${x.desc}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          x.players = names.filter(([, re]) => re.test(txt)).map(([id]) => id);
          if (x.players.length) freshNews.push(x);
        }
        await setJ('snap:feeds', [...seen].slice(-400), 7 * 86400);
        if (freshNews.length) await translate(freshNews.slice(0, 20)).catch(() => {});
      } catch {}
      log.events.push(`feeds:${freshNews.length}/${feedTotal}`);
    }

    /* ---------- 3ج) سجل «نبض الجولة» للفرق المسجّلة (يشتغل بالسيرفر حتى لو التطبيق مسكّر) ---------- */
    if (cur && pulseCh.length) {
      try {
        const cfg = (await kv('HGETALL', 'pulse:cfg')) || [], now = Date.now();
        const pairs = Array.isArray(cfg) ? cfg.reduce((a, x, i) => (i % 2 ? (a[a.length - 1].push(x), a) : [...a, [x]]), []) : Object.entries(cfg);
        const picksOf = async (team) => { const ck = `picks:${team}:${cur.id}`; let pk = await getJ(ck); if (!pk) { try { const d = await fpl(`entry/${team}/event/${cur.id}/picks/`); pk = d.picks.map((p) => [p.element, p.multiplier]); await setJ(ck, pk, 3 * 86400); } catch { pk = []; } } return pk; };
        for (const [team, raw] of pairs.slice(0, 300)) {
          let c; try { c = JSON.parse(raw); } catch { continue; }
          if (!c || now - (c.at || 0) > 12 * 86400) continue;
          const mine = new Set((await picksOf(team)).map((x) => x[0]));
          // كل خصوم المواجهات بكل دوريات الـ H2H لهالجولة (السيرفر يحسبهم بنفسه من بداية الجولة) + المنافس اللي اختاره
          const rk = `pulse:rv:${team}:${cur.id}`; let rivals = await getJ(rk);
          if (!rivals) { rivals = []; try { const en = await fpl(`entry/${team}/`);
            for (const l of en.leagues?.h2h || []) { let page = 1, more = true; while (more && page <= 5) { const d = await fpl(`leagues-h2h-matches/league/${l.id}/?event=${cur.id}&page=${page}`); const m = (d.results || []).find((x) => x.entry_1_entry === +team || x.entry_2_entry === +team); if (m) { const a = m.entry_1_entry === +team; const e = a ? m.entry_2_entry : m.entry_1_entry; if (e && !rivals.some((x) => x.e === e)) rivals.push({ e, n: a ? m.entry_2_name : m.entry_1_name }); more = false; } else more = !!d.has_next; page++; } }
            await setJ(rk, rivals, rivals.length ? 9 * 86400 : 3600); } catch {} }
          if (c.rival && !rivals.some((x) => x.e === c.rival)) rivals = [...rivals, { e: c.rival, n: c.rname || '' }];
          const rvSets = []; for (const r of rivals.slice(0, 12)) rvSets.push({ ...r, s: new Set((await picksOf(r.e)).map((x) => x[0])) });
          const key = `pulse:ev:${team}:${cur.id}`, list = (await getJ(key)) || [], have = new Set(list.map((e) => e.key)); let add = 0;
          const put = (ch, who, rv, rname) => { const k = `${ch.k}_${ch.id}_${ch.v}_${rv || 0}`; if (have.has(k)) return; have.add(k); const m = who === 'me'; list.unshift({ key: k, at: now, k: ch.k, id: ch.id, who, n: ch.n || 0, tone: (ch.k === 'red' || ch.k === 'csl') === m ? 'bad' : 'good', rival: rv || null, rname: rname || null }); add++; };
          for (const ch of pulseCh) {
            if (mine.has(ch.id)) { if (ch.k !== 'cs') put(ch, 'me'); continue; }
            if (ch.k === 'csl') continue;
            for (const r of rvSets) if (r.s.has(ch.id)) put(ch, 'rv', r.e, r.n);
          }
          if (add) await setJ(key, list.slice(0, 80), 9 * 86400);
        }
        log.events.push(`pulse:${pulseCh.length}`);
      } catch {}
    }

    /* ---------- 4) لكل مستخدم ---------- */
    // تنبيهات الإغلاق وتوقع الأسعار: نرسلها مرة وحدة للكل ونعلّم عليها، حتى ما نفحص كل مشترك بكل دورة
    const dlH = next ? (new Date(next.deadline_time) - Date.now()) / 36e5 : -1;
    const dlKind = dlH > 0 && dlH <= 1 ? 'dl1' : dlH > 1 && dlH <= 2 ? 'dl2' : dlH > 0 && dlH <= 24 ? 'dl24' : null;
    const dlFlag = dlKind ? `flag:${dlKind}:${next.id}` : null, ppFlag = pred.size ? `flag:pp:${day}` : null;
    const flags = [dlFlag, ppFlag].filter(Boolean), flagOn = {};
    if (flags.length) { const v = (await kv('MGET', ...flags)) || []; flags.forEach((f, i) => (flagOn[f] = !!v[i])); }
    const dlDue = dlFlag && !flagOn[dlFlag], ppDue = ppFlag && !flagOn[ppFlag];
    /* حفظ الشغل قبل الإرسال: إذا انقطع السيرفر بنص الإرسال، الدورة الجاية تكمل لكل من ما وصله (ومفتاح كل إشعار يمنع التكرار) */
    const [jobS, retS, redoS] = (await kv('MGET', 'notify:job', 'notify:retry', 'notify:redo')) || [], J0 = (x) => { try { return x ? JSON.parse(x) : null; } catch { return null; } };
    const job0 = J0(jobS), redo = J0(redoS), retry = J0(retS) || [], failed = [];
    if (job0 && Date.now() - job0.at > 65e3) {
      const mm = (M, L) => (L || []).forEach(([k, v]) => { if (!M.has(k)) M.set(k, v); }), ml = (A, L, id) => (L || []).forEach((x) => { if (!A.some((y) => id(y) === id(x))) A.push(x); });
      mm(statusCh, job0.st); mm(priceCh, job0.pc); ml(luNew, job0.lu, (x) => x.id); ml(freshNews, job0.nw, (x) => x.link);
      if (job0.gw === cur?.id) { mm(liveEv, job0.le); mm(liveCx, job0.cx); ml(liveFix, job0.fix, (x) => `${x.kind}${x.from}${x.to}${x.old}`); ml(subEv, job0.sub, (x) => `${x.in}-${x.out}`); ml(kick, job0.kick, (x) => x.id); gwDone = gwDone || job0.done; }
      log.events.push('resume');
    }
    // مشتركين تشكيلتهم الجديدة ما جانت ظاهرة وقت الإعلان (الفانتازي موقّف): نعيد عليهم أول ما تبين
    const redoUp = redo?.gw === cur?.id && (await Promise.all((redo.t || []).map((t) => fpl(`entry/${t}/event/${cur.id}/picks/`).then(() => true, () => false)))).some(Boolean); // رجع الفانتازي؟
    if (redoUp) for (const L of redo.L) if (Date.now() - new Date(L.ko) < 20 * 6e4 && !luNew.some((x) => x.id === L.id)) luNew.push(L);
    const anything = dlDue || ppDue || statusCh.size || priceCh.size || freshNews.length || luNew.length || liveEv.size || liveCx.size || liveFix.length || subEv.length || kick.length || gwDone;
    let users = [];
    if (anything) {
      // وقت المباريات: نقرا المشتركين مباشرة. باقي الأوقات: نسخة مجمّعة تتحدث كل 5 دقايق (أمر واحد بدل أمر لكل مشترك)
      const snap = log.mode === 'match' ? null : await getJ('push:snap');
      if (snap?.at && Date.now() - snap.at < 300e3) users = snap.u || [];
      else {
        const uids = (await kv('SMEMBERS', 'push:users')) || [];
        users = (uids.length ? (await kv('MGET', ...uids.map((u) => 'push:' + u))) || [] : []).map((v, i) => { try { return [uids[i], JSON.parse(v)]; } catch { return null; } }).filter(Boolean);
        if (log.mode !== 'match') await setJ('push:snap', { at: Date.now(), u: users }, 600);
      }
    }
    const pickGW = cur?.id;
    const mark = statusCh.size || priceCh.size || freshNews.length || luNew.length || liveEv.size || liveCx.size || liveFix.length || subEv.length || kick.length || gwDone;
    if (users.length && mark) await kv('SET', 'notify:job', JSON.stringify({ at: Date.now(), gw: cur?.id, st: [...statusCh], pc: [...priceCh], le: [...liveEv], cx: [...liveCx], fix: liveFix, sub: subEv, kick, lu: luNew, nw: freshNews, done: gwDone }), 'EX', 1800);
    // تشكيلات كل المشتركين بطلب واحد، والناقص نجيبه من الفانتازي. إذا الجولة الجديدة بعدها ما بينت نستعمل آخر تشكيلة ظاهرة
    const PK = {}, approx = new Set();
    if (pickGW && users.length) {
      const load = async (teams, gw) => {
        for (let i = 0; i < teams.length; i += 200) { const part = teams.slice(i, i + 200), v = (await kv('MGET', ...part.map((t) => `picks:${t}:${gw}`))) || []; part.forEach((t, j) => { const x = J0(v[j]); if (x?.length) PK[t] = x; }); }
        let down = 0;
        await pool(teams.filter((t) => !PK[t]), 12, async (t) => { if (down >= 6) return; try { const d = await fpl(`entry/${t}/event/${gw}/picks/`); PK[t] = d.picks.map((p) => [p.element, p.multiplier]); await setJ(`picks:${t}:${gw}`, PK[t], 21 * 86400); down = 0; } catch { down++; } });
      };
      const teams = [...new Set(users.map(([, U]) => U?.subs?.length && U.teamId).filter(Boolean))];
      await load(teams, pickGW);
      const miss = teams.filter((t) => !PK[t]); if (miss.length && pickGW > 1) { await load(miss, pickGW - 1); miss.forEach((t) => approx.add(t)); }
    }
    let bad = 0;
    // تطبيق الأندرويد يستلم بدون المتصفح، فنحفظ نسخة حتى تطلع بالجرس من يفتحه
    const inbox = (uid, L) => kvPipe([['LPUSH', 'inb:' + uid, ...L.map((m) => JSON.stringify({ tag: m.k, title: RTL(m.title), body: RTL(m.body), url: m.url, ...(m.link ? { link: m.link } : {}), at: Date.now() }))], ['LTRIM', 'inb:' + uid, 0, 49], ['EXPIRE', 'inb:' + uid, 7 * 86400]]).catch(() => {});
    const push1 = async (s, m) => {
      const opt = { urgency: 'high', ttl: /^dl/.test(m.k) && next ? Math.max(60, Math.round((new Date(next.deadline_time) - Date.now()) / 1000)) : /^(lu|ko)_/.test(m.k) ? 2 * 3600 : 12 * 3600 };
      for (let t = 0; t < 2; t++) {
        try { const r = await sendPush(s, { title: RTL(m.title), body: RTL(m.body), url: m.url, tag: m.k, ...(m.link ? { link: m.link } : {}) }, opt);
          if (r.ok) return 'ok'; if (r.gone) return 'gone'; log.events.push(`push:${r.status}`); if (r.status < 500 && r.status !== 429) return 'bad';
        } catch { log.events.push('push:err'); }
        if (!t) await new Promise((ok) => setTimeout(ok, 700));
      }
      return 'again';
    };
    await pool(users, 24, async ([uid, U]) => { try {
      if (!U?.subs?.length) return; // بدون رقم فريق هم يوصله: الإغلاق وأخبار قائمة المراقبة
      log.users++;
      const pref = U.prefs?.v === 2 ? U.prefs : {}, on = (k) => pref[k] !== false;
      // تشكيلة آخر جولة بدأت (الانتقالات الجديدة تبين بعد الإغلاق)
      const picks = PK[U.teamId] || [], guess = approx.has(U.teamId);
      const squad = new Set(picks.map((p) => p[0])), mult = Object.fromEntries(picks), watch = new Set(U.watch || []);
      const msgs = [];
      // الإغلاق
      if (next && dlDue && on('deadline')) {
        const dlT = new Date(next.deadline_time).toLocaleString('ar-IQ', { weekday: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Baghdad' });
        if (dlKind === 'dl24') msgs.push({ k: `dl24_${next.id}`, title: `⏰ الجولة ${next.id} تنغلق خلال أقل من يوم`, body: LN(`🕒 الإغلاق: ${dlT}`, '✅ راجع التشكيلة والكابتن والانتقالات'), url: '/#check' });
        if (dlKind === 'dl2') msgs.push({ k: `dl2_${next.id}`, title: `🔎 باقي ساعتين على إغلاق الجولة ${next.id}`, body: LN(`🕒 الإغلاق: ${dlT}`, '🩺 افحص فريقك وصلّح أي مصاب أو كابتن مشكوك'), url: '/#check' });
        if (dlKind === 'dl1') msgs.push({ k: `dl1_${next.id}`, title: `🚨 باقي ساعة على إغلاق الجولة ${next.id}`, body: LN(`🕒 الإغلاق: ${dlT}`, '⚡ آخر فرصة تثبت الكابتن والانتقالات'), url: '/#check', urg: 'high' });
      }
      // الإصابات
      if (on('injury')) for (const [id, v] of statusCh) if (squad.has(id) || watch.has(id)) {
        const back = v[0] === 'a';
        const who = `${CLUB_AR[T[P[id]?.team]] || T[P[id]?.team] || ''}${squad.has(id) ? ' · بفريقك' : ' · بالمراقبة'}`;
        msgs.push({ k: `st_${id}_${v[0]}_${v[1]}_${v[3]}`, title: back ? `✅ رجع جاهز: ${name(id)}` : `🩹 ${ST_AR[v[0]] || 'تحديث'}: ${name(id)}`, body: back ? LN(`👕 ${who}`, '🟢 صار متاح للمشاركة') : LN(`👕 ${who}`, v[0] === 'd' ? `📊 فرصة اللعب: ${v[1]}%` : '', (newsAr(P[id]?.news) || P[id]?.news) ? `📰 ${newsAr(P[id]?.news) || P[id]?.news}` : ''), url: `/#news` });
      }
      // الأسعار
      if (on('price')) {
        for (const [id, d] of priceCh) if (squad.has(id) || watch.has(id)) msgs.push({ k: `pc_${id}_${nowP[id][2]}_${day}`, title: `${d > 0 ? '📈 صعد سعر' : '📉 نزل سعر'} ${name(id)}`, body: LN(`💷 ${((nowP[id][2] - d) / 10).toFixed(1)}م ← ${(nowP[id][2] / 10).toFixed(1)}م (${d > 0 ? '+' : '−'}${(Math.abs(d) / 10).toFixed(1)})`, `👕 ${CLUB_AR[T[P[id]?.team]] || T[P[id]?.team] || ''} · ${watch.has(id) && !squad.has(id) ? 'من قائمة المراقبة' : 'بفريقك'}`), url: '/#prices' });
        const mine = ppDue ? [...pred].filter(([id]) => squad.has(id) || watch.has(id)) : [];
        if (mine.length) {
          const up = mine.filter(([, s]) => s > 0).map(([id]) => name(id)), dn = mine.filter(([, s]) => s < 0).map(([id]) => name(id));
          msgs.push({ k: `pp_${day}`, title: '💰 توقع الأسعار الليلة', body: LN(up.length ? `📈 يصعد: ${up.join('، ')}` : '', dn.length ? `📉 ينزل: ${dn.join('، ')}` : ''), url: '/#prices' });
        }
      }
      // أخبار المصادر عن لاعبينه
      if (on('injury')) for (const x of freshNews) if (x.players.some((id) => squad.has(id) || watch.has(id))) {
        const ic = { injury: '🩹', ban: '🟥', press: '🎙️', team: '📋' }[x.cat] || '📰';
        msgs.push({ k: `nw_${trHash(x.link)}`, title: `${ic} ${x.titleAr || x.title}`, body: LN(`📰 ${x.src}`, '👆 اضغط حتى تقرأ الخبر كامل'), url: '/#news', link: x.link });
      }
      // التشكيلة الرسمية لمباريات لاعبينه
      if (on('lineups') && luNew.length) {
        const mineAll = new Set([...squad, ...watch]);
        for (const L of luNew) {
          const inv = [...mineAll].filter((id) => P[id]?.team === L.h.team || P[id]?.team === L.a.team); if (!inv.length) continue;
          const sideOf = (id) => (P[id].team === L.h.team ? L.h : L.a);
          const st = inv.filter((id) => sideOf(id).st.includes(id)), bn = inv.filter((id) => sideOf(id).bn.includes(id)), out = inv.filter((id) => !st.includes(id) && !bn.includes(id));
          const capOut = out.concat(bn).some((id) => mult[id] >= 2);
          const body = LN(capOut ? '⚠️ كابتنك مو أساسي!' : '', st.length ? `✅ أساسي: ${st.map(name).join('، ')}` : '', bn.length ? `🪑 دكة: ${bn.map(name).join('، ')}` : '', out.length ? `❌ برا القائمة: ${out.map(name).join('، ')}` : '', guess ? '🕒 حسب تشكيلتك قبل الإغلاق' : '');
          msgs.push({ k: `lu_${L.id}`, title: `📋 التشكيلة الرسمية: ${CLUB_AR[T[L.h.team]] || T[L.h.team]} × ${CLUB_AR[T[L.a.team]] || T[L.a.team]}`, body, url: '/#live', urg: 'high' });
        }
      }
      // المباشر
      // لاعبين التشكيلة كلهم، الأساسيين ولاعبين الدكة (للدكة نكتب إنه بالدكة، لأن نقاطه تنحسب بس إذا دخل بالتبديل التلقائي)
      if (on('goals')) for (const [id, e] of liveEv) if (squad.has(id)) {
        const m = mult[id] || 0, bench = m === 0, pos = P[id]?.element_type, team = P[id]?.team;
        const role = m === 3 ? ' · تريبل كابتن ×3' : m === 2 ? ' · كابتن ×2' : bench ? ' · بالدكة' : '';
        // سطر المباراة: النتيجة (ESPN أسرع، وإلا الفانتازي) والدقيقة
        const f = FXA.find((x) => x.started && (x.team_h === team || x.team_a === team));
        const sc = f ? (() => { const e = ESC[f.id], fh = f.team_h_score ?? 0, fa = f.team_a_score ?? 0; return e || f.team_h_score != null ? { h: Math.max(e?.h ?? 0, fh), a: Math.max(e?.a ?? 0, fa) } : null; })() : null;
        const game = f ? `🏟️ ${CLUB_AR[T[f.team_h]] || T[f.team_h]} ${sc ? `${sc.h}\u200F–\u200F${sc.a}` : '×'} ${CLUB_AR[T[f.team_a]] || T[f.team_a]}${e.at ? ` · الدقيقة ${e.at}` : ''}` : e.at ? `⏱️ الدقيقة ${e.at}` : '';
        // سطر النقاط: نقاط الحدث مضروبة بالكابتن، والمجموع
        const ptsLine = (base) => { const tot = base * (m || 1); return bench ? `🪑 ${signed(base)} ${ptsWord(base)} تنحسب إذا دخل بالتبديل التلقائي` : `🎯 ${signed(tot)} ${ptsWord(tot)}${m >= 2 ? ` (${signed(base)} × ${m})` : ''}`; };
        const totLine = e.fast ? '⏳ مجموعه يتحدث خلال دقايق' : e.pts != null ? `📊 مجموعه بالجولة: ${NUM(e.pts * (m || 1))} ${ptsWord(e.pts * (m || 1))}${bench ? ' (بالدكة)' : ''}` : '';
        // المفتاح بعدد الأهداف/الصناعات بالجولة: نفسه من ESPN والفانتازي، فالإشعار ما يتكرر
        if (e.g > 0 && !e.fixG) msgs.push({ k: `g2_${pickGW}_${id}_${e.gc || e.g}`, title: `⚽ هدف! ${name(id)}${role}`, body: LN(game, ptsLine((PTS_G[pos] || 4) * e.g), totLine), url: '/#live', urg: 'high' });
        if (e.a > 0 && !e.fixA) msgs.push({ k: `a2_${pickGW}_${id}_${e.ac || e.a}`, title: `🅰️ صناعة: ${name(id)}${role}`, body: LN(game, ptsLine(3 * e.a), totLine), url: '/#live', urg: 'high' });
        // الإنذار والطرد: المفتاح بعدد الإنذارات، نفسه من ESPN والفانتازي، فما يتكرر
        if (e.y > 0 && !(e.r > 0)) msgs.push({ k: `y_${pickGW}_${id}_${e.yc || e.y}`, title: `🟨 إنذار: ${name(id)}${role}`, body: LN(game, ptsLine(-1), totLine), url: '/#live', urg: 'high' });
        if (e.r > 0) msgs.push({ k: `r_${pickGW}_${id}`, title: `🟥 طرد: ${name(id)}${role}`, body: LN(game, ptsLine(-3), totLine), url: '/#live', urg: 'high' });
      }
      // الفار لغى هدف أو صناعة انرسل إشعارها: نرسل إشعار الإلغاء، ونمسح علامة الإشعار الأصلي حتى إذا رجع الهدف يوصلك مرة ثانية
      if (on('goals')) for (const [id, e] of liveCx) if (squad.has(id)) {
        const m = mult[id] || 0, bench = m === 0, pos = P[id]?.element_type, team = P[id]?.team;
        const role = m === 3 ? ' · تريبل كابتن ×3' : m === 2 ? ' · كابتن ×2' : bench ? ' · بالدكة' : '';
        const f = FXA.find((x) => x.started && (x.team_h === team || x.team_a === team));
        const sc = f ? (ESC[f.id] || (f.team_h_score != null ? { h: f.team_h_score, a: f.team_a_score } : null)) : null;
        const game = f ? `🏟️ ${CLUB_AR[T[f.team_h]] || T[f.team_h]} ${sc ? `${sc.h}\u200F–\u200F${sc.a}` : '×'} ${CLUB_AR[T[f.team_a]] || T[f.team_a]}` : '';
        const back = (base) => { const tot = base * (m || 1); return bench ? `🪑 ${signed(base)} ${ptsWord(base)} من نقاط الدكة` : `🎯 ${signed(tot)} ${ptsWord(tot)} تنشال${m >= 2 ? ` (${signed(base)} × ${m})` : ''}`; };
        const totLine = e.fast ? '⏳ مجموعه يتحدث خلال دقايق' : e.pts != null ? `📊 مجموعه بالجولة: ${NUM(e.pts * (m || 1))} ${ptsWord(e.pts * (m || 1))}` : '';
        for (const [kind, n, old, base, ic, word] of [['g2', e.g, e.gOld, -(PTS_G[pos] || 4), '⚽', 'الهدف'], ['a2', e.a, e.aOld, -3, '🅰️', 'الصناعة']]) {
          if (!(n > 0) || !old) continue;
          const orig = `sent:${uid}:${kind}_${pickGW}_${id}_${old}`;
          if (!(await kv('GET', orig))) continue; // ما وصلك إشعار هذا الهدف أصلاً، فما نرسل إلغاء
          await kv('DEL', orig);
          msgs.push({ k: `var_${kind}_${pickGW}_${id}_${old}`, title: `🖥️ الفار لغى ${word}: ${name(id)}${role}`, body: LN(game, back(base * n), totLine), url: '/#live', urg: 'high' });
        }
      }
      // تعديل هدف/صناعة من لاعب للاعب ثاني (تصحيح الفانتازي): يوصل لمن عنده أي واحد منهم
      if (on('goals')) for (const x of liveFix) if (squad.has(x.from) || squad.has(x.to)) {
        const word = x.kind === 'g' ? 'الهدف' : 'الصناعة', ic = x.kind === 'g' ? '⚽' : '🅰️';
        const base = (pid) => (x.kind === 'g' ? PTS_G[P[pid]?.element_type] || 4 : 3) * (mult[pid] || 0);
        const lost = squad.has(x.from) ? base(x.from) : 0, gain = squad.has(x.to) ? base(x.to) : 0, net = gain - lost;
        const f = FXA.find((y) => y.id === x.fid), sc = f ? (ESC[f.id] || (f.team_h_score != null ? { h: f.team_h_score, a: f.team_a_score } : null)) : null;
        const game = f ? `🏟️ ${CLUB_AR[T[f.team_h]] || T[f.team_h]} ${sc ? `${sc.h}\u200F–\u200F${sc.a}` : '×'} ${CLUB_AR[T[f.team_a]] || T[f.team_a]}` : '';
        const tag = (pid) => (squad.has(pid) ? (mult[pid] >= 2 ? ' (كابتنك)' : mult[pid] ? ' (بفريقك)' : ' (بدكتك)') : '');
        const impact = squad.has(x.from) && squad.has(x.to) && mult[x.from] && mult[x.to] ? `🎯 ${net === 0 ? 'نقاطك ما تغيرت' : `${signed(net)} ${ptsWord(net)} على فريقك`}` : net ? `🎯 ${signed(net)} ${ptsWord(net)} على فريقك` : '🪑 التغيير على لاعب بالدكة';
        msgs.push({ k: `fix_${x.kind}_${pickGW}_${x.from}_${x.to}_${x.old}`, title: `✏️ تعديل ${word} ${ic}`, body: LN(`↩️ من: ${name(x.from)}${tag(x.from)}`, `➡️ إلى: ${name(x.to)}${tag(x.to)}`, game, impact, x.fast ? '⏳ المجموع يتحدث خلال دقايق' : ''), url: '/#live', urg: 'high' });
        if (squad.has(x.from)) await kv('DEL', `sent:${uid}:${x.kind}2_${pickGW}_${x.from}_${x.old}`);
        if (squad.has(x.to) && x.newC) await kv('SET', `sent:${uid}:${x.kind}2_${pickGW}_${x.to}_${x.newC}`, '1', 'NX', 'EX', 14 * 86400); // حتى ما يجيك بعدين إشعار «هدف» عادي لنفس الهدف
      }
      // التبديلات: لاعب دكة نزل، أو أساسي طلع — لكل لاعبي تشكيلتك (الأساسيين ولاعبي دكتك)
      if (on('subs')) for (const x of subEv) {
        const f = FXA.find((y) => y.id === x.fid); if (!f) continue;
        const sc = ESC[f.id] || (f.team_h_score != null ? { h: f.team_h_score, a: f.team_a_score } : null);
        const game = `🏟️ ${CLUB_AR[T[f.team_h]] || T[f.team_h]} ${sc ? `${sc.h}\u200F–\u200F${sc.a}` : '×'} ${CLUB_AR[T[f.team_a]] || T[f.team_a]}`;
        const min = x.at?.min ?? null, when = min != null ? `بالدقيقة ${min}${x.at.add ? '+' + x.at.add : ''}` : '';
        const role = (id) => { const m = mult[id] || 0; return m === 3 ? ' · تريبل كابتن ×3' : m === 2 ? ' · كابتن ×2' : m ? '' : ' · بدكتك'; };
        const tot = (id, pts) => (pts == null ? '' : `📊 مجموعه لحد هسه: ${NUM(pts * (mult[id] || 1))} ${ptsWord(pts * (mult[id] || 1))}`);
        const mIn = x.in && squad.has(x.in), mOut = x.out && squad.has(x.out);
        if (mIn) { const m = mult[x.in] || 0;
          msgs.push({ k: `sub_${pickGW}_${x.in}_in`, title: `🟢 نزل ${name(x.in)}${role(x.in)}`, body: LN(`🔄 ${when ? `دخل ${when}` : 'دخل من الدكة'}${x.outN ? ` بدل ${x.outN}` : ''}`, game, m ? `🎯 ${signed(m)} ${ptsWord(m)} مشاركة` : '🪑 صار يكدر يدخل بالتبديل التلقائي'), url: '/#live', urg: 'high' }); }
        if (mOut) { const pos = P[x.out]?.element_type, opp = sc ? (P[x.out]?.team === f.team_h ? sc.a : sc.h) : null;
          // الدقيقة 60 نفسها على الحد، فما نحسم بيها
          const played = !x.started || min == null ? '' : min > 60 ? `✅ كمّل 60 دقيقة${opp === 0 && pos <= 3 ? ' وشباكه نظيفة' : ''}` : min < 60 ? '⚠️ طلع قبل الدقيقة 60' : '';
          msgs.push({ k: `sub_${pickGW}_${x.out}_out`, title: `${x.inj ? '🩹 طلع مصاب' : '🔴 طلع'} ${name(x.out)}${role(x.out)}`, body: LN(`🔄 ${when ? `خرج ${when}` : 'خرج'}${x.inN ? ` ودخل بداله ${x.inN}` : ''}`, game, played, tot(x.out, x.pout)), url: '/#live', urg: 'high' }); }
      }
      if (on('start') && kick.length) {
        const games = kick.filter((f) => picks.some(([id]) => P[id]?.team === f.team_h || P[id]?.team === f.team_a));
        if (games.length) msgs.push({ k: `ko_${games.map((g) => g.id).join('_')}`, title: `▶️ بدأت ${games.length > 1 ? 'المباريات' : 'المباراة'}`, body: LN(...games.map((f) => { const mine = picks.filter(([id]) => P[id]?.team === f.team_h || P[id]?.team === f.team_a).map(([id]) => name(id)); return `🏟️ ${CLUB_AR[T[f.team_h]] || T[f.team_h]} × ${CLUB_AR[T[f.team_a]] || T[f.team_a]}${mine.length ? `\n👕 لاعبيك: ${mine.join('، ')}` : ''}`; })), url: '/#live' });
      }
      // نهاية الجولة
      if (gwDone && U.teamId && on('league')) {
        try { const h = await fpl(`entry/${U.teamId}/history/`); const g = h.current.find((x) => x.event === cur.id); if (g) { const net = g.points - (g.event_transfers_cost || 0), diff = cur.average_entry_score != null ? net - cur.average_entry_score : null; msgs.push({ k: `done_${cur.id}`, title: `🏁 انتهت الجولة ${cur.id}`, body: LN(`🎯 نقاطك: ${net} ${ptsWord(net)}${g.event_transfers_cost ? ` (بعد خصم ${g.event_transfers_cost})` : ''}${diff != null ? ` · ${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff)} عن المعدل` : ''}`, cur.average_entry_score != null ? `📊 المعدل ${cur.average_entry_score}${cur.highest_score != null ? ` · الأعلى ${cur.highest_score}` : ''}` : '', `🌍 ترتيبك العام: ${NUM(g.overall_rank)}`), url: '/#season' }); } } catch {}
      }
      // الإرسال (بدون تكرار): كل الأجهزة سوية
      if (!msgs.length) return;
      const out = msgs.slice(0, 40), got = await kvPipe(out.map((m) => ['SET', `sent:${uid}:${m.k}`, '1', 'NX', 'EX', 14 * 86400])), gone = new Set(), nat = [];
      for (const [i, m] of out.entries()) {
        if (!got[i]) continue;
        await Promise.all(U.subs.map(async (s) => { if (gone.has(s.endpoint)) return; const r = await push1(s, m); if (r === 'ok') { log.sent++; if (s.n && !nat.includes(m)) nat.push(m); } else if (r === 'gone') gone.add(s.endpoint); else if (r === 'again') failed.push({ s, m, u: uid, n: 1, until: /^dl/.test(m.k) ? new Date(next?.deadline_time || Date.now()).getTime() : Date.now() + 2 * 36e5 }); }));
      }
      if (nat.length) await inbox(uid, nat);
      if (gone.size) { await kvPipe([...gone].map((e) => ['SET', goneKey(e), '1', 'EX', 60 * 86400])); const F = (await getJ('push:' + uid)) || U; F.subs = (F.subs || []).filter((s) => !gone.has(s.endpoint)); log.gone += gone.size; await setJ('push:' + uid, F); await kv('DEL', 'push:snap'); if (!F.subs.length) await kv('SREM', 'push:users', uid); }
    } catch (er) { log.events.push('user:' + String(er.message).slice(0, 60)); bad++; } });
    if (users.length && mark && !bad) await kv('DEL', 'notify:job');
    if (luNew.length && approx.size && !redoUp) await setJ('notify:redo', { gw: cur?.id, L: [...luNew, ...(redo?.gw === cur?.id ? redo.L.filter((x) => !luNew.some((y) => y.id === x.id)) : [])], t: [...approx].slice(0, 3) }, 3 * 3600); else if (redoUp) await kv('DEL', 'notify:redo');
    // اللي فشل إرساله (شبكة أو ضغط على خدمة آبل/كوكل): نعيده لكل جهاز لوحده لحد ما يوصل
    if (retry.length) await pool(retry, 20, async (x) => { if (Date.now() > x.until) return; const r = await push1(x.s, x.m); if (r === 'again' && x.n < 20) failed.push({ ...x, n: x.n + 1 }); else if (r === 'ok') { log.sent++; if (x.s.n && x.u) await inbox(x.u, [x.m]); } });
    if (failed.length) await setJ('notify:retry', failed.slice(-500), 7200); else if (retry.length) await kv('DEL', 'notify:retry');
    log.retry = failed.length; log.ms = Date.now() - t00;
    if (users.length) { if (dlDue) await kv('SET', dlFlag, '1', 'EX', 3 * 86400); if (ppDue) await kv('SET', ppFlag, '1', 'EX', 2 * 86400); }
    // آخر حالة للوحة الإدارة: مرة كل ~5 دقايق أو إذا انرسل شي
    if (log.sent || every(300e3, log.mode)) await kv('SET', 'notify:last', JSON.stringify({ at: Date.now(), ...log }));
    // للحلقة: شنو تراقب، وشوكت الموعد الجاي بالضبط
    const fxW = [...FXA, ...(next ? FXS.get(next.id)?.d || [] : [])].filter((f) => f.kickoff_time), nowT = Date.now(), ko = (f) => new Date(f.kickoff_time).getTime();
    const watch = fxW.filter((f) => !f.finished_provisional && ko(f) - nowT < 95 * 6e4 && nowT - ko(f) < 3 * 36e5).map((f) => ({ id: f.id, ko: f.kickoff_time, h: T[f.team_h], a: T[f.team_a], lu: !f.started && !LU.has(f.id) }));
    const dlT0 = next ? new Date(next.deadline_time).getTime() : 0, p17 = new Date(); p17.setUTCHours(17, 0, 0, 0);
    const due = Math.min(...[dlT0 - 24 * 36e5, dlT0 - 2 * 36e5, dlT0 - 36e5, dlT0, p17.getTime(), ...fxW.flatMap((f) => [ko(f) - 95 * 6e4, ko(f)])].filter((x) => x > nowT + 500));
    return send(res, 200, { ok: true, loop: LOOP, gw: cur?.id || 0, watch, due: Number.isFinite(due) ? due : 0, ...log });
  } catch (e) {
    return send(res, 500, { ok: false, error: e.message, ...log });
  }
}
