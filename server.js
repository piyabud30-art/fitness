// เซิร์ฟเวอร์ API + เว็บ (Node.js + SQL Server) — route เป็น /api/<ชื่อ>.php เพื่อให้หน้าเว็บเดิมใช้ได้โดยไม่ต้องแก้
const express = require('express');
const session = require('express-session');
const sql = require('mssql');
const path = require('path');
const cfg = require('./db.config.json');
const { hashPassword, verifyPassword } = require('./hash');

const PAYMENT_METHODS = ['CASH', 'TRANSFER', 'CREDIT_CARD', 'PROMPTPAY']; // BR-15
const D = c => `CONVERT(varchar(10),${c},23)`;   // DATE     -> 'YYYY-MM-DD'
const T = c => `CONVERT(varchar(8),${c},108)`;   // TIME     -> 'HH:MM:SS'
const DT = c => `CONVERT(varchar(19),${c},120)`; // DATETIME -> 'YYYY-MM-DD HH:MM:SS'
const TODAY_SQL = 'CAST(GETDATE() AS date)';

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const str = v => String(v ?? '').trim();

// ---------- database ----------
let pool;
async function db() {
  if (!pool) pool = await new sql.ConnectionPool({ server: cfg.server, port: cfg.port, database: cfg.database, user: cfg.user, password: cfg.password, options: { encrypt: false, trustServerCertificate: true } }).connect();
  return pool;
}
async function run(text, params = {}, tx = null) {
  const req = tx ? new sql.Request(tx) : (await db()).request();
  for (const [k, v] of Object.entries(params)) req.input(k, v);
  return (await req.query(text)).recordset || [];
}
async function inTx(fn) {
  const tx = new sql.Transaction(await db());
  await tx.begin();
  try { const r = await fn(tx); await tx.commit(); return r; }
  catch (e) { try { await tx.rollback(); } catch (_) {} throw e; }
}
const nextCode = async (tx, table, col, prefix, digits) => {
  const [r] = await run(`SELECT COALESCE(MAX(CAST(SUBSTRING(${col},2,10) AS INT)),0)+1 AS n FROM ${table} WITH (UPDLOCK, HOLDLOCK)`, {}, tx);
  return prefix + String(r.n).padStart(digits, '0');
};
// BR-15 / BR-16: ตรวจและเติมข้อมูลการชำระเงิน
function paymentFields(d, price) {
  const method = str(d.payment_method).toUpperCase();
  if (!PAYMENT_METHODS.includes(method)) fail(422, 'กรุณาเลือกช่องทางชำระเงิน (CASH, TRANSFER, CREDIT_CARD, PROMPTPAY)');
  const raw = str(d.amount_paid);
  let amount = Number(price);
  if (raw !== '') { if (isNaN(Number(raw)) || Number(raw) < 0) fail(422, 'ยอดที่ชำระต้องเป็นตัวเลขและไม่ติดลบ'); amount = Number(raw); }
  let date = str(d.payment_date);
  if (date === '') date = today(); else if (!validDate(date)) fail(422, 'วันที่ชำระเงินไม่ถูกต้อง');
  return [method, amount, date];
}
async function insertSubscription(tx, memberId, planId, start, months, [method, amount, payDate]) {
  const [e] = await run('SELECT CONVERT(varchar(10),DATEADD(DAY,-1,DATEADD(MONTH,@m,CAST(@s AS date))),23) AS e', { m: months, s: start }, tx); // end_date
  await run('INSERT INTO SUBSCRIPTION(member_id,plan_id,start_date,end_date,payment_method,amount_paid,payment_date) VALUES(@mid,@pid,@s,@e,@pm,@amt,@pd)',
    { mid: memberId, pid: planId, s: start, e: e.e, pm: method, amt: amount, pd: payDate }, tx);
  return e.e;
}

