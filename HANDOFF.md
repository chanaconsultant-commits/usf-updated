# USF Seminar — Handoff (เอกสารส่งมอบงาน)

> อัปเดต: 30 ธ.ค. 2026 · โปรเจกต์: หน้าขายสัมมนา **Ultimate Success Formula Seminar** ของ Chana Consultant
> งานสัมมนาสด: **อาทิตย์ 24 ม.ค. 2570 (2027)** · 13.00–18.00 น. · Grande Centre Point Ploenchit · จำกัด 82 ที่นั่ง

เอกสารนี้สรุปทุกอย่างที่ต้องรู้เพื่อดูแล/แก้ไข/deploy โปรเจกต์ต่อ

---

## 1. หน้าเว็บ & ลิงก์

ทุกหน้าโฮสต์บน **Vercel** โดเมน **`usfseminar.chanaconsultant.com`**

| ลิงก์ | ไฟล์ต้นฉบับ | คืออะไร |
|---|---|---|
| `/` | `src/variants/a-stage.html` (A) · `src/variants/b-topform.html` (B) | หน้าหลัก สัมมนาสด — **A/B split 50/50** (ดู §5) |
| `/b` | `src/variants/b-topform.html` | เหมือน a-stage แต่ย้ายฟอร์มขึ้นใต้หัวข้อฮีโร่ (= variant B) |
| `/c` | `src/variants/a-ads.html` | หน้า **ยิง Ads** (CI เรา · ปุ่มเขียว · ลิงก์ Stripe ตรง ไม่มีฟอร์ม) |
| `/online` | `src/variants/usf-online.html` | **คลาสออนไลน์ฟรี** (STATE A) + หน้าขอบคุณ = อัพเซลล์ onsite (STATE B) |
| `/thankyou` | `src/thankyou.html` | หน้าขอบคุณหลังชำระเงิน |
| `/admin` | `deploy/extra/admin.html` | **Dashboard เทียบผล A/B** (ดู §5) |

**ลิงก์ย่อ UTM** (ตั้งใน `deploy/vercel.json`):
- `/lineoa` → `/online` (utm lineoa) · `/meetc` → `/online` (utm meetc)
- `/exbank` → `/` (utm group exbank — ส่งกลุ่มนักเรียนเก่า) · `/online/exbank` → `/online`

> `cleanUrls: true` → ไฟล์ `a.html` เปิดที่ `/a` (ตัด `.html`)

---

## 2. Hosting & วิธี Deploy

- **Vercel project:** `usf-seminar` · **scope/team:** `chanaconsultant-gmailcoms-projects` · **plan: Hobby (ฟรี)** ⚠️ ดู §8
- **Build:** `python3 build/assemble.py` → `dist/preview/<name>.html` (ฝัง asset base64) + `dist/variants/<name>-paste.txt` · สำเร็จเมื่อขึ้น `OK ->`

### Deploy (reproduce จาก repo ได้ 100% — ไม่ต้องกลัว temp หาย)
```bash
bash deploy/build-deploy.sh                 # ประกอบทุกอย่างไป .deploy-out/
cd .deploy-out && vercel deploy --prod --yes --scope chanaconsultant-gmailcoms-projects
```
`deploy/` ใน repo มีครบ: `middleware.js` (A/B), `vercel.json` (redirect/cleanUrls), `extra/admin.html`, `assets/*.mp4` (วิดีโอ), `build-deploy.sh` · รายละเอียด: `deploy/README.md`

---

## 3. Backend (ลงทะเบียน → ชีท → GHL → Stripe)

### Apps Script — `src/USF_AppsScript.gs`
Web app endpoint (ตั้งใน `_core.js`, `salespage.html`, `usf-online.html`, และ tracking ใน `_base.html`):
`USF_ENDPOINT = https://script.google.com/macros/s/AKfycbyWmD872kzMfnkxRUY3xRnJ_nZPCk2P3I8dXjlpWiufrw3AKSkWRnEhHUNw0_iLSPrI/exec`

- **Google Sheet:** `1nhIMA-T-dMvl6KcChA3l7ZE9CRyWi8eE62nNLY9e3xg`
  - `Sheet1` = คนจ่ายเงิน/onsite (a-stage + usf_meetc) + Stripe webhook มาร์คที่นี่
  - `USF Online` = ลงทะเบียนคลาสออนไลน์ฟรี (usf_online)
  - `AB_Log` = log การเข้าหน้า/กดจอง/จ่าย/เวลา สำหรับ dashboard (สร้างอัตโนมัติ · ดู §5)
