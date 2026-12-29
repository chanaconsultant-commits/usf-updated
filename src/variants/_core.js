/* ===== shared behaviour: lists, countdown, registration → Sheet → Stripe/LINE, motion ===== */
const pe=_P('usf-pains'),tally=_P('usf-tally');
if(pe){
 pe.innerHTML=D.pains.map((p,i)=>`<label class="pain" data-p="${p[2]}"><input type="checkbox" id="usf-p${i}"><span class="box"><svg viewBox="0 0 24 24"><path pathLength="1" d="M20 6 9 17l-5-5"/></svg></span><span><b>${esc(p[0])}</b><small>${esc(p[1])}</small></span></label>`).join('');
 pe.addEventListener('change',()=>{const n=pe.querySelectorAll('input:checked').length;
  tally.className='tally'+(n?' on':'');
  tally.innerHTML=n?`คุณติ๊กไป ${n} ข้อ ทุกข้อมีคำตอบอยู่ในสมการความสำเร็จ 4 ตัว <a href="#register">จองที่นั่งเลย</a>`:''});
}
if(_P('usf-who'))_P('usf-who').innerHTML=D.who.map(w=>`<li><span class="icbox">${ic(w[0])}</span><span><b>${esc(w[1])}</b><span>${esc(w[2])}</span></span></li>`).join('');
if(_P('usf-faq'))_P('usf-faq').innerHTML=D.faq.map(f=>`<details><summary>${esc(f[0])}${ic('plus')}</summary><p>${esc(f[1])}</p></details>`).join('');

/* countdown to the event, in every [data-usf-count] box */
const cboxes=[...R.querySelectorAll('[data-usf-count]')];
cboxes.forEach(b=>b.innerHTML=[['d','วัน'],['h','ชั่วโมง'],['m','นาที'],['s','วินาที']].map(u=>`<div><b data-u="${u[0]}">--</b><span>${u[1]}</span></div>`).join(''));
const target=new Date('2027-01-24T13:00:00+07:00').getTime();
const tick=()=>{const s=Math.max(0,Math.floor((target-Date.now())/1000));const v={d:Math.floor(s/86400),h:Math.floor(s%86400/3600),m:Math.floor(s%3600/60),s:s%60};
 cboxes.forEach(box=>box.querySelectorAll('b').forEach(b=>{const t=String(v[b.dataset.u]).padStart(2,'0');if(b.textContent===t)return;const first=b.textContent==='--';b.textContent=t;
  if(!RM&&!first&&b.animate)b.animate([{transform:'translateY(45%)',opacity:0},{transform:'none',opacity:1}],{duration:500,easing:'cubic-bezier(.16,1,.3,1)'})}));
 if(s<=0)cboxes.forEach(b=>b.hidden=true)};
if(cboxes.length){tick();setInterval(tick,1000)}

/* ===== USF registration → Google Sheet (Apps Script) → Stripe / LINE ===== */
const USF_ENDPOINT="https://script.google.com/macros/s/AKfycbyWmD872kzMfnkxRUY3xRnJ_nZPCk2P3I8dXjlpWiufrw3AKSkWRnEhHUNw0_iLSPrI/exec";
const USF_LINE="https://line.me/ti/g2/8q_Kmyt74PMFkw07B0m88GwXRLjN9dTz_iNm7Q?utm_source=invitation&utm_medium=link_copy&utm_campaign=default";
const USF_THANKYOU="https://usfseminar.chanaconsultant.com/thankyou";
/* [ราคา, ลิงก์ Stripe] — novat = ราคาปกติ, vat = ขอใบกำกับ (รวมภาษี ×1.04) */
const USF_PRICE={
 full:{ novat:["9,950","https://buy.stripe.com/6oU5kCcCv5NJ2cE6f0g360D"], vat:["10,348","https://buy.stripe.com/eVq5kCeKDcc718A8n8g360B"]},
 promo:{novat:["4,950","https://buy.stripe.com/9B6aEW6e70tp7wY6f0g360C"], vat:["5,148","https://buy.stripe.com/28E4gycCv2Bx9F6eLwg360E"]},
 /* 5,950 special tier. Checkout uses novat only; the vat link is kept to match full/promo */
 special:{novat:["5,950","https://buy.stripe.com/28E00i31Vdgb3gIavgg360F"], vat:["6,188","https://buy.stripe.com/dRm4gydGz0tp04w32Og360G"]}};
