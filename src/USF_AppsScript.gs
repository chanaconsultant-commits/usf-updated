/*************************************************************************
 * USF (Ultimate Success Formula) — Registration backend
 * - doPost : รับฟอร์มลงทะเบียน → เขียนแถวลง Google Sheet
 *            + รับ Stripe webhook (checkout.session.completed) → มาร์ค "จ่ายแล้ว"
 * - doGet  : ?action=freecount&code=XXX  → นับโควตาโค้ดฟรี (JSONP)
 *            ?action=ping                → เช็กว่า deploy ติด
 *
 * วิธี deploy:
 *   1) เปิดชีต → Extensions → Apps Script → วางโค้ดนี้
 *   2) Deploy → New deployment → Web app
 *      - Execute as: Me
 *      - Who has access: Anyone
 *   3) ก็อป Web app URL (.../exec) ไปใส่ FORM_ENDPOINT ในหน้าขาย USF
 *   4) (ภายหลัง) เอา URL เดียวกันไปใส่ใน Stripe → Webhooks → endpoint
 *************************************************************************/

var SHEET_ID    = '1nhIMA-T-dMvl6KcChA3l7ZE9CRyWi8eE62nNLY9e3xg';
var TAB         = 'Sheet1';         // คนจ่ายเงิน/Onsite ทั้งหมด (a-stage + usf_meetc) + Stripe webhook มาร์คที่นี่
var TAB_ONLINE  = 'USF Online';     // ลงทะเบียนคลาสออนไลน์ฟรี (usf_online) แยกแท็บ — สร้างให้อัตโนมัติถ้ายังไม่มี
var TZ          = 'Asia/Bangkok';

/* GHL / Solid — ติดแท็ก usf เมื่อ "ยืนยันแล้ว" (ฟรี หรือ จ่าย Stripe สำเร็จ) → dashboard นับจากแท็กนี้
   *** ใส่ GHL_TOKEN ใน Script Properties (Project Settings → Script properties) อย่า hardcode ในโค้ด (รีโปเป็น public) ***
   ถ้ายังไม่ใส่ token → ระบบข้ามการติดแท็ก (ไม่ error) ยังเขียนลงชีตปกติ */
var GHL_LOCATION_ID = '1kjoVEGRirKCa6mGsKU0';   // location ของ Chana (override ได้ที่ Script Properties ชื่อเดียวกัน)
var GHL_TAG         = 'usf';
var GHL_TAG_CF      = 'cf_usf';    // ติดคู่กับ usf เฉพาะ a-stage (onsite) เมื่อ "ยืนยันแล้ว"
var GHL_TAG_LEAD    = 'usf_lead';  // ลีดที่ลงทะเบียนแล้วแต่ยัง "รอชำระ" (ยังไม่ยืนยัน)
var GHL_TAG_ADS     = 'usf_ads';   // ติดเพิ่มเมื่อ "จ่ายสำเร็จ" และ "มาจากโฆษณา" (มี utm ในลิงก์)

/* ดึงคนที่พาร์ทเนอร์ติดแท็กนี้ให้ (funnel 4,950 ใน Solid) มาลงชีท Sheet1 — GHL เก็บแท็กเป็นพิมพ์เล็กเสมอ */
var PARTNER_USF_TAG = 'ultimate success formula';
var PARTNER_SHEET_TAG = 'usf_meetc';   // ค่าที่เขียนลงคอลัมน์ "ช่องทาง (แท็ก)" ของแถว partner (ไว้ให้ dashboard นับ)

/* โค้ดฟรี + โควตา (null = ไม่จำกัด) — ให้ตรงกับหน้าขาย */
var FREE_CODES  = { 'CHANA': null, 'FAI': null };
/* โค้ดลดราคา (ไว้ validate ฝั่ง server เผื่ออยาก) */
var PROMO_CODES = { 'CHANA50%':1, 'FAI50%':1, 'GAM50%':1, 'PINK50%':1, 'MEETC':1, 'GIFT':1 };

/* ===== แจ้งเตือน LINE เข้ากลุ่มทีมงานตอนมีคนสมัคร/จ่าย =====
   ต้องตั้ง Script Property ชื่อ "LINE_TOKEN" = channel access token ของ Chana Bot
   (ค่าเดียวกับ LINE_TOKEN ใน daily_report.py) · ถ้าไม่ได้ตั้ง token → ข้ามเงียบๆ ไม่ error */