- **GHL (Solid):** location `1kjoVEGRirKCa6mGsKU0` · แท็ก: `usf` / `usf_online` / `usf_meetc` (+ `cf_usf`, `usf_ads`)
- **ความลับ (ตั้งใน Script Properties — ห้าม hardcode เพราะ repo public):** `LINE_TOKEN`, `GHL_TOKEN` (`GHL_LOCATION_ID` override ได้)
- **แจ้งเตือน LINE กลุ่มทีมงาน** `C2ec5787146627cdb4f529ee8698adedd` เมื่อลงทะเบียน/จ่ายสำเร็จ
- **actions:** `?action=freecount` (โควตาโค้ดฟรี) · `?action=track` + `?action=abstats` (A/B ดู §5)
- ⚠️ **แก้โค้ด Apps Script ต้อง Deploy ใหม่ทุกครั้ง** (Manage deployments → Edit → New version → Deploy · URL /exec เดิม)

### ราคา & โค้ด (ใน `src/variants/_core.js` — ต้องตรงกับ `src/salespage.html`)
| tier | ราคา (novat) | Stripe link |
|---|---|---|
| full | 9,950 | `buy.stripe.com/6oU5kCcCv5NJ2cE6f0g360D` |
| promo | 4,950 | `buy.stripe.com/9B6aEW6e70tp7wY6f0g360C` |
| special | 5,950 | `buy.stripe.com/28E00i31Vdgb3gIavgg360F` |

**โค้ด (`USF_CODES`):** `CHANA`/`FAI` = ฟรี · `CHANA50%`/`FAI50%`/`GAM50%`/`PINK50%`/`MEETC` = promo (4,950) · `GIFT` = special (5,950)
**โค้ดฟรีใน Apps Script (`FREE_CODES`):** `CHANA`, `FAI`

### Meta Pixel
- Pixel ID **`1846642226577523`** (ทุกหน้า) · ปุ่ม CTA ยิง `InitiateCheckout` (qualified action)

---

## 4. โครงสร้างโปรเจกต์ & การแก้ไข

- `_data.js` ข้อความร่วม · `_core.js` logic ร่วม (countdown/ลงทะเบียน/Stripe/pixel/ราคา) · `_base.html` CSS ร่วม + **A/B tracking** · `_form.html` ฟอร์มร่วม (แก้ = เปลี่ยนทั้ง `/` และ `/b`)
- ไฟล์ขึ้นต้น `_` = partial ( `<!--@include _x.html-->` / `/*@include _x.js*/` )
- `<!--@media ...-->` = คีย์ asset ฝัง base64 · `<!--@seo title=".." desc="..">` = meta (title ≤60 · desc ≤155)
- CSS scope: `.usf.va` (a-stage/b), `.usf.vo` (online), `.usf.vad` (a-ads)
- **แก้แล้วต้อง build + deploy ใหม่เสมอ**

> รายละเอียดเพิ่ม: `README.md` · `AGENTS.md` · `deploy/README.md`

---

## 5. A/B Split & Dashboard (/admin)

### A/B split ที่หน้า `/` (`deploy/middleware.js` — Vercel Edge Middleware)
- คนเข้าใหม่ (ไม่มี cookie `usf_ab`) → สุ่ม 50/50 เป็น A หรือ B · ตั้ง cookie 30 วัน (sticky คนเดิมเห็นหน้าเดิม)
- **A** → เสิร์ฟ `index.html` (a-stage, ฟอร์มล่าง) · **B** → rewrite ไป `/b` (b-topform, ฟอร์มบน) — **URL ยังเป็น `/` ทั้งคู่**
- เพิ่มหน้า C (3-way) → ดูวิธีใน `deploy/README.md`

### เก็บข้อมูล (tracking → แท็บ `AB_Log`)
- `_base.html` ฝัง: สร้าง visitor-id cookie `usf_vid` + ยิง beacon (รูปภาพ) ไป Apps Script `?action=track`
  - `visit` (โหลดหน้า) · `time`+`dur` (ออกจากหน้า = วัดเวลา) · `checkout` (กดปุ่มจอง) · `purchase` (หน้า thankyou)
- แต่ละหน้าตั้ง `window.USF_AB`: **A**=a-stage · **B**=b-topform · **C**=a-ads (`/c`) · **online**
- Apps Script `handleTrack_` เขียนลงแท็บ `AB_Log` (ts, vid, variant, ev, dur)

### Dashboard — **`usfseminar.chanaconsultant.com/admin`**
- `deploy/extra/admin.html` ดึง `?action=abstats&days=N` (JSONP) จาก Apps Script → `abStats_` สรุปต่อ variant
- แสดง: **Traffic(Sessions) · Users(คนไม่ซ้ำ) · Initiated Checkout · Unique Checkout · Purchase/Checkout% · Purchase · Avg Duration** · เลือกช่วง 7/30/90 วัน
- ⚠️ หน้า `/admin` เปิด public (noindex) — ยังไม่มีรหัสผ่าน (ดู §8)