/* code → tier (free | promo | special). Add the 5,950 code as  "THECODE":"special"  */
const USF_CODES={"CHANA":"free","FAI":"free","CHANA50%":"promo","FAI50%":"promo","GAM50%":"promo","PINK50%":"promo","MEETC":"promo","GIFT":"special"};
const usfNorm=s=>(s||"").replace(/[\s​‌‍﻿]/g,"").toUpperCase();
/* ชื่อมั่ว/placeholder → false (คัดออก) · รองรับไทย+อังกฤษ */
function usfNameOk(s){
 s=(s||'').trim(); if(s.length<2) return false;
 var low=s.toLowerCase();
 var letters=low.replace(/[^a-z\u0E00-\u0E7F]/g,'').replace(/ๆ/g,'');      /* เหลือเฉพาะตัวอักษร */
 if(letters.length<2) return false;
 var junk=['test','tester','testtest','testing','na','none','null','nil','nan','asdf','asdfg','qwerty','xxx','yyy','zzz','aaa','bbb','ccc','abc','abcd','dummy','sample','example','user','admin','guest','unknown','noname','ทดสอบ','ทดสอบทดสอบ','todsob','todsorb','ไม่มี','ไม่ระบุ'];
 var w1=low.split(/\s+/)[0].replace(/[^a-z\u0E00-\u0E7F]/g,'');
 if(junk.indexOf(letters)>-1||junk.indexOf(w1)>-1) return false;
 if(/^(.)\1+$/.test(letters)) return false;                /* ตัวเดียวซ้ำ aaa jjj */
 if(/asdf|sdfg|dfgh|qwer|wert|erty|zxcv|xcvb|hjkl|uiop/.test(low)) return false; /* แถวคีย์บอร์ด */
 if(/^[a-z]+$/.test(letters)&&letters.length>=3&&!/[aeiouy]/.test(letters)) return false; /* อังกฤษล้วนไม่มีสระ */
 return true;
}
let USF_TIER="full";
const _V=n=>_P('usfForm').elements[n].value.trim();
const _go=id=>_P(id).scrollIntoView({block:'center',behavior:RM?'auto':'smooth'});

function usfShow(w){ _P('usfForm').hidden=w==='done'; _P('usf-done').hidden=w!=='done'; }
function usfErr(id,m){ var e=_P(id); e.textContent=m; e.className='uf-err'; void e.offsetWidth; e.className='uf-err on'; }
function usfClr(id){ _P(id).className='uf-err'; }
/* chosen price row: .vat when "ขอใบกำกับภาษี" is ticked and the tier has a VAT link, else .novat */
function usfWantVat(){ return !!(_P('usf-vat')&&_P('usf-vat').checked); }
function usfRow(){
 if(USF_TIER==='free') return ["0",""];
 const t=USF_PRICE[USF_TIER];
 return (usfWantVat()&&t.vat)?t.vat:t.novat;
}
/* resolve the code to a tier: {tier, key, state}. state: none|bad|inactive|ok */
function usfApplyCode(){
 const key=usfNorm(_V('code'));
 if(!key) return {tier:'full',key:'',state:'none'};
 const m=USF_CODES[key];
 if(!m) return {tier:'full',key,state:'bad'};
 if(m!=='free'){ const p=USF_PRICE[m]; if(!(p&&p.novat[1])) return {tier:'full',key,state:'inactive'}; }
 return {tier:m,key,state:'ok'};
}

