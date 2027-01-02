/* بطاقة بالرئيسية للي إشعاراته مو مفعلة على هالجهاز (الإذن لازم يجي من المستخدم نفسه) */
import { I, toast, LS } from './ui.js';
import { ST } from './store.js';
import { tt } from './i18n.js';
import * as PU from './push.js';
let st = null, busy = false, at = 0;
const snooze = () => Date.now() < LS.get('fp_ask_until', 0);
const APK = 'https://github.com/aijo095/Fantasy.pro/releases/latest/download/FantasyPro-Android.apk';
export function pushAskHTML() {
  if (PU.oldApk()) return `<div class="pask"><span class="pask-ic">${I('i-bell')}</span><div><b>${tt('حدّث التطبيق حتى توصلك الإشعارات', 'Update the app to get notifications')}</b><small>${tt('النسخة الجديدة توصلك إشعاراتها والتطبيق مسكّر. نزّلها وثبّتها فوق القديمة.', 'The new version delivers alerts when closed. Install it over this one.')}</small></div><a class="btn btn-p btn-sm pask-go" href="${APK}" target="_blank" rel="noopener">${tt('نزّلها', 'Download')}</a></div>`;
  if (!busy && st !== 'on' && Date.now() - at > 10e3) { busy = true; PU.pushState().then((v) => { const ch = v !== st; st = v; if (ch && ST.view === 'home') window.render(); }).catch(() => {}).finally(() => { busy = false; at = Date.now(); }); }
  if (snooze() || PU.isOff() || !['off', 'need-install'].includes(st)) return '';
  const inst = st === 'need-install';
  return `<div class="pask"><span class="pask-ic">${I('i-bell')}</span><div><b>${tt('إشعاراتك مو مفعلة', 'Notifications are off')}</b><small>${inst ? tt('ضيف التطبيق للشاشة الرئيسية من زر المشاركة بسفاري، وفعّلها من هناك.', 'Add the app to your Home Screen from Safari, then turn them on.') : tt('التشكيلات والأهداف والإصابات والأسعار توصلك والتطبيق مسكّر.', 'Lineups, goals, injuries and prices, even when closed.')}</small></div>
   ${inst ? '' : `<button class="btn btn-p btn-sm pask-go" onclick="askPush(this)">${tt('فعّلها', 'Turn on')}</button>`}<button class="pask-x" onclick="askLater()" aria-label="${tt('بعدين', 'Later')}">${I('i-x')}</button></div>`;
}
Object.assign(window, {
  askPush: async (b) => { b.disabled = true; try { await PU.enablePush(); st = 'on'; toast(tt('تم تفعيل الإشعارات ✓', 'Notifications on ✓')); PU.testPush().catch(() => {}); } catch (e) { toast(e.message); st = await PU.pushState().catch(() => 'off'); } window.render(); },
  askLater: () => { LS.set('fp_ask_until', Date.now() + 3 * 864e5); window.render(); },
});