// ---------- app ----------
const app = express();
app.use(express.json());
app.use(session({ secret: 'fitness-local-dev', resave: false, saveUninitialized: false }));
app.use('/pages', express.static(path.join(__dirname, 'pages')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.get('/', (req, res) => res.redirect('/pages/login/login.html'));

const user = req => req.session.user || null;
const need = (req, roles) => { const u = user(req); if (!u || !roles.includes(u.role)) fail(401, 'Unauthorized'); return u; };
const api = (name, fn) => app.all(`/api/${name}.php`, async (req, res) => {
  try { await fn(req, res); }
  catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message });
    if (e.number === 2627 || e.number === 2601) return res.status(409).json({ error: 'ข้อมูลซ้ำกับที่มีอยู่แล้ว (รหัส/อีเมล/username/ชื่อแผน)' });
    if (e.number === 547) return res.status(409).json({ error: 'บันทึก/ลบไม่ได้: ข้อมูลอ้างอิงไม่ถูกต้อง หรือมีข้อมูลอื่นอ้างอิงอยู่' });
    console.error(e); res.status(500).json({ error: 'เกิดข้อผิดพลาดที่เซิร์ฟเวอร์: ' + e.message });
  }
});

api('auth', async (req, res) => {
  const a = req.query.action;
  if (a === 'me') return res.json({ user: user(req) });
  if (a === 'logout') return req.session.destroy(() => res.json({ ok: true }));
  if (a !== 'login' || req.method !== 'POST') fail(404, 'Not found');
  const { role, password } = req.body, identity = str(req.body.identity);
  const t = { member: ['MEMBER', 'email', 'member_id'], trainer: ['TRAINER', 'username', 'trainer_id'], admin: ['ADMIN', 'username', 'admin_id'] }[role];
  if (!t || !identity || !password) fail(422, 'กรุณากรอกข้อมูลให้ครบ');
  const [row] = await run(`SELECT * FROM ${t[0]} WHERE ${t[1]}=@i`, { i: identity });
  if (!row || !verifyPassword(password, row.password)) fail(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  req.session.user = { id: str(row[t[2]]), role, first_name: row.first_name, last_name: row.last_name };
  res.json({ ok: true, user: req.session.user });
});

// สมัครสมาชิกเอง (ไม่ต้องล็อกอิน): admin_id = NULL (BR-10), MEMBER + SUBSCRIPTION แถวแรกใน transaction เดียว (BR-6)
api('register', async (req, res) => {
  if (req.method === 'GET') return res.json({ plans: await run('SELECT plan_id,plan_name,duration_months,price FROM MEMBERSHIP_PLAN ORDER BY plan_id') });
  if (req.method !== 'POST') fail(405, 'Method not allowed');
  const d = req.body;
  for (const k of ['first_name', 'last_name', 'phone', 'email', 'birth_date', 'password', 'plan_id', 'payment_method']) if (!str(d[k])) fail(422, `กรุณากรอก ${k}`);
  if (str(d.first_name).length > 50 || str(d.last_name).length > 50) fail(422, 'ชื่อและนามสกุลยาวไม่เกิน 50 ตัวอักษร');
  if (!/^[0-9]{10}$/.test(str(d.phone))) fail(422, 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(d.email)) || str(d.email).length > 100) fail(422, 'รูปแบบอีเมลไม่ถูกต้อง');
  if (!validDate(str(d.birth_date)) || str(d.birth_date) > today()) fail(422, 'วันเกิดไม่ถูกต้อง');
  if (String(d.password).length < 8) fail(422, 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร');
  const memberId = await inTx(async tx => {
    const [p] = await run('SELECT duration_months,price FROM MEMBERSHIP_PLAN WHERE plan_id=@p', { p: str(d.plan_id) }, tx);
    if (!p) fail(422, 'ไม่พบแผนสมาชิกที่เลือก');
    const pay = paymentFields(d, p.price);
    const id = await nextCode(tx, 'MEMBER', 'member_id', 'M', 5);
    await run('INSERT INTO MEMBER(member_id,first_name,last_name,phone,email,birth_date,join_date,password,admin_id) VALUES(@id,@f,@l,@ph,@em,@b,@j,@pw,NULL)',
      { id, f: str(d.first_name), l: str(d.last_name), ph: str(d.phone), em: str(d.email), b: str(d.birth_date), j: today(), pw: hashPassword(String(d.password)) }, tx);
    await insertSubscription(tx, id, str(d.plan_id), today(), p.duration_months, pay);
    return id;
  });
  req.session.user = { id: memberId, role: 'member', first_name: str(d.first_name), last_name: str(d.last_name) };
  res.status(201).json({ ok: true, member_id: memberId });
});

api('members', async (req, res) => {
  const u = need(req, ['admin']);
  if (req.method === 'GET') return res.json({ items: await run(`SELECT m.member_id,m.first_name,m.last_name,m.phone,m.email,${D('m.birth_date')} birth_date,${D('m.join_date')} join_date,m.admin_id,
    (SELECT ${D('MAX(s.end_date)')} FROM SUBSCRIPTION s WHERE s.member_id=m.member_id) end_date FROM MEMBER m ORDER BY m.join_date DESC,m.member_id DESC`) });
  if (req.method !== 'POST') fail(405, 'Method not allowed');
  const d = req.body;
  for (const k of ['first_name', 'last_name', 'phone', 'email', 'birth_date', 'join_date', 'password', 'plan_id', 'subscription_start', 'payment_method']) if (!str(d[k])) fail(422, `กรุณากรอก ${k}`);
  if (!/^[0-9]{10}$/.test(str(d.phone))) fail(422, 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(d.email))) fail(422, 'รูปแบบอีเมลไม่ถูกต้อง');
  for (const k of ['birth_date', 'join_date', 'subscription_start']) if (!validDate(str(d[k]))) fail(422, `วันที่ ${k} ไม่ถูกต้อง`);
  let memberId = str(d.member_id).toUpperCase();
  if (memberId && !/^M[0-9]{5}$/.test(memberId)) fail(422, 'รหัสสมาชิกต้องเป็นรูปแบบ M00001');
  memberId = await inTx(async tx => {
    const [p] = await run('SELECT duration_months,price FROM MEMBERSHIP_PLAN WHERE plan_id=@p', { p: str(d.plan_id) }, tx);
    if (!p) fail(422, 'ไม่พบแผนสมาชิก');
    const pay = paymentFields(d, p.price);
    const id = memberId || await nextCode(tx, 'MEMBER', 'member_id', 'M', 5);
    await run('INSERT INTO MEMBER(member_id,first_name,last_name,phone,email,birth_date,join_date,password,admin_id) VALUES(@id,@f,@l,@ph,@em,@b,@j,@pw,@a)',
      { id, f: str(d.first_name), l: str(d.last_name), ph: str(d.phone), em: str(d.email), b: str(d.birth_date), j: str(d.join_date), pw: hashPassword(String(d.password)), a: u.id }, tx); // BR-10
    await insertSubscription(tx, id, str(d.plan_id), str(d.subscription_start), p.duration_months, pay);
    return id;
  });
  res.status(201).json({ ok: true, member_id: memberId });
});

