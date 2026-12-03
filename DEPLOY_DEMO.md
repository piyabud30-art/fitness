# โหมดเดโม (ไม่ใช้ SQL Server)

- `server-demo.js` เก็บข้อมูลในหน่วยความจำ ใช้ route/JSON เหมือน `server.js` เดิม แต่ไม่ต้องมี SQL Server และไม่ต้อง `npm install`
- รันในเครื่อง: `node server-demo.js` แล้วเปิด http://localhost:8000/pages/login/login.html
- ข้อมูลที่สมัคร/เพิ่มใหม่จะหายเมื่อเซิร์ฟเวอร์รีสตาร์ท (Render ฟรีจะหลับเมื่อไม่มีคนใช้ ~15 นาที) — ข้อมูลตั้งต้นจะกลับมา
- บัญชีทดสอบ: admin / admin1234 | trainer1 / trainer1234 | somsri@example.com / member1234
- ใช้ `server.js` + SQL Server ตามเดิมสำหรับเครื่องที่มีฐานข้อมูลจริง (`npm start`)
