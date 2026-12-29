# USF Seminar — Handoff (เอกสารส่งมอบงาน)

> อัปเดต: 29 ธ.ค. 2026 · โปรเจกต์: หน้าขายสัมมนา **Ultimate Success Formula Seminar** ของ Chana Consultant
> งานสัมมนาสด: **อาทิตย์ 24 ม.ค. 2570 (2027)** · 13.00–18.00 น. · Grande Centre Point Ploenchit · จำกัด 82 ที่นั่ง

เอกสารนี้สรุปทุกอย่างที่ต้องรู้เพื่อดูแล/แก้ไข/deploy โปรเจกต์ต่อ

---

## 1. หน้าเว็บ & ลิงก์

ทุกหน้าโฮสต์บน **Vercel** โดเมน **`usfseminar.chanaconsultant.com`**

| ลิงก์ | ไฟล์ต้นฉบับ | คืออะไร |
|---|---|---|
| `/` | `src/variants/a-stage.html` | หน้าหลัก สัมมนาสด (navy เข้ม · VSL · ฟอร์มลงทะเบียน 2 คอลัมน์) — **หน้าโปรดักชัน** |
| `/b` | `src/variants/b-topform.html` | เหมือน a-stage แต่ย้ายฟอร์มขึ้นมาใต้หัวข้อฮีโร่ (เหนือวิดีโอ) |
| `/c` | `src/variants/a-ads.html` | หน้า **ยิง Ads** (เลียนแบบการจัดเรียง usf.chanaconsultant.com + CI เรา · ปุ่มเขียว · ลิงก์ Stripe ตรง ไม่มีฟอร์ม) |
| `/online` | `src/variants/usf-online.html` | **คลาสออนไลน์ฟรี** (STATE A ลงทะเบียนฟรี) + หน้าขอบคุณ = อัพเซลล์ onsite (STATE B) · ฟอร์ม 2 คอลัมน์ |
| `/thankyou` | `src/thankyou.html` | หน้าขอบคุณหลังชำระเงิน |

**ลิงก์ย่อ UTM** (ตั้งใน `vercel.json`):
- `/lineoa` → `/online` (utm lineoa)
- `/meetc` → `/online` (utm meetc)
- `/exbank` → `/` (utm group exbank — ส่งกลุ่มนักเรียนเก่า)
- `/online/exbank` → `/online` (utm group exbank)

> `cleanUrls: true` → ไฟล์ `a.html` เปิดที่ `/a` (ตัด `.html`)

---

## 2. Hosting & วิธี Deploy

- **Vercel project:** `usf-seminar` · **scope/team:** `chanaconsultant-gmailcoms-projects` · **plan: Hobby (ฟรี)** ⚠️ ดู §7
- **Build:** `python3 build/assemble.py` (ใช้ Python standard library ล้วน) → ได้
  - `dist/preview/<name>.html` (ไฟล์ HTML สมบูรณ์ ฝัง asset เป็น base64 — เปิดดูในเบราว์เซอร์ได้เลย)
  - `dist/variants/<name>-paste.txt` (สำหรับวางใน Solid/GHL ถ้าจะใช้)
- สำเร็จเมื่อขึ้นบรรทัด `OK ->` ต่อหนึ่งหน้า

### ขั้นตอน deploy (ทำซ้ำได้จาก repo)
> ⚠️ โฟลเดอร์ deploy เดิมอยู่ใน `/private/tmp/.../scratchpad/usf-deploy` ซึ่ง **เป็นที่ชั่วคราว (หายได้เมื่อรีบูต)** — ด้านล่างคือวิธีสร้างใหม่จาก repo

```bash
python3 build/assemble.py
mkdir -p ~/usf-deploy && cd ~/usf-deploy
cp /path/to/repo/dist/preview/a-stage.html   index.html
cp /path/to/repo/dist/preview/b-topform.html b.html
cp /path/to/repo/dist/preview/a-ads.html     c.html
cp /path/to/repo/dist/preview/usf-online.html online.html
cp /path/to/repo/dist/preview/thankyou.html  thankyou.html
# วิดีโอ (อ้างโดย URL ไม่ได้ฝัง base64) — ต้องมีในโฟลเดอร์ deploy:
#   usf-video.mp4 (ข้อความไบรอัน ~11MB) · vsl-losttime.mp4 (VSL ~22MB)
# + vercel.json (เนื้อหาใน §1)
vercel deploy --prod --yes --scope chanaconsultant-gmailcoms-projects
```

---

## 3. Backend (ลงทะเบียน → ชีท → GHL → Stripe)

