// เซิร์ฟเวอร์เวอร์ชันเดโม: เก็บข้อมูลในหน่วยความจำ (ไม่ใช้ SQL Server) — รีสตาร์ท/รีเฟรชเซิร์ฟเวอร์แล้วข้อมูลกลับเป็นค่าตั้งต้น
// ใช้เฉพาะโมดูลที่มากับ Node (ไม่ต้อง npm install) | route และรูปแบบ JSON เหมือน server.js เดิมทุกประการ
process.env.TZ = process.env.TZ || 'Asia/Bangkok';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { hashPassword, verifyPassword } = require('./hash');

const PAYMENT_METHODS = ['CASH', 'TRANSFER', 'CREDIT_CARD', 'PROMPTPAY']; // BR-15
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };
const DUP = 'ข้อมูลซ้ำกับที่มีอยู่แล้ว (รหัส/อีเมล/username/ชื่อแผน)';
const FK = 'บันทึก/ลบไม่ได้: ข้อมูลอ้างอิงไม่ถูกต้อง หรือมีข้อมูลอื่นอ้างอิงอยู่';
const pad = n => String(n).padStart(2, '0');
const fmtD = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtDT = d => `${fmtD(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const today = () => fmtD(new Date());
const now = () => fmtDT(new Date());
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const str = v => String(v ?? '').trim();
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return fmtD(d); };
const addMonths = (s, n) => { // เหมือน DATEADD(MONTH) ของ SQL Server: ถ้าวันที่เกินสิ้นเดือนให้ถอยเป็นวันสุดท้ายของเดือน
  const [y, m, d] = s.split('-').map(Number), last = new Date(y, m - 1 + n + 1, 0).getDate();
  return fmtD(new Date(y, m - 1 + n, Math.min(d, last)));
};
const T = t => (t.length === 5 ? t + ':00' : t);
const ageOf = b => { const t = new Date(), d = parseD(b); let a = t.getFullYear() - d.getFullYear(); if (new Date(t.getFullYear(), d.getMonth(), d.getDate()) > t) a--; return a; };

// ---------- ข้อมูลในหน่วยความจำ (ตรงกับ database/seed.sql) ----------
const t0 = today();
const plans = [
  { plan_id: 'P001', plan_name: 'Monthly', duration_months: 1, price: 1200 },
  { plan_id: 'P002', plan_name: 'Quarterly', duration_months: 3, price: 3200 },
  { plan_id: 'P003', plan_name: 'Annual', duration_months: 12, price: 11000 },
];
const admins = [{ admin_id: 'A001', first_name: 'สมชาย', last_name: 'ผู้ดูแล', username: 'admin', password: hashPassword('admin1234') }];
const trainers = [
  { trainer_id: 'T001', first_name: 'ปรีชา', last_name: 'แข็งแรง', phone: '0811111111', specialty: 'Yoga', username: 'trainer1', password: hashPassword('trainer1234') },
  { trainer_id: 'T002', first_name: 'มานี', last_name: 'ใจดี', phone: '0822222222', specialty: 'HIIT', username: 'trainer2', password: hashPassword('trainer1234') },
];
const mpw = hashPassword('member1234');
const members = [
  { member_id: 'M00001', first_name: 'สมศรี', last_name: 'รักสุข', phone: '0891111111', email: 'somsri@example.com', birth_date: '1998-04-12', join_date: addDays(t0, -40), password: mpw, admin_id: 'A001' },
  { member_id: 'M00002', first_name: 'วิชัย', last_name: 'มั่นคง', phone: '0892222222', email: 'wichai@example.com', birth_date: '1990-09-30', join_date: addDays(t0, -200), password: mpw, admin_id: null },
  { member_id: 'M00003', first_name: 'นภา', last_name: 'สดใส', phone: '0893333333', email: 'napa@example.com', birth_date: '2001-01-05', join_date: addDays(t0, -5), password: mpw, admin_id: 'A001' },
];
const subs = [
  { member_id: 'M00001', plan_id: 'P002', start_date: addDays(t0, -40), end_date: addDays(t0, 50), payment_method: 'TRANSFER', amount_paid: 3200, payment_date: addDays(t0, -40) },
  { member_id: 'M00002', plan_id: 'P001', start_date: addDays(t0, -200), end_date: addDays(t0, -171), payment_method: 'CASH', amount_paid: 1200, payment_date: addDays(t0, -200) },
  { member_id: 'M00003', plan_id: 'P003', start_date: addDays(t0, -5), end_date: addDays(t0, 359), payment_method: 'PROMPTPAY', amount_paid: 10500, payment_date: addDays(t0, -5) },
];
const schedules = [
  { schedule_id: 'S00001', class_name: 'Morning Yoga', class_date: addDays(t0, -1), start_time: '07:00:00', end_time: '08:00:00', room: 'Room A', max_seats: 10, trainer_id: 'T001' },
  { schedule_id: 'S00002', class_name: 'HIIT Burn', class_date: addDays(t0, 1), start_time: '18:00:00', end_time: '19:00:00', room: 'Room B', max_seats: 2, trainer_id: 'T002' },
  { schedule_id: 'S00003', class_name: 'Evening Yoga', class_date: addDays(t0, 2), start_time: '19:00:00', end_time: '20:00:00', room: 'Room A', max_seats: 15, trainer_id: 'T001' },
  { schedule_id: 'S00004', class_name: 'HIIT Express', class_date: addDays(t0, 3), start_time: '12:00:00', end_time: '12:45:00', room: 'Room B', max_seats: 12, trainer_id: 'T002' },
];
const bookings = [
  { member_id: 'M00001', schedule_id: 'S00001', booking_datetime: fmtDT(new Date(Date.now() - 3 * 864e5)), booking_status: 'ATTENDED' },
  { member_id: 'M00001', schedule_id: 'S00002', booking_datetime: now(), booking_status: 'BOOKED' },
];
const checkins = [
  { member_id: 'M00001', check_in_no: 1, check_in_time: fmtDT(new Date(Date.now() - 864e5)) },
  { member_id: 'M00001', check_in_no: 2, check_in_time: now() },
];

const nextCode = (rows, col, prefix, digits) => prefix + String(rows.reduce((m, r) => Math.max(m, parseInt(r[col].slice(1), 10) || 0), 0) + 1).padStart(digits, '0');
const planOf = id => plans.find(p => p.plan_id === id);
const memberOf = id => members.find(m => m.member_id === id);
const trainerOf = id => trainers.find(t => t.trainer_id === id);
const schedOf = id => schedules.find(s => s.schedule_id === id);
const activeCount = sid => bookings.filter(b => b.schedule_id === sid && b.booking_status !== 'CANCELLED').length;
const hasActiveSub = (mid, d) => subs.some(s => s.member_id === mid && s.start_date <= d && s.end_date >= d);
const pub = (o, ...omit) => { const c = { ...o }; omit.forEach(k => delete c[k]); return c; };

function paymentFields(d, price) { // BR-15 / BR-16
  const method = str(d.payment_method).toUpperCase();
  if (!PAYMENT_METHODS.includes(method)) fail(422, 'กรุณาเลือกช่องทางชำระเงิน (CASH, TRANSFER, CREDIT_CARD, PROMPTPAY)');
  const raw = str(d.amount_paid);
  let amount = Number(price);
  if (raw !== '') { if (isNaN(Number(raw)) || Number(raw) < 0) fail(422, 'ยอดที่ชำระต้องเป็นตัวเลขและไม่ติดลบ'); amount = Number(raw); }
  let date = str(d.payment_date);
  if (date === '') date = today(); else if (!validDate(date)) fail(422, 'วันที่ชำระเงินไม่ถูกต้อง');
  return [method, amount, date];
}
function insertSubscription(memberId, planId, start, months, [method, amount, payDate]) {
  if (!memberOf(memberId)) fail(409, FK);
  if (subs.some(s => s.member_id === memberId && s.plan_id === planId && s.start_date === start)) fail(409, DUP);
  const end = addDays(addMonths(start, months), -1);
  subs.push({ member_id: memberId, plan_id: planId, start_date: start, end_date: end, payment_method: method, amount_paid: amount, payment_date: payDate });
  return end;
}
const dateOk = s => validDate(s);

// ---------- เซสชันแบบง่าย (cookie) ----------
const sessions = new Map();
const getSid = req => (/(?:^|;\s*)sid=([a-f0-9]+)/.exec(req.headers.cookie || '') || [])[1];
const sessionUser = req => (sessions.get(getSid(req)) || {}).user || null;
const need = (req, roles) => { const u = sessionUser(req); if (!u || !roles.includes(u.role)) fail(401, 'Unauthorized'); return u; };
const login = (req, res, user) => {
  const sid = crypto.randomBytes(24).toString('hex');
  sessions.set(sid, { user });
  res.setHeader('Set-Cookie', `sid=${sid}; Path=/; HttpOnly; SameSite=Lax`);
};

// ---------- API ----------
const routes = {};
const api = (name, fn) => { routes[name] = fn; };

api('auth', async ({ req, res, q, body }) => {
  const a = q.get('action');
  if (a === 'me') return { user: sessionUser(req) };
  if (a === 'logout') { sessions.delete(getSid(req)); return { ok: true }; }
  if (a !== 'login' || req.method !== 'POST') fail(404, 'Not found');
  const { role, password } = body, identity = str(body.identity);
  const t = { member: [members, 'email', 'member_id'], trainer: [trainers, 'username', 'trainer_id'], admin: [admins, 'username', 'admin_id'] }[role];
  if (!t || !identity || !password) fail(422, 'กรุณากรอกข้อมูลให้ครบ');
  const row = t[0].find(r => r[t[1]] === identity);
  if (!row || !verifyPassword(password, row.password)) fail(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  const user = { id: row[t[2]], role, first_name: row.first_name, last_name: row.last_name };
  login(req, res, user);
  return { ok: true, user };
});

api('register', async ({ req, res, body: d }) => {
  if (req.method === 'GET') return { plans: plans.map(p => ({ ...p })) };
  if (req.method !== 'POST') fail(405, 'Method not allowed');
  for (const k of ['first_name', 'last_name', 'phone', 'email', 'birth_date', 'password', 'plan_id', 'payment_method']) if (!str(d[k])) fail(422, `กรุณากรอก ${k}`);
  if (str(d.first_name).length > 50 || str(d.last_name).length > 50) fail(422, 'ชื่อและนามสกุลยาวไม่เกิน 50 ตัวอักษร');
  if (!/^[0-9]{10}$/.test(str(d.phone))) fail(422, 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(d.email)) || str(d.email).length > 100) fail(422, 'รูปแบบอีเมลไม่ถูกต้อง');
  if (!validDate(str(d.birth_date)) || str(d.birth_date) > today()) fail(422, 'วันเกิดไม่ถูกต้อง');
  if (String(d.password).length < 8) fail(422, 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร');
  const p = planOf(str(d.plan_id));
  if (!p) fail(422, 'ไม่พบแผนสมาชิกที่เลือก');
  const pay = paymentFields(d, p.price);
  if (members.some(m => m.email === str(d.email))) fail(409, DUP);
  const id = nextCode(members, 'member_id', 'M', 5);
  members.push({ member_id: id, first_name: str(d.first_name), last_name: str(d.last_name), phone: str(d.phone), email: str(d.email), birth_date: str(d.birth_date), join_date: today(), password: hashPassword(String(d.password)), admin_id: null }); // BR-10
  insertSubscription(id, str(d.plan_id), today(), p.duration_months, pay);
  login(req, res, { id, role: 'member', first_name: str(d.first_name), last_name: str(d.last_name) });
  res.statusCode = 201;
  return { ok: true, member_id: id };
});

api('members', async ({ req, res, body: d }) => {
  const u = need(req, ['admin']);
  if (req.method === 'GET') return { items: members.map(m => ({ ...pub(m, 'password'), end_date: subs.filter(s => s.member_id === m.member_id).reduce((x, s) => (s.end_date > x ? s.end_date : x), '') || null }))
    .sort((a, b) => (b.join_date.localeCompare(a.join_date)) || b.member_id.localeCompare(a.member_id)) };
  if (req.method !== 'POST') fail(405, 'Method not allowed');
  for (const k of ['first_name', 'last_name', 'phone', 'email', 'birth_date', 'join_date', 'password', 'plan_id', 'subscription_start', 'payment_method']) if (!str(d[k])) fail(422, `กรุณากรอก ${k}`);
  if (!/^[0-9]{10}$/.test(str(d.phone))) fail(422, 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(d.email))) fail(422, 'รูปแบบอีเมลไม่ถูกต้อง');
  for (const k of ['birth_date', 'join_date', 'subscription_start']) if (!dateOk(str(d[k]))) fail(422, `วันที่ ${k} ไม่ถูกต้อง`);
  let id = str(d.member_id).toUpperCase();
  if (id && !/^M[0-9]{5}$/.test(id)) fail(422, 'รหัสสมาชิกต้องเป็นรูปแบบ M00001');
  const p = planOf(str(d.plan_id));
  if (!p) fail(422, 'ไม่พบแผนสมาชิก');
  const pay = paymentFields(d, p.price);
  id = id || nextCode(members, 'member_id', 'M', 5);
  if (members.some(m => m.member_id === id || m.email === str(d.email))) fail(409, DUP);
  members.push({ member_id: id, first_name: str(d.first_name), last_name: str(d.last_name), phone: str(d.phone), email: str(d.email), birth_date: str(d.birth_date), join_date: str(d.join_date), password: hashPassword(String(d.password)), admin_id: u.id }); // BR-10
  insertSubscription(id, str(d.plan_id), str(d.subscription_start), p.duration_months, pay);
  res.statusCode = 201;
  return { ok: true, member_id: id };
});

api('plans', async ({ req, body: d }) => {
  need(req, ['admin']);
  if (req.method === 'GET') return { items: [...plans].sort((a, b) => a.plan_id.localeCompare(b.plan_id)).map(p => ({ ...p })) };
  if (req.method === 'DELETE') {
    const i = plans.findIndex(p => p.plan_id === str(d.plan_id));
    if (i >= 0) { if (subs.some(s => s.plan_id === plans[i].plan_id)) fail(409, FK); plans.splice(i, 1); }
    return { ok: true };
  }
  if (req.method !== 'POST' && req.method !== 'PUT') fail(405, 'Method not allowed');
  const months = parseInt(d.duration_months, 10), price = Number(d.price);
  if (!str(d.plan_id) || !str(d.plan_name) || !(months >= 1 && months <= 99) || isNaN(price) || price < 0) fail(422, 'กรุณาตรวจสอบรหัส ชื่อ ระยะเวลา 1-99 เดือน และราคาไม่ติดลบ');
  const row = { plan_id: str(d.plan_id), plan_name: str(d.plan_name), duration_months: months, price };
  if (plans.some(p => p.plan_name === row.plan_name && p.plan_id !== row.plan_id)) fail(409, DUP);
  const ex = planOf(row.plan_id);
  if (req.method === 'POST') { if (ex) fail(409, DUP); plans.push(row); } else if (ex) Object.assign(ex, row);
  return { ok: true };
});

api('trainers', async ({ req, body: d }) => {
  need(req, ['admin']);
  if (req.method === 'GET') return { items: [...trainers].sort((a, b) => a.trainer_id.localeCompare(b.trainer_id)).map(t => pub(t, 'password')) };
  if (req.method === 'DELETE') {
    const i = trainers.findIndex(t => t.trainer_id === str(d.trainer_id));
    if (i >= 0) { if (schedules.some(s => s.trainer_id === trainers[i].trainer_id)) fail(409, FK); trainers.splice(i, 1); }
    return { ok: true };
  }
  if (req.method !== 'POST' && req.method !== 'PUT') fail(405, 'Method not allowed');
  for (const k of ['trainer_id', 'first_name', 'last_name', 'phone', 'specialty', 'username']) if (!str(d[k])) fail(422, `กรุณากรอก ${k}`);
  const row = { trainer_id: str(d.trainer_id), first_name: str(d.first_name), last_name: str(d.last_name), phone: str(d.phone), specialty: str(d.specialty), username: str(d.username) };
  if (trainers.some(t => t.username === row.username && t.trainer_id !== row.trainer_id)) fail(409, DUP);
  const ex = trainerOf(row.trainer_id);
  if (req.method === 'POST') {
    if (!d.password) fail(422, 'กรุณากำหนดรหัสผ่าน');
    if (ex) fail(409, DUP);
    trainers.push({ ...row, password: hashPassword(String(d.password)) });
  } else if (ex) { Object.assign(ex, row); if (d.password) ex.password = hashPassword(String(d.password)); }
  return { ok: true };
});

const classesApi = async ({ req, q, body: d }) => {
  need(req, ['admin', 'trainer', 'member']);
  if (req.method === 'GET') {
    const m = new Date(), start = q.get('start') || `${m.getFullYear()}-${pad(m.getMonth() + 1)}-01`;
    const end = q.get('end') || `${m.getFullYear()}-${pad(m.getMonth() + 1)}-${pad(new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate())}`;
    return {
      items: schedules.filter(s => s.class_date >= start && s.class_date <= end)
        .sort((a, b) => a.class_date.localeCompare(b.class_date) || a.start_time.localeCompare(b.start_time))
        .map(s => { const t = trainerOf(s.trainer_id); return { ...s, first_name: t.first_name, last_name: t.last_name, seats_remaining: s.max_seats - activeCount(s.schedule_id) }; }),
      trainers: [...trainers].sort((a, b) => a.first_name.localeCompare(b.first_name)).map(t => ({ trainer_id: t.trainer_id, first_name: t.first_name, last_name: t.last_name })),
    };
  }
  need(req, ['admin']);
  if (req.method === 'DELETE') {
    const i = schedules.findIndex(s => s.schedule_id === str(d.schedule_id));
    if (i >= 0) { if (bookings.some(b => b.schedule_id === schedules[i].schedule_id)) fail(409, FK); schedules.splice(i, 1); }
    return { ok: true };
  }
  if (req.method !== 'POST' && req.method !== 'PUT') fail(405, 'Method not allowed');
  for (const k of ['schedule_id', 'class_name', 'class_date', 'start_time', 'end_time', 'room', 'max_seats', 'trainer_id']) if (!str(d[k])) fail(422, `กรุณากรอก ${k}`);
  const seats = parseInt(d.max_seats, 10);
  if (str(d.end_time) <= str(d.start_time) || !(seats >= 1 && seats <= 999)) fail(422, 'เวลาเลิกต้องมากกว่าเวลาเริ่ม และจำนวนที่นั่ง 1-999'); // BR-3
  if (!validDate(str(d.class_date)) || !trainerOf(str(d.trainer_id))) fail(409, FK);
  const row = { schedule_id: str(d.schedule_id), class_name: str(d.class_name), class_date: str(d.class_date), start_time: T(str(d.start_time)), end_time: T(str(d.end_time)), room: str(d.room), max_seats: seats, trainer_id: str(d.trainer_id) };
  const ex = schedOf(row.schedule_id);
  if (req.method === 'POST') { if (ex) fail(409, DUP); schedules.push(row); } else if (ex) Object.assign(ex, row);
  return { ok: true };
};
api('classes', classesApi);
api('schedule', classesApi);

api('subscriptions', async ({ req, res, body: d }) => {
  need(req, ['admin']);
  if (req.method === 'GET') return {
    items: subs.map(s => { const m = memberOf(s.member_id), p = planOf(s.plan_id); return { ...s, first_name: m.first_name, last_name: m.last_name, plan_name: p.plan_name, subscription_status: s.end_date >= today() ? 'ACTIVE' : 'EXPIRED' }; })
      .sort((a, b) => b.start_date.localeCompare(a.start_date) || a.member_id.localeCompare(b.member_id)),
    members: [...members].sort((a, b) => a.member_id.localeCompare(b.member_id)).map(m => ({ member_id: m.member_id, first_name: m.first_name, last_name: m.last_name })),
    plans: [...plans].sort((a, b) => a.plan_id.localeCompare(b.plan_id)).map(p => ({ ...p })),
  };
  if (req.method !== 'POST') fail(405, 'Method not allowed');
  for (const k of ['member_id', 'plan_id', 'start_date', 'payment_method']) if (!str(d[k])) fail(422, `กรุณากรอก ${k}`);
  if (!validDate(str(d.start_date))) fail(422, 'วันเริ่มสมัครไม่ถูกต้อง');
  const p = planOf(str(d.plan_id));
  if (!p) fail(422, 'ไม่พบแผนสมาชิก');
  const end = insertSubscription(str(d.member_id), str(d.plan_id), str(d.start_date), p.duration_months, paymentFields(d, p.price));
  res.statusCode = 201;
  return { ok: true, end_date: end };
});

// BR-1 ที่นั่งไม่เกิน max_seats | BR-12 แพ็กเกจครอบคลุม class_date | BR-13 ห้ามจองรอบที่เริ่มแล้ว
api('bookings', async ({ req, res, body }) => {
  const u = need(req, ['admin', 'trainer', 'member']);
  if (req.method === 'GET') {
    return { items: bookings.filter(b => u.role === 'member' ? b.member_id === u.id : u.role === 'trainer' ? schedOf(b.schedule_id).trainer_id === u.id : true)
      .map(b => { const m = memberOf(b.member_id), s = schedOf(b.schedule_id); return { member_id: b.member_id, first_name: m.first_name, last_name: m.last_name, schedule_id: b.schedule_id, class_name: s.class_name, class_date: s.class_date, start_time: s.start_time, booking_datetime: b.booking_datetime, booking_status: b.booking_status }; })
      .sort((a, b) => b.class_date.localeCompare(a.class_date) || b.start_time.localeCompare(a.start_time)) };
  }
  if (req.method === 'POST') {
    if (u.role === 'trainer') fail(403, 'เทรนเนอร์ไม่มีสิทธิ์สร้างการจอง');
    const sid = str(body.schedule_id), mid = u.role === 'member' ? u.id : str(body.member_id);
    if (!sid || !mid) fail(422, 'กรุณาระบุสมาชิกและรอบคลาส');
    const s = schedOf(sid);
    if (!s) fail(422, 'ไม่พบรอบคลาส');
    if (fmtDT(parseD(s.class_date)).slice(0, 10) + ' ' + s.start_time < now()) fail(422, 'รอบคลาสนี้เริ่มไปแล้ว ไม่สามารถจองได้'); // BR-13
    if (!memberOf(mid)) fail(422, 'ไม่พบสมาชิก');
    if (!hasActiveSub(mid, s.class_date)) fail(422, 'แพ็กเกจของสมาชิกไม่ครอบคลุมวันที่เรียน'); // BR-12
    const old = bookings.find(b => b.member_id === mid && b.schedule_id === sid);
    if (old && old.booking_status !== 'CANCELLED') fail(422, 'สมาชิกจองรอบนี้ไว้แล้ว');
    if (activeCount(sid) >= s.max_seats) fail(422, 'คลาสเต็มแล้ว ไม่สามารถจองเพิ่มได้'); // BR-1
    if (old) { old.booking_status = 'BOOKED'; old.booking_datetime = now(); }
    else bookings.push({ member_id: mid, schedule_id: sid, booking_datetime: now(), booking_status: 'BOOKED' });
    res.statusCode = 201;
    return { ok: true };
  }
  if (req.method !== 'PATCH') fail(405, 'Method not allowed');
  const { booking_status: status, member_id: mid = '', schedule_id: sid = '' } = body;
  if (!['BOOKED', 'CANCELLED', 'ATTENDED', 'NO_SHOW'].includes(status)) fail(422, 'สถานะไม่ถูกต้อง'); // BR-5
  const s = schedOf(sid);
  if (u.role === 'trainer' && !(s && s.trainer_id === u.id)) fail(403, 'ไม่มีสิทธิ์จัดการรอบคลาสนี้');
  if (u.role === 'member' && mid !== u.id) fail(403, 'ไม่มีสิทธิ์');
  if (u.role === 'member' && status !== 'CANCELLED') fail(403, 'สมาชิกยกเลิกได้เท่านั้น');
  if (!s) fail(422, 'ไม่พบรอบคลาส');
  if (status !== 'CANCELLED' && bookings.filter(b => b.schedule_id === sid && b.booking_status !== 'CANCELLED' && b.member_id !== mid).length >= s.max_seats) fail(422, 'จำนวนจองเต็มตาม max_seats');
  const b = bookings.find(x => x.member_id === mid && x.schedule_id === sid);
  if (b) b.booking_status = status;
  return { ok: true };
});

// เครื่องกลางหน้าประตู ไม่ต้องล็อกอิน — ตรวจ BR-8
api('checkin', async ({ req, res, body }) => {
  if (req.method === 'GET') {
    need(req, ['admin']);
    return { items: checkins.map(c => { const m = memberOf(c.member_id); return { ...c, first_name: m.first_name, last_name: m.last_name }; })
      .sort((a, b) => b.check_in_time.localeCompare(a.check_in_time) || a.member_id.localeCompare(b.member_id)) };
  }
  if (req.method !== 'POST') fail(405, 'Method not allowed');
  const mid = str(body.member_id).toUpperCase();
  if (!mid) fail(422, 'กรุณาระบุรหัสสมาชิก');
  if (!memberOf(mid)) fail(404, 'ไม่พบสมาชิก');
  if (!hasActiveSub(mid, today())) fail(403, 'สมาชิกไม่มีแพ็กเกจที่ใช้งานได้');
  const n = checkins.filter(c => c.member_id === mid).reduce((m, c) => Math.max(m, c.check_in_no), 0) + 1;
  const t = now();
  checkins.push({ member_id: mid, check_in_no: n, check_in_time: t });
  res.statusCode = 201;
  return { ok: true, check_in_no: n, check_in_time: t };
});

api('profile', async ({ req }) => { // เห็นเฉพาะข้อมูลตนเอง ไม่ส่ง password (BR-14)
  const u = need(req, ['member']);
  const m = memberOf(u.id);
  if (!m) fail(404, 'ไม่พบสมาชิก');
  const profile = { ...pub(m, 'password', 'admin_id'), age: ageOf(m.birth_date) };
  const history = subs.filter(s => s.member_id === u.id).map(s => { const p = planOf(s.plan_id); return { plan_id: s.plan_id, plan_name: p.plan_name, duration_months: p.duration_months, price: p.price, start_date: s.start_date, end_date: s.end_date, payment_method: s.payment_method, amount_paid: s.amount_paid, payment_date: s.payment_date }; })
    .sort((a, b) => b.end_date.localeCompare(a.end_date) || b.start_date.localeCompare(a.start_date));
  const current = history[0] || null;
  profile.subscription_status = current && current.end_date >= today() ? 'ACTIVE' : 'EXPIRED'; // BR-7
  return { profile, current, history };
});

api('dashboard', async ({ req }) => {
  need(req, ['admin']);
  const t = today();
  return {
    members: members.length, trainers: trainers.length, plans: plans.length,
    classes: schedules.filter(s => s.class_date >= t).length,
    expired: members.filter(m => !subs.some(s => s.member_id === m.member_id && s.end_date >= t)).length,
    total_revenue: subs.reduce((x, s) => x + s.amount_paid, 0), // BR-17
  };
});

api('trainer_report', async ({ req, q }) => {
  const u = need(req, ['trainer', 'admin']);
  const id = u.role === 'trainer' ? u.id : str(q.get('trainer_id'));
  const items = schedules.filter(s => !id || s.trainer_id === id).map(s => {
    const t = trainerOf(s.trainer_id);
    return { schedule_id: s.schedule_id, class_name: s.class_name, class_date: s.class_date, start_time: s.start_time, end_time: s.end_time, room: s.room, max_seats: s.max_seats, first_name: t.first_name, last_name: t.last_name,
      booked: activeCount(s.schedule_id), attended: bookings.filter(b => b.schedule_id === s.schedule_id && b.booking_status === 'ATTENDED').length };
  }).sort((a, b) => b.class_date.localeCompare(a.class_date) || b.start_time.localeCompare(a.start_time));
  return { items, trainers: u.role === 'admin' ? [...trainers].sort((a, b) => a.trainer_id.localeCompare(b.trainer_id)).map(t => ({ trainer_id: t.trainer_id, first_name: t.first_name, last_name: t.last_name })) : [] };
});

// ---------- HTTP + ไฟล์ static ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const send = (res, status, obj) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise(r => { let s = ''; req.on('data', c => { s += c; if (s.length > 1e6) req.destroy(); }); req.on('end', () => { try { r(s ? JSON.parse(s) : {}); } catch (_) { r({}); } }); });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const m = /^\/api\/([a-z_]+)\.php$/.exec(url.pathname);
  if (m) {
    const fn = routes[m[1]];
    if (!fn) return send(res, 404, { error: 'Not found' });
    try {
      const body = req.method === 'GET' ? {} : await readBody(req);
      res.statusCode = 200;
      const out = await fn({ req, res, q: url.searchParams, body });
      return send(res, res.statusCode, out);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error(e); return send(res, 500, { error: 'เกิดข้อผิดพลาดที่เซิร์ฟเวอร์: ' + e.message });
    }
  }
  if (url.pathname === '/') { res.statusCode = 302; res.setHeader('Location', '/pages/login/login.html'); return res.end(); }
  if (url.pathname.startsWith('/pages/') || url.pathname.startsWith('/assets/')) {
    const file = path.normalize(path.join(__dirname, decodeURIComponent(url.pathname)));
    if (!file.startsWith(path.join(__dirname, 'pages')) && !file.startsWith(path.join(__dirname, 'assets'))) return send(res, 403, { error: 'Forbidden' });
    return fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, { error: 'Not found' });
      res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream'); res.end(data);
    });
  }
  send(res, 404, { error: 'Not found' });
});
const PORT = process.env.PORT || 8000;
if (require.main === module) server.listen(PORT, () => console.log(`เปิดเว็บ (โหมดเดโม ไม่ใช้ฐานข้อมูล) ที่ http://localhost:${PORT}/pages/login/login.html`));
module.exports = server;
