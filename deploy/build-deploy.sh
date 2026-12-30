#!/usr/bin/env bash
# ประกอบโฟลเดอร์ deploy ของ USF จาก repo (reproduce ได้ตลอด ไม่ต้องกลัว temp หาย)
# ใช้: bash deploy/build-deploy.sh [OUT_DIR]   แล้วตามด้วยคำสั่ง deploy ที่สคริปต์พิมพ์ให้
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$REPO/.deploy-out}"
SCOPE="chanaconsultant-gmailcoms-projects"

cd "$REPO"
echo "[1/4] build..."
python3 build/assemble.py >/dev/null

echo "[2/4] assemble -> $OUT"
rm -rf "$OUT"; mkdir -p "$OUT/.vercel"
cp dist/preview/a-stage.html    "$OUT/index.html"   # หน้า A  → /
cp dist/preview/b-topform.html  "$OUT/b.html"       # หน้า B  → /b  (และ A/B variant ของ /)
cp dist/preview/a-ads.html      "$OUT/c.html"       # Ads     → /c
cp dist/preview/usf-online.html "$OUT/online.html"  # ออนไลน์ → /online
cp dist/preview/thankyou.html   "$OUT/thankyou.html" 2>/dev/null || \
  cp "$REPO/dist/preview/thankyou.html" "$OUT/thankyou.html" 2>/dev/null || true

echo "[3/4] assets (video + config + project link)"
cp deploy/assets/usf-video.mp4    "$OUT/usf-video.mp4"     # วิดีโอข้อความไบรอัน
cp deploy/assets/vsl-losttime.mp4 "$OUT/vsl-losttime.mp4"  # VSL
cp deploy/vercel.json   "$OUT/vercel.json"
cp deploy/middleware.js "$OUT/middleware.js"              # A/B split ที่ /
printf '{"projectId":"prj_s1GoE3qZ8ktNpJU2YRXLVZUbpoL9","orgId":"team_THnTLinkZcYCKhGN27zVntoQ"}\n' \
  > "$OUT/.vercel/project.json"

# thankyou.html ไม่ได้อยู่ใน dist/preview — ดึงจาก live ถ้ายังไม่มี
[ -s "$OUT/thankyou.html" ] || curl -fsS -o "$OUT/thankyou.html" https://usfseminar.chanaconsultant.com/thankyou || true

echo "[4/4] พร้อม deploy"
echo
echo "รัน:  (cd '$OUT' && vercel deploy --prod --yes --scope $SCOPE)"