var LINE_NOTIFY_GROUP = 'C2ec5787146627cdb4f529ee8698adedd';   // กลุ่มทีมงาน (เดิมที่ส่ง dashboard)
function lineNotify_(text) {
  try {
    var token = PropertiesService.getScriptProperties().getProperty('LINE_TOKEN');
    if (!token || !LINE_NOTIFY_GROUP) return;
    UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
      method: 'post', contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify({ to: LINE_NOTIFY_GROUP, messages: [{ type: 'text', text: text }] }),
      muteHttpExceptions: true
    });
  } catch (e) {}
}
/* แปลง utm → ป้ายที่มาอ่านง่าย: /lineoa · /meetc · fb ads · อื่นๆ */
function utmLabel_(us, uc) {
  us = String(us || '').toLowerCase().trim();
  uc = String(uc || '').toLowerCase().trim();
  if (uc === 'lineoa') return 'LINE OA ปัจจุบัน (/lineoa)';
  if (uc === 'meetc')  return 'LINE OA เก่า (/meetc)';
  if (us === 'fb' || us === 'facebook' || us === 'ig' || us === 'instagram' || us.indexOf('fb') > -1 || us.indexOf('face') > -1) return 'Facebook/IG Ads';
  if (us || uc) return (us || '?') + (uc ? (' / ' + uc) : '');
  return 'direct / อื่นๆ';
}

/* คอลัมน์ (1-based) — ให้ตรงกับหัวตารางแถว 1 */
var COL = {
  time:1, name:2, nick:3, email:4, tel:5, line:6, company:7, position:8, problem:9,
  code:10, price:11, invoice:12, taxName:13, taxId:14, taxAddr:15, taxBranch:16,
  payBy:17, payStatus:18, ref:19, pdpa:20, copyright:21, media:22, paidAt:23, paidAmt:24,
  source:25,  // ที่มา (UTM / referrer) — หัวคอลัมน์ "ที่มา" ที่ช่อง Y1
  tag:26,     // ช่องทาง/แท็ก Solid (usf / usf_online / usf_meetc) — หัวคอลัมน์ "ช่องทาง (แท็ก)" ที่ช่อง Z1
  // UTM แยกคอลัมน์ (จากลิงก์โฆษณา Meta) — AA..AE, หัวคอลัมน์เซ็ตอัตโนมัติถ้ายังว่าง
  utmSource:27, utmMedium:28, utmCampaign:29, utmContent:30, utmTerm:31,
  buySrc:32   // แหล่งการซื้อ (AF): Sales page / Funnel Solid
};
var NCOLS = 32;

function ss_()  { return SpreadsheetApp.openById(SHEET_ID); }
function sh_()  { return ss_().getSheetByName(TAB); }
/* แท็บคลาสออนไลน์ฟรี — สร้างให้อัตโนมัติพร้อมก็อปหัวคอลัมน์จาก Sheet1 ถ้ายังไม่มี */
function shOnline_() {
  var ss = ss_(), sh = ss.getSheetByName(TAB_ONLINE);
  if (!sh) {
    sh = ss.insertSheet(TAB_ONLINE);
    sh.getRange(1, 1, 1, NCOLS).setValues(sh_().getRange(1, 1, 1, NCOLS).getValues());
    sh.setFrozenRows(1);
  }
  return sh;
}
function now_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
/* ตั้งหัวคอลัมน์ UTM (AA..AE) อัตโนมัติถ้ายังว่าง — ครั้งเดียวพอ */
function ensureUtmHeaders_(sh) {
  if (sh.getRange(1, COL.utmSource).getValue()) return;
  sh.getRange(1, COL.utmSource, 1, 5)
    .setValues([['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']])
    .setFontWeight('bold');
}

