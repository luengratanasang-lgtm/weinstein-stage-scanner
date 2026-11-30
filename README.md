# Stage Scanner

เว็บสแกนหุ้นสหรัฐ (NYSE + Nasdaq) ทุกสุดสัปดาห์ แล้วบอกว่าหุ้นแต่ละตัวอยู่ Stage ไหนตามแนว Stan Weinstein
(*Secrets for Profiting in Bull and Bear Markets*, 1988) ใช้ส่วนตัว ค่าใช้จ่าย 0 บาท

## ทำงานยังไง

1. ทุกเช้าวันเสาร์ (02:00 UTC) GitHub Actions รัน `python -m scanner.run`
2. ดึงรายชื่อหุ้นสามัญจาก Nasdaq Trader symbol directory แล้วดึงราคารายวันย้อนหลัง 4 ปีจาก Yahoo Finance (yfinance)
3. รวมเป็นแท่งรายสัปดาห์ คำนวณ MA30, ความชัน, Mansfield RS เทียบ S&P 500 และกฎ Stage
4. เขียนผลเป็น JSON ใน `web/public/data/` แล้ว build เว็บ Next.js แบบ static และส่งขึ้น Vercel

ข้อมูลไม่ได้ commit เข้า repo สร้างใหม่ทุกสัปดาห์

## กฎ Stage

ตัวเลขทั้งหมดแก้ได้ที่ `scanner/config.py`

| ราคา vs MA30 | MA30 ขึ้น (> +1% ใน 4 สัปดาห์) | MA30 แบน | MA30 ลง (< −1%) |
| --- | --- | --- | --- |
| เหนือ | Stage 2 | 3 ถ้ามาจาก 2, ไม่งั้น 1 | Stage 4 (หมายเหตุ: ยืนเหนือ MA) |
| ใต้ | Stage 2 (หมายเหตุ: หลุด MA) | 3 ถ้ามาจาก 2, ไม่งั้น 1 | Stage 4 |

- Stage ใหม่ต้องเกิดซ้ำ 2 สัปดาห์ติดกันจึงเปลี่ยนป้าย
- **Breakout**: ปิดเหนือ high สูงสุด 26 สัปดาห์ก่อน, เหนือ MA30, MA ไม่ลง, วอลุ่ม ≥ 2 เท่าของเฉลี่ย 4 สัปดาห์, RS > 0 หรือกำลังเพิ่ม → เปลี่ยนเป็น Stage 2 ทันที
- **Breakdown**: ปิดต่ำกว่า low ต่ำสุด 26 สัปดาห์ก่อน, ใต้ MA30, MA ไม่ขึ้น → เปลี่ยนเป็น Stage 4 ทันที
- New high ระหว่างอยู่ Stage 2 และ new low ระหว่างอยู่ Stage 4 ไม่นับเป็นสัญญาณ
- **Mansfield RS** = (ราคาหุ้น ÷ S&P 500) ÷ ค่าเฉลี่ย 52 สัปดาห์ของมันเอง − 1, × 100
- หุ้นที่มีข้อมูลน้อยกว่า 60 สัปดาห์ขึ้นว่า "ข้อมูลไม่พอ"

<<<<<<< HEAD
## ตั้งค่าครั้งแรก (ทำครั้งเดียว)

1. สมัคร [Vercel](https://vercel.com/signup) แพ็ก Hobby (ฟรี)
2. สร้าง token ที่ [vercel.com/account/tokens](https://vercel.com/account/tokens)
3. ใน repo นี้ไปที่ **Settings → Secrets and variables → Actions → New repository secret** ตั้งชื่อ `VERCEL_TOKEN` แล้ววาง token
4. ไปที่แท็บ **Actions → Weekly scan → Run workflow** เพื่อรันครั้งแรก (ทั้งตลาดใช้เวลาราว 20–40 นาที)
5. รอบแรก Vercel จะสร้างโปรเจกต์ชื่อ `stage-scanner` ให้เอง ลิงก์เว็บอยู่ใน log ของขั้น "Deploy to Vercel" และในหน้า Vercel dashboard

ถ้ายังไม่ตั้ง `VERCEL_TOKEN` งานจะเก็บเว็บที่ build แล้วเป็นไฟล์ `site` ให้ดาวน์โหลดจากหน้า run แทน
=======
## เว็บอยู่ที่ไหน

เว็บขึ้นที่ GitHub Pages: https://luengratanasang-lgtm.github.io/weinstein-stage-scanner/

งาน "Weekly scan" เลือกที่ส่งเว็บตามลำดับนี้

1. ถ้ามี secret `VERCEL_TOKEN` ส่งขึ้น Vercel (โปรเจกต์ชื่อ `stage-scanner`)
2. ถ้าเปิด GitHub Pages ไว้ (Settings → Pages → Source: GitHub Actions) ส่งขึ้น Pages
3. ถ้าไม่มีทั้งสองอย่าง เก็บเว็บที่ build แล้วเป็นไฟล์ `site` ให้ดาวน์โหลดจากหน้า run

อยากอัปเดตก่อนวันเสาร์: แท็บ **Actions → Weekly scan → Run workflow** (ทั้งตลาดใช้เวลาราว 20–40 นาที)
>>>>>>> origin/main

## รันบนเครื่องตัวเอง

```bash
pip install -r requirements.txt
python -m pytest -q

# ข้อมูลจริง 50 ตัวแรก (ต้องต่อเน็ตถึง Yahoo และ nasdaqtrader.com)
python -m scanner.run --out web/public/data --limit 50
# หรือข้อมูลสมมติ ไม่ต้องต่อเน็ต
python scripts/make_sample_data.py --out web/public/data

cd web && npm install && npm run dev   # http://localhost:3000
```

`python scripts/check_examples.py` พิมพ์ Stage ที่กฎให้กับหุ้นดังบางตัวในช่วงเวลาที่รู้กันว่าเป็นขาขึ้นหรือขาลง ใช้ไว้ตรวจกฎด้วยตา

## ข้อจำกัด

- yfinance ไม่ใช่ API ทางการของ Yahoo อาจโดนจำกัดความถี่หรือเลิกใช้งานได้ ใช้ส่วนตัวเท่านั้น
<<<<<<< HEAD
- เว็บบน Vercel เป็นลิงก์สาธารณะ ใครมีลิงก์ก็เปิดได้ (ไม่มี login)
=======
- เว็บเป็นลิงก์สาธารณะ ใครมีลิงก์ก็เปิดได้ (ไม่มี login)
>>>>>>> origin/main
- ยังไม่มีกลุ่มอุตสาหกรรมรายตัว หน้า "ภาพรวมตลาด" ใช้ sector ETF 11 กลุ่มแทน