### Apps Script — `src/USF_AppsScript.gs`
Web app endpoint (ตั้งใน `_core.js`, `salespage.html`, `usf-online.html`):
`USF_ENDPOINT = https://script.google.com/macros/s/AKfycbyWmD872kzMfnkxRUY3xRnJ_nZPCk2P3I8dXjlpWiufrw3AKSkWRnEhHUNw0_iLSPrI/exec`

- **Google Sheet:** `1nhIMA-T-dMvl6KcChA3l7ZE9CRyWi8eE62nNLY9e3xg`
  - แท็บ `Sheet1` = คนจ่ายเงิน/onsite ทั้งหมด (a-stage + usf_meetc) + Stripe webhook มาร์คที่นี่
  - แท็บ `USF Online` = ลงทะเบียนคลาสออนไลน์ฟรี (usf_online)
- **GHL (Solid):** location `1kjoVEGRirKCa6mGsKU0` · แท็ก: `usf` / `usf_online` / `usf_meetc` (+ `cf_usf`, `usf_ads`)
- **ความลับ (ต้องตั้งใน Script Properties — ห้าม hardcode เพราะ repo public):**
  - `LINE_TOKEN` = channel access token ของ Chana Bot (ค่าเดียวกับใน `daily_report.py`)
  - `GHL_TOKEN` = token ของ GHL
  - (`GHL_LOCATION_ID` override ได้)
- **แจ้งเตือน LINE กลุ่มทีมงาน** `C2ec5787146627cdb4f529ee8698adedd` เมื่อมีคนลงทะเบียน/จ่ายสำเร็จ (ถ้าไม่ตั้ง `LINE_TOKEN` จะข้ามเงียบๆ ไม่ error)
- **ติดโค้ด Apps Script ต้อง Deploy ใหม่ทุกครั้ง** (New deployment / หรือ manage deployment) ไม่งั้นโค้ดเก่ายังทำงาน

### ราคา & โค้ด (ใน `src/variants/_core.js` — ต้องตรงกับ `src/salespage.html`)
| tier | ราคา (novat) | Stripe link |
|---|---|---|
| full | 9,950 | `buy.stripe.com/6oU5kCcCv5NJ2cE6f0g360D` |
| promo | 4,950 | `buy.stripe.com/9B6aEW6e70tp7wY6f0g360C` |
| special | 5,950 | `buy.stripe.com/28E00i31Vdgb3gIavgg360F` |

(แต่ละ tier มีลิงก์ vat แยกด้วย — ดูใน `_core.js`)

**โค้ด (`USF_CODES`):** `CHANA`/`FAI` = ฟรี · `CHANA50%`/`FAI50%`/`GAM50%`/`PINK50%`/`MEETC` = promo (4,950) · `GIFT` = special (5,950)
**โค้ดฟรีใน Apps Script (`FREE_CODES`):** `CHANA`, `FAI` — ต้องตรงกับฝั่งหน้าเว็บ

### Meta Pixel
- Pixel ID **`1846642226577523`** (ทุกหน้า)
- **ปุ่ม CTA ทุกปุ่มยิง `InitiateCheckout`** (value 4,950 · THB) เพื่อให้ Meta Ads หา qualified action · ปุ่มจ่ายเงินจริงยิงด้วยยอดจริงจาก `_core.js`

---

## 4. โครงสร้างโปรเจกต์ & การแก้ไข

- `src/variants/_data.js` — ข้อความร่วม (pains / who / FAQ / lessons) ของ a/b/c
- `src/variants/_core.js` — logic ร่วม (countdown, ลงทะเบียน, Stripe, pixel, ราคา/โค้ด)
- `src/variants/_base.html` — CSS ร่วม (รวม CSS ฟอร์ม 2 คอลัมน์: `.formbox-2col`, `.uf-2col`, `.uf-head`, `.uf-pay`)
- `src/variants/_form.html` — ฟอร์มลงทะเบียนร่วม (a-stage + b-topform) — **แก้ที่นี่ = เปลี่ยนทั้ง `/` และ `/b`**
- ไฟล์ขึ้นต้น `_` = partial ดึงด้วย `<!--@include _x.html-->` / `/*@include _x.js*/`
- บรรทัด `<!--@media ...-->` บนหัวไฟล์ = คีย์ asset ที่ build จะฝัง base64 (`assets/<key>.jpg` / `assets/clips/<key>.mp4`)
- บรรทัด `<!--@seo title="..." desc="...-->` = meta title/description (ถ้าไม่มี build จะใช้ `USF · <ชื่อไฟล์>`)
  - **ความยาวที่พอดี: title ≤60 · desc ≤155 ตัวอักษร** (ยาวกว่าโดนตัด `…`)
