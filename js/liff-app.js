/* หน้าประชาชน (LINE LIFF) */
(function () {
  'use strict';
  const { $, $$, esc, api, run } = DQ;
  const view = $('#view');
  let cfg = null, form = {};
  const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

  function page(title, html, back) {
    view.innerHTML = (title ? `<div class="topbar"><button class="btn ghost sm" id="back">← กลับ</button><h2>${esc(title)}</h2></div>` : '') + html;
    if (title) $('#back').onclick = back || home;
    window.scrollTo(0, 0);
  }

  async function init() {
    DQ.envBar();
    DQ.loading(true);
    try {
      cfg = await api('public.config');
      DQ.applyBranding(cfg.branding);
      if (!DQ_CONFIG.LIFF_ID) throw new Error('ยังไม่ได้ตั้งค่า LIFF_ID ในไฟล์ js/config.js');
      await liff.init({ liffId: DQ_CONFIG.LIFF_ID });
      if (!liff.isLoggedIn()) { liff.login({ redirectUri: location.href }); return; }
      try {
        DQ.token = (await api('public.lineLogin', { idToken: liff.getIDToken() })).token;
      } catch (e) {
        // ID Token ของ LINE มีอายุ ถ้าหมดอายุให้ login ใหม่หนึ่งครั้ง
        let tried = false;
        try { tried = sessionStorage.getItem('dq-relogin'); sessionStorage.setItem('dq-relogin', '1'); } catch (x) { tried = true; }
        if (e.code === 'LINE_AUTH' && !tried) { liff.logout(); liff.login({ redirectUri: location.href }); return; }
        throw e;
      }
      try { sessionStorage.removeItem('dq-relogin'); } catch (x) {}
      home();
    } catch (e) {
      page(null, `<div class="errbox">${esc(e.message)}</div><button class="btn block" id="retry">ลองใหม่</button>`);
      $('#retry').onclick = () => location.reload();
    } finally { DQ.loading(false); }
  }

  function home() {
    const items = [
      ['🦷', 'จองคิวทันตกรรม', startBooking], ['📅', 'นัดหมายของฉัน', () => listPage('mine')],
      ['🔎', 'ตรวจสอบคิว', () => listPage('check')], ['🔁', 'เลื่อนนัด', () => listPage('reschedule')],
      ['✖️', 'ยกเลิกนัด', () => listPage('cancel')], ['📖', 'ประวัติการจอง', () => listPage('history')],
      ['⭐', 'ประเมินความพึงพอใจ', () => listPage('feedback')], ['📞', 'ติดต่อเจ้าหน้าที่', contact]
    ];
    page(null, `<img class="homeimg" data-brand="homeimg" alt="" hidden>
      <p style="text-align:center" data-brand="welcome"></p>
      <div class="menu">${items.map((m, i) => `<button data-i="${i}"><span>${m[0]}</span>${m[1]}</button>`).join('')}</div>`);
    DQ.applyBranding(cfg.branding);
    $$('.menu button').forEach(b => b.onclick = run(() => items[b.dataset.i][2]()));
  }

  /* ---------- ขั้น 1: ผู้รับบริการ ---------- */
  function startBooking() {
    form = {};
    page('1/5 เลือกผู้รับบริการ', `
      <button class="choice" data-t="SELF"><b>🙋 จองให้ตนเอง</b></button>
      <button class="choice" data-t="FAMILY"><b>👨‍👩‍👧 จองให้สมาชิกในครอบครัว</b></button>`);
    $$('.choice').forEach(b => b.onclick = () => { form.bookingType = b.dataset.t; patientForm(); });
  }

  /* ---------- ขั้น 2: ข้อมูล ---------- */
  function birthSelects(iso) {
    const [y, m, dd] = iso ? iso.split('-').map(Number) : [0, 0, 0];
    const opt = (v, t, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${t}</option>`;
    const now = +DQ.today().slice(0, 4);
    let days = '', months = '', years = '';
    for (let i = 1; i <= 31; i++) days += opt(i, i, dd);
    MONTHS.forEach((t, i) => months += opt(i + 1, t, m));
    for (let c = now; c >= now - 115; c--) years += opt(c, c + 543, y); // value = ค.ศ., ป้าย = พ.ศ.
    return `<div class="row"><select id="bd" aria-label="วัน"><option value="">วัน</option>${days}</select>
      <select id="bm" aria-label="เดือน" style="flex:1.6"><option value="">เดือน</option>${months}</select>
      <select id="by" aria-label="ปี พ.ศ."><option value="">ปี พ.ศ.</option>${years}</select></div>`;
  }
  function patientForm() {
    const fam = form.bookingType === 'FAMILY', v = k => esc(form[k] || '');
    page('2/5 ข้อมูลผู้รับบริการ', `<form class="card" id="pf" novalidate>
      ${fam ? `<b>ข้อมูลผู้จอง</b>
        <label class="f">ชื่อ-นามสกุลผู้จอง *</label><input id="bookerName" value="${v('bookerName')}" maxlength="200">
        <label class="f">ความสัมพันธ์กับผู้รับบริการ *</label><input id="relationship" value="${v('relationship')}" placeholder="เช่น บุตร มารดา คู่สมรส" maxlength="60">
        <hr style="border:0;border-top:1px solid var(--line);margin:20px 0"><b>ข้อมูลผู้รับบริการ</b>` : ''}
      <label class="f">ชื่อ *</label><input id="firstName" value="${v('firstName')}" maxlength="100">
      <label class="f">นามสกุล *</label><input id="lastName" value="${v('lastName')}" maxlength="100">
      <label class="f">เบอร์โทรศัพท์ *</label><input id="phone" value="${v('phone')}" inputmode="tel" maxlength="12">
      <label class="f">วันเกิด (ไม่บังคับ)</label>${birthSelects(form.birthDate)}
      <label class="f">ชื่อเล่น (ไม่บังคับ)</label><input id="nickname" value="${v('nickname')}" maxlength="40">
      <label class="f">ประกาศความเป็นส่วนตัว</label><div class="privacy">${esc(cfg.privacyNotice)}</div>
      <label class="check"><input type="checkbox" id="privacyAccepted" ${form.privacyAccepted ? 'checked' : ''}> ข้าพเจ้าได้อ่านและรับทราบประกาศความเป็นส่วนตัว *</label>
      <label class="check"><input type="checkbox" id="lineConsent" ${form.lineConsent ? 'checked' : ''}> ยินยอมให้ส่งข้อความยืนยันและแจ้งเตือนนัดผ่าน LINE</label>
      <label class="check"><input type="checkbox" id="displayConsent" ${form.displayConsent ? 'checked' : ''}> ยินยอมให้แสดงชื่อเล่นบนจอเรียกคิว</label>
      <button class="btn block">ถัดไป</button></form>`, startBooking);
    $('#pf').onsubmit = run(async e => {
      e.preventDefault();
      ['bookerName', 'relationship', 'firstName', 'lastName', 'phone', 'nickname'].forEach(k => { const el = $('#' + k); if (el) form[k] = el.value.trim(); });
      ['privacyAccepted', 'lineConsent', 'displayConsent'].forEach(k => form[k] = $('#' + k).checked);
      const bd = +$('#bd').value, bm = +$('#bm').value, by = +$('#by').value;
      form.birthDate = '';
      if (bd || bm || by) {
        if (!(bd && bm && by) || new Date(Date.UTC(by, bm - 1, bd)).getUTCDate() !== bd) throw new Error('กรุณาเลือกวันเกิดให้ครบและถูกต้อง หรือเว้นว่างทั้งหมด');
        form.birthDate = [by, String(bm).padStart(2, '0'), String(bd).padStart(2, '0')].join('-');
      }
      if (fam && !form.bookerName) throw new Error('กรุณากรอกชื่อผู้จอง');
      if (fam && !form.relationship) throw new Error('กรุณากรอกความสัมพันธ์กับผู้รับบริการ');
      if (!form.firstName || !form.lastName) throw new Error('กรุณากรอกชื่อและนามสกุลผู้รับบริการ');
      if (!/^0\d{8,9}$/.test(form.phone.replace(/[\s-]/g, ''))) throw new Error('เบอร์โทรศัพท์ไม่ถูกต้อง');
      if (!form.privacyAccepted) throw new Error('กรุณาอ่านและรับทราบประกาศความเป็นส่วนตัว');
      servicePage();
    });
  }

  /* ---------- ขั้น 3: บริการ ---------- */
  function servicePage() {
    page('3/5 เลือกประเภทบริการ', cfg.services.length
      ? cfg.services.map(s => `<button class="choice" data-id="${esc(s.id)}"><b>${esc(s.name)}</b>${s.description ? `<div class="muted">${esc(s.description)}</div>` : ''}</button>`).join('')
      : DQ.empty('ขณะนี้ยังไม่มีบริการที่เปิดให้จอง'), patientForm);
    $$('.choice').forEach(b => b.onclick = run(() => {
      form.serviceId = b.dataset.id;
      return pickSlot('4/5 เลือกวันและเวลา', servicePage, confirmPage, true);
    }));
  }

  /* ---------- ขั้น 4: ปฏิทิน พ.ศ. ---------- */
  async function pickSlot(title, back, done, allowWaitlist) {
    const av = await api('me.availability');
    const map = Object.fromEntries(av.days.map(d => [d.date, d]));
    let ym = (av.days.find(d => !d.full) || av.days[0] || { date: av.today }).date.slice(0, 7), sel = null;
    function draw() {
      const [y, m] = ym.split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
      let cells = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map(x => `<div class="dow">${x}</div>`).join('') + '<div></div>'.repeat(first);
      for (let i = 1; i <= n; i++) {
        const iso = ym + '-' + String(i).padStart(2, '0'), d = map[iso];
        const cls = !d ? '' : iso === sel ? 'sel' : d.full ? 'full' : 'open';
        cells += `<button type="button" class="${cls}" data-d="${iso}" ${d ? '' : 'disabled'}>${i}</button>`;
      }
      const s = sel && map[sel];
      let below = '<p class="muted">สีม่วง = มีคิวว่าง, สีชมพู = คิวเต็ม</p>';
      if (s && s.full) below = `<div class="errbox"><b>คิวเต็ม</b><br>${DQ.dateLong(sel)}</div>${allowWaitlist ? '<button class="btn ghost block" id="wait">ลงชื่อรอคิว (Waiting List) วันนี้</button>' : ''}`;
      else if (s) below = `<b>${DQ.dateLong(sel)}</b><div class="slots">${s.slots.filter(x => x.available).map(x => `<button class="btn ghost" data-t="${x.time}">${DQ.time(x.time)}</button>`).join('')}</div>`;
      page(title, av.days.length ? `<div class="card"><div class="cal-head">
          <button class="btn ghost sm" data-nav="-1" aria-label="เดือนก่อน">‹</button><b>${DQ.month(ym)}</b><button class="btn ghost sm" data-nav="1" aria-label="เดือนถัดไป">›</button></div>
          <div class="cal">${cells}</div></div>${below}` : DQ.empty('ขณะนี้ยังไม่มีวันเปิดให้จอง', '📅'), back);
      $$('[data-nav]').forEach(b => b.onclick = () => { const t = new Date(Date.UTC(y, m - 1 + +b.dataset.nav, 1)); ym = t.toISOString().slice(0, 7); draw(); });
      $$('.cal button[data-d]:not([disabled])').forEach(b => b.onclick = () => { sel = b.dataset.d; draw(); });
      $$('[data-t]').forEach(b => b.onclick = run(() => done(sel, b.dataset.t)));
      const w = $('#wait');
      if (w) w.onclick = run(async () => {
        await api('me.waitlist', Object.assign({}, form, { date: sel }));
        DQ.toast('ลงชื่อรอคิวแล้ว เจ้าหน้าที่จะติดต่อเมื่อมีคิวว่าง'); home();
      });
    }
    draw();
  }

  /* ---------- ขั้น 5: ยืนยัน ---------- */
  function confirmPage(date, time) {
    form.date = date; form.time = time;
    const s = cfg.services.find(x => x.id === form.serviceId);
    page('5/5 ยืนยันการจอง', `<div class="card"><dl class="sum">
      <dt>ผู้รับบริการ</dt><dd>${esc(form.firstName + ' ' + form.lastName)}</dd>
      ${form.bookingType === 'FAMILY' ? `<dt>ผู้จอง</dt><dd>${esc(form.bookerName)} (${esc(form.relationship)})</dd>` : ''}
      <dt>ประเภทบริการ</dt><dd>${esc(s.name)}</dd>
      <dt>วันที่นัด</dt><dd>${DQ.dateLong(date)}</dd>
      <dt>เวลานัด</dt><dd>${DQ.time(time)}</dd>
      <dt>เลขคิว</dt><dd>ออกให้เมื่อยืนยัน</dd>
      <dt>สถานพยาบาล</dt><dd>${esc(cfg.branding.facilityName)}</dd></dl></div>
      <button class="btn block" id="ok">ยืนยันการจอง</button>`, () => pickSlot('4/5 เลือกวันและเวลา', servicePage, confirmPage, true));
    $('#ok').onclick = run(async function () {
      this.disabled = true;
      try { detail(await api('me.book', form), 'จองคิวสำเร็จ'); }
      catch (e) {
        this.disabled = false;
        if (['TAKEN', 'FULL'].includes(e.code)) await pickSlot('4/5 เลือกวันและเวลา', servicePage, confirmPage, true);
        throw e;
      }
    });
  }

  function qrImg(token) {
    if (!token || typeof qrcode === 'undefined') return '';
    const q = qrcode(0, 'M'); q.addData('DQ:' + token); q.make();
    return `<div class="qr"><img src="${q.createDataURL(6, 8)}" alt="QR Code เช็กอิน"></div><p class="muted" style="text-align:center">แสดง QR นี้ต่อเจ้าหน้าที่เมื่อมาถึง</p>`;
  }
  function detail(b, msg, back) {
    page(msg || 'รายละเอียดนัดหมาย', `<div class="card">
      <div class="muted" style="text-align:center">เลขคิว</div><div class="qnum">${esc(b.queue)}</div>
      <p style="text-align:center"><span class="badge" data-s="${esc(b.status)}">${esc(b.status)}</span></p>
      <dl class="sum">
      <dt>ผู้รับบริการ</dt><dd>${esc(b.patientName)}</dd>
      ${b.type === 'FAMILY' ? `<dt>ผู้จอง</dt><dd>${esc(b.bookerName)} (${esc(b.relationship)})</dd>` : ''}
      <dt>ประเภทบริการ</dt><dd>${esc(b.service)}</dd>
      <dt>วันที่นัด</dt><dd>${DQ.dateLong(b.date)}</dd>
      <dt>เวลานัด</dt><dd>${DQ.time(b.time)}</dd>
      <dt>สถานพยาบาล</dt><dd>${esc(b.facility)}</dd>
      <dt>วันที่จอง</dt><dd>${DQ.dateTime(b.createdAt)}</dd>
      ${b.rescheduledAt ? `<dt>วันที่เลื่อนนัด</dt><dd>${DQ.dateTime(b.rescheduledAt)}</dd>` : ''}
      ${b.cancelledAt ? `<dt>วันที่ยกเลิก</dt><dd>${DQ.dateTime(b.cancelledAt)}</dd>` : ''}
      ${b.checkedInAt ? `<dt>วันที่เช็กอิน</dt><dd>${DQ.dateTime(b.checkedInAt)}</dd>` : ''}
      ${b.completedAt ? `<dt>วันที่รับบริการ</dt><dd>${DQ.dateTime(b.completedAt)}</dd>` : ''}
      </dl>${b.status === 'ยืนยันแล้ว' ? qrImg(b.checkinToken) : ''}</div>
      <button class="btn block" id="home">กลับหน้าแรก</button>`, back);
    $('#home').onclick = home;
  }

  /* ---------- รายการนัด ---------- */
  const MODES = {
    mine: ['นัดหมายของฉัน', (b, t) => b.date >= t && !['ยกเลิก', 'เสร็จสิ้น', 'ไม่มาตามนัด'].includes(b.status), 'ยังไม่มีนัดหมายที่กำลังจะถึง'],
    check: ['ตรวจสอบคิว', (b, t) => b.date >= t && !['ยกเลิก', 'เสร็จสิ้น', 'ไม่มาตามนัด'].includes(b.status), 'ไม่มีคิวที่รอรับบริการ'],
    reschedule: ['เลื่อนนัด', b => b.canChange, 'ไม่มีนัดที่เลื่อนได้'],
    cancel: ['ยกเลิกนัด', b => b.canChange, 'ไม่มีนัดที่ยกเลิกได้'],
    history: ['ประวัติการจอง', () => true, 'ยังไม่มีประวัติการจอง'],
    feedback: ['ประเมินความพึงพอใจ', b => b.status === 'เสร็จสิ้น' && !b.rated, 'ไม่มีบริการที่รอการประเมิน']
  };
  async function listPage(mode) {
    const r = await api('me.bookings'), [title, keep, none] = MODES[mode];
    const list = r.list.filter(b => keep(b, r.today));
    const label = { reschedule: 'เลื่อนนัดนี้', cancel: 'ยกเลิกนัดนี้', feedback: 'ให้คะแนน' }[mode] || 'ดูรายละเอียด';
    page(title, list.length ? list.map((b, i) => `<div class="card">
      <div class="row"><b class="grow">คิว ${esc(b.queue)} · ${esc(b.patientName)}</b><span class="badge" data-s="${esc(b.status)}">${esc(b.status)}</span></div>
      <div>${esc(b.service)}</div><div class="muted">${DQ.dateLong(b.date)} · ${DQ.time(b.time)}</div>
      ${mode === 'check' && b.ahead != null ? `<div>มีนัดก่อนหน้าท่านที่ยังไม่เสร็จ <b>${b.ahead}</b> คิว</div>` : ''}
      <button class="btn block ${mode === 'cancel' ? 'danger' : 'ghost'}" data-i="${i}">${label}</button></div>`).join('') : DQ.empty(none));
    $$('[data-i]').forEach(btn => btn.onclick = run(() => {
      const b = list[btn.dataset.i];
      if (mode === 'cancel') return cancel(b);
      if (mode === 'feedback') return feedback(b);
      if (mode === 'reschedule') return pickSlot('เลือกวันและเวลาใหม่', () => listPage(mode), async (date, time) => {
        if (!await DQ.confirm(`เลื่อนนัดเป็น ${DQ.dateLong(date)} เวลา ${DQ.time(time)}`, 'ยืนยันเลื่อนนัด')) return;
        detail(await api('me.reschedule', { id: b.id, date, time }), 'เลื่อนนัดสำเร็จ');
      }, false);
      detail(b, null, run(() => listPage(mode)));
    }));
  }
  function cancel(b) {
    DQ.dialog(`<h3>ยกเลิกนัด</h3><p>${DQ.dateLong(b.date)} เวลา ${DQ.time(b.time)}</p>
      <label class="f">เหตุผล (ไม่บังคับ)</label><textarea id="reason" maxlength="300"></textarea>
      <div class="row" style="margin-top:14px"><button class="btn danger" id="yes">ยืนยันยกเลิกนัด</button><button class="btn ghost" data-close>ไม่ยกเลิก</button></div>`, dl => {
      $('#yes', dl).onclick = run(async () => {
        const reason = $('#reason', dl).value; dl.close();
        await api('me.cancel', { id: b.id, reason });
        DQ.toast('ยกเลิกนัดเรียบร้อยแล้ว'); home();
      });
    });
  }
  function feedback(b) {
    let rating = 0;
    page('ประเมินความพึงพอใจ', `<div class="card"><p>${esc(b.service)} · ${DQ.dateLong(b.date)}</p>
      <div class="stars">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-label="${n} ดาว">★</button>`).join('')}</div>
      <label class="f">ความคิดเห็น (ไม่บังคับ)</label><textarea id="comment" rows="4" maxlength="1000"></textarea>
      <button class="btn block" id="send">ส่งผลประเมิน</button></div>`, run(() => listPage('feedback')));
    $$('.stars button').forEach(s => s.onclick = () => { rating = +s.dataset.n; $$('.stars button').forEach(x => x.classList.toggle('on', +x.dataset.n <= rating)); });
    $('#send').onclick = run(async () => {
      if (!rating) throw new Error('กรุณาเลือกคะแนน 1–5 ดาว');
      await api('me.feedback', { id: b.id, rating, comment: $('#comment').value });
      DQ.toast('ขอบคุณสำหรับการประเมิน'); home();
    });
  }
  function contact() {
    const c = cfg.contact;
    page('ติดต่อเจ้าหน้าที่', `<div class="card">
      <p><b>${esc(cfg.branding.facilityName)}</b></p>
      ${c.address ? `<p>📍 ${esc(c.address)}</p>` : ''}${c.hours ? `<p>🕘 ${esc(c.hours)}</p>` : ''}
      ${c.phone ? `<a class="btn block" style="text-decoration:none" href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">📞 โทร ${esc(c.phone)}</a>` : '<p class="muted">ยังไม่ได้ระบุเบอร์โทรศัพท์</p>'}</div>`);
  }

  DQ.onAuthError = () => setTimeout(() => location.reload(), 2500);
  init();
})();
