/* รันใน SSMS หลัง schema.sql — สร้างผู้ใช้ SQL สำหรับให้เว็บเชื่อมต่อ (ตรงกับ db.config.json)
   ต้องเปิด SQL Server Authentication (Mixed Mode) และ TCP/IP ไว้ก่อน (ดู README) */
USE master;
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = 'fitness_app')
  CREATE LOGIN fitness_app WITH PASSWORD = 'Fitness#12345', CHECK_POLICY = OFF;
GO
USE fitness_management;
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = 'fitness_app')
  CREATE USER fitness_app FOR LOGIN fitness_app;
ALTER ROLE db_owner ADD MEMBER fitness_app;
GO
