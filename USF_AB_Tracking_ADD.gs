/* ============================================================================
   USF A/B TRACKING — วางเพิ่มในโปรเจกต์ Apps Script เดิม (อันที่ deploy เป็น /exec)
   ไม่ยุ่งกับระบบลงทะเบียนเดิม · เก็บ log แยกแท็บ "AB_Log"
   ============================================================================

   ▶ ขั้นที่ 1: ในฟังก์ชัน doGet(e) เพิ่ม 2 บรรทัดนี้ "ก่อน" บรรทัดสุดท้าย
               ( return _json({ ok:false, error:'unknown action' }, p.callback); )

       if (p.action === 'track')   return _json(handleTrack_(p), p.callback);
       if (p.action === 'abstats') return _json(abStats_(p), p.callback);

   ▶ ขั้นที่ 2: ก็อปบล็อกด้านล่างทั้งหมด วางท้ายไฟล์ (นอกฟังก์ชันอื่น)

   ▶ ขั้นที่ 3: Save → Deploy → Manage deployments → กดดินสอ (Edit) →
               Version = New version → Deploy   (URL /exec เดิม ไม่เปลี่ยน)
   ============================================================================ */

var AB_TAB = 'AB_Log';
function shAB_() {
  var ss = ss_(), sh = ss.getSheetByName(AB_TAB);
  if (!sh) {
    sh = ss.insertSheet(AB_TAB);
    sh.getRange(1, 1, 1, 5).setValues([['ts', 'vid', 'variant', 'ev', 'dur']]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function handleTrack_(p) {
  var ev = String(p.ev || '').trim();
  if (['visit', 'time', 'checkout', 'purchase'].indexOf(ev) < 0) return { ok: false, error: 'bad ev' };
  var variant = String(p.variant || '?').slice(0, 16);
  var vid = String(p.vid || '').slice(0, 40);
  var dur = (ev === 'time') ? (parseInt(p.dur, 10) || 0) : '';
  shAB_().appendRow([now_(), vid, variant, ev, dur]);
  return { ok: true };
}
function abStats_(p) {
  var days = Math.min(parseInt(p.days, 10) || 30, 365);
  var cutoff = new Date(Date.now() - days * 864e5);
  var sh = shAB_(), last = sh.getLastRow(), V = {};
  function g(v) { return V[v] || (V[v] = { sessions: 0, users: {}, checkout: 0, ucheckout: {}, purchase: 0, durSum: 0, durN: 0 }); }
  if (last > 1) {
    var rows = sh.getRange(2, 1, last - 1, 5).getValues();
    for (var i = 0; i < rows.length; i++) {
      var ts = rows[i][0]; if (ts) { var d = new Date(ts); if (!isNaN(d.getTime()) && d < cutoff) continue; }
      var vid = rows[i][1], variant = rows[i][2] || '?', ev = rows[i][3], dur = rows[i][4], o = g(variant);
      if (ev === 'visit')    { o.sessions++; if (vid) o.users[vid] = 1; }
      else if (ev === 'checkout') { o.checkout++; if (vid) o.ucheckout[vid] = 1; }
      else if (ev === 'purchase') { o.purchase++; }
      else if (ev === 'time')     { var n = parseInt(dur, 10); if (n > 0) { o.durSum += n; o.durN++; } }
    }
  }
  var out = {};
  Object.keys(V).forEach(function (k) {
    var o = V[k];
    out[k] = { sessions: o.sessions, users: Object.keys(o.users).length, checkout: o.checkout,
               ucheckout: Object.keys(o.ucheckout).length, purchase: o.purchase,
               avgDur: o.durN ? Math.round(o.durSum / o.durN) : 0 };
  });
  return { ok: true, variants: out, days: days, generatedAt: now_() };
}
