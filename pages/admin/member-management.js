document.addEventListener('DOMContentLoaded', async () => {
  const u = await guard(['admin']);
  if (!u) return;
  try {
    const [d, p] = await Promise.all([apiFetch('members.php'), apiFetch('plans.php')]);
    document.querySelector('#members-rows').innerHTML = d.items.map(m => `<tr><td>${escapeHtml(m.member_id)}</td><td>${escapeHtml(m.first_name + ' ' + m.last_name)}</td><td>${escapeHtml(m.phone)}</td><td>${escapeHtml(m.email)}</td><td>${escapeHtml(m.join_date)}</td><td>${escapeHtml(m.end_date || '-')}</td><td>${escapeHtml(m.admin_id || 'สมัครเอง')}</td></tr>`).join('');
    document.querySelector('#new-member-plan').innerHTML = p.items.map(x => `<option value="${escapeHtml(x.plan_id)}">${escapeHtml(x.plan_name)} (${x.duration_months} เดือน)</option>`).join('');
  } catch (e) { showAlert(e.message, 'danger'); }
});
document.querySelector('#member-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.currentTarget));
  try { await apiFetch('members.php', { method: 'POST', body: JSON.stringify(payload) }); location.reload(); }
  catch (err) { showAlert(err.message, 'danger'); }
});