/* one-page live sync: code + VAT drive the price, button label and code hint */
function usfSync(){
 const c=usfApplyCode(); USF_TIER=c.tier;
 const h=_P('usf-code-hint');
 if(h){
  if(c.state==='none'){ h.style.display='none'; }
  else{ h.style.display='block';
   if(c.state==='bad'){ h.style.color='#8a97a5'; h.textContent='ไม่พบโค้ด "'+c.key+'"'; }
   else if(c.state==='inactive'){ h.style.color='#8a97a5'; h.textContent='โค้ด "'+c.key+'" ยังไม่เปิดใช้งาน'; }
   else if(c.tier==='free'){ h.style.color='#176826'; h.innerHTML='✓ โค้ดนี้เข้าร่วม <b>ฟรี</b>'; }
   else{ h.style.color='#176826'; h.innerHTML='✓ ใช้โค้ด <b>'+c.key+'</b> แล้ว'; }
  }
 }
 if(USF_TIER==='free'){
  _P('usf-price').textContent='0';
  if(_P('usf-vat-row'))_P('usf-vat-row').style.display='none';
  _P('usf-msg').style.color='#176826'; _P('usf-msg').innerHTML='เข้าร่วม <b>ฟรี</b> — กดยืนยันลงทะเบียนได้เลย';
  _P('usf-paybtn').textContent='ยืนยันลงทะเบียน (ฟรี)'; return;
 }
 if(_P('usf-vat-row'))_P('usf-vat-row').style.display='flex';
 const row=usfRow();
 _P('usf-price').textContent=row[0];
 _P('usf-paybtn').textContent='ยืนยันและชำระเงิน '+row[0]+' บาท';
 _P('usf-msg').style.color='#4D6883';
 _P('usf-msg').textContent=(USF_TIER==='full'?'ราคาปกติ':'ราคาพิเศษจากโค้ด')+(usfWantVat()?' · รวม VAT แล้ว':'');
}
if(_P('usf-promo')) _P('usf-promo').addEventListener('input',usfSync);
if(_P('usf-vat')) _P('usf-vat').addEventListener('change',usfSync);

/* top promo bar: click to prefill the GIFT code and jump to the form */
if(_P('usf-promobar')) _P('usf-promobar').addEventListener('click',function(){
 if(_P('usf-promo')){ _P('usf-promo').value='GIFT'; usfSync(); }
 _go('usfForm');
});

/* GIFT promo countdown: 1 hour from first visit, kept across refresh via localStorage */
(function(){
 const cd=_P('usf-cd'); if(!cd) return;
 const DUR=60*60*1000, KEY='usf_gift_deadline', now=Date.now();
 let dl; try{ dl=+localStorage.getItem(KEY)||0; if(!dl||dl<now){ dl=now+DUR; localStorage.setItem(KEY,String(dl)); } }catch(e){ dl=now+DUR; }
 function tick(){
  const ms=dl-Date.now();
  if(ms<=0){ cd.textContent='00:00'; const n=_P('usf-promobar-note'); if(n) n.textContent='โปรโมหมดเวลาแล้ว'; return; }
  const m=Math.floor(ms/60000), s=Math.floor(ms%60000/1000);
  cd.textContent=(m<10?'0':'')+m+':'+(s<10?'0':'')+s;
  setTimeout(tick,1000);
 }
 tick();
})();

/* ad attribution: capture UTM/referrer once (UTM lives only on the landing URL), keep first-touch across refresh */
const USF_ATTR=(function(){
 const q=new URLSearchParams(location.search), pick=k=>(q.get(k)||'').trim().slice(0,120);
 let a={us:pick('utm_source'),um:pick('utm_medium'),uc:pick('utm_campaign'),ut:pick('utm_term'),un:pick('utm_content'),ref:(document.referrer||'').slice(0,200)};
 try{
  const saved=JSON.parse(localStorage.getItem('usf_attr')||'null');
  if(a.us||a.um||a.uc) localStorage.setItem('usf_attr',JSON.stringify(a));   // a new campaign link overrides
  else if(saved) a=saved;                                                    // else keep first-touch
  else localStorage.setItem('usf_attr',JSON.stringify(a));
 }catch(e){}
 let s;
 if(a.us) s=a.us+(a.um?' / '+a.um:'')+(a.uc?' / '+a.uc:'');
 else if(a.ref){ try{ s='ref: '+new URL(a.ref).hostname; }catch(e){ s='ref: '+a.ref; } }
 else s='direct';
 a.source=s; return a;
})();

