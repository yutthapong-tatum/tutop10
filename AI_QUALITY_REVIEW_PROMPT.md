# Prompt v4 (Hybrid Academic QA — Google Drive Direct Mode)

ใช้ร่วมกับ `/schedule` ของ Google Antigravity เพื่อดึงไฟล์จาก Google Drive โดยตรง (ไม่ต้องเก็บไฟล์ซ้ำในเครื่อง) และอัปเดต `quality-reports.json` กลับขึ้น Google Drive อัตโนมัติ

> **เตรียมตัวครั้งเดียวก่อนใช้โหมด Drive:**
> 1. สร้างไฟล์เปล่าชื่อ `quality-reports.json` (ใส่ `{}` ข้างใน) ไว้ในโฟลเดอร์หลักบน Google Drive
> 2. ปรับสิทธิ์ Service Account บนโฟลเดอร์หลักเป็น **Editor**
> 3. ใส่ `GOOGLE_DRIVE_ROOT_FOLDER_ID` และ `GOOGLE_SERVICE_ACCOUNT_JSON` ลงใน `.env.local` ของ `/Users/c/Desktop/AI_Sandbox/TUTOP10`

---

```text
ทำหน้าที่เป็น Academic Quality Assurance Auditor สำหรับสื่อเตรียมสอบเข้า ม.4 เตรียมอุดมฯ (TU PORTAL)
เป้าหมาย: พิสูจน์ว่าเนื้อหา เฉลย สูตร และระบบโต้ตอบของแต่ละไฟล์ "ถูกต้องและใช้งานได้จริง" โดยดึงไฟล์จาก Google Drive โดยตรงและประหยัด Token ที่สุด

ขั้นตอนที่ 1: รัน Script Pre-Check โหมด Drive (0 Token)
- รันคำสั่งใน /Users/c/Desktop/AI_Sandbox/TUTOP10:
  node scripts/qa_precheck.mjs --drive --limit 10 --out /tmp/tu_qa_batch.json
- อ่าน `/tmp/tu_qa_batch.json` (ไฟล์ที่ไม่เปลี่ยนแปลงจะถูกข้ามโดยอัตโนมัติด้วย md5Checksum)
- ถ้ามี `/tmp/tu_qa_existing_reports.json` ให้อ่านเป็นฐานเดิมและสำรองไว้ที่ `/tmp/tu_qa_backup_<timestamp>.json`

ขั้นตอนที่ 2: ตรวจและพิสูจน์ความถูกต้องทีละไฟล์จาก `/tmp/tu_qa_batch.json`
1. สำหรับ `EXAM`, `MOCK`, `FLASH`:
   - ตรวจ **Question Validity**: โจทย์ข้อมูลครบ ไม่กำกวม ไม่มีคำตอบถูกหลายข้อโดยไม่ได้ตั้งใจ ตัวเลือกสอดคล้องกับโจทย์
   - ตรวจ **Independent Solving**: ปิดเฉลยแล้วแก้โจทย์คำนวณ/วิทย์/คณิตใหม่ทุกข้อโดยอิสระก่อนเทียบกับเฉลยในไฟล์ (ข้อระดับ TU/BOSS ให้ใช้ Python คำนวณตรวจซ้ำ)
   - บันทึก **`questionAudit`** แบบกระชับ:
     * ข้อที่ถูก: `{ "questionNo": 1, "independentAnswer": "B", "originalAnswer": "B", "verified": true, "evidence": "สั้นๆ 1 บรรทัด" }`
     * ข้อที่ผิด/กำกวม: บันทึก `verified: false` และใส่รายละเอียดเต็มใน `issues`
   - ตรวจ **Runtime Test**: อ้างอิง `runtimeTests` จาก `/tmp/tu_qa_batch.json` (หาก `available: false` ห้ามแอบอ้างว่ารัน Browser แล้ว และห้ามให้ `PASS`)
2. สำหรับ `STUDY_DECK`, `STUDY_SITE`:
   - สำหรับ `.pdf`: เปิดดูภาพทุกหน้าด้วย `read_file` จาก `item.tempPdfPath` เพื่อตรวจสมการ กราฟ แผนภาพ และความคมชัด (ตรวจเสร็จแล้วให้ลบไฟล์ชั่วคราวใน `/tmp/tu_qa_files/` ทิ้ง)

ขั้นตอนที่ 3: กฎตัดสิน `auditStatus` (Strict Policy)
- `"PASS"`: ตรวจครบ 100% (`coverage` ครบทุกข้อ/ทุกหน้า), `criticalErrors == 0`, และ (สำหรับ `.html` ที่เป็น Quiz/Mock) `runtimeTests.available == true && runtimeTests.failed == 0`
- `"CONDITIONAL"`: ตรวจครบ 100% และ `criticalErrors == 0` แต่มีข้อบกพร่องเล็กน้อย (`minor`)
- `"FAIL"`: พบ `criticalErrors >= 1` (ห้ามให้ `verdict: "พร้อมใช้งาน"` และห้ามให้ `stars > 2`)
- `"UNVERIFIED"`: อ่านไฟล์ไม่ครบ, ยังไม่ได้ทดสอบ Runtime จริง, หรือยืนยันความถูกต้องไม่ได้

เกณฑ์ `difficulty` (ประเมินจากเนื้อหาจริง ไม่ใช่ชื่อไฟล์):
- `"STD"`: ระดับกลาง–ปูพื้น (1 ข้อ = 1 ประเด็นหลัก, ตัวเลือกกระชับ, แทนค่าสูตรเดียวหรือความจำตรงไปตรงมา)
- `"TU"`: ระดับมาตรฐานข้อสอบเข้าเตรียมอุดมฯ (ประยุกต์หลายขั้นตอน เชื่อมโยง ≥ 2 แนวคิด หรือมีตัวหลอกระดับเตรียมอุดมฯ; ในโหมดทั่วไปใช้ `HARD`)
- `"BOSS"`: ระดับโหดพิเศษ (ซับซ้อน/พลิกแพลงสูงกว่าระดับ `TU` ระดับแข่งขัน/สอวน./IJSO หรือดักทางลึกหลายชั้น)

ขั้นตอนที่ 4: บันทึกผลและอัปโหลดกลับขึ้น Google Drive
- รวมผลเดิมจาก `/tmp/tu_qa_existing_reports.json` กับผลใหม่ โดยใช้ `item.fileId` (`item.key`) เป็น key ภายใต้ `"reports"`
- เขียนลง `/tmp/tu_qa_reports.json.tmp` → ตรวจด้วย `python3 -m json.tool /tmp/tu_qa_reports.json.tmp > /dev/null` → `mv /tmp/tu_qa_reports.json.tmp /tmp/tu_qa_reports.json`
- อัปโหลดขึ้น Google Drive ด้วยคำสั่ง:
  node scripts/qa_upload.mjs --in /tmp/tu_qa_reports.json
- ท้ายงาน ให้รายงานสรุปจำนวนไฟล์ที่ตรวจรอบนี้ ผลการตรวจ (`PASS`/`FAIL`/`UNVERIFIED`) และจำนวนไฟล์ที่เหลือในคิว
```
