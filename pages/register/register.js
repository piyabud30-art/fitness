// สมัครสมาชิกด้วยตนเอง (MEMBER.admin_id = NULL) — สร้าง MEMBER + SUBSCRIPTION แถวแรกพร้อมการชำระเงิน
document.addEventListener('DOMContentLoaded', async () => {
  try {
    const d = await apiFetch('register.php');
    document.querySelector('#plan').innerHTML = d.plans.map(p => `<option value="${escapeHtml(p.plan_id)}">${escapeHtml(p.plan_name)} (${p.duration_months} เดือน, ${Number(p.price).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท)</option>`).join('');
  } catch (e) { showAlert(e.message, 'danger'); }
  document.querySelector('#register-form').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await apiFetch('register.php', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))) });
      location.href = '../member/profile.html';
    } catch (err) { showAlert(err.message, 'danger'); }
  });
});