/* save to the Sheet, then Stripe (paid) or the LINE done screen (free) */
function usfSubmit(btn,key){
 const row=usfRow();
 const ref='SP_'+(key||'FULL')+'__USF__'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
 const data={ name:_V('name'),nickname:_V('nickname'),email:_V('email'),tel:_V('tel'),line:_V('line'),
  company:_V('company'),position:_V('position'),problem:_V('problem'),code:key,price:row[0],
  invoice:usfWantVat()?'yes':'',taxName:'',taxId:'',taxAddr:'',taxBranch:'',ref:ref,
  source:USF_ATTR.source,utmSource:USF_ATTR.us,utmMedium:USF_ATTR.um,utmCampaign:USF_ATTR.uc,utmContent:USF_ATTR.un,utmTerm:USF_ATTR.ut,
  pdpa:'yes',copyright:'yes',media:'' };
 btn.disabled=true; btn.textContent='กำลังบันทึก...';
 fetch(USF_ENDPOINT,{method:'POST',mode:'no-cors',body:new URLSearchParams(data)}).catch(function(){}).finally(function(){
  if(USF_TIER==='free'){
   try{ localStorage.removeItem('usf_pending'); localStorage.removeItem('usf_amount'); }catch(e){}
   window.location.href=USF_THANKYOU;
  }else{
   var link=row[1]; link+=(link.indexOf('?')===-1?'?':'&')+'client_reference_id='+encodeURIComponent(ref);
   try{
    var _amt=parseFloat(String(row[0]).replace(/[^0-9.]/g,''))||0;
    localStorage.setItem('usf_amount',_amt); localStorage.setItem('usf_pending','1');
    if(window.fbq) fbq('track','InitiateCheckout',{value:_amt,currency:'THB'});
   }catch(e){}
   window.location.href=link;
  }
 });
}

/* single submit: validate → (free: slot check) → save → pay/done */
_P('usf-paybtn').addEventListener('click',function(){
 usfClr('usf-err'); usfClr('usf-pay-err');
 if(!_V('name')||!_V('nickname')||!_V('email')||!_V('tel')||!_V('line')||!_V('company')||!_V('position')) return usfErr('usf-err','กรุณากรอกข้อมูลให้ครบทุกช่อง (ยกเว้น “ปัญหาที่อยากปรึกษาวิทยากร” และโค้ด)');
 if(!usfNameOk(_V('name'))) return usfErr('usf-err','กรุณากรอกชื่อ-นามสกุลจริงให้ถูกต้อง');
 if(!usfNameOk(_V('nickname'))) return usfErr('usf-err','กรุณากรอกชื่อเล่นให้ถูกต้อง');
 var _em=_V('email').trim();
 var _emOk=/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,}$/.test(_em)&&!/\.\./.test(_em)&&!/^\./.test(_em)&&!/\.@/.test(_em)&&!/@\./.test(_em);
 if(!_emOk) return usfErr('usf-err','กรุณากรอกอีเมลให้ถูกต้อง เช่น name@email.com');
 var _dom=(_em.split('@')[1]||'').toLowerCase();
 var _badDom=['mailinator.com','tempmail.com','temp-mail.org','10minutemail.com','guerrillamail.com','yopmail.com','trashmail.com','getnada.com','sharklasers.com','fakeinbox.com','maildrop.cc','dispostable.com','mailnesia.com','throwawaymail.com'];
 if(_badDom.indexOf(_dom)>-1) return usfErr('usf-err','กรุณาใช้อีเมลจริง (ไม่รองรับอีเมลชั่วคราว)');
 var _tel=_V('tel').replace(/\D/g,'');
 /* มือถือ 10 หลัก (06/08/09) · เบอร์บ้าน 9 หลัก (02–07) · หรือใส่รหัสประเทศ 66 */
 var _telOk=/^0[689]\d{8}$/.test(_tel)||/^0[2-7]\d{7}$/.test(_tel)||/^66[689]\d{8}$/.test(_tel);
 if(!_telOk) return usfErr('usf-err','กรุณากรอกเบอร์โทรให้ถูกต้อง (มือถือ 10 หลัก ขึ้นต้นด้วย 08/09/06)');
 const key=usfNorm(_V('code')), mapped=key?USF_CODES[key]:null;
 if(key&&!mapped) return usfErr('usf-err','ไม่พบโค้ด "'+key+'" — ตรวจสอบอีกครั้ง หรือเว้นว่างไว้');
 USF_TIER = mapped||'full';
 if(USF_TIER!=='free'&&!(USF_PRICE[USF_TIER]&&USF_PRICE[USF_TIER].novat[1])) return usfErr('usf-err','โค้ด "'+key+'" ยังไม่เปิดใช้งาน — ติดต่อทีมงานทาง LINE OA @chana.w หรือเว้นว่างไว้');
 const btn=this;
 if(USF_TIER==='free'){
  btn.disabled=true; btn.textContent='กำลังตรวจสอบสิทธิ์...';
  usfJsonp(USF_ENDPOINT+'?action=freecount&code='+encodeURIComponent(key),function(r){
   if(r&&r.soldOut){ btn.disabled=false; usfSync(); return usfErr('usf-err','โค้ดฟรีนี้เต็มแล้ว — กรุณาลงทะเบียนราคาปกติ'); }
   usfSubmit(btn,key);
  });
  return;
 }
 usfSubmit(btn,key);
});
usfSync();