/* ---------- GET : freecount / ping ---------- */
function doGet(e) {
  var p = (e && e.parameter) ? e.parameter : {};
  if (p.action === 'ping') return _json({ ok: true, ts: now_() }, p.callback);

  if (p.action === 'freecount' && p.code) {
    var code  = String(p.code).trim().toUpperCase();
    var quota = (code in FREE_CODES) ? FREE_CODES[code] : undefined;
    if (quota === undefined) return _json({ ok:true, isFree:false, code:code }, p.callback);
    var used      = countFreeUses_(code);
    var remaining = (quota === null) ? null : Math.max(0, quota - used);
    return _json({ ok:true, isFree:true, code:code, quota:quota, used:used,
                   remaining:remaining, soldOut:(quota !== null && used >= quota) }, p.callback);
  }
  if (p.action === 'track')   return _json(handleTrack_(p), p.callback);
  if (p.action === 'abstats') return _json(abStats_(p), p.callback);
  return _json({ ok:false, error:'unknown action' }, p.callback);
}

/* ---------- POST : register หรือ Stripe webhook ---------- */
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '';
    // Stripe webhook มาเป็น JSON ที่มี "type" + "data"
    if (raw && raw.charAt(0) === '{') {
      var ev = null; try { ev = JSON.parse(raw); } catch (x) {}
      if (ev && ev.type && ev.data) return handleStripe_(ev);
    }
    return handleRegister_((e && e.parameter) ? e.parameter : {});
  } catch (err) {
    return _json({ ok:false, error:String(err) });
  }
}

