# Deploy & A/B split

โฟลเดอร์นี้ทำให้ deploy **reproduce ได้จาก repo** (ไม่ต้องกลัวโฟลเดอร์ temp หาย)

## ไฟล์
- `middleware.js` — Vercel Edge Middleware ทำ **A/B split ที่หน้า `/`**
- `vercel.json` — `cleanUrls` + redirect ลิงก์ย่อ UTM (`/lineoa` `/meetc` `/exbank` `/online/exbank`)
- `assets/usf-video.mp4`, `assets/vsl-losttime.mp4` — วิดีโอ compressed ที่หน้าเว็บอ้างโดย URL (เก็บไว้กันหาย)
- `build-deploy.sh` — ประกอบโฟลเดอร์ deploy ทั้งหมด

## วิธี deploy
```bash
bash deploy/build-deploy.sh            # ประกอบไป .deploy-out/
cd .deploy-out && vercel deploy --prod --yes --scope chanaconsultant-gmailcoms-projects
```

## A/B split ทำงานยังไง (`middleware.js`)
- ทำงานเฉพาะ path `/` (matcher)
- คนเข้าใหม่ (ไม่มี cookie `usf_ab`) → สุ่ม 50/50 เป็น `A` หรือ `B` แล้วตั้ง cookie อายุ 30 วัน
- `A` → เสิร์ฟ `index.html` (a-stage, ฟอร์มล่าง) ตามปกติ
- `B` → **rewrite** ไป `/b` (b-topform, ฟอร์มใต้หัวข้อ) — **URL ยังเป็น `/`**
- คนเดิมเห็นหน้าเดิมเสมอ (sticky ตาม cookie) → ผล A/B แม่น

### วัดผล A/B
ปุ่ม CTA ยิง Pixel `InitiateCheckout` แยก `content_name`:
- หน้า A = `USF Seminar a-stage`
- หน้า B = `USF Seminar b-topform`
→ เทียบใน Meta Events Manager ได้ว่าหน้าไหนคนกดจองมากกว่า

## เพิ่มหน้า C (3-way split) ทำยังไง
1. ทำหน้าใหม่ → build → ได้ไฟล์ เช่น `d.html` ใน deploy
2. แก้ `middleware.js`: สุ่ม 3 ทาง เช่น
   ```js
   const r = Math.random();
   bucket = r < 1/3 ? 'A' : r < 2/3 ? 'B' : 'C';
   // A → next() , B → rewrite /b , C → rewrite /d
   ```
3. ตั้ง `content_name` ของหน้าใหม่ให้ต่าง เพื่อแยกวัดผล
