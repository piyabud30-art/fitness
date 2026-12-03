document.addEventListener('DOMContentLoaded', async () => {
  if (!await guard(['admin'])) return;
  const host = document.querySelector('#subscription-form-placeholder');
  const money = v => Number(v).toLocaleString('th-TH', { minimumFractionDigits: 2 });
  host.innerHTML = `<form id="f" class="row g-2 mb-4">
    <div class="col-md-4"><label class="form-label">สมาชิก (member_id)</label><select class="form-select" name="member_id" id="member" required></select></div>
    <div class="col-md-4"><label class="form-label">แผนสมาชิก (plan_id)</label><select class="form-select" name="plan_id" id="plan" required></select></div>
    <div class="col-md-4"><label class="form-label">วันเริ่มสมัคร (start_date)</label><input class="form-control" type="date" name="start_date" required></div>
    <div class="col-md-4"><label class="form-label">ช่องทางชำระเงิน (payment_method)</label><select class="form-select" name="payment_method" required><option value="CASH">CASH</option><option value="CREDIT_CARD">CREDIT_CARD</option><option value="PROMPTPAY">PROMPTPAY</option></select></div>
    <div class="col-md-4"><label class="form-label">ยอดที่ชำระ (amount_paid)</label><input class="form-control" type="number" min="0" step="0.01" name="amount_paid" placeholder="ว่าง = ราคาแผน"></div>
    <div class="col-md-4"><label class="form-label">วันที่ชำระ (payment_date)</label><input class="form-control" type="date" name="payment_date"></div>
    <div class="col-12 text-secondary small">วันหมดอายุ (end_date) ระบบคำนวณจากระยะเวลาของแผน</div>
    <div class="col-12"><button class="btn btn-primary">บันทึกการสมัคร/ต่ออายุ</button></div></form>
    <div class="table-responsive"><table class="table"><thead><tr><th>สมาชิก</th><th>แผน</th><th>เริ่ม</th><th>หมดอายุ</th><th>ช่องทางชำระ</th><th class="text-end">ยอดชำระ</th><th>วันที่ชำระ</th><th>สถานะ</th></tr></thead><tbody id="rows"></tbody></table></div>`;
  async function load() {
    const d = await apiFetch('subscriptions.php');
    document.querySelector('#member').innerHTML = d.members.map(x => `<option value="${escapeHtml(x.member_id)}">${escapeHtml(x.member_id + ' ' + x.first_name + ' ' + x.last_name)}</option>`).join('');
    document.querySelector('#plan').innerHTML = d.plans.map(x => `<option value="${escapeHtml(x.plan_id)}">${escapeHtml(x.plan_name)} (${x.duration_months} เดือน, ${money(x.price)} บาท)</option>`).join('');
    document.querySelector('#rows').innerHTML = d.items.map(x => `<tr><td>${escapeHtml(x.member_id + ' ' + x.first_name + ' ' + x.last_name)}</td><td>${escapeHtml(x.plan_name)}</td><td>${escapeHtml(x.start_date)}</td><td>${escapeHtml(x.end_date)}</td><td>${escapeHtml(x.payment_method)}</td><td class="text-end">${money(x.amount_paid)}</td><td>${escapeHtml(x.payment_date)}</td><td>${escapeHtml(x.subscription_status)}</td></tr>`).join('') || '<tr><td colspan="8">ไม่มีประวัติ</td></tr>';
  }
  try { await load(); } catch (e) { showAlert(e.message, 'danger'); }
  document.querySelector('#f').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const r = await apiFetch('subscriptions.php', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))) });
      await load();
      showAlert('บันทึกการสมัครแล้ว หมดอายุ ' + r.end_date, 'success');
    } catch (x) { showAlert(x.message, 'danger'); }
  });
});
