document.addEventListener('DOMContentLoaded', async () => {
  const u = await guard(['member']);
  if (!u) return;
  const host = document.querySelector('#profile-content');
  try {
    const r = await apiFetch('profile.php');
    const p = r.profile, c = r.current;
    const money = v => Number(v).toLocaleString('th-TH', { minimumFractionDigits: 2 });
    const planBox = c ? `<hr><div class="text-secondary small">แผนปัจจุบัน</div><strong>${escapeHtml(c.plan_name)}</strong> (${c.duration_months} เดือน, ราคา ${money(c.price)} บาท)
      <hr><div class="text-secondary small">ช่วงเวลาแพ็กเกจ</div><strong>${escapeHtml(c.start_date)} ถึง ${escapeHtml(c.end_date)}</strong>
      <hr><div class="text-secondary small">การชำระเงินล่าสุด</div><strong>${escapeHtml(c.payment_method)} · ${money(c.amount_paid)} บาท · ${escapeHtml(c.payment_date)}</strong>` : '<hr><span class="text-secondary">ยังไม่มีการสมัครแผน</span>';
    const rows = r.history.map(h => `<tr><td>${escapeHtml(h.plan_name)}</td><td>${escapeHtml(h.start_date)}</td><td>${escapeHtml(h.end_date)}</td><td>${escapeHtml(h.payment_method)}</td><td class="text-end">${money(h.amount_paid)}</td><td>${escapeHtml(h.payment_date)}</td></tr>`).join('');
    host.innerHTML = `<div class="row g-3">
      <div class="col-md-6"><div class="border rounded p-3">
        <div class="text-secondary small">รหัสสมาชิก</div><strong>${escapeHtml(p.member_id)}</strong><hr>
        <div class="text-secondary small">ชื่อ-นามสกุล</div><strong>${escapeHtml(p.first_name + ' ' + p.last_name)}</strong><hr>
        <div class="text-secondary small">โทรศัพท์ / อีเมล</div><strong>${escapeHtml(p.phone)} / ${escapeHtml(p.email)}</strong><hr>
        <div class="text-secondary small">วันเกิด / อายุ</div><strong>${escapeHtml(p.birth_date)} / ${p.age} ปี</strong><hr>
        <div class="text-secondary small">วันที่สมัครเป็นสมาชิก</div><strong>${escapeHtml(p.join_date)}</strong></div></div>
      <div class="col-md-6"><div class="border rounded p-3"><span class="badge ${p.subscription_status === 'ACTIVE' ? 'text-bg-success' : 'text-bg-secondary'}">${p.subscription_status}</span>${planBox}</div></div>
      <div class="col-12"><h2 class="h6">ประวัติการสมัครแผน</h2><div class="table-responsive"><table class="table table-sm"><thead><tr><th>แผน</th><th>เริ่ม</th><th>หมดอายุ</th><th>ช่องทางชำระ</th><th class="text-end">ยอดชำระ</th><th>วันที่ชำระ</th></tr></thead><tbody>${rows || '<tr><td colspan="6">ไม่มีประวัติ</td></tr>'}</tbody></table></div></div></div>`;
  } catch (e) { host.textContent = e.message; }
});
