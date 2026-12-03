document.addEventListener('DOMContentLoaded', async () => {
  const user = await guard(['member', 'trainer', 'admin']);
  if (!user) return;
  const today = new Date();
  const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const end = new Date(monday); end.setDate(monday.getDate() + 6);
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  document.querySelector('#start-date').value = fmt(monday);
  document.querySelector('#end-date').value = fmt(end);

  async function load() {
    try {
      const a = document.querySelector('#start-date').value, b = document.querySelector('#end-date').value;
      const data = await apiFetch(`schedule.php?start=${a}&end=${b}`);
      // สมาชิก: ดึงการจองของตนเองเพื่อแสดงปุ่ม จอง / ยกเลิก ให้ถูกสถานะ
      const mine = {};
      if (user.role === 'member') (await apiFetch('bookings.php')).items.forEach(x => { mine[x.schedule_id] = x.booking_status; });
      document.querySelector('#schedule-rows').innerHTML = data.items.map(x => {
        const started = new Date(`${x.class_date}T${x.start_time}`) < new Date();
        let action = '-';
        if (user.role === 'member') {
          const st = mine[x.schedule_id];
          if (st && st !== 'CANCELLED') action = (st === 'BOOKED' && !started) ? `<button class="btn btn-sm btn-outline-danger" data-cancel="${escapeHtml(x.schedule_id)}">ยกเลิกการจอง</button>` : `<span class="badge text-bg-secondary">${escapeHtml(st)}</span>`;
          else if (started) action = '<span class="text-secondary small">เริ่มแล้ว</span>';
          else if (Number(x.seats_remaining) <= 0) action = '<span class="badge text-bg-danger">เต็ม</span>';
          else action = `<button class="btn btn-sm btn-primary" data-book="${escapeHtml(x.schedule_id)}">จอง</button>`;
        }
        return `<tr><td>${escapeHtml(x.class_name)}</td><td>${escapeHtml(x.class_date)}</td><td>${escapeHtml(x.start_time)} - ${escapeHtml(x.end_time)}</td><td>${escapeHtml(x.room)}</td><td>${escapeHtml(x.first_name + ' ' + x.last_name)}</td><td>${x.seats_remaining}/${x.max_seats}</td><td>${action}</td></tr>`;
      }).join('') || '<tr><td colspan="7">ไม่พบคลาส</td></tr>';
    } catch (e) { showAlert(e.message, 'danger'); }
  }
  document.querySelector('#load-schedule').onclick = load;
  document.querySelector('#schedule-rows').addEventListener('click', async e => {
    const book = e.target.closest('[data-book]'), cancel = e.target.closest('[data-cancel]');
    if (!book && !cancel) return;
    try {
      if (book) { await apiFetch('bookings.php', { method: 'POST', body: JSON.stringify({ schedule_id: book.dataset.book }) }); showAlert('จองคลาสสำเร็จ', 'success'); }
      else { await apiFetch('bookings.php', { method: 'PATCH', body: JSON.stringify({ member_id: user.id, schedule_id: cancel.dataset.cancel, booking_status: 'CANCELLED' }) }); showAlert('ยกเลิกการจองแล้ว', 'success'); }
      await load();
    } catch (err) { showAlert(err.message, 'danger'); }
  });
  load();
});
