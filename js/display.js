/* จอเรียกคิวสาธารณะ — เปิดด้วย display.html#key=DISPLAY_KEY */
(function () {
  'use strict';
  const { $, api } = DQ;
  DQ.token = new URLSearchParams(location.hash.slice(1)).get('key') || '';
  let last = null, branded = false;
  function clock() {
    $('#time').textContent = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()) + ' น.';
    $('#date').textContent = DQ.dateLong(DQ.today());
  }
  async function tick() {
    let wait = 5000;
    try {
      if (!DQ.token) throw new Error('ไม่พบ Display Key ใน URL (เปิดด้วย display.html#key=...)');
      if (!branded) { DQ.applyBranding((await api('public.config', {}, { quiet: true })).branding); branded = true; }
      const d = await api('display.data', {}, { quiet: true }), c = d.current;
      $('#q').textContent = c ? c.queue : '---';
      $('#name').textContent = c && c.name ? 'คุณ' + c.name : '';
      $('#st').textContent = c ? c.status : 'รอเรียกคิว';
      $('#room').textContent = c && c.room ? '➜ ' + c.room : '';
      $('#next').innerHTML = d.next.length ? d.next.map(q => `<div>${DQ.esc(q)}</div>`).join('') : '<div>—</div>';
      const key = c ? c.queue + c.callKey : '';
      if (last !== null && key && key !== last) { const el = $('#cur'); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
      last = key;
      $('#err').textContent = '';
    } catch (e) { $('#err').textContent = '⚠ ' + e.message; wait = 15000; }
    setTimeout(tick, wait);
  }
  clock(); setInterval(clock, 1000); tick();
})();