api('plans', async (req, res) => {
  need(req, ['admin']);
  const d = req.body;
  if (req.method === 'GET') return res.json({ items: await run('SELECT plan_id,plan_name,duration_months,price FROM MEMBERSHIP_PLAN ORDER BY plan_id') });
  if (req.method === 'DELETE') { await run('DELETE FROM MEMBERSHIP_PLAN WHERE plan_id=@id', { id: str(d.plan_id) }); return res.json({ ok: true }); }
  if (req.method !== 'POST' && req.method !== 'PUT') fail(405, 'Method not allowed');
  const months = parseInt(d.duration_months, 10), price = Number(d.price);
  if (!str(d.plan_id) || !str(d.plan_name) || !(months >= 1 && months <= 99) || isNaN(price) || price < 0) fail(422, 'กรุณาตรวจสอบรหัส ชื่อ ระยะเวลา 1-99 เดือน และราคาไม่ติดลบ');
  const p = { id: str(d.plan_id), n: str(d.plan_name), m: months, pr: price };
  await run(req.method === 'POST' ? 'INSERT INTO MEMBERSHIP_PLAN(plan_id,plan_name,duration_months,price) VALUES(@id,@n,@m,@pr)' : 'UPDATE MEMBERSHIP_PLAN SET plan_name=@n,duration_months=@m,price=@pr WHERE plan_id=@id', p);
  res.json({ ok: true });
});

