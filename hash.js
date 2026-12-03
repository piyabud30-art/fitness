// รหัสผ่านใช้ scrypt ของ Node (ไม่ต้องติดตั้งแพ็กเกจเพิ่ม)
// สร้าง hash สำหรับวางใน SQL:  node hash.js รหัสผ่านที่ต้องการ
const crypto = require('crypto');
const hashPassword = pw => { const salt = crypto.randomBytes(16).toString('hex'); return `scrypt$${salt}$${crypto.scryptSync(pw, salt, 64).toString('hex')}`; };
const verifyPassword = (pw, stored) => {
  const [alg, salt, hex] = String(stored).split('$');
  if (alg !== 'scrypt' || !salt || !hex) return false;
  const a = crypto.scryptSync(pw, salt, 64), b = Buffer.from(hex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
module.exports = { hashPassword, verifyPassword };
if (require.main === module) console.log(hashPassword(process.argv[2] || ''));
