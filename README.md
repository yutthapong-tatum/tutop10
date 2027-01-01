# Study PDF Web Portal (Next.js + Google Drive + PDF.js)

Web Portal แบบ **Split Workspace (สไตล์ Notion)** สำหรับรวบรวมบทเรียน PDF จาก Google Drive ให้เปิดอ่านบนเว็บได้ทันทีโดยไม่ต้องดาวน์โหลด และไม่ต้องล็อกอิน

## ฟีเจอร์หลัก
- **Auto-sync จาก Google Drive**: จัดโฟลเดอร์เป็น `วิชา > บท/เรื่อง > สรุป|แบบฝึกหัด|ข้อสอบ > ไฟล์.pdf` เว็บจะดึงรายการให้อัตโนมัติ (มี Cache 60 วินาที + ปุ่ม Sync ทันที)
- **Custom PDF.js Reader**: เปิดอ่าน PDF บนหน้าเว็บผ่าน Proxy API (ซ่อนปุ่มดาวน์โหลด, ซูมได้, เลื่อนหน้าได้, ใช้ได้ทั้งคอม/iPad/มือถือ)
- **ค้นหา & กรองไว**: Search แบบ Real-time (`⌘K` / `Ctrl+K`), กรองตามวิชา/บท/ประเภท (`สรุป`, `แบบฝึกหัด`, `ข้อสอบ`)
- **Bookmark & สถานะอ่านแล้ว**: บันทึกไว้ใน `localStorage` ของเบราว์เซอร์ผู้ใช้แต่ละคน
- **Shareable Links**: คัดลอกลิงก์ `/lesson/[id]` ส่งให้เพื่อนหรือนักเรียนเปิดตรงไปยังบทเรียนนั้นทันที
- **Demo Mode (Mock Data)**: เปิดใช้งานได้ทันทีแม้ยังไม่ได้ต่อ Google Drive

---

## วิธีรันทดสอบบนเครื่อง (Demo Mode)
```bash
npm install
npm run dev
```
เปิดเบราว์เซอร์ไปที่ `http://localhost:3000` (จะแสดงข้อมูลตัวอย่างพร้อม PDF จำลอง 3 หน้าให้ลองกดอ่านได้จริง)

---

## วิธีเชื่อมต่อ Google Drive จริง

### 1. จัดโครงสร้างโฟลเดอร์ใน Google Drive
สร้างโฟลเดอร์หลัก 1 โฟลเดอร์ (เช่น `MyStudyPortal`) แล้วจัดข้างในแบบนี้:
```text
MyStudyPortal/                <-- นำ Folder ID ของโฟลเดอร์นี้ไปใส่ใน .env.local
├── คณิตศาสตร์/
│   ├── บทที่ 1 แคลคูลัส/
│   │   ├── สรุป/
│   │   │   └── ลิมิตและความต่อเนื่อง.pdf
│   │   └── แบบฝึกหัด/
│   │       └── โจทย์อนุพันธ์.pdf
│   └── ข้อสอบ/
│       └── แนวข้อสอบกลางภาค.pdf
└── ฟิสิกส์/
    └── ...
```
> **หมายเหตุ:** ระบบใช้ชื่อโฟลเดอร์ย่อยที่ชื่อตรงกับ `สรุป`, `แบบฝึกหัด`, `ข้อสอบ` เพื่อแยกประเภทเอกสารบนหน้าเว็บ

### 2. สร้าง Google Service Account
1. เข้า [Google Cloud Console](https://console.cloud.google.com/) → สร้าง Project ใหม่
2. เปิดใช้งาน **Google Drive API** (APIs & Services → Library → ค้นหา `Google Drive API` → Enable)
3. ไปที่ **IAM & Admin → Service Accounts** → Create Service Account (ตั้งชื่ออะไรก็ได้)
4. กดเข้าไปที่ Service Account นั้น → แท็บ **Keys** → **Add Key → Create new key → JSON** (จะได้ไฟล์ `.json`)
5. **สำคัญ:** นำอีเมลของ Service Account (เช่น `xxx@project.iam.gserviceaccount.com`) ไปกด **Share (แชร์)** ให้โฟลเดอร์หลัก `MyStudyPortal` ใน Google Drive โดยตั้งสิทธิ์เป็น **Viewer (ผู้มีสิทธิ์อ่าน)** (ไม่ต้องเปิดโฟลเดอร์เป็นสาธารณะ)

### 3. ตั้งค่า `.env.local`
คัดลอก `.env.example` เป็น `.env.local` แล้วใส่ค่า:
```env
GOOGLE_DRIVE_ROOT_FOLDER_ID=1AbC...FolderIDจากURLของGoogleDrive
GOOGLE_CLIENT_EMAIL=xxx@project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```
*(หรือใส่ `GOOGLE_SERVICE_ACCOUNT_JSON` เป็น JSON ทั้งก้อนในบรรทัดเดียวก็ได้)*

---

## วิธี Deploy ขึ้น Vercel
1. Push โค้ดขึ้น GitHub
2. Import โปรเจกต์ใน [Vercel](https://vercel.com/)
3. ใส่ Environment Variables (`GOOGLE_DRIVE_ROOT_FOLDER_ID`, `GOOGLE_CLIENT_EMAIL`, `GOOGLE_PRIVATE_KEY`) ในหน้า Settings → Environment Variables ของ Vercel
4. กด **Deploy** ได้เลยครับ