- CSS scope: `.usf.va` (a-stage/b), `.usf.vo` (online), `.usf.vad` (a-ads) — อยู่ในกรอบของตัวเอง
- คำไทยห้ามตัดกลางคำใส่ `<span class="ph">`
- **ทุกครั้งที่แก้ ต้อง build ใหม่** แล้ว copy ไป deploy

> รายละเอียดเพิ่มเติม: `README.md` (backend/Stripe/thank-you) และ `AGENTS.md` (เวอร์ชัน/วิธี preview)

---

## 5. GitHub

- repo โปรเจกต์หลัก (origin เดิม): `suphanidachan-jpg/usf-seminar` (public)
- **repo ส่งมอบใหม่:** `chanaconsultant-commits/usf-updated` (public)
  - โค้ด+ประวัติทั้งหมด push แล้วที่ **branch `import-usf`** (commit `c21e1e7`)
  - ⚠️ **default branch ยังเป็น `main`** (มีแค่ README เปล่าตอนสร้าง repo) — ดู §7 ข้อค้าง
- บัญชี gh ที่มีในเครื่อง: `suphanidachan-jpg` (origin), `chanaconsultant-commits` (เจ้าของ repo ใหม่), `sphndchn`

---

## 6. วิดีโอ

- หน้าเว็บอ้างวิดีโอ 2 ตัว (ไม่ได้ฝัง base64 — วางเป็นไฟล์ในโฟลเดอร์ deploy):
  - `usf-video.mp4` (~11MB) ข้อความไบรอัน — ใช้ที่ `/online`
  - `vsl-losttime.mp4` (~22MB) VSL — ใช้ที่ `/c` และ `/online` (upsell)
- **ต้นฉบับคุณภาพเต็ม** (อยู่ใน Downloads เครื่องเจ้าของ):
  - `VSL 1 - Lost Time - Cut2.mp4` (~281MB)
  - `USF edit.mp4` (~31MB)

---

## 7. งานค้าง / ข้อควรทำต่อ (TODO)

1. **GitHub default branch** — เลือกทำให้ repo ใหม่โชว์โปรเจกต์:
   - A) เปลี่ยน default branch เป็น `import-usf` (ไม่ทำลายอะไร) **หรือ**
   - B) force-push ทับ `main` ด้วยโปรเจกต์ (สะอาด branch เดียว · ต้องกดอนุมัติเพราะเขียนทับ)
2. **ย้ายวิดีโอออกจาก Vercel → YouTube unlisted** — ลดภาระ bandwidth (Hobby จำกัด 100GB/เดือน · วิดีโอ 22–33MB ยิงแอดคนเข้าเยอะกินเร็ว) แล้วฝัง iframe แทน (จะเปลี่ยน UX ปุ่มเปิดเสียงเดิม)
3. **Vercel plan** — Hobby = ToS สำหรับ non-commercial · หน้าขายบัตร = เชิงพาณิชย์ → ควรพิจารณา **Pro ($20/เดือน)** (กัน ToS + bandwidth หมดกลางแคมเปญ)
4. **โฟลเดอร์ deploy อยู่ใน temp** — ควรย้าย `vercel.json` + ขั้นตอน deploy เข้ามาใน repo ให้ reproduce ได้ (ดู §2)
5. **ซิงก์ราคา/โค้ด 2 ที่** — `_core.js` และ `salespage.html` ต้องตรงกันเสมอ (แก้พร้อมกัน แล้ว build)

---

## 8. สิ่งที่คนรับช่วงต้องมีสิทธิ์เข้าถึง

- Vercel: สิทธิ์ team `chanaconsultant-gmailcoms-projects` (รัน `vercel login` แล้ว deploy ด้วย `--scope`)
- Google: สิทธิ์แก้ Apps Script `USF_AppsScript.gs` + Google Sheet `1nhIMA...` + ตั้ง Script Properties (`LINE_TOKEN`, `GHL_TOKEN`)
- GHL (Solid): location `1kjoVEGRirKCa6mGsKU0`
- Stripe: บัญชีที่ออกลิงก์ `buy.stripe.com/...` (+ webhook ชี้มา Apps Script)
- Meta: Pixel `1846642226577523`
- LINE: Chana Bot (token) + กลุ่มทีมงาน `C2ec...`
- GitHub: บัญชี `chanaconsultant-commits` (เจ้าของ repo ใหม่)

> ความลับ (token ต่างๆ) ไม่ได้อยู่ใน repo — อยู่ใน Script Properties / `daily_report.py` เท่านั้น