api('trainers', async (req, res) => {
  need(req, ['admin']);
  const d = req.body;
  if (req.method === 'GET') return res.json({ items: await run('SELECT trainer_id,first_name,last_name,phone,specialty,username FROM TRAINER ORDER BY trainer_id') });
  if (req.method === 'DELETE') { await run('DELETE FROM TRAINER WHERE trainer_id=@id', { id: str(d.trainer_id) }); return res.json({ ok: true }); }
  if (req.method !== 'POST' && req.method !== 'PUT') fail(405, 'Method not allowed');
  for (const k of ['trainer_id', 'first_name', 'last_name', 'phone', 'specialty', 'username']) if (!str(d[k])) fail(422, `กรุณากรอก ${k}`);
  const p = { id: str(d.trainer_id), f: str(d.first_name), l: str(d.last_name), ph: str(d.phone), sp: str(d.specialty), un: str(d.username) };
  if (req.method === 'POST') {
    if (!d.password) fail(422, 'กรุณากำหนดรหัสผ่าน');
    await run('INSERT INTO TRAINER(trainer_id,first_name,last_name,phone,specialty,username,password) VALUES(@id,@f,@l,@ph,@sp,@un,@pw)', { ...p, pw: hashPassword(String(d.password)) });
  } else if (d.password) {
    await run('UPDATE TRAINER SET first_name=@f,last_name=@l,phone=@ph,specialty=@sp,username=@un,password=@pw WHERE trainer_id=@id', { ...p, pw: hashPassword(String(d.password)) });
  } else {
    await run('UPDATE TRAINER SET first_name=@f,last_name=@l,phone=@ph,specialty=@sp,username=@un WHERE trainer_id=@id', p);
  }
  res.json({ ok: true });
});

const classesApi = async (req, res) => {
  need(req, ['admin', 'trainer', 'member']);
  const d = req.body;
  if (req.method === 'GET') {
    const m = new Date(), start = req.query.start || `${m.getFullYear()}-${pad(m.getMonth() + 1)}-01`, end = req.query.end || `${m.getFullYear()}-${pad(m.getMonth() + 1)}-${pad(new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate())}`;
    return res.json({
      items: await run(`SELECT s.schedule_id,s.class_name,${D('s.class_date')} class_date,${T('s.start_time')} start_time,${T('s.end_time')} end_time,s.room,s.max_seats,s.trainer_id,t.first_name,t.last_name,
        s.max_seats-(SELECT COUNT(*) FROM CLASS_BOOKING b WHERE b.schedule_id=s.schedule_id AND b.booking_status<>'CANCELLED') seats_remaining
        FROM CLASS_SCHEDULE s JOIN TRAINER t ON t.trainer_id=s.trainer_id WHERE s.class_date BETWEEN @a AND @b ORDER BY s.class_date,s.start_time`, { a: start, b: end }),
      trainers: await run('SELECT trainer_id,first_name,last_name FROM TRAINER ORDER BY first_name'),
    });
  }
  need(req, ['admin']);
  if (req.method === 'DELETE') { await run('DELETE FROM CLASS_SCHEDULE WHERE schedule_id=@id', { id: str(d.schedule_id) }); return res.json({ ok: true }); }
  if (req.method !== 'POST' && req.method !== 'PUT') fail(405, 'Method not allowed');
  for (const k of ['schedule_id', 'class_name', 'class_date', 'start_time', 'end_time', 'room', 'max_seats', 'trainer_id']) if (!str(d[k])) fail(422, `กรุณากรอก ${k}`);
  const seats = parseInt(d.max_seats, 10);
  if (str(d.end_time) <= str(d.start_time) || !(seats >= 1 && seats <= 999)) fail(422, 'เวลาเลิกต้องมากกว่าเวลาเริ่ม และจำนวนที่นั่ง 1-999'); // BR-3
  const p = { id: str(d.schedule_id), n: str(d.class_name), d: str(d.class_date), s: str(d.start_time), e: str(d.end_time), r: str(d.room), m: seats, t: str(d.trainer_id) };
  await run(req.method === 'POST' ? 'INSERT INTO CLASS_SCHEDULE(schedule_id,class_name,class_date,start_time,end_time,room,max_seats,trainer_id) VALUES(@id,@n,@d,@s,@e,@r,@m,@t)'
    : 'UPDATE CLASS_SCHEDULE SET class_name=@n,class_date=@d,start_time=@s,end_time=@e,room=@r,max_seats=@m,trainer_id=@t WHERE schedule_id=@id', p);
  res.json({ ok: true });
};
api('classes', classesApi);
api('schedule', classesApi);