function usfJsonp(url,cb){
 const cbn='usfcb_'+Date.now()+Math.floor(Math.random()*1e4);
 const s=document.createElement('script');
 window[cbn]=function(r){ cb(r); try{delete window[cbn];}catch(e){} s.remove(); };
 s.onerror=function(){ cb(null); s.remove(); };
 s.src=url+'&callback='+cbn; document.body.appendChild(s);
}

/* ===== motion ===== */
/* icons: swap each <use> for the real paths so every stroke can draw and every part can move */
R.querySelectorAll('svg.ic').forEach(s=>{const u=s.querySelector('use');if(!u)return;const id=(u.getAttribute('href')||'').slice(1),sym=document.getElementById(id);if(!sym)return;
 s.setAttribute('viewBox',sym.getAttribute('viewBox'));s.setAttribute('aria-hidden','true');s.dataset.i=id.slice(2);s.innerHTML=sym.innerHTML;
 s.querySelectorAll('path,circle,rect').forEach((p,i)=>{p.setAttribute('pathLength','1');p.style.setProperty('--k',i)})});
R.querySelectorAll('[data-r=stagger]').forEach(g=>[...g.children].forEach((c,i)=>c.style.setProperty('--i',i)));
/* rect check, not IntersectionObserver: a clip-path hidden element has no visible area, so an observer would never fire for it */
const pend=[];let sch=0;
const check=()=>{sch=0;const vh=innerHeight,vw=innerWidth;for(let i=pend.length-1;i>=0;i--){const [el,fn,f]=pend[i],r=el.getBoundingClientRect();
 if((r.width||r.height)&&r.bottom>0&&r.top<vh*(1-f)&&r.right>0&&r.left<vw){pend.splice(i,1);fn(el)}}};
const schedule=()=>{if(!sch)sch=requestAnimationFrame(check)};
const seen=(els,fn,f)=>{[...els].forEach(el=>pend.push([el,fn,f||.06]));schedule()};
addEventListener('scroll',schedule,{capture:true,passive:true});addEventListener('resize',schedule);
seen(R.querySelectorAll('[data-r]'),el=>el.classList.add('in'));
seen(R.querySelectorAll('svg.ic'),el=>el.classList.add('on'),.001);
/* clips play only while on screen; reduced motion gets controls instead of autoplay */
const vids=R.querySelectorAll('video[data-usf-video]');
const vio='IntersectionObserver' in window?new IntersectionObserver(es=>es.forEach(e=>{const v=e.target;if(e.isIntersecting){if(!RM)v.play().catch(()=>{})}else v.pause()}),{threshold:.3}):null;
vids.forEach(v=>{v.muted=true;if(RM)v.controls=true;if(vio)vio.observe(v)});
R.querySelectorAll('[data-sound-for]').forEach(b=>{const v=R.querySelector(`video[data-usf-video="${b.dataset.soundFor}"]`);if(!v)return;
 b.addEventListener('click',()=>{const on=v.muted;v.muted=!on;b.setAttribute('aria-pressed',String(on));b.querySelector('span').textContent=on?'ปิดเสียง':'ฟังเสียงอาจารย์';
  if(on){v.currentTime=0;v.play().catch(()=>{})}})});

/* sticky bar: shows after the hero, hides at the form */
const sb=R.querySelector('.sticky'),hero=R.querySelector('[data-hero]');
if(sb&&hero&&'IntersectionObserver' in window){let a=true,b=false;const set=()=>sb.classList.toggle('show',!a&&!b);
 new IntersectionObserver(e=>{a=e[0].isIntersecting;set()}).observe(hero);
 new IntersectionObserver(e=>{b=e[0].isIntersecting;set()}).observe(_P('register'))}

/* in-page links glide instead of jump */
R.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;const t=document.getElementById(a.getAttribute('href').slice(1));if(!t)return;
 e.preventDefault();t.scrollIntoView({behavior:RM?'auto':'smooth',block:'start'})});