/* ---------- บันทึกการลงทะเบียน ---------- */
function handleRegister_(p) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (x) {}
  try {
    var code = String(p.code || '').trim().toUpperCase();
    var regtag = String(p.regtag || '').trim();          // usf_online / usf_meetc / '' (หน้า a-stage เดิม)
    var tagFor = regtag || GHL_TAG;                       // แท็กช่องทาง (default usf)
    var isOnlineFree = (regtag === 'usf_online');         // ลงทะเบียนคลาสออนไลน์ฟรี (ไม่มีการจ่ายเงิน)
    var isFree = isOnlineFree || (code in FREE_CODES);
    var sh   = isOnlineFree ? shOnline_() : sh_();        // ออนไลน์ฟรี → แท็บ "USF Online" · ที่เหลือ → Sheet1

    // กันโควตาโค้ดฟรีเกิน (ถ้ากำหนดไว้ — เฉพาะโค้ดฟรี ไม่รวม online)
    if (!isOnlineFree && (code in FREE_CODES) && FREE_CODES[code] !== null) {
      if (countFreeUses_(code) >= FREE_CODES[code]) {
        return _json({ ok:false, error:'FREE_SOLD_OUT', code:code });
      }
    }

    var payBy  = isOnlineFree ? 'ฟรี (online)' : (isFree ? 'ฟรี' : 'Stripe');
    var status = isOnlineFree ? 'ลงทะเบียนแล้ว' : (isFree ? 'ฟรี (ยืนยันแล้ว)' : 'รอชำระ');
    var row = new Array(NCOLS).fill('');
    row[COL.time-1]      = now_();
    row[COL.name-1]      = p.name || '';
    row[COL.nick-1]      = p.nickname || '';
    row[COL.email-1]     = p.email || '';
    row[COL.tel-1]       = p.tel || '';
    row[COL.line-1]      = p.line || '';
    row[COL.company-1]   = p.company || '';
    row[COL.position-1]  = p.position || '';
    row[COL.problem-1]   = p.problem || '';
    row[COL.code-1]      = code;
    row[COL.price-1]     = p.price || '';
    row[COL.invoice-1]   = (p.invoice === 'yes' || p.invoice === '1' || p.invoice === 'true') ? 'ใช่' : '';
    row[COL.taxName-1]   = p.taxName || '';
    row[COL.taxId-1]     = p.taxId || '';
    row[COL.taxAddr-1]   = p.taxAddr || '';
    row[COL.taxBranch-1] = p.taxBranch || '';
    row[COL.payBy-1]     = payBy;
    row[COL.payStatus-1] = status;
    row[COL.ref-1]       = p.ref || '';
    row[COL.pdpa-1]      = yn_(p.pdpa);
    row[COL.copyright-1] = yn_(p.copyright);
    row[COL.media-1]     = yn_(p.media);
    row[COL.source-1]    = p.source || '';
    row[COL.tag-1]       = tagFor;
    row[COL.buySrc-1]    = 'Sales page';
    ensureUtmHeaders_(sh);
    sh.appendRow(row);
    var r = sh.getLastRow();
    // บังคับเบอร์โทร + เลขผู้เสียภาษี เป็น "ข้อความ" กันเลข 0 หน้าหาย / กันเลขยาวกลายเป็น 1.05E+12
    if (p.tel)   sh.getRange(r, COL.tel).setNumberFormat('@').setValue(String(p.tel));
    if (p.taxId) sh.getRange(r, COL.taxId).setNumberFormat('@').setValue(String(p.taxId));
    // UTM แยกคอลัมน์ — เก็บเป็น "ข้อความ" กัน id ยาว (campaign/ad/adset) กลายเป็น 1.2E+17
    if (p.utmSource || p.utmMedium || p.utmCampaign || p.utmContent || p.utmTerm) {
      var ur = sh.getRange(r, COL.utmSource, 1, 5);
      ur.setNumberFormat('@');
      ur.setValues([[String(p.utmSource||''), String(p.utmMedium||''), String(p.utmCampaign||''), String(p.utmContent||''), String(p.utmTerm||'')]]);
    }

    // ติดแท็ก (ลอจิกตามเดิม):
    //  · ออนไลน์ฟรี (usf_online) → usf_online ทันที
    //  · โค้ดฟรี = ยืนยันแล้ว → แท็กช่องทาง (a-stage เพิ่ม cf_usf)
    //  · รอชำระ (ยังไม่ยืนยัน / lead) → usf_lead เท่านั้น (ไม่ติด ultimate success formula) · (จ่ายสำเร็จ → +usf+cf_usf+ultimate success formula ตอน Stripe webhook)
    if (isOnlineFree)      ghlTag_(p.name, p.email, p.tel, [tagFor, 'usf online'], p.source);
    else if (isFree)       ghlTag_(p.name, p.email, p.tel, confirmedTags_(tagFor, false), p.source);
    else                   ghlTag_(p.name, p.email, p.tel, [GHL_TAG_LEAD], p.source);

    // แจ้งเตือน LINE: เฉพาะคนจ่ายเงิน (ที่ handleStripe_) · ลงฟรี/โค้ดฟรีไม่แจ้ง เพื่อประหยัดโควตา
    return _json({ ok:true, free:isFree, tag:(isFree?tagFor:GHL_TAG_LEAD), rowNo:r });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

/* ---------- Stripe webhook → มาร์ค "จ่ายแล้ว" โดยจับคู่ด้วย client_reference_id ---------- */
function handleStripe_(ev) {
  if (ev.type !== 'checkout.session.completed' && ev.type !== 'checkout.session.async_payment_succeeded') {
    return _json({ ok:true, ignored:ev.type });
  }
  var s = ev.data.object || {};
  var ref    = s.client_reference_id || '';
  var amount = (s.amount_total != null) ? (s.amount_total / 100) : '';
  var email  = (s.customer_details && s.customer_details.email) || s.customer_email || '';
  if (!ref) return _json({ ok:true, note:'no client_reference_id' });

  var sh = sh_(), data = sh.getDataRange().getValues();
  for (var i = data.length - 1; i >= 1; i--) {        // ไล่จากล่างขึ้นบน หาแถวล่าสุดที่ ref ตรง
    if (String(data[i][COL.ref-1]) === String(ref)) {
      var r = i + 1;
      sh.getRange(r, COL.payStatus).setValue('จ่ายแล้ว');
      sh.getRange(r, COL.paidAt).setValue(now_());
      sh.getRange(r, COL.paidAmt).setValue(amount);
      if (email && !data[i][COL.email-1]) sh.getRange(r, COL.email).setValue(email);
      // จ่ายสำเร็จ → ติดแท็กช่องทางของแถวนั้น (usf / usf_meetc) · a-stage เพิ่ม cf_usf · มาจากโฆษณา เพิ่ม usf_ads · (แท็ก usf_lead เดิมคงอยู่เป็นประวัติลีด)
      var src = String(data[i][COL.source-1] || '');
      var rowTag = String(data[i][COL.tag-1] || '') || GHL_TAG;
      var fromAds = !!src && src !== 'direct' && src.indexOf('ref:') !== 0;
      ghlTag_(data[i][COL.name-1], data[i][COL.email-1] || email, data[i][COL.tel-1], confirmedTags_(rowTag, fromAds), src);

      // แจ้งเตือน LINE ตอน "จ่ายสำเร็จจริง" — upsales (usf_meetc) โชว์ป้าย Upsales + ยอดเงิน + ที่มา
      var _isUp = (rowTag === PARTNER_SHEET_TAG);   // usf_meetc = คลาสออนไลน์ → จ่ายต่อ onsite
      var _code = String(data[i][COL.code-1] || '').trim().toUpperCase();
      var _id2  = [(data[i][COL.name-1] || '-') + (data[i][COL.nick-1] ? (' (' + data[i][COL.nick-1] + ')') : ''),
                   data[i][COL.position-1], data[i][COL.company-1]].filter(function (x) { return x; }).join(', ');
      lineNotify_('💰 จ่ายสำเร็จ ' + (_isUp ? 'Upsales' : 'onsite') + ' (' + amount + ')' + (_code ? ' · โค้ด ' + _code : '') + '\n' +
        _id2 + '\nมาจาก: ' + utmLabel_(data[i][COL.utmSource-1], data[i][COL.utmCampaign-1]));
      return _json({ ok:true, matchedRow:r, ref:ref, amount:amount, fromAds:fromAds });
    }
  }
  return _json({ ok:true, note:'ref not found', ref:ref });
}

/* ---------- helpers ---------- */
function countFreeUses_(code) {
  var data = sh_().getDataRange().getValues(), n = 0;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][COL.code-1]).trim().toUpperCase() === code &&
        String(data[i][COL.payBy-1]).indexOf('ฟรี') !== -1) n++;
  }
  return n;
}
function yn_(v){ return (v === 'yes' || v === '1' || v === 'true' || v === 'on' || v === 'ใช่') ? 'ยินยอม' : ''; }

