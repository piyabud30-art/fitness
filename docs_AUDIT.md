# รอบพัฒนาที่ 4 — ย้ายเป็น SQL Server + Node.js
- schema.sql แปลงเป็น T-SQL: ชนิดข้อมูล ชื่อตาราง/คอลัมน์ และ constraint ตรงกับ Data Dictionary v4 (RESTRICT → NO ACTION, Thai_CI_AS เพื่อเก็บภาษาไทยใน VARCHAR)
- เปลี่ยนชั้น API จาก PHP เป็น `server.js` (route เดิม `/api/*.php` หน้าเว็บจึงไม่ต้องแก้)
- รหัสผ่านใช้ scrypt (`hash.js`) แทน `password_hash` ของ PHP
- ตรวจแล้ว: `node --check` ผ่าน
- **ยังไม่ได้ทดสอบกับ SQL Server จริง** (ไม่มี SQL Server และติดตั้ง npm ไม่ได้ในสภาพแวดล้อมที่ตรวจ) — ต้องรัน schema/seed ใน SSMS และ `npm start` เพื่อยืนยัน
