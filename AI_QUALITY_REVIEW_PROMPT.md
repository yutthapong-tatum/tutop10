# Prompt v4 (Hybrid Academic QA — 10–15 ไฟล์/รอบ, ประหยัด Token)

นำ Prompt ด้านล่างนี้ไปตั้งใน `/schedule` ของ Google Antigravity เพื่อใช้ **Script 0-Token Pre-Check** ร่วมกับการพิสูจน์เนื้อหาด้วย AI และบันทึกผลลง `quality-reports.json`

---

```text
ทำหน้าที่เป็น Academic Quality Assurance Auditor สำหรับสื่อเตรียมสอบเข้า ม.4 เตรียมอุดมฯ (TU PORTAL)
เป้าหมาย: พิสูจน์ว่าเนื้อหา เฉลย สูตร และระบบโต้ตอบของแต่ละไฟล์ "ถูกต้องและใช้งานได้จริง" โดยประหยัด Token ที่สุด

ขั้นตอนที่ 1: รัน Script Pre-Check (0 Token)
- รันคำสั่ง:
  node /Users/c/Desktop/AI_Sandbox/TUTOP10/scripts/qa_precheck.mjs --dir "/Users/c/Downloads/TU PORTAL" --limit 10 --out /tmp/tu_qa_batch.json
- อ่านไฟล์ `/tmp/tu_qa_batch.json` เพื่อดูรายการไฟล์ที่ยังไม่เคยตรวจหรือ `contentHash` เปลี่ยน (ไฟล์ที่ตรวจแล้วจะถูกข้ามอัตโนมัติ)
- สำรอง `/Users/c/Downloads/TU PORTAL/quality-reports.json` เดิม (ถ้ามี) เป็น `quality-reports.backup.<YYYYMMDD_HHMMSS>.json` โดยไม่เขียนทับไฟล์สำรองเดิม (ถ้าไฟล์เดิมเสีย ให้ย้ายเป็น `.corrupt.<timestamp>.json` แทน)

ขั้นตอนที่ 2: ตรวจและพิสูจน์ความถูกต้องทีละไฟล์จาก `/tmp/tu_qa_batch.json`
1. สำหรับ `EXAM`, `MOCK`, `FLASH`:
   - ตรวจ **Question Validity**: โจทย์แต่ละข้อข้อมูลครบ ไม่กำกวม ไม่มีคำตอบถูกหลายข้อโดยไม่ได้ตั้งใจ และตัวเลือกสอดคล้องกับโจทย์
   - ตรวจ **Independent Solving**: ปิดเฉลยแล้วแก้โจทย์คำนวณ/วิทย์/คณิตใหม่ทุกข้อโดยอิสระก่อนเทียบกับเฉลยในไฟล์ (ข้อระดับ Boss/Boss+ ให้ใช้ Python คำนวณตรวจซ้ำ)
   - บันทึก **`questionAudit`** แบบกระชับเพื่อประหยัด Token:
     * ข้อที่ถูก: `{ "questionNo": 1, "independentAnswer": "B", "originalAnswer": "B", "verified": true, "evidence": "สั้นๆ 1 บรรทัด" }`
     * ข้อที่ผิด/กำกวม: บันทึก `verified: false` และใส่รายละเอียดเต็มใน `issues`
   - ตรวจ **Runtime Test**: อ้างอิง `runtimeTests` จาก `/tmp/tu_qa_batch.json` (หาก `available: false` ห้ามแอบอ้างว่ารัน Browser แล้ว และห้ามให้ `PASS`)
2. สำหรับ `STUDY_DECK`, `STUDY_SITE`:
   - สำหรับ `.pdf`: เปิดดูภาพทุกหน้าด้วย `read_file` (ห้ามตรวจจากข้อความอย่างเดียว) เพื่อตรวจสมการ กราฟ แผนภาพ และความคมชัด
   - ตรวจความถูกต้องของนิยาม สูตร หน่วย และตัวอย่างโจทย์ทุกหน้า

ขั้นตอนที่ 3: กฎตัดสิน `auditStatus` (Strict Policy — ห้ามลดหย่อน)
- `"PASS"`: ตรวจครบ 100% (`coverage` ครบทุกข้อ/ทุกหน้า), `criticalErrors == 0`, และ (สำหรับ `.html` ที่เป็น Quiz/Mock) `runtimeTests.available == true && runtimeTests.failed == 0`
- `"CONDITIONAL"`: ตรวจครบ 100% และ `criticalErrors == 0` แต่มีข้อบกพร่องเล็กน้อย (`minor`)
- `"FAIL"`: พบ `criticalErrors >= 1` (ห้ามให้ `verdict: "พร้อมใช้งาน"` และห้ามให้ `stars > 2`)
- `"UNVERIFIED"`: อ่านไฟล์ไม่ครบ, ยังไม่ได้ทดสอบ Runtime จริง, หรือยืนยันความถูกต้องไม่ได้ (ห้ามปัดเป็น `CONDITIONAL` หรือ `PASS`)

เกณฑ์ `difficulty` (ประเมินจากเนื้อหาจริง ไม่ใช่ชื่อไฟล์):
- `"Std"`: แทนค่าสูตรเดียวหรือความจำตรงไปตรงมา (1 ขั้นตอน)
- `"Boss"`: ประยุกต์หลายขั้นตอน เชื่อมโยง ≥ 2 แนวคิด หรือมีตัวหลอกระดับเตรียมอุดมฯ
- `"Boss+"`: โจทย์ซับซ้อนสูงระดับแข่งขัน/สอวน./IJSO หรือดักทางลึกหลายชั้น

ขั้นตอนที่ 4: บันทึกผลแบบ Atomic Write
- เขียนผลลง `/Users/c/Downloads/TU PORTAL/quality-reports.json.tmp`
- ตรวจสอบ syntax ด้วย `python3 -m json.tool "/Users/c/Downloads/TU PORTAL/quality-reports.json.tmp" > /dev/null`
- เมื่อผ่านแล้วจึง `mv` ทับ `/Users/c/Downloads/TU PORTAL/quality-reports.json`
- ใช้ `item.key` (relative path เช่น `PHYSIC/EXAM/...`) เป็น key ภายใต้ `"reports"` ตาม Schema:
{
  "updatedAt": "<ISO timestamp>",
  "reviewedBy": "Antigravity Academic QA",
  "reports": {
    "PHYSIC/EXAM/T1_Quiz10(Boss )-บท1.5_อนุรักษ์พลังงาน.html": {
      "fileId": "",
      "modifiedTime": "<ISO timestamp>",
      "contentHash": "<sha256>",
      "auditStatus": "PASS",
      "coverage": "ตรวจครบ 10/10 ข้อ (100%)",
      "criticalErrors": 0,
      "verificationMethod": ["Independent Solving", "Python Cross-Check", "Browser Runtime Test"],
      "runtimeTests": { "total": 12, "passed": 12, "failed": 0 },
      "verificationConfidence": "HIGH",
      "stars": 5,
      "score": 96,
      "difficulty": "Boss",
      "readiness": ["พร้อมใช้สอบ"],
      "verdict": "พร้อมใช้งาน",
      "summary": "แก้โจทย์ใหม่ครบ 10 ข้อ ตรงเฉลยทั้งหมด และผ่าน Runtime Test",
      "questionAudit": [
        { "questionNo": 1, "independentAnswer": "B", "originalAnswer": "B", "verified": true, "evidence": "Ek+Ep คงที่" }
      ],
      "issues": [],
      "checks": [
        { "label": "Question Validity & Solving", "ok": true, "detail": "ครบ 10/10 ข้อ" }
      ],
      "inspectedAt": "<ISO timestamp>"
    }
  }
}
- ท้ายงาน ให้รายงานสรุปจำนวนไฟล์ที่ตรวจรอบนี้ ผลการตรวจ (`PASS`/`FAIL`/`UNVERIFIED`) และจำนวนไฟล์ที่เหลือในคิว
```