> **ทำไมไม่ใช้ Vercel Analytics:** plan Hobby ดึง custom events ผ่าน API ไม่ได้ (ต้อง Pro) และให้ Users/Unique/Duration ไม่ได้ → เลยเก็บเองผ่าน Apps Script
> **ข้อจำกัด:** เปิดจาก LINE in-app → browser นอก = นับเป็นคนละ session/user (คนละ cookie) และ variant อาจต่างกัน — เป็นข้อจำกัดปกติของ analytics

---

## 6. GitHub

- repo โปรเจกต์หลัก (origin เดิม): `suphanidachan-jpg/usf-seminar` (public)
- **repo ส่งมอบ:** `chanaconsultant-commits/usf-updated` — **default branch = `import-usf`** (มีโค้ด+ประวัติครบ)
  - branch `main` เดิมเป็น README stub (ยังค้างอยู่ · ถ้าอยาก rename `import-usf` → `main` ต้องลบ stub ก่อน)
- **Collaborator:** `@vipography` (write) — รอกดรับคำเชิญ
- บัญชี gh ในเครื่อง: `suphanidachan-jpg` (origin), `chanaconsultant-commits` (เจ้าของ repo ใหม่), `sphndchn`
- commit เข้า repo นี้ด้วยบัญชี `chanaconsultant-commits` → push `git push usf-updated main:refs/heads/import-usf`

---

## 7. วิดีโอ

- หน้าเว็บอ้างวิดีโอ 2 ตัว (อ้างโดย URL ไม่ได้ฝัง base64) — เก็บไว้ใน repo ที่ `deploy/assets/`:
  - `usf-video.mp4` (~11MB) ข้อความไบรอัน — ใช้ `/online`
  - `vsl-losttime.mp4` (~22MB) VSL — ใช้ `/c` และ `/online` (upsell)
- **ต้นฉบับคุณภาพเต็ม** (ใน Downloads เครื่องเจ้าของ): `VSL 1 - Lost Time - Cut2.mp4` (~281MB) · `USF edit.mp4` (~31MB)

---

## 8. งานค้าง / ข้อควรทำต่อ (TODO)

1. ~~GitHub default branch~~ ✅ ตั้งเป็น `import-usf` แล้ว (option: rename → `main` ถ้าต้องการ branch เดียวสะอาด)
2. ~~โฟลเดอร์ deploy อยู่ใน temp~~ ✅ ย้ายเข้า repo แล้ว (`deploy/` + `build-deploy.sh`)
3. **ใส่รหัสผ่านหน้า `/admin`** — ตอนนี้ public ใครรู้ลิงก์ก็เปิดได้ (ใส่ key ง่ายๆ ได้ หรือ Vercel password protection = ฟีเจอร์ Pro)
4. **ย้ายวิดีโอ → YouTube unlisted** — ลด bandwidth (Hobby จำกัด 100GB/เดือน) แล้วฝัง iframe แทน
5. **Vercel plan** — Hobby = ToS non-commercial · หน้าขายบัตร = เชิงพาณิชย์ → พิจารณา **Pro ($20/เดือน)**
6. **ซิงก์ราคา/โค้ด 2 ที่** — `_core.js` และ `salespage.html` ต้องตรงกันเสมอ
7. **Purchase ใน dashboard** นับจาก beacon หน้า thankyou (อาจคลาดเคลื่อนถ้ามีคนเปิด thankyou เอง) — ถ้าอยากแม่น ดึงจาก Stripe webhook/ชีทแทนได้

---

## 9. สิ่งที่คนรับช่วงต้องมีสิทธิ์เข้าถึง

- **Vercel:** team `chanaconsultant-gmailcoms-projects` (`vercel login` → deploy ด้วย `--scope`)
- **Google:** Apps Script `USF_AppsScript.gs` + Sheet `1nhIMA...` (แท็บ Sheet1/USF Online/AB_Log) + Script Properties (`LINE_TOKEN`, `GHL_TOKEN`)
- **GHL (Solid):** location `1kjoVEGRirKCa6mGsKU0`
- **Stripe:** บัญชีที่ออกลิงก์ `buy.stripe.com/...` (+ webhook ชี้มา Apps Script)
- **Meta:** Pixel `1846642226577523`
- **LINE:** Chana Bot (token) + กลุ่มทีมงาน `C2ec...`
- **GitHub:** `chanaconsultant-commits` (เจ้าของ repo) · collaborator `@vipography`

> ความลับ (token) ไม่ได้อยู่ใน repo — อยู่ใน Script Properties / `daily_report.py` เท่านั้น
