// P4: เทรนเนอร์เห็นเฉพาะรอบของตัวเอง | แอดมินเลือกดูทุกเทรนเนอร์หรือรายคนได้
document.addEventListener('DOMContentLoaded', async () => {
  const u = await guard(['trainer', 'admin']);
  if (!u) return;
  const host = document.querySelector('#trainer-report');
  async function load(trainerId) {
    try {
      const r = await apiFetch('trainer_report.php' + (trainerId ? `?trainer_id=${encodeURIComponent(trainerId)}` : ''));
      const filter = u.role === 'admin'
        ? `<div class="mb-3" style="max-width:320px"><label class="form-label">เทรนเนอร์</label><select class="form-select" id="trainer-filter"><option value="">ทุกเทรนเนอร์</option>${r.trainers.map(t => `<option value="${escapeHtml(t.trainer_id)}" ${t.trainer_id.trim() === trainerId ? 'selected' : ''}>${escapeHtml(t.trainer_id.trim() + ' ' + t.first_name + ' ' + t.last_name)}</option>`).join('')}</select></div>` : '';
      const rows = r.items.map(x => `<tr><td>${escapeHtml(x.class_date)}</td><td>${escapeHtml(x.start_time)}-${escapeHtml(x.end_time)}</td><td>${escapeHtml(x.class_name)}</td><td>${escapeHtml(x.room)}</td><td>${escapeHtml(x.first_name + ' ' + x.last_name)}</td><td>${x.booked}/${x.max_seats}</td><td>${x.attended}</td></tr>`).join('');
      host.innerHTML = `${filter}<div class="table-responsive"><table class="table table-striped"><thead><tr><th>วันที่</th><th>เวลา</th><th>คลาส</th><th>ห้อง</th><th>เทรนเนอร์</th><th>จอง/ที่นั่ง</th><th>เข้าเรียน</th></tr></thead><tbody>${rows || '<tr><td colspan="7">ยังไม่มีข้อมูลคลาส</td></tr>'}</tbody></table></div>`;
      document.querySelector('#trainer-filter')?.addEventListener('change', e => load(e.target.value));
    } catch (e) { host.textContent = e.message; }
  }
  load('');
});