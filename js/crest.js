/* =========================================================
   شعار معدني مجسّم للمدرب — ينرسم بالكانفس بأي دقة.
   ذهبي بتاج وغار للمتقدم، فضي للثاني. بنصه حروف اسم الفريق.
========================================================= */
const GOLD = ['#7A4E0F', '#E2AE3E', '#FFF1B8', '#D2962A', '#85570F', '#EFC760', '#FFF8D8', '#A9741C'];
const STEEL = ['#3F4957', '#B9C3CF', '#FFFFFF', '#8D99A8', '#4E5A69', '#CBD3DC', '#F6F9FC', '#6F7B8A'];
const F = 'Inter, "IBM Plex Sans Arabic", system-ui, sans-serif';

/** حروف الشعار: أول حرف من أول كلمتين بالإنكليزي، وحرف واحد بالعربي لأن حروفه تتشابك */
export function initials(name) {
  const w = String(name || '').match(/[\p{L}\p{N}]+/gu) || []; if (!w.length) return '★';
  if (/[\u0600-\u06FF]/.test(w[0])) { const a = w[0].replace(/^ال(?=.{2})/, ''); return [...a][0]; }
  return (w.length > 1 ? [...w[0]][0] + [...w[1]][0] : [...w[0]].slice(0, 2).join('')).toUpperCase();
}
const lin = (c, cols, x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g; };
function shield(c, k) {
  c.beginPath(); c.moveTo(-50 * k, -45 * k); c.quadraticCurveTo(-24 * k, -43 * k, 0, -57 * k); c.quadraticCurveTo(24 * k, -43 * k, 50 * k, -45 * k); c.lineTo(50 * k, 6 * k);
  c.bezierCurveTo(50 * k, 37 * k, 24 * k, 53 * k, 0, 65 * k); c.bezierCurveTo(-24 * k, 53 * k, -50 * k, 37 * k, -50 * k, 6 * k); c.closePath();
}
function laurel(c, M) {
  for (const s of [-1, 1]) {
    c.save(); c.scale(s, 1); c.lineCap = 'round'; c.beginPath(); c.arc(0, 4, 68, Math.PI * 0.46, -Math.PI * 0.2, true); c.strokeStyle = lin(c, M, 40, 60, 70, -40); c.lineWidth = 1.8; c.stroke();
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.43 - i * 0.072), z = 1 - i * 0.045;
      for (const o of [-1, 1]) {
        c.save(); c.translate(Math.cos(a) * 68, 4 + Math.sin(a) * 68); c.rotate(a - Math.PI / 2 + o * 0.62); c.scale(z, z);
        c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(5.4, -7, 0, -17.5); c.quadraticCurveTo(-5.4, -7, 0, 0); c.fillStyle = lin(c, [M[6], M[1], M[4]], -4, -14, 5, 0); c.fill();
        c.beginPath(); c.moveTo(0, -1.5); c.lineTo(0, -14); c.strokeStyle = 'rgba(60,36,4,.35)'; c.lineWidth = 0.5; c.stroke(); c.restore();
      }
    }
    c.restore();
  }
}
function crown(c, M) {
  c.save(); c.translate(0, -66); c.beginPath(); c.moveTo(-21, 6); c.lineTo(-25, -13); c.lineTo(-12.5, -4); c.lineTo(0, -21); c.lineTo(12.5, -4); c.lineTo(25, -13); c.lineTo(21, 6); c.quadraticCurveTo(0, 1.5, -21, 6); c.closePath();
  c.fillStyle = lin(c, M, -25, -20, 25, 8); c.fill(); c.strokeStyle = 'rgba(70,42,4,.55)'; c.lineWidth = 0.8; c.stroke();
  c.beginPath(); c.moveTo(-21.4, 9); c.quadraticCurveTo(0, 4, 21.4, 9); c.lineTo(20.6, 13.5); c.quadraticCurveTo(0, 8.6, -20.6, 13.5); c.closePath(); c.fillStyle = lin(c, [...M].reverse(), -21, 6, 21, 12); c.fill();
  [[-25, -14, 2.7], [0, -22.5, 3.4], [25, -14, 2.7]].forEach(([x, y, r]) => { const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r); g.addColorStop(0, '#fff'); g.addColorStop(0.35, M[5]); g.addColorStop(1, M[4]); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = g; c.fill(); });
  c.restore();
}
/** o = { name, metal:'gold'|'steel', col:[فاتح، غامق], top:تاج وغار }. s = عرض الدرع، k = دقة الرسم (الظل ما يتأثر بالتكبير) */
export function drawCrest(c, x, y, s, o, k = 1) {
  const M = o.metal === 'gold' ? GOLD : STEEL, u = s / 100, dir = c.direction;
  c.save(); c.translate(x, y); c.scale(u, u); c.lineJoin = 'round';
  if (o.top) { c.save(); c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = 10 * u * k; c.shadowOffsetY = 4 * u * k; laurel(c, M); c.restore(); }
  // الإطار: طبقتين بتدرجين متعاكسين حتى يبين مجسّم
  c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 18 * u * k; c.shadowOffsetY = 9 * u * k; shield(c, 1); c.fillStyle = lin(c, M, -50, -55, 50, 60); c.fill(); c.restore();
  shield(c, 0.945); c.fillStyle = lin(c, [...M].reverse(), -46, -50, 46, 56); c.fill();
  shield(c, 0.885); c.fillStyle = 'rgba(8,8,14,.85)'; c.fill();
  // المينا: لون الجهة، أشعة من النص، ولمعة زجاج
  shield(c, 0.862); c.save(); c.clip(); const g = c.createRadialGradient(0, -22, 4, 0, 0, 74); g.addColorStop(0, o.col[0]); g.addColorStop(1, o.col[1]); c.fillStyle = g; c.fillRect(-60, -60, 120, 130);
  for (let i = 0; i < 24; i += 2) { const a = (i / 24) * Math.PI * 2, b = ((i + 1) / 24) * Math.PI * 2; c.beginPath(); c.moveTo(0, 2); c.lineTo(Math.cos(a) * 90, 2 + Math.sin(a) * 90); c.lineTo(Math.cos(b) * 90, 2 + Math.sin(b) * 90); c.fillStyle = 'rgba(255,255,255,.055)'; c.fill(); }
  c.beginPath(); c.ellipse(-8, -52, 66, 44, -0.18, 0, 7); c.fillStyle = lin(c, ['rgba(255,255,255,.3)', 'rgba(255,255,255,.03)'], 0, -56, 0, -8); c.fill();
  shield(c, 0.862); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 3; c.stroke(); c.restore();
  // الحروف بنفس المعدن
  const t = initials(o.name), ar = /[\u0600-\u06FF]/.test(t); c.direction = ar ? 'rtl' : 'ltr'; c.textAlign = 'center'; let fs = t.length > 1 ? 42 : 54; c.font = `800 ${fs}px ${F}`; while (c.measureText(t).width > 64 && fs > 20) c.font = `800 ${(fs -= 2)}px ${F}`;
  const m = c.measureText(t), by = 1 + ((m.actualBoundingBoxAscent || fs * 0.72) - (m.actualBoundingBoxDescent || 0)) / 2;
  c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText(t, 0, by + 2); c.fillStyle = 'rgba(255,255,255,.75)'; c.fillText(t, 0, by - 0.7); c.fillStyle = lin(c, [M[6], M[5], M[1], M[3], M[2]], 0, by - fs * 0.75, 0, by + 4); c.fillText(t, 0, by);
  // لمعة على حافة الإطار
  shield(c, 0.972); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.7; c.stroke();
  if (o.top) { c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 8 * u * k; c.shadowOffsetY = 3 * u * k; crown(c, M); c.restore(); }
  c.restore(); c.direction = dir;
}
