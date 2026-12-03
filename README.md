# Fitness Management System (v4 — SQL Server + Node.js)

ตรงกับ `Data_Dictionary_Detailed_v4.xlsx` (8 ตาราง / 47 คอลัมน์) และ ER Diagram — ฐานข้อมูลคือ **SQL Server (จัดการด้วย SSMS)**, เว็บรันด้วย **Node.js** ผ่าน VS Code

> หน้าเว็บคุยกับฐานข้อมูลโดยตรงไม่ได้ จึงมีโปรแกรมเล็กๆ (`server.js`) คั่นกลาง ต้องติดตั้ง **Node.js (LTS)** เพิ่ม 1 ตัว

## ขั้นตอน
1. **SSMS**: เชื่อมต่อ SQL Server → เปิดไฟล์ `database/schema.sql` → กด Execute (F5) → ต้องเห็นฐานข้อมูล `fitness_management` พร้อม 8 ตาราง
2. **SSMS**: เปิด `database/create_login.sql` → Execute (สร้างผู้ใช้ `fitness_app` ให้เว็บใช้)
3. **SSMS** (ไม่บังคับ): เปิด `database/seed.sql` → Execute เพื่อใส่ข้อมูลตัวอย่าง
4. **VS Code**: File → Open Folder → เลือกโฟลเดอร์โปรเจกต์ → เปิด Terminal (Ctrl+`)
5. พิมพ์ `npm install` (ครั้งแรกครั้งเดียว) แล้วพิมพ์ `npm start`
6. เปิดเบราว์เซอร์ `http://localhost:8000/pages/login/login.html`

บัญชีทดสอบจาก seed: `admin / admin1234`, `trainer1 / trainer1234`, `somsri@example.com / member1234` (เลือกบทบาทให้ตรงตอน login)

## ถ้าเชื่อมต่อไม่ได้
- ข้อมูลเชื่อมต่ออยู่ใน `db.config.json` (server, port, user, password)
- เปิด **SQL Server Authentication**: SSMS → คลิกขวาที่ Server → Properties → Security → *SQL Server and Windows Authentication mode* → restart SQL Server service
- เปิด **TCP/IP**: SQL Server Configuration Manager → SQL Server Network Configuration → Protocols → TCP/IP = Enabled → restart service (ปกติพอร์ต 1433; ถ้าเป็น SQLEXPRESS ให้ตั้งพอร์ตคงที่ใน TCP/IP Properties แล้วใส่ใน `db.config.json`)

## แก้ไขรหัสผ่าน / เพิ่มแอดมิน
รหัสผ่านเก็บเป็น hash: รัน `node hash.js รหัสผ่าน` แล้วนำค่าที่ได้ไปใส่ในคอลัมน์ `password` ของตาราง ADMIN ด้วย SQL

## แผนที่หน้า
P1 `class-schedule/weekly-schedule` (ปุ่มจอง/ยกเลิก) · P2 `member/profile` · P3 `member/checkin` (ไม่ต้องล็อกอิน) · P4 `trainer/class-report` · P5 `admin/member-management` · P6 `membership/subscription` · P7 `membership/plan-management` · P8 `admin/trainer-management` · P9 `admin/class-management` · P10 `admin/booking-checkin` · P11 `login/login` · P12 `admin/dashboard` · สมัครสมาชิก `register/register`

## กฎธุรกิจที่บังคับ
BR-1 ที่นั่ง (ล็อกแถวด้วย UPDLOCK/HOLDLOCK) · BR-3/4/5/15 ด้วย CHECK ใน schema · BR-6/16 สร้าง MEMBER+SUBSCRIPTION+ชำระเงินใน transaction เดียว · BR-8 เช็คอิน · BR-10 `admin_id` · BR-12/13 จองได้เฉพาะแพ็กเกจครอบคลุมวันเรียนและรอบที่ยังไม่เริ่ม · BR-14 ไม่ส่ง password ออกหน้าจอ