api('subscriptions', async (req, res) => {
  need(req, ['admin']);
  if (req.method === 'GET') return res.json({
    items: await run(`SELECT s.member_id,m.first_name,m.last_name,s.plan_id,p.plan_name,${D('s.start_date')} start_date,${D('s.end_date')} end_date,s.payment_method,s.amount_paid,${D('s.payment_date')} payment_date,
      CASE WHEN s.end_date>=${TODAY_SQL} THEN 'ACTIVE' ELSE 'EXPIRED' END subscription_status
      FROM SUBSCRIPTION s JOIN MEMBER m ON m.member_id=s.member_id JOIN MEMBERSHIP_PLAN p ON p.plan_id=s.plan_id ORDER BY s.start_date DESC,s.member_id`),
    members: await run('SELECT member_id,first_name,last_name FROM MEMBER ORDER BY member_id'),
    plans: await run('SELECT plan_id,plan_name,duration_months,price FROM MEMBERSHIP_PLAN ORDER BY plan_id'),
  });
  if (req.method !== 'POST') fail(405, 'Method not allowed');
  const d = req.body;
  for (const k of ['member_id', 'plan_id', 'start_date', 'payment_method']) if (!str(d[k])) fail(422, `กรุณากรอก ${k}`);
  if (!validDate(str(d.start_date))) fail(422, 'วันเริ่มสมัครไม่ถูกต้อง');
  const end = await inTx(async tx => {
    const [p] = await run('SELECT duration_months,price FROM MEMBERSHIP_PLAN WHERE plan_id=@p', { p: str(d.plan_id) }, tx);
    if (!p) fail(422, 'ไม่พบแผนสมาชิก');
    return insertSubscription(tx, str(d.member_id), str(d.plan_id), str(d.start_date), p.duration_months, paymentFields(d, p.price));
  });
  res.status(201).json({ ok: true, end_date: end });
});

// BR-1 ที่นั่งไม่เกิน max_seats | BR-12 แพ็กเกจครอบคลุม class_date | BR-13 ห้ามจองรอบที่เริ่มแล้ว
api('bookings', async (req, res) => {
  const u = need(req, ['admin', 'trainer', 'member']);
  if (req.method === 'GET') {
    const where = u.role === 'member' ? 'WHERE b.member_id=@u' : u.role === 'trainer' ? 'WHERE s.trainer_id=@u' : '';
    return res.json({ items: await run(`SELECT b.member_id,m.first_name,m.last_name,b.schedule_id,s.class_name,${D('s.class_date')} class_date,${T('s.start_time')} start_time,${DT('b.booking_datetime')} booking_datetime,b.booking_status
      FROM CLASS_BOOKING b JOIN MEMBER m ON m.member_id=b.member_id JOIN CLASS_SCHEDULE s ON s.schedule_id=b.schedule_id ${where} ORDER BY s.class_date DESC,s.start_time`, { u: u.id }) });
  }
  if (req.method === 'POST') {
    if (u.role === 'trainer') fail(403, 'เทรนเนอร์ไม่มีสิทธิ์สร้างการจอง');
    const sid = str(req.body.schedule_id), mid = u.role === 'member' ? u.id : str(req.body.member_id);
    if (!sid || !mid) fail(422, 'กรุณาระบุสมาชิกและรอบคลาส');
    await inTx(async tx => {
      const [s] = await run(`SELECT max_seats,${D('class_date')} cd,CASE WHEN CAST(class_date AS datetime)+CAST(start_time AS datetime)<GETDATE() THEN 1 ELSE 0 END started
        FROM CLASS_SCHEDULE WITH (UPDLOCK, HOLDLOCK) WHERE schedule_id=@s`, { s: sid }, tx);
      if (!s) fail(422, 'ไม่พบรอบคลาส');
      if (s.started) fail(422, 'รอบคลาสนี้เริ่มไปแล้ว ไม่สามารถจองได้'); // BR-13
      if (!(await run('SELECT 1 x FROM MEMBER WHERE member_id=@m', { m: mid }, tx)).length) fail(422, 'ไม่พบสมาชิก');
      if (!(await run('SELECT 1 x FROM SUBSCRIPTION WHERE member_id=@m AND start_date<=@d AND end_date>=@d', { m: mid, d: s.cd }, tx)).length) fail(422, 'แพ็กเกจของสมาชิกไม่ครอบคลุมวันที่เรียน'); // BR-12
      const [old] = await run('SELECT booking_status FROM CLASS_BOOKING WITH (UPDLOCK, HOLDLOCK) WHERE member_id=@m AND schedule_id=@s', { m: mid, s: sid }, tx);
      if (old && old.booking_status !== 'CANCELLED') fail(422, 'สมาชิกจองรอบนี้ไว้แล้ว');
      const [c] = await run("SELECT COUNT(*) n FROM CLASS_BOOKING WHERE schedule_id=@s AND booking_status<>'CANCELLED'", { s: sid }, tx);
      if (c.n >= s.max_seats) fail(422, 'คลาสเต็มแล้ว ไม่สามารถจองเพิ่มได้'); // BR-1
      await run(old ? "UPDATE CLASS_BOOKING SET booking_status='BOOKED',booking_datetime=GETDATE() WHERE member_id=@m AND schedule_id=@s"
        : "INSERT INTO CLASS_BOOKING(member_id,schedule_id,booking_datetime,booking_status) VALUES(@m,@s,GETDATE(),'BOOKED')", { m: mid, s: sid }, tx);
    });
    return res.status(201).json({ ok: true });
  }
  if (req.method !== 'PATCH') fail(405, 'Method not allowed');
  const { booking_status: status, member_id: mid = '', schedule_id: sid = '' } = req.body;
  if (!['BOOKED', 'CANCELLED', 'ATTENDED', 'NO_SHOW'].includes(status)) fail(422, 'สถานะไม่ถูกต้อง'); // BR-5
  if (u.role === 'trainer' && !(await run('SELECT 1 x FROM CLASS_SCHEDULE WHERE schedule_id=@s AND trainer_id=@t', { s: sid, t: u.id })).length) fail(403, 'ไม่มีสิทธิ์จัดการรอบคลาสนี้');
  if (u.role === 'member' && mid !== u.id) fail(403, 'ไม่มีสิทธิ์');
  if (u.role === 'member' && status !== 'CANCELLED') fail(403, 'สมาชิกยกเลิกได้เท่านั้น');
  await inTx(async tx => {
    const [s] = await run('SELECT max_seats FROM CLASS_SCHEDULE WITH (UPDLOCK, HOLDLOCK) WHERE schedule_id=@s', { s: sid }, tx);
    if (!s) fail(422, 'ไม่พบรอบคลาส');
    if (status !== 'CANCELLED') {
      const [c] = await run("SELECT COUNT(*) n FROM CLASS_BOOKING WHERE schedule_id=@s AND booking_status<>'CANCELLED' AND member_id<>@m", { s: sid, m: mid }, tx);
      if (c.n >= s.max_seats) fail(422, 'จำนวนจองเต็มตาม max_seats');
    }
    await run('UPDATE CLASS_BOOKING SET booking_status=@st WHERE member_id=@m AND schedule_id=@s', { st: status, m: mid, s: sid }, tx);
  });
  res.json({ ok: true });
});

