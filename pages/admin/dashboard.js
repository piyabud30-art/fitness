document.addEventListener('DOMContentLoaded', async () => {
  const user = await guard(['admin']);
  if (!user) return;
  try {
    const d = await apiFetch('dashboard.php');
    for (const k of ['members', 'trainers', 'plans', 'classes', 'expired']) document.getElementById(k).textContent = Number(d[k]).toLocaleString();
    // total_revenue = SUM(SUBSCRIPTION.amount_paid) (BR-17)
    document.getElementById('revenue').textContent = Number(d.total_revenue).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' บาท';
  } catch (e) { showAlert(e.message, 'danger'); }
});
