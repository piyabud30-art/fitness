// P3: เครื่องกลางหน้าประตู ไม่ต้องล็อกอิน — เซิร์ฟเวอร์ตรวจ BR-8 (ต้องมีแพ็กเกจที่ใช้งานได้)
document.addEventListener('DOMContentLoaded', () => {
  const out = document.querySelector('#checkin-result');
  document.querySelector('#checkin-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const member_id = new FormData(form).get('member_id').trim().toUpperCase();
    try {
      const d = await apiFetch('checkin.php', { method: 'POST', body: JSON.stringify({ member_id }) });
      out.innerHTML = `<div class="alert alert-success">เช็คอินสำเร็จ ครั้งที่ ${escapeHtml(d.check_in_no)} เวลา ${escapeHtml(d.check_in_time)}</div>`;
      form.reset();
    } catch (err) {
      out.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  });
});