// P3: เครื่องกลางหน้าประตู ไม่ต้องล็อกอิน — ตรวจ BR-8 ที่ฝั่งเซิร์ฟเวอร์
api('checkin', async (req, res) => {
  if (req.method === 'GET') { // P10: แอดมินดูประวัติเช็คอิน
    need(req, ['admin']);
    return res.json({ items: await run(`SELECT c.member_id,m.first_name,m.last_name,c.check_in_no,${DT('c.check_in_time')} check_in_time
      FROM CHECK_IN c JOIN MEMBER m ON m.member_id=c.member_id ORDER BY c.check_in_time DESC,c.member_id`) });
  }
  if (req.method !== 'POST') fail(405, 'Method not allowed');
  const mid = str(req.body.member_id).toUpperCase();
  if (!mid) fail(422, 'กรุณาระบุรหัสสมาชิก');
  const r = await inTx(async tx => {
    if (!(await run('SELECT 1 x FROM MEMBER WITH (UPDLOCK, HOLDLOCK) WHERE member_id=@m', { m: mid }, tx)).length) fail(404, 'ไม่พบสมาชิก');
    if (!(await run(`SELECT 1 x FROM SUBSCRIPTION WHERE member_id=@m AND start_date<=${TODAY_SQL} AND end_date>=${TODAY_SQL}`, { m: mid }, tx)).length) fail(403, 'สมาชิกไม่มีแพ็กเกจที่ใช้งานได้');
    const [n] = await run('SELECT COALESCE(MAX(check_in_no),0)+1 AS n FROM CHECK_IN WITH (UPDLOCK, HOLDLOCK) WHERE member_id=@m', { m: mid }, tx);
    await run('INSERT INTO CHECK_IN(member_id,check_in_no,check_in_time) VALUES(@m,@n,GETDATE())', { m: mid, n: n.n }, tx);
    const [t] = await run(`SELECT ${DT('check_in_time')} t FROM CHECK_IN WHERE member_id=@m AND check_in_no=@n`, { m: mid, n: n.n }, tx);
    return { check_in_no: n.n, check_in_time: t.t };
  });
  res.status(201).json({ ok: true, ...r });
});