/* รวมแท็กซ้ำออก + ตัดช่องว่าง/ค่าว่าง */
function dedupeTags_(arr){ var seen={}, out=[]; (arr||[]).forEach(function(t){ t=String(t||'').trim(); if(t && !seen[t]){ seen[t]=1; out.push(t); } }); return out; }

/* แท็กของคน "ยืนยันแล้ว" จากแท็กช่องทาง: a-stage (usf) → เพิ่ม cf_usf · มาจากโฆษณา → เพิ่ม usf_ads */
function confirmedTags_(channelTag, fromAds){
  var t = [channelTag, PARTNER_USF_TAG];            // ทุกคนที่ยืนยัน/ซื้อ onsite (a-stage หรือ upsell จากออนไลน์) → ติด "ultimate success formula"
  if (channelTag === GHL_TAG) t.push(GHL_TAG_CF);   // a-stage onsite → เพิ่ม cf_usf
  if (fromAds) t.push(GHL_TAG_ADS);
  return dedupeTags_(t);
}

/* ---------- GHL : upsert contact + ติดแท็ก ----------
   dedup ด้วย email/phone (GHL upsert รวมให้เอง) · ข้ามเงียบๆ ถ้ายังไม่มี GHL_TOKEN
   tags   = อาเรย์แท็กที่จะติด (default [GHL_TAG]) · source = ที่มา (UTM/referrer) ไว้โชว์ใน Solid */
function ghlTag_(name, email, tel, tags, source) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('GHL_TOKEN');
  if (!token) return;                 // ยังไม่ตั้ง token → ข้าม (ไม่ error)
  if (!email && !tel) return;         // ไม่มี key ให้ dedup → ข้าม
  var loc   = props.getProperty('GHL_LOCATION_ID') || GHL_LOCATION_ID;
  var parts = String(name || '').trim().split(/\s+/);
  var body  = { locationId: loc, tags: (tags && tags.length) ? tags : [GHL_TAG],
                source: (source && String(source).trim()) ? String(source).trim() : 'USF Seminar' };
  if (parts[0]) { body.firstName = parts.shift(); body.lastName = parts.join(' '); }
  if (email) body.email = String(email).trim();
  if (tel)   body.phone = String(tel).trim();
  try {
    UrlFetchApp.fetch('https://services.leadconnectorhq.com/contacts/upsert', {
      method: 'post', contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token, 'Version': '2021-07-28' },
      payload: JSON.stringify(body), muteHttpExceptions: true
    });
  } catch (e) { /* ไม่ให้ GHL ล่มกระทบการเขียนชีต */ }
}

/* ========== ดึง Partner USF จาก Solid → ลง Sheet1 ==========
   คนที่พาร์ทเนอร์ติดแท็ก PARTNER_USF_TAG ให้ (funnel 4,950) แต่ไม่ได้ผ่านฟอร์มเรา
   → ดึงมาลง Sheet1 เพื่อ "นับรวม" · dedup ด้วย email / เบอร์(9 หลักท้าย) / contact id (คอลัมน์ ref) */

function normPhone_(v){ var d = String(v || '').replace(/\D/g, ''); return d ? d.slice(-9) : ''; }

/* ค้นหา contact ใน GHL ตามแท็ก (V2 search, Version v3) — คืนอาเรย์ contact ทุกหน้า */
function ghlSearchByTag_(tag) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('GHL_TOKEN');
  if (!token) throw new Error('ยังไม่ได้ตั้ง GHL_TOKEN ใน Script Properties');
  var loc = props.getProperty('GHL_LOCATION_ID') || GHL_LOCATION_ID;
  var out = [], page = 1, LIMIT = 100, MAXP = 60;   // กันลูปไม่รู้จบ (สูงสุด ~6,000 รายชื่อ)
  while (page <= MAXP) {
    var body = { locationId: loc, pageLimit: LIMIT, page: page,
                 filters: [{ field: 'tags', operator: 'contains', value: tag }] };
    var res = UrlFetchApp.fetch('https://services.leadconnectorhq.com/contacts/search', {
      method: 'post', contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token, 'Version': 'v3' },
      payload: JSON.stringify(body), muteHttpExceptions: true
    });
    var c = res.getResponseCode();
    if (c !== 200 && c !== 201) throw new Error('GHL search HTTP ' + c + ': ' + res.getContentText().slice(0, 300));
    var arr = (JSON.parse(res.getContentText() || '{}').contacts) || [];
    out = out.concat(arr);
    if (arr.length < LIMIT) break;    // หน้าสุดท้าย
    page++;
  }
  return out;
}

/* ดึง Partner USF → append ลง Sheet1 (ข้ามคนที่มีในชีทแล้ว) · คืนสรุปจำนวน
   *** รันฟังก์ชันนี้ได้ตรงๆ ใน editor (เลือก syncPartnerUSF แล้วกด Run) *** */
function syncPartnerUSF() {
  var sh = sh_(), data = sh.getDataRange().getValues();
  var haveEmail = {}, havePhone = {}, haveRef = {};
  for (var i = 1; i < data.length; i++) {
    var em = String(data[i][COL.email-1] || '').trim().toLowerCase();
    var ph = normPhone_(data[i][COL.tel-1]);
    var rf = String(data[i][COL.ref-1] || '').trim();
    if (em) haveEmail[em] = 1;
    if (ph) havePhone[ph] = 1;
    if (rf) haveRef[rf] = 1;
  }
  var contacts = ghlSearchByTag_(PARTNER_USF_TAG);
  var rows = [], added = 0, skipped = 0;
  contacts.forEach(function(c) {
    var id = String(c.id || '').trim();
    var em = String(c.email || '').trim().toLowerCase();
    var ph = normPhone_(c.phone);
    if ((id && haveRef[id]) || (em && haveEmail[em]) || (ph && havePhone[ph])) { skipped++; return; }
    if (id) haveRef[id] = 1; if (em) haveEmail[em] = 1; if (ph) havePhone[ph] = 1;   // กันซ้ำในชุดเดียวกัน
    var name = [c.firstName, c.lastName].filter(Boolean).join(' ') || c.contactName || '';
    var when = c.dateAdded ? Utilities.formatDate(new Date(c.dateAdded), TZ, 'yyyy-MM-dd HH:mm:ss') : now_();
    var row = new Array(NCOLS).fill('');
    row[COL.time-1]      = when;
    row[COL.name-1]      = name;
    row[COL.email-1]     = c.email || '';
    row[COL.tel-1]       = c.phone || '';
    row[COL.price-1]     = 4950;
    row[COL.payBy-1]     = 'Partner (Solid)';
    row[COL.payStatus-1] = 'จ่ายแล้ว (partner)';
    row[COL.ref-1]       = id;
    row[COL.paidAt-1]    = when;
    row[COL.paidAmt-1]   = 4950;
    row[COL.source-1]    = 'partner';
    row[COL.tag-1]       = PARTNER_SHEET_TAG;
    row[COL.buySrc-1]    = 'Funnel Solid';
    rows.push(row);
    added++;
  });
  if (rows.length) {
    var start = sh.getLastRow() + 1;
    sh.getRange(start, 1, rows.length, NCOLS).setValues(rows);
    sh.getRange(start, COL.tel, rows.length, 1).setNumberFormat('@');   // เบอร์เป็นข้อความ
  }
  return { total: contacts.length, added: added, skipped: skipped };
}

/* เมนูในชีต: USF ▸ ดึง Partner USF เข้าชีท */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('USF')
    .addItem('ดึง Partner USF (Ultimate Success Formula) เข้าชีท', 'menuSyncPartnerUSF_')
    .addToUi();
}
function menuSyncPartnerUSF_() {
  try {
    var r = syncPartnerUSF();
    SpreadsheetApp.getUi().alert('ดึง Partner USF เสร็จ\n\nพบใน Solid: ' + r.total + '\nเพิ่มใหม่: ' + r.added + '\nซ้ำ/ข้าม: ' + r.skipped);
  } catch (e) {
    SpreadsheetApp.getUi().alert('ดึงไม่สำเร็จ: ' + e.message);
  }
}
/* รันเองใน editor เพื่อดูผลใน Execution log */
function testSyncPartnerUSF() { Logger.log(JSON.stringify(syncPartnerUSF())); }
/* *** รันครั้งเดียว *** ตั้งให้ดึง Partner USF อัตโนมัติทุก 15 นาที (ไม่ต้องกดเมนู/รันเองอีก) */
function installPartnerSyncTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t){ if (t.getHandlerFunction() === 'syncPartnerUSF') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncPartnerUSF').timeBased().everyMinutes(15).create();
}

/* *** รันใน editor เพื่อไล่ดู pipeline + stage ทั้งหมดใน Solid (ดู Execution log) ***
   ใช้หา pipeline "Ultimate Success Formula" เอา id/ชื่อไปตั้งค่าตัวดึง opportunity */
function listGhlPipelines() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('GHL_TOKEN');
  var loc   = props.getProperty('GHL_LOCATION_ID') || GHL_LOCATION_ID;
  if (!token) { Logger.log('ยังไม่มี GHL_TOKEN'); return; }
  var res = UrlFetchApp.fetch('https://services.leadconnectorhq.com/opportunities/pipelines?locationId=' + encodeURIComponent(loc), {
    method: 'get', headers: { Authorization: 'Bearer ' + token, 'Version': '2021-07-28' }, muteHttpExceptions: true
  });
  Logger.log('HTTP ' + res.getResponseCode() + ' (200=OK, 401=token, 403=scope opportunities.readonly ไม่พอ)');
  if (res.getResponseCode() !== 200) { Logger.log('Response: ' + res.getContentText().slice(0, 400)); return; }
  var pls = (JSON.parse(res.getContentText() || '{}').pipelines) || [];
  Logger.log('พบ ' + pls.length + ' pipeline:');
  pls.forEach(function(pl){
    Logger.log('━━ Pipeline: "' + pl.name + '"   id=' + pl.id);
    (pl.stages || []).forEach(function(s){ Logger.log('      • stage: "' + s.name + '"   id=' + s.id); });
  });
}

