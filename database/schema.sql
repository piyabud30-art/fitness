/* Fitness Management System — SQL Server (T-SQL) | ตรงกับ Data_Dictionary_Detailed_v4 (8 ตาราง / 47 คอลัมน์)
   รันทั้งไฟล์ใน SSMS (Execute / F5) — ใช้กับฐานข้อมูลทดสอบ: ไฟล์นี้ลบตารางเดิมแล้วสร้างใหม่
   Collation Thai_CI_AS ทำให้ VARCHAR เก็บภาษาไทยได้ (ชนิดข้อมูลยังเป็น VARCHAR/CHAR ตาม Dictionary) */
IF DB_ID('fitness_management') IS NULL CREATE DATABASE fitness_management COLLATE Thai_CI_AS;
GO
USE fitness_management;
GO
DROP TABLE IF EXISTS CHECK_IN;
DROP TABLE IF EXISTS CLASS_BOOKING;
DROP TABLE IF EXISTS SUBSCRIPTION;
DROP TABLE IF EXISTS CLASS_SCHEDULE;
DROP TABLE IF EXISTS MEMBER;
DROP TABLE IF EXISTS TRAINER;
DROP TABLE IF EXISTS MEMBERSHIP_PLAN;
DROP TABLE IF EXISTS ADMIN;
GO
CREATE TABLE ADMIN (
  admin_id CHAR(4) NOT NULL PRIMARY KEY,
  first_name VARCHAR(50) NOT NULL, last_name VARCHAR(50) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE, password VARCHAR(255) NOT NULL);
CREATE TABLE MEMBER (
  member_id CHAR(6) NOT NULL PRIMARY KEY,
  first_name VARCHAR(50) NOT NULL, last_name VARCHAR(50) NOT NULL,
  phone CHAR(10) NOT NULL, email VARCHAR(100) NOT NULL UNIQUE,
  birth_date DATE NOT NULL, join_date DATE NOT NULL, password VARCHAR(255) NOT NULL,
  admin_id CHAR(4) NULL,                                           -- R5 REGISTERS (Partial): สมัครเอง = NULL
  CONSTRAINT fk_member_admin FOREIGN KEY (admin_id) REFERENCES ADMIN(admin_id) ON DELETE SET NULL);
CREATE TABLE MEMBERSHIP_PLAN (
  plan_id CHAR(4) NOT NULL PRIMARY KEY, plan_name VARCHAR(50) NOT NULL UNIQUE,
  duration_months INT NOT NULL CHECK (duration_months BETWEEN 1 AND 99),
  price DECIMAL(8,2) NOT NULL CHECK (price >= 0));
CREATE TABLE TRAINER (
  trainer_id CHAR(4) NOT NULL PRIMARY KEY,
  first_name VARCHAR(50) NOT NULL, last_name VARCHAR(50) NOT NULL,
  phone CHAR(10) NOT NULL, specialty VARCHAR(50) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE, password VARCHAR(255) NOT NULL);
CREATE TABLE CLASS_SCHEDULE (
  schedule_id CHAR(6) NOT NULL PRIMARY KEY, class_name VARCHAR(50) NOT NULL, class_date DATE NOT NULL,
  start_time TIME(0) NOT NULL, end_time TIME(0) NOT NULL, room VARCHAR(20) NOT NULL,
  max_seats INT NOT NULL CHECK (max_seats BETWEEN 1 AND 999),
  trainer_id CHAR(4) NOT NULL,                                     -- R2 TEACHES (Total): NOT NULL
  CONSTRAINT fk_schedule_trainer FOREIGN KEY (trainer_id) REFERENCES TRAINER(trainer_id) ON DELETE NO ACTION,
  CONSTRAINT ck_time CHECK (end_time > start_time));               -- BR-3
CREATE TABLE SUBSCRIPTION (                                        -- R1 SUBSCRIBES (M:N)
  member_id CHAR(6) NOT NULL, plan_id CHAR(4) NOT NULL, start_date DATE NOT NULL, end_date DATE NOT NULL,
  payment_method VARCHAR(15) NOT NULL, amount_paid DECIMAL(8,2) NOT NULL CHECK (amount_paid >= 0), payment_date DATE NOT NULL,
  CONSTRAINT pk_subscription PRIMARY KEY (member_id, plan_id, start_date),
  CONSTRAINT fk_sub_member FOREIGN KEY (member_id) REFERENCES MEMBER(member_id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_plan FOREIGN KEY (plan_id) REFERENCES MEMBERSHIP_PLAN(plan_id) ON DELETE NO ACTION,
  CONSTRAINT ck_sub_dates CHECK (end_date >= start_date),          -- BR-4
  CONSTRAINT ck_sub_method CHECK (payment_method IN ('CASH','TRANSFER','CREDIT_CARD','PROMPTPAY')));  -- BR-15
CREATE TABLE CLASS_BOOKING (                                       -- R3 BOOKS (M:N)
  member_id CHAR(6) NOT NULL, schedule_id CHAR(6) NOT NULL, booking_datetime DATETIME NOT NULL, booking_status VARCHAR(10) NOT NULL,
  CONSTRAINT pk_booking PRIMARY KEY (member_id, schedule_id),
  CONSTRAINT fk_book_member FOREIGN KEY (member_id) REFERENCES MEMBER(member_id) ON DELETE CASCADE,
  CONSTRAINT fk_book_schedule FOREIGN KEY (schedule_id) REFERENCES CLASS_SCHEDULE(schedule_id) ON DELETE NO ACTION,
  CONSTRAINT ck_book_status CHECK (booking_status IN ('BOOKED','CANCELLED','ATTENDED','NO_SHOW')));   -- BR-5
CREATE TABLE CHECK_IN (                                            -- Weak entity ของ MEMBER (R4 HAS_CHECK_IN)
  member_id CHAR(6) NOT NULL, check_in_no INT NOT NULL CHECK (check_in_no >= 1), check_in_time DATETIME NOT NULL,
  CONSTRAINT pk_checkin PRIMARY KEY (member_id, check_in_no),
  CONSTRAINT fk_checkin_member FOREIGN KEY (member_id) REFERENCES MEMBER(member_id) ON DELETE CASCADE);
GO
INSERT INTO MEMBERSHIP_PLAN(plan_id,plan_name,duration_months,price) VALUES
 ('P001','Monthly',1,1200.00),('P002','Quarterly',3,3200.00),('P003','Annual',12,11000.00);
GO