api('profile', async (req, res) => { // P2: เห็นเฉพาะข้อมูลตนเอง ไม่ส่ง password (BR-14)
  const u = need(req, ['member']);
  const [p] = await run(`SELECT member_id,first_name,last_name,phone,email,${D('birth_date')} birth_date,${D('join_date')} join_date,
    DATEDIFF(YEAR,birth_date,GETDATE())-CASE WHEN DATEADD(YEAR,DATEDIFF(YEAR,birth_date,GETDATE()),birth_date)>${TODAY_SQL} THEN 1 ELSE 0 END AS age FROM MEMBER WHERE member_id=@m`, { m: u.id });
  if (!p) fail(404, 'ไม่พบสมาชิก');
  const history = await run(`SELECT s.plan_id,pl.plan_name,pl.duration_months,pl.price,${D('s.start_date')} start_date,${D('s.end_date')} end_date,s.payment_method,s.amount_paid,${D('s.payment_date')} payment_date
    FROM SUBSCRIPTION s JOIN MEMBERSHIP_PLAN pl ON pl.plan_id=s.plan_id WHERE s.member_id=@m ORDER BY s.end_date DESC,s.start_date DESC`, { m: u.id });
  const current = history[0] || null;
  p.subscription_status = current && current.end_date >= today() ? 'ACTIVE' : 'EXPIRED'; // BR-7
  res.json({ profile: p, current, history });
});

api('dashboard', async (req, res) => {
  need(req, ['admin']);
  const one = async q => Number((await run(q))[0].n);
  res.json({
    members: await one('SELECT COUNT(*) n FROM MEMBER'), trainers: await one('SELECT COUNT(*) n FROM TRAINER'), plans: await one('SELECT COUNT(*) n FROM MEMBERSHIP_PLAN'),
    classes: await one(`SELECT COUNT(*) n FROM CLASS_SCHEDULE WHERE class_date>=${TODAY_SQL}`),
    expired: await one(`SELECT COUNT(*) n FROM MEMBER m WHERE NOT EXISTS(SELECT 1 FROM SUBSCRIPTION s WHERE s.member_id=m.member_id AND s.end_date>=${TODAY_SQL})`),
    total_revenue: await one('SELECT COALESCE(SUM(amount_paid),0) n FROM SUBSCRIPTION'), // BR-17
  });
});

api('trainer_report', async (req, res) => { // P4: เทรนเนอร์เห็นเฉพาะรอบตัวเอง | แอดมินเห็นทุกรอบ หรือกรองตามเทรนเนอร์
  const u = need(req, ['trainer', 'admin']);
  const id = u.role === 'trainer' ? u.id : str(req.query.trainer_id);
  const items = await run(`SELECT s.schedule_id,s.class_name,${D('s.class_date')} class_date,${T('s.start_time')} start_time,${T('s.end_time')} end_time,s.room,s.max_seats,
    t.first_name,t.last_name,
    (SELECT COUNT(*) FROM CLASS_BOOKING b WHERE b.schedule_id=s.schedule_id AND b.booking_status<>'CANCELLED') booked,
    (SELECT COUNT(*) FROM CLASS_BOOKING b WHERE b.schedule_id=s.schedule_id AND b.booking_status='ATTENDED') attended
    FROM CLASS_SCHEDULE s JOIN TRAINER t ON t.trainer_id=s.trainer_id ${id ? 'WHERE s.trainer_id=@t' : ''} ORDER BY s.class_date DESC,s.start_time DESC`, { t: id });
  const trainers = u.role === 'admin' ? await run('SELECT trainer_id,first_name,last_name FROM TRAINER ORDER BY trainer_id') : [];
  res.json({ items, trainers });
});

app.listen(cfg.webPort || 8000, () => console.log(`เปิดเว็บที่ http://localhost:${cfg.webPort || 8000}/pages/login/login.html`));