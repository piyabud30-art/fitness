document.addEventListener('DOMContentLoaded', async () => {
  const slot = document.querySelector('[data-sidebar]');
  if (!slot) return;
  let role = null;
  try { role = (await apiFetch('auth.php?action=me')).user?.role || null; } catch (e) { role = null; }
  // [icon, label, url, roles ที่เห็นเมนู] — 'public' = ทุกคนรวมถึงคนที่ยังไม่ล็อกอิน
  const links = [
    ['bi-grid-1x2', 'Dashboard', '../admin/dashboard.html', ['admin']],
    ['bi-calendar-week', 'Class Schedule', '../class-schedule/weekly-schedule.html', ['member', 'trainer', 'admin']],
    ['bi-person-vcard', 'Member Profile', '../member/profile.html', ['member']],
    ['bi-person-check', 'Check-in', '../member/checkin.html', ['public']],
    ['bi-clipboard-data', 'Trainer Report', '../trainer/class-report.html', ['trainer', 'admin']],
    ['bi-people', 'Member Management', '../admin/member-management.html', ['admin']],
    ['bi-credit-card', 'Subscriptions', '../membership/subscription.html', ['admin']],
    ['bi-tags', 'Membership Plans', '../membership/plan-management.html', ['admin']],
    ['bi-person-badge', 'Trainer Management', '../admin/trainer-management.html', ['admin']],
    ['bi-calendar-plus', 'Class Management', '../admin/class-management.html', ['admin']],
    ['bi-journal-check', 'Booking & Check-in', '../admin/booking-checkin.html', ['admin']],
  ];
  if (!role) {
    links.push(['bi-box-arrow-in-right', 'เข้าสู่ระบบ', '../login/login.html', ['public']]);
    links.push(['bi-person-plus', 'สมัครสมาชิก', '../register/register.html', ['public']]);
  }
  const visible = links.filter(([, , , roles]) => roles.includes('public') || (role && roles.includes(role)));
  slot.innerHTML = `<div class="d-flex align-items-center gap-2 px-3 py-4"><div class="brand-mark">F</div><strong class="brand-text">FITNESS HUB</strong></div><nav class="px-2 d-grid gap-1">${visible.map(([ic, n, u]) => `<a href="${u}" class="${location.pathname.endsWith(u.split('/').pop()) ? 'active' : ''}"><i class="bi ${ic}"></i><span class="nav-label">${n}</span></a>`).join('')}</nav>`;
});