/* *** รันใน editor เพื่อไล่ดูชื่อแท็กจริงทั้งหมดใน Solid (ดู Execution log) *** */
function listGhlTags() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('GHL_TOKEN');
  var loc   = props.getProperty('GHL_LOCATION_ID') || GHL_LOCATION_ID;
  if (!token) { Logger.log('ยังไม่มี GHL_TOKEN'); return; }
  var seen = {}, LIMIT = 100, PAGES = 5;   // ดู contact ล่าสุด ~500 คน
  for (var p = 1; p <= PAGES; p++) {
    var body = { locationId: loc, pageLimit: LIMIT, page: p, sort: [{ field: 'dateAdded', direction: 'desc' }] };
    var res = UrlFetchApp.fetch('https://services.leadconnectorhq.com/contacts/search', {
      method: 'post', contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token, 'Version': 'v3' }, payload: JSON.stringify(body), muteHttpExceptions: true
    });
    if (p === 1) Logger.log('HTTP ' + res.getResponseCode() + ' (200=OK)');
    if (res.getResponseCode() !== 200) { Logger.log('Response: ' + res.getContentText().slice(0, 300)); break; }
    var arr = (JSON.parse(res.getContentText() || '{}').contacts) || [];
    arr.forEach(function(c){ (c.tags || []).forEach(function(t){ seen[t] = (seen[t] || 0) + 1; }); });
    if (arr.length < LIMIT) break;
  }
  var names = Object.keys(seen);
  Logger.log('เจอแท็กไม่ซ้ำ ' + names.length + ' แบบ (จาก contact ล่าสุด)');
  var hit = names.filter(function(n){ return /ultimate|success|formula/i.test(n); });
  Logger.log('--- ตรงกับ ultimate/success/formula (เอาไปใส่ PARTNER_USF_TAG เป๊ะ) ---');
  if (!hit.length) Logger.log('(ไม่เจอในชุดล่าสุด — ดูรายการเต็มด้านล่าง)');
  hit.forEach(function(n){ Logger.log('>> "' + n + '"  (x' + seen[n] + ')'); });
  Logger.log('--- แท็กทั้งหมด ---');
  names.sort().forEach(function(n){ Logger.log('• "' + n + '"  (x' + seen[n] + ')'); });
}

/* รันเองใน editor เพื่อวินิจฉัย token/location/คำตอบของ GHL (ดู Execution log) */
function testGhlTag() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('GHL_TOKEN');
  var loc   = props.getProperty('GHL_LOCATION_ID') || GHL_LOCATION_ID;
  Logger.log('GHL_TOKEN: ' + (token ? ('✅ มี (' + token.length + ' ตัวอักษร, ขึ้นต้น "' + token.slice(0, 4) + '...")') : '❌ ไม่มี — ต้องใส่ใน Project Settings → Script Properties ชื่อ GHL_TOKEN'));
  Logger.log('GHL_LOCATION_ID: ' + loc);
  if (!token) { Logger.log('→ หยุด: ยังไม่มี token จึงติดแท็กไม่ได้'); return; }
  var body = { locationId: loc, tags: [GHL_TAG, GHL_TAG_ADS], source: 'USF test',
               firstName: 'USF', lastName: 'Test', email: 'usf-ghl-test@example.com', phone: '0800000000' };
  var res = UrlFetchApp.fetch('https://services.leadconnectorhq.com/contacts/upsert', {
    method: 'post', contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token, 'Version': '2021-07-28' },
    payload: JSON.stringify(body), muteHttpExceptions: true
  });
  Logger.log('HTTP ' + res.getResponseCode() + ' (200/201 = สำเร็จ · 401 = token ผิด/หมดสิทธิ์ · 422 = scope ไม่พอ)');
  Logger.log('Response: ' + res.getContentText().slice(0, 600));
}

function _json(obj, callback) {
  var txt = JSON.stringify(obj);
  if (callback) return ContentService.createTextOutput(callback + '(' + txt + ')')
                        .setMimeType(ContentService.MimeType.JAVASCRIPT);   // JSONP สำหรับ freecount
  return ContentService.createTextOutput(txt).setMimeType(ContentService.MimeType.JSON);
}

/* ================== A/B TRACKING (visit / time / checkout / purchase) ==================
   doGet ?action=track&ev=visit|time|checkout|purchase&variant=A&vid=xxx[&dur=12]  → เขียนลงแท็บ AB_Log
   doGet ?action=abstats&days=30&callback=cb  → สรุปต่อ variant (JSONP) ให้หน้า /admin
   แยกแท็บ AB_Log ต่างหาก ไม่ยุ่งกับระบบลงทะเบียนเดิม */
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
