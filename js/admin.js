/* ระบบหลังบ้าน Admin / Staff */
(function () {
  'use strict';
  const { $, $$, esc, api, run } = DQ;
  const box = $('#content');
  let me = null, brand = null, timer = null, scanner = null, charts = [];
  const STATUSES = ['รอยืนยัน', 'ยืนยันแล้ว', 'เช็กอินแล้ว', 'กำลังรับบริการ', 'เสร็จสิ้น', 'ยกเลิก', 'ไม่มาตามนัด'];
  const badge = s => `<span class="badge" data-s="${esc(s)}">${esc(s)}</span>`;
  const opts = (list, cur) => list.map(x => `<option${x === cur ? ' selected' : ''}>${esc(x)}</option>`).join('');
  const table = (heads, rows, none) => rows.length
    ? `<div class="tablewrap"><table><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    : DQ.empty(none || 'ไม่มีข้อมูล');

  /** ช่องเลือกวันที่แบบ พ.ศ. (ค่าที่ได้เป็น yyyy-MM-dd) */
  function datePicker(el, iso) {
    const t = +DQ.today().slice(0, 4);
    let [y, m, d] = (iso || DQ.today()).split('-').map(Number);
    const o = (from, to, cur, label) => { let s = ''; for (let i = from; i <= to; i++) s += `<option value="${i}"${i === cur ? ' selected' : ''}>${label(i)}</option>`; return s; };
    el.classList.add('row');
    el.innerHTML = `<select class="grow" style="min-width:70px" aria-label="วัน">${o(1, 31, d, i => i)}</select>
      <select class="grow" style="min-width:120px" aria-label="เดือน">${o(1, 12, m, i => DQ.month('2026-' + String(i).padStart(2, '0')).replace(/\s*\d+$/, ''))}</select>
      <select class="grow" style="min-width:90px" aria-label="ปี พ.ศ.">${o(Math.min(y, t - 6), t + 2, y, i => i + 543)}</select>`;
    const [sd, sm, sy] = el.children;
    return () => {
      const dt = new Date(Date.UTC(+sy.value, sm.value - 1, +sd.value));
      if (dt.getUTCDate() !== +sd.value) throw new Error('วันที่ไม่มีอยู่ในปฏิทิน');
      return dt.toISOString().slice(0, 10);
    };
  }

  /* ---------- Login / Shell ---------- */
  function saveToken(t) { DQ.token = t; try { t ? sessionStorage.setItem('dq-staff', t) : sessionStorage.removeItem('dq-staff'); } catch (e) {} }
  function showLogin() {
    cleanup(); saveToken('');
    $$('dialog').forEach(d => d.close());
    $('#shell').hidden = true; $('#login').hidden = false;
  }
  DQ.onAuthError = showLogin;
  $('#loginForm').onsubmit = run(async e => {
    e.preventDefault();
    saveToken((await api('auth.login', { username: $('#lu').value, password: $('#lp').value })).token);
    $('#lp').value = '';
    await enter();
  });
  async function enter() {
    me = await api('staff.me');
    $('#login').hidden = true; $('#shell').hidden = false;
    const admin = me.user.role === 'ADMIN';
    const pages = [
      ['📊 Dashboard', dashboard, true], ['🔔 คิววันนี้', queueToday, true], ['📷 เช็กอิน QR', checkin, true],
      ['📋 นัดหมายทั้งหมด', bookings, true], ['👥 ผู้รับบริการ', patients, true], ['⏳ Waiting List', waitlist, true],
      ['📈 รายงาน', reports, admin || me.staffReports],
      ['🦷 ประเภทบริการ', services, admin], ['🗓️ ตารางบริการ', schedule, admin], ['🎨 Branding', branding, admin],
      ['🔐 บัญชีเจ้าหน้าที่', users, admin], ['⚙️ ตั้งค่าระบบ', settings, admin], ['🧾 ประวัติการใช้งาน', audit, admin]
    ].filter(p => p[2]);
    $('#nav').innerHTML = pages.map((p, i) => `<button data-i="${i}">${p[0]}</button>`).join('') +
      '<button id="pw">🔑 เปลี่ยนรหัสผ่าน</button><button id="out">🚪 ออกจากระบบ</button>';
    const go = run(async i => {
      cleanup();
      $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.i == i));
      $('#title').textContent = pages[i][0];
      box.innerHTML = '';
      try { await pages[i][1](); } catch (e) { box.innerHTML = `<div class="errbox">${esc(e.message)}</div>`; }
    });
    $$('#nav [data-i]').forEach(b => b.onclick = () => go(b.dataset.i));
    $('#out').onclick = async () => { try { await api('staff.logout'); } catch (e) {} showLogin(); };
    $('#pw').onclick = changePassword;
    go(0);
  }
  function cleanup() {
    clearInterval(timer);
    charts.forEach(c => c.destroy()); charts = [];
    if (scanner) { const s = scanner; scanner = null; s.stop().catch(() => {}); }
  }
  function changePassword() {
    DQ.dialog(`<h3>เปลี่ยนรหัสผ่าน</h3>
      <label class="f">รหัสผ่านเดิม</label><input id="o" type="password">
      <label class="f">รหัสผ่านใหม่ (อย่างน้อย 10 ตัว)</label><input id="n" type="password">
      <label class="f">ยืนยันรหัสผ่านใหม่</label><input id="n2" type="password">
      <div class="row" style="margin-top:16px"><button class="btn" id="ok">บันทึก</button><button class="btn ghost" data-close>ปิด</button></div>`, dl => {
      $('#ok', dl).onclick = run(async () => {
        if ($('#n', dl).value !== $('#n2', dl).value) throw new Error('รหัสผ่านใหม่สองช่องไม่ตรงกัน');
        await api('staff.password', { oldPassword: $('#o', dl).value, newPassword: $('#n', dl).value });
        dl.close(); DQ.toast('เปลี่ยนรหัสผ่านแล้ว');
      });
    });
  }

  /* ---------- Dashboard ---------- */
  async function dashboard() {
    const paint = async quiet => {
      const d = await api('staff.dashboard', {}, { quiet }), c = d.cards;
      const cards = [['คิวทั้งหมดวันนี้', c.total], ['ยืนยันแล้ว', c.confirmed], ['มารับบริการแล้ว', c.done], ['รอรับบริการ', c.waiting], ['กำลังรับบริการ', c.inService], ['ยกเลิก', c.cancelled], ['ไม่มาตามนัด', c.noShow], ['คิวที่ยังว่าง', c.free]];
      charts.forEach(x => x.destroy()); charts = [];
      box.innerHTML = `<p class="muted">${DQ.dateLong(d.today)}</p>
        <div class="stats">${cards.map(x => `<div class="card">${x[0]}<b>${x[1]}</b></div>`).join('')}</div>
        <div class="charts">${['ผู้รับบริการรายวัน (14 วัน)', 'ผู้รับบริการรายเดือน (12 เดือน)', 'สัดส่วนประเภทบริการ (12 เดือน)', 'การยกเลิกนัด', 'การไม่มาตามนัด'].map((t, i) => `<div class="card"><b>${t}</b><div class="cv"><canvas id="c${i}"></canvas></div></div>`).join('')}</div>`;
      const col = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
      const mk = (i, type, labels, data, colors) => {
        if (!window.Chart) return;
        if (type === 'doughnut' && !data.length) { $('#c' + i).parentNode.innerHTML = DQ.empty('ยังไม่มีข้อมูล', '📊'); return; }
        charts.push(new Chart($('#c' + i), { type, data: { labels, datasets: [{ data, backgroundColor: colors || col, borderColor: colors ? '#fff' : col }] },
          options: { maintainAspectRatio: false, animation: false, plugins: { legend: { display: type === 'doughnut', position: 'right' } }, scales: type === 'doughnut' ? {} : { y: { beginAtZero: true, ticks: { precision: 0 } } } } }));
      };
      const mon = Object.keys(d.monthly);
      mk(0, 'bar', Object.keys(d.daily).map(DQ.dayMonth), Object.values(d.daily));
      mk(1, 'bar', mon.map(DQ.monthShort), Object.values(d.monthly));
      mk(2, 'doughnut', Object.keys(d.services), Object.values(d.services), ['#59318E', '#7547B8', '#9270C9', '#B39DDB', '#D1C2EC', '#3B1F63', '#E5DCF5']);
      mk(3, 'line', mon.map(DQ.monthShort), Object.values(d.cancel));
      mk(4, 'line', mon.map(DQ.monthShort), Object.values(d.noShow));
    };
    await paint(false);
    timer = setInterval(() => { if (!document.hidden) paint(true).catch(() => {}); }, 60000);
  }

  /* ---------- คิววันนี้ + ปุ่มจัดการ ---------- */
  const ACTIONS = {
    'รอยืนยัน': [['ยืนยัน', 'ยืนยันแล้ว'], ['เลื่อน', 'move'], ['ยกเลิก', 'ยกเลิก']],
    'ยืนยันแล้ว': [['เช็กอิน', 'เช็กอินแล้ว', 1], ['เลื่อน', 'move'], ['ไม่มา', 'ไม่มาตามนัด', 1], ['ยกเลิก', 'ยกเลิก']],
    'เช็กอินแล้ว': [['เรียก', 'call', 1], ['ข้าม', 'skip', 1], ['เริ่มให้บริการ', 'กำลังรับบริการ', 1], ['ไม่มา', 'ไม่มาตามนัด', 1], ['ยกเลิก', 'ยกเลิก']],
    'กำลังรับบริการ': [['เสร็จสิ้น', 'เสร็จสิ้น', 1]],
    'ไม่มาตามนัด': [['เช็กอิน (มาช้า)', 'เช็กอินแล้ว', 1]]
  };
  function actionButtons(b, today) {
    return (ACTIONS[b.status] || []).filter(a => !a[2] || b.date === today || (a[1] === 'ไม่มาตามนัด' && b.date < today)).map(a => {
      const label = a[1] === 'call' && b.callCount ? 'เรียกซ้ำ' : a[0];
      return `<button class="btn sm ${a[1] === 'ยกเลิก' ? 'danger' : a[1] === 'call' ? '' : 'ghost'}" data-id="${esc(b.id)}" data-a="${esc(a[1])}">${label}</button>`;
    }).join('');
  }
  function bindActions(list, reload) {
    $$('[data-a]', box).forEach(btn => btn.onclick = run(async () => {
      const b = list.find(x => x.id === btn.dataset.id), a = btn.dataset.a;
      if (a === 'move') return moveDialog(b, reload);
      let args = null;
      if (a === 'ยกเลิก') {
        args = await new Promise(res => {
          const dl = DQ.dialog(`<h3>ยกเลิกคิว ${esc(b.queue)}</h3><label class="f">เหตุผล</label><textarea id="r" maxlength="300"></textarea>
            <div class="row" style="margin-top:14px"><button class="btn danger" id="ok">ยืนยันยกเลิกคิว</button><button class="btn ghost" data-close>ย้อนกลับ</button></div>`);
          let out = null;
          $('#ok', dl).onclick = () => { out = { reason: $('#r', dl).value }; dl.close(); };
          dl.addEventListener('close', () => res(out));
        });
        if (!args) return;
      } else if (['ไม่มาตามนัด', 'เสร็จสิ้น'].includes(a) && !await DQ.confirm(`เปลี่ยนคิว ${b.queue} เป็น "${a}"`)) return;
      btn.disabled = true;
      try {
        if (a === 'call') await api('staff.call', { id: b.id, room: roomValue() });
        else if (a === 'skip') await api('staff.skip', { id: b.id });
        else await api('staff.status', Object.assign({ id: b.id, status: a }, args || {}));
        DQ.toast('บันทึกแล้ว');
      } finally { btn.disabled = false; }
      await reload();
    }));
  }
  const roomValue = () => ($('#room') ? $('#room').value : me.room);
  async function moveDialog(b, reload) {
    const av = await api('staff.availability', { excludeId: b.id });
    const days = av.days.filter(d => !d.full);
    if (!days.length) throw new Error('ไม่มีวันที่มีช่วงเวลาว่าง');
    DQ.dialog(`<h3>เลื่อนนัดคิว ${esc(b.queue)}</h3><p>${esc(b.patientName)}<br><span class="muted">เดิม ${DQ.dateLong(b.date)} ${DQ.time(b.time)}</span></p>
      <label class="f">วันใหม่</label><select id="d">${days.map(d => `<option value="${d.date}">${DQ.dateLong(d.date)} (ว่าง ${d.free})</option>`).join('')}</select>
      <label class="f">เวลาใหม่</label><select id="t"></select>
      <div class="row" style="margin-top:16px"><button class="btn" id="ok">ยืนยันเลื่อนนัด</button><button class="btn ghost" data-close>ปิด</button></div>`, dl => {
      const fill = () => { $('#t', dl).innerHTML = days.find(x => x.date === $('#d', dl).value).slots.filter(s => s.available).map(s => `<option value="${s.time}">${DQ.time(s.time)}</option>`).join(''); };
      $('#d', dl).onchange = fill; fill();
      $('#ok', dl).onclick = run(async () => {
        await api('staff.reschedule', { id: b.id, date: $('#d', dl).value, time: $('#t', dl).value });
        dl.close(); DQ.toast('เลื่อนนัดแล้ว'); await reload();
      });
    });
  }
  async function queueToday() {
    box.innerHTML = `<div class="card"><div class="row">
      <button class="btn" id="next">📢 เรียกคิวถัดไป</button><button class="btn ghost" id="walkin">➕ เพิ่ม Walk-in</button>
      <label class="grow">ห้อง/จุดบริการ<input id="room" value="${esc(me.room)}" maxlength="60"></label></div></div><div class="card" id="list"></div>`;
    const load = async quiet => {
      const r = await api('staff.bookings', {}, { quiet });
      $('#list').innerHTML = table(['คิว', 'เวลา', 'ผู้รับบริการ', 'บริการ', 'ที่มา', 'สถานะ', 'จัดการ'], r.list.map(b => `<tr>
        <td><b>${esc(b.queue)}</b></td><td>${DQ.time(b.time)}</td><td>${esc(b.patientName)}<div class="muted">${esc(b.phone)}</div></td><td>${esc(b.service)}</td>
        <td>${b.source === 'WALKIN' ? 'Walk-in' : 'ออนไลน์'}</td><td>${badge(b.status)}${b.callCount ? `<div class="muted">เรียกแล้ว ${b.callCount} ครั้ง</div>` : ''}${b.skipCount ? `<div class="muted">ข้าม ${b.skipCount} ครั้ง</div>` : ''}</td>
        <td><div class="row">${actionButtons(b, r.today)}</div></td></tr>`), 'วันนี้ยังไม่มีคิว');
      bindActions(r.list, load);
    };
    $('#next').onclick = run(async function () {
      this.disabled = true;
      try { const b = await api('staff.call', { room: roomValue() }); DQ.toast('เรียกคิว ' + b.queue); await load(); }
      finally { setTimeout(() => { this.disabled = false; }, 5000); }
    });
    $('#walkin').onclick = run(() => walkinDialog(load));
    await load();
    timer = setInterval(() => { if (!document.hidden && !$('dialog')) load(true).catch(() => {}); }, 30000);
  }
  async function walkinDialog(reload) {
    const [svcs, av] = await Promise.all([api('staff.services'), api('staff.availability')]);
    const day = av.days.find(d => d.date === av.today), free = day ? day.slots.filter(s => s.available) : [];
    DQ.dialog(`<h3>เพิ่มผู้รับบริการ Walk-in</h3>
      <label class="f">ชื่อ *</label><input id="fn"><label class="f">นามสกุล *</label><input id="ln">
      <label class="f">เบอร์โทรศัพท์ *</label><input id="ph" inputmode="tel"><label class="f">ชื่อเล่น</label><input id="nk">
      <label class="f">ประเภทบริการ *</label><select id="sv">${svcs.filter(s => s.Status === 'ACTIVE').map(s => `<option value="${esc(s.ServiceID)}">${esc(s.ServiceName)}</option>`).join('')}</select>
      <label class="f">ช่วงเวลา</label><select id="tm">${free.map(s => `<option value="${s.time}">${DQ.time(s.time)} (ว่าง)</option>`).join('')}${me.walkinExtra ? '<option value="">นอกช่วงเวลามาตรฐาน</option>' : ''}</select>
      ${!free.length && !me.walkinExtra ? '<div class="errbox">วันนี้ไม่มีช่วงเวลาว่าง และยังไม่เปิดรับ Walk-in นอกช่วงเวลา (Admin เปิดได้ที่ ตั้งค่าระบบ)</div>' : ''}
      <label class="check"><input type="checkbox" id="dc"> ผู้รับบริการได้รับแจ้งประกาศความเป็นส่วนตัว และยินยอมให้แสดงชื่อเล่นบนจอคิว</label>
      <div class="row"><button class="btn" id="ok">บันทึกและเช็กอิน</button><button class="btn ghost" data-close>ปิด</button></div>`, dl => {
      $('#ok', dl).onclick = run(async () => {
        const b = await api('staff.walkin', { firstName: $('#fn', dl).value, lastName: $('#ln', dl).value, phone: $('#ph', dl).value, nickname: $('#nk', dl).value, serviceId: $('#sv', dl).value, time: $('#tm', dl).value, displayConsent: $('#dc', dl).checked });
        dl.close(); DQ.toast('เพิ่มคิว ' + b.queue + ' แล้ว'); await reload();
      });
    });
  }

  /* ---------- เช็กอิน QR ---------- */
  async function checkin() {
    box.innerHTML = `<div class="card"><div id="reader"></div>
      <div class="row" style="margin-top:12px"><button class="btn" id="cam">📷 เปิดกล้องสแกน</button></div>
      <label class="f">หรือกรอกรหัสจาก QR</label><div class="row"><input class="grow" id="code"><button class="btn ghost" id="go">เช็กอิน</button></div>
      <div id="res"></div></div>`;
    let busy = false;
    const send = async code => {
      if (busy) return;
      busy = true;
      try {
        const b = await api('staff.checkin', { code });
        $('#res').innerHTML = `<p>✅ เช็กอินสำเร็จ <b>คิว ${esc(b.queue)}</b> — ${esc(b.patientName)} (${DQ.time(b.time)})</p>`;
      } catch (e) { $('#res').innerHTML = `<div class="errbox">${esc(e.message)}</div>`; }
      setTimeout(() => { busy = false; }, 2500);
    };
    $('#go').onclick = () => send($('#code').value);
    $('#cam').onclick = run(async () => {
      if (scanner) return;
      if (!window.Html5Qrcode) throw new Error('โหลดตัวสแกนไม่สำเร็จ');
      const s = new Html5Qrcode('reader');
      try { await s.start({ facingMode: 'environment' }, { fps: 8, qrbox: 230 }, send); scanner = s; }
      catch (e) { throw new Error('เปิดกล้องไม่ได้ กรุณาอนุญาตการใช้กล้อง หรือกรอกรหัสแทน'); }
    });
  }

  /* ---------- นัดหมายทั้งหมด ---------- */
  async function bookings() {
    const t = DQ.today(), later = new Date(Date.parse(t) + 30 * 864e5).toISOString().slice(0, 10);
    box.innerHTML = `<div class="card"><div class="cols">
      <div><label class="f">ตั้งแต่</label><div id="from"></div></div><div><label class="f">ถึง</label><div id="to"></div></div>
      <div><label class="f">สถานะ</label><select id="st"><option value="">ทุกสถานะ</option>${opts(STATUSES)}</select></div></div>
      <button class="btn block" id="find">ค้นหา</button></div><div class="card" id="list"></div>`;
    const from = datePicker($('#from'), t), to = datePicker($('#to'), later);
    const load = async () => {
      const r = await api('staff.bookings', { from: from(), to: to(), status: $('#st').value });
      $('#list').innerHTML = table(['วันนัด', 'เวลา', 'คิว', 'ผู้รับบริการ', 'ผู้จอง', 'บริการ', 'สถานะ', 'จัดการ'], r.list.map(b => `<tr>
        <td>${DQ.date(b.date)}</td><td>${DQ.time(b.time)}</td><td>${esc(b.queue)}</td><td>${esc(b.patientName)}<div class="muted">${esc(b.phone)}</div></td>
        <td>${esc(b.bookerName)}<div class="muted">${esc(b.relationship)}</div></td><td>${esc(b.service)}</td><td>${badge(b.status)}</td>
        <td><div class="row">${actionButtons(b, r.today)}</div></td></tr>`), 'ไม่พบนัดหมายในช่วงที่เลือก');
      bindActions(r.list, load);
    };
    $('#find').onclick = run(load);
    await load();
  }

  /* ---------- ผู้รับบริการ ---------- */
  async function patients() {
    box.innerHTML = `<div class="card"><div class="row"><input class="grow" id="q" placeholder="ค้นหาชื่อ นามสกุล หรือเบอร์โทร"><button class="btn" id="find">ค้นหา</button></div></div><div class="card" id="list"></div>`;
    const load = async () => {
      const list = await api('staff.patients', { q: $('#q').value }), admin = me.user.role === 'ADMIN';
      $('#list').innerHTML = table(['ชื่อ-นามสกุล', 'ชื่อเล่น', 'เบอร์โทร', 'วันเกิด', 'จัดการ'], list.map((p, i) => `<tr>
        <td>${esc(p.FirstName + ' ' + p.LastName)}</td><td>${esc(p.Nickname || '-')}</td><td>${esc(p.Phone)}</td><td>${DQ.date(p.BirthDate)}</td>
        <td><div class="row"><button class="btn sm ghost" data-e="${i}">แก้ไข</button>${admin ? `<button class="btn sm danger" data-x="${i}">ลบข้อมูล (PDPA)</button>` : ''}</div></td></tr>`), 'ไม่พบผู้รับบริการ');
      $$('[data-x]').forEach(b => b.onclick = run(async () => {
        const p = list[b.dataset.x];
        if (!await DQ.confirm(`ลบข้อมูลระบุตัวบุคคลของ ${p.FirstName} ${p.LastName} อย่างถาวร กู้คืนในระบบไม่ได้`, 'ลบถาวร')) return;
        await api('admin.patientErase', { id: p.PatientID }); DQ.toast('ลบข้อมูลแล้ว'); await load();
      }));
      $$('[data-e]').forEach(b => b.onclick = () => {
        const p = list[b.dataset.e];
        DQ.dialog(`<h3>แก้ไขผู้รับบริการ</h3>
          <label class="f">ชื่อ</label><input id="fn" value="${esc(p.FirstName)}"><label class="f">นามสกุล</label><input id="ln" value="${esc(p.LastName)}">
          <label class="f">เบอร์โทรศัพท์</label><input id="ph" value="${esc(p.Phone)}"><label class="f">ชื่อเล่น</label><input id="nk" value="${esc(p.Nickname)}">
          <label class="check"><input type="checkbox" id="hb" ${p.BirthDate ? 'checked' : ''}> ระบุวันเกิด</label><div id="bd"></div>
          <div class="row" style="margin-top:16px"><button class="btn" id="ok">บันทึก</button><button class="btn ghost" data-close>ปิด</button></div>`, dl => {
          const t2 = +DQ.today().slice(0, 4), el = $('#bd', dl), get = datePicker(el, p.BirthDate);
          let ys = ''; for (let y = t2; y >= t2 - 115; y--) ys += `<option value="${y}"${p.BirthDate && +p.BirthDate.slice(0, 4) === y ? ' selected' : ''}>${y + 543}</option>`;
          el.children[2].innerHTML = ys;
          $('#ok', dl).onclick = run(async () => {
            await api('staff.patientSave', { id: p.PatientID, firstName: $('#fn', dl).value, lastName: $('#ln', dl).value, phone: $('#ph', dl).value, nickname: $('#nk', dl).value, birthDate: $('#hb', dl).checked ? get() : '' });
            dl.close(); DQ.toast('บันทึกแล้ว'); await load();
          });
        });
      });
    };
    $('#find').onclick = run(load);
    await load();
  }

  /* ---------- Waiting List ---------- */
  async function waitlist() {
    const load = async () => {
      const list = await api('staff.waitlist');
      box.innerHTML = `<div class="card">${table(['ชื่อ', 'เบอร์โทร', 'บริการ', 'วันที่ต้องการ', 'ลงชื่อเมื่อ', 'สถานะ', 'จัดการ'], list.map((w, i) => `<tr>
        <td>${esc(w.name)}</td><td>${esc(w.phone)}</td><td>${esc(w.service)}</td><td>${DQ.date(w.date)}</td><td>${DQ.dateTime(w.createdAt)}</td><td>${esc(w.status)}</td>
        <td>${w.status === 'รอ' ? `<div class="row"><button class="btn sm" data-b="${i}">จัดคิวให้</button><button class="btn sm danger" data-c="${i}">ยกเลิก</button></div>` : ''}</td></tr>`), 'ไม่มีรายชื่อรอคิว')}</div>`;
      $$('[data-c]', box).forEach(b => b.onclick = run(async () => {
        if (!await DQ.confirm('ยกเลิกรายการรอคิวนี้')) return;
        await api('staff.waitlistSave', { id: list[b.dataset.c].id, op: 'cancel' }); await load();
      }));
      $$('[data-b]', box).forEach(b => b.onclick = run(async () => {
        const w = list[b.dataset.b], av = await api('staff.availability'), days = av.days.filter(d => !d.full);
        if (!days.length) throw new Error('ยังไม่มีช่วงเวลาว่าง');
        DQ.dialog(`<h3>จัดคิวให้ ${esc(w.name)}</h3><p class="muted">ระบบจะไม่ส่ง LINE ให้อัตโนมัติ กรุณาโทรแจ้งผู้รับบริการ</p>
          <label class="f">วัน</label><select id="d">${days.map(d => `<option value="${d.date}"${d.date === w.date ? ' selected' : ''}>${DQ.dateLong(d.date)}</option>`).join('')}</select>
          <label class="f">เวลา</label><select id="t"></select>
          <div class="row" style="margin-top:16px"><button class="btn" id="ok">สร้างนัดหมาย</button><button class="btn ghost" data-close>ปิด</button></div>`, dl => {
          const fill = () => { $('#t', dl).innerHTML = days.find(x => x.date === $('#d', dl).value).slots.filter(s => s.available).map(s => `<option value="${s.time}">${DQ.time(s.time)}</option>`).join(''); };
          $('#d', dl).onchange = fill; fill();
          $('#ok', dl).onclick = run(async () => {
            await api('staff.waitlistSave', { id: w.id, op: 'book', date: $('#d', dl).value, time: $('#t', dl).value });
            dl.close(); DQ.toast('สร้างนัดหมายแล้ว'); await load();
          });
        });
      }));
    };
    await load();
  }

  /* ---------- รายงาน ---------- */
  async function reports() {
    const t = DQ.today();
    const svcs = await api('staff.services');
    box.innerHTML = `<div class="card noprint">
      <div class="row"><button class="btn sm ghost" data-p="day">รายวัน</button><button class="btn sm ghost" data-p="month">รายเดือน</button><button class="btn sm ghost" data-p="year">รายปี</button></div>
      <div class="cols"><div><label class="f">ตั้งแต่</label><div id="from"></div></div><div><label class="f">ถึง</label><div id="to"></div></div>
      <div><label class="f">ประเภทบริการ</label><select id="sv"><option value="">ทุกบริการ</option>${svcs.map(s => `<option value="${esc(s.ServiceID)}">${esc(s.ServiceName)}</option>`).join('')}</select></div>
      <div><label class="f">สถานะ</label><select id="st"><option value="">ทุกสถานะ</option>${opts(STATUSES)}</select></div></div>
      <div class="row" style="margin-top:14px"><button class="btn" id="go">แสดงรายงาน</button>
        <button class="btn ghost" id="xl" disabled>⬇ Excel</button><button class="btn ghost" id="pdf" disabled>⬇ PDF</button><button class="btn ghost" id="pr" disabled>🖨 พิมพ์</button></div>
      </div><div id="repOut"></div>`;
    let from = datePicker($('#from'), t.slice(0, 8) + '01'), to = datePicker($('#to'), t), data = null;
    $$('[data-p]').forEach(b => b.onclick = () => {
      const y = +t.slice(0, 4), m = +t.slice(5, 7);
      const r = { day: [t, t], month: [t.slice(0, 8) + '01', new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)], year: [y + '-01-01', y + '-12-31'] }[b.dataset.p];
      from = datePicker($('#from'), r[0]); to = datePicker($('#to'), r[1]);
      $('#go').click();
    });
    const HEAD = ['วันที่นัด', 'เวลา', 'เลขคิว', 'ผู้รับบริการ', 'บริการ', 'สถานะ', 'ที่มา', 'รอ (นาที)', 'คะแนน', 'ความคิดเห็น'];
    const cells = r => [DQ.date(r.date), r.time || '-', r.queue, r.name, r.service, r.status, r.source === 'WALKIN' ? 'Walk-in' : 'ออนไลน์', r.waitMin === '' ? '-' : r.waitMin, r.rating || '-', r.comment || '-'];
    const count = (rows, f) => rows.reduce((o, r) => { const k = f(r); if (k !== '') o[k] = (o[k] || 0) + 1; return o; }, {});
    const avg = a => a.length ? (a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) : '-';
    function summary(rows) {
      const s = count(rows, r => r.status), rated = rows.filter(r => r.rating).map(r => r.rating);
      return [['รายการทั้งหมด', rows.length], ['ผู้รับบริการ (เสร็จสิ้น)', s['เสร็จสิ้น'] || 0], ['ยกเลิก', s['ยกเลิก'] || 0], ['ไม่มาตามนัด', s['ไม่มาตามนัด'] || 0],
        ['เวลารอเฉลี่ย (นาที)', avg(rows.filter(r => r.waitMin !== '').map(r => r.waitMin))], ['ความพึงพอใจเฉลี่ย', rated.length ? avg(rated) + ' / 5 (' + rated.length + ' ราย)' : '-']];
    }
    $('#go').onclick = run(async () => {
      const a = { from: from(), to: to(), serviceId: $('#sv').value, status: $('#st').value };
      data = Object.assign(await api('staff.report', a), a);
      charts.forEach(c => c.destroy()); charts = [];
      const rows = data.rows;
      $('#repOut').innerHTML = `<div class="card" id="doc"><div style="text-align:center"><b>รายงานบริการทันตกรรม</b><br>${esc(brand.facilityName)}<br>${DQ.dateLong(a.from)} – ${DQ.dateLong(a.to)}</div>
        <div class="stats" style="margin-top:14px">${summary(rows).map(x => `<div class="card">${x[0]}<b style="font-size:1.4em">${esc(x[1])}</b></div>`).join('')}</div>
        ${rows.length ? `<div class="charts" data-html2canvas-ignore><div class="card"><b>แยกตามประเภทบริการ</b><div class="cv"><canvas id="r0"></canvas></div></div><div class="card"><b>การใช้คิวแต่ละช่วงเวลา</b><div class="cv"><canvas id="r1"></canvas></div></div></div>` : ''}
        ${table(HEAD, rows.map(r => `<tr>${cells(r).map(c => `<td>${esc(c)}</td>`).join('')}</tr>`), 'ไม่มีข้อมูลในช่วงที่เลือก')}</div>`;
      if (rows.length && window.Chart) {
        const col = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
        [count(rows, r => r.service), count(rows.filter(r => r.status !== 'ยกเลิก'), r => r.time || 'นอกช่วง')].forEach((o, i) => {
          const k = Object.keys(o).sort();
          charts.push(new Chart($('#r' + i), { type: 'bar', data: { labels: k, datasets: [{ data: k.map(x => o[x]), backgroundColor: col }] }, options: { maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } }));
        });
      }
      ['#xl', '#pdf', '#pr'].forEach(s => $(s).disabled = false);
    });
    $('#xl').onclick = run(() => {
      if (!window.XLSX) throw new Error('โหลดตัวสร้าง Excel ไม่สำเร็จ');
      const wb = XLSX.utils.book_new();
      const top = [['รายงานบริการทันตกรรม'], [brand.facilityName], [DQ.dateLong(data.from) + ' – ' + DQ.dateLong(data.to)], []];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(top.concat(summary(data.rows))), 'สรุป');
      // วันที่เขียนเป็นข้อความ พ.ศ. เพื่อไม่ให้ Excel แปลงกลับเป็น ค.ศ.
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEAD].concat(data.rows.map(cells))), 'รายการ');
      XLSX.writeFile(wb, 'dental-report-' + DQ.date(data.from).replace(/\//g, '-') + '-ถึง-' + DQ.date(data.to).replace(/\//g, '-') + '.xlsx');
    });
    $('#pdf').onclick = run(async () => {
      if (!window.html2pdf) throw new Error('โหลดตัวสร้าง PDF ไม่สำเร็จ');
      DQ.loading(true);
      try {
        await html2pdf().set({ margin: 8, filename: 'dental-report.pdf', html2canvas: { scale: 2 }, jsPDF: { orientation: 'landscape', format: 'a4' }, pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' } }).from($('#doc')).save();
      } finally { DQ.loading(false); }
    });
    $('#pr').onclick = () => window.print();
    $('#go').click();
  }

  /* ---------- ประเภทบริการ ---------- */
  async function services() {
    const load = async () => {
      const list = await api('staff.services');
      box.innerHTML = `<div class="card"><button class="btn" id="add">➕ เพิ่มบริการ</button></div><div class="card">${table(['บริการ', 'นาที', 'สถานะ', 'จัดการ'], list.map((s, i) => `<tr>
        <td>${esc(s.ServiceName)}<div class="muted">${esc(s.Description)}</div></td><td>${esc(s.DurationMinutes)}</td><td>${s.Status === 'ACTIVE' ? 'เปิด' : 'ปิด'}</td>
        <td><div class="row"><button class="btn sm ghost" data-e="${i}">แก้ไข</button><button class="btn sm ${s.Status === 'ACTIVE' ? 'danger' : ''}" data-t="${i}">${s.Status === 'ACTIVE' ? 'ปิดบริการ' : 'เปิดบริการ'}</button></div></td></tr>`), 'ยังไม่มีบริการ')}</div>`;
      const edit = s => DQ.dialog(`<h3>${s ? 'แก้ไข' : 'เพิ่ม'}บริการ</h3>
        <label class="f">ชื่อบริการ</label><input id="nm" value="${esc(s ? s.ServiceName : '')}">
        <label class="f">รายละเอียด</label><textarea id="ds">${esc(s ? s.Description : '')}</textarea>
        <label class="f">ระยะเวลา (นาที)</label><input id="mn" type="number" value="${esc(s ? s.DurationMinutes : 30)}">
        <div class="row" style="margin-top:16px"><button class="btn" id="ok">บันทึก</button><button class="btn ghost" data-close>ปิด</button></div>`, dl => {
        $('#ok', dl).onclick = run(async () => {
          await api('admin.serviceSave', { id: s && s.ServiceID, name: $('#nm', dl).value, description: $('#ds', dl).value, minutes: $('#mn', dl).value, status: s ? s.Status : 'ACTIVE' });
          dl.close(); DQ.toast('บันทึกแล้ว'); await load();
        });
      });
      $('#add').onclick = () => edit(null);
      $$('[data-e]', box).forEach(b => b.onclick = () => edit(list[b.dataset.e]));
      $$('[data-t]', box).forEach(b => b.onclick = run(async () => {
        const s = list[b.dataset.t];
        await api('admin.serviceSave', { id: s.ServiceID, name: s.ServiceName, description: s.Description, minutes: s.DurationMinutes, status: s.Status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' });
        await load();
      }));
    };
    await load();
  }

  /* ---------- ตารางบริการ ---------- */
  async function schedule() {
    const load = async () => {
      const s = await api('admin.schedule'), DOW = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
      box.innerHTML = `<div class="cols"><div class="card"><b>ช่วงเวลามาตรฐานและจำนวนคิว</b>
        <div id="slots"></div><button class="btn ghost sm" id="addSlot" style="margin-top:8px">➕ เพิ่มช่วงเวลา</button>
        <label class="f">จำนวนคิวออนไลน์สูงสุดต่อวัน</label><input id="max" type="number" min="0" value="${s.maxOnline}">
        <label class="f">วันเปิดประจำสัปดาห์</label>${DOW.map((d, i) => `<label class="check" style="margin:6px 0"><input type="checkbox" data-wd="${i}" ${s.weekdays.includes(i) ? 'checked' : ''}> ${d}</label>`).join('')}
        <button class="btn block" id="save">บันทึกตาราง</button></div>
        <div><div class="card"><b>เปิด / ปิดเฉพาะวัน</b><p class="muted">ใช้สำหรับวันหยุดราชการ วันที่ทันตบุคลากรไม่อยู่ หรือวันเปิดพิเศษ</p>
        <div id="date"></div><div class="row" style="margin-top:12px"><button class="btn danger" data-set="CLOSED">ปิดวันนี้</button><button class="btn" data-set="OPEN">เปิดพิเศษ</button></div></div>
        <div class="card"><b>วันที่ตั้งค่าไว้</b>${table(['วันที่', 'สถานะ', ''], s.exceptions.map(x => `<tr><td>${DQ.dateLong(x.date)}</td><td>${x.status === 'CLOSED' ? 'ปิดให้บริการ' : 'เปิดพิเศษ'}</td><td><button class="btn sm ghost" data-clear="${x.date}">ใช้ตารางปกติ</button></td></tr>`), 'ยังไม่มีวันปิดหรือวันเปิดพิเศษ')}</div></div></div>`;
      const slots = s.slots.map(x => ({ time: x.time, end: x.end }));
      const o24 = cur => { let h = ''; for (let m = 6 * 60; m <= 21 * 60; m += 5) { const v = String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); h += `<option${v === cur ? ' selected' : ''}>${v}</option>`; } return h; };
      const draw = () => {
        $('#slots').innerHTML = slots.map((x, i) => `<div class="row" style="margin-top:8px"><span style="width:52px">คิว ${i + 1}</span><select class="grow" style="min-width:80px" data-k="time" data-i="${i}">${o24(x.time)}</select>–<select class="grow" style="min-width:80px" data-k="end" data-i="${i}">${o24(x.end)}</select><button class="btn sm danger" data-del="${i}" aria-label="ลบ">✕</button></div>`).join('');
        $$('#slots select').forEach(e => e.onchange = () => { slots[e.dataset.i][e.dataset.k] = e.value; });
        $$('[data-del]').forEach(e => e.onclick = () => { slots.splice(e.dataset.del, 1); draw(); });
      };
      draw();
      $('#addSlot').onclick = () => { slots.push({ time: '13:00', end: '13:30' }); draw(); };
      $('#save').onclick = run(async () => {
        if (!await DQ.confirm('บันทึกช่วงเวลาและจำนวนคิวใหม่ (นัดที่จองไว้แล้วจะไม่ถูกเปลี่ยน)')) return;
        await api('admin.slotsSave', { slots, maxOnline: $('#max').value, weekdays: $$('[data-wd]:checked').map(e => +e.dataset.wd) });
        DQ.toast('บันทึกตารางแล้ว'); await load();
      });
      const get = datePicker($('#date'));
      const set = async (date, status) => {
        const r = await api('admin.daySet', { date, status });
        DQ.toast(r.affected ? `ปิดแล้ว — มีนัดค้างในวันนี้ ${r.affected} รายการ กรุณาเลื่อนหรือยกเลิกที่เมนูนัดหมายทั้งหมด` : 'บันทึกแล้ว', !!r.affected);
        await load();
      };
      $$('[data-set]').forEach(b => b.onclick = run(() => set(get(), b.dataset.set)));
      $$('[data-clear]').forEach(b => b.onclick = run(() => set(b.dataset.clear, 'NORMAL')));
    };
    await load();
  }

  /* ---------- Branding ---------- */
  function readImage(file, maxSide) {
    return new Promise((res, rej) => {
      if (!['image/png', 'image/jpeg'].includes(file.type)) return rej(new Error('รองรับเฉพาะไฟล์ PNG หรือ JPG'));
      if (file.size > 10 * 1024 * 1024) return rej(new Error('ไฟล์ต้นฉบับใหญ่เกิน 10 MB'));
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, maxSide / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        const out = c.toDataURL(file.type, .85);
        out.length > 2.7e6 ? rej(new Error('ไฟล์หลังย่อยังใหญ่เกิน 2 MB')) : res(out);
      };
      img.onerror = () => rej(new Error('เปิดไฟล์รูปไม่ได้'));
      img.src = url;
    });
  }
  async function branding() {
    brand = (await api('public.config')).branding;
    const st = Object.assign({}, brand), change = {};
    box.innerHTML = `<div class="cols"><div class="card">
      <label class="f">ชื่อระบบ</label><input id="systemName" value="${esc(st.systemName)}">
      <label class="f">ชื่อหน่วยบริการ</label><input id="facilityName" value="${esc(st.facilityName)}">
      <label class="f">ข้อความต้อนรับหน้าแรก</label><textarea id="welcome">${esc(st.welcome)}</textarea>
      <label class="f">สีหลัก</label><input type="color" id="primary" value="${esc(st.primary)}">
      <label class="f">สีรอง</label><input type="color" id="secondary" value="${esc(st.secondary)}">
      <label class="f">สีพื้นหลัง</label><input type="color" id="background" value="${esc(st.background)}">
      <label class="f">โลโก้สำเร็จรูป</label><div class="presets">${Object.keys(DQ.PRESETS).map(k => `<div class="logo" data-preset="${k}" role="button" tabindex="0">${DQ.logoHTML('preset:' + k)}</div>`).join('')}</div>
      <label class="f">หรืออัปโหลดโลโก้ (PNG / JPG)</label><input type="file" id="logoFile" accept="image/png,image/jpeg">
      <label class="f">รูปภาพหน้าแรก (PNG / JPG)</label><input type="file" id="homeFile" accept="image/png,image/jpeg">
      <button class="btn ghost sm" id="noHome" style="margin-top:8px">นำรูปหน้าแรกออก</button>
      <div class="row" style="margin-top:18px"><button class="btn" id="save">บันทึกและใช้งาน</button><button class="btn ghost" id="reset">คืนค่าเริ่มต้น</button></div>
      </div><div><b>ตัวอย่างก่อนบันทึก</b><div class="preview" id="pv"></div></div></div>`;
    const draw = () => {
      $('#pv').innerHTML = `<div style="background:${esc(st.background)};padding-bottom:20px"><div class="hero" style="background:linear-gradient(140deg,${esc(st.primary)},${esc(st.secondary)})">
        <div class="logo">${DQ.logoHTML(st.logo)}</div><h1>${esc(st.systemName)}</h1><p>${esc(st.facilityName)}</p></div>
        <div style="padding:16px;text-align:center">${st.homeImage ? `<img class="homeimg" src="${esc(st.homeImage)}" alt="">` : ''}<p>${esc(st.welcome)}</p>
        <span class="btn" style="background:${esc(st.primary)}">จองคิวทันตกรรม</span></div></div>`;
    };
    ['systemName', 'facilityName', 'welcome', 'primary', 'secondary', 'background'].forEach(k => $('#' + k).oninput = e => { st[k] = e.target.value; draw(); });
    $$('[data-preset]').forEach(e => e.onclick = () => {
      $$('[data-preset]').forEach(x => x.classList.toggle('on', x === e));
      change.logoPreset = e.dataset.preset; delete change.logoData; st.logo = 'preset:' + e.dataset.preset; draw();
    });
    $('#logoFile').onchange = run(async e => { if (!e.target.files[0]) return; st.logo = change.logoData = await readImage(e.target.files[0], 512); delete change.logoPreset; draw(); });
    $('#homeFile').onchange = run(async e => { if (!e.target.files[0]) return; st.homeImage = change.homeImageData = await readImage(e.target.files[0], 1000); delete change.removeHomeImage; draw(); });
    $('#noHome').onclick = () => { st.homeImage = ''; delete change.homeImageData; change.removeHomeImage = true; draw(); };
    const after = async () => { brand = (await api('public.config')).branding; DQ.applyBranding(brand); await branding(); };
    $('#save').onclick = run(async () => {
      await api('admin.brandingSave', Object.assign({ systemName: st.systemName, facilityName: st.facilityName, welcome: st.welcome, primary: st.primary, secondary: st.secondary, background: st.background }, change));
      DQ.toast('บันทึกแล้ว ใช้กับทุกหน้าเมื่อโหลดหน้าใหม่'); await after();
    });
    $('#reset').onclick = run(async () => {
      if (!await DQ.confirm('คืนค่าโลโก้ สี และข้อความเป็นค่าเริ่มต้นทั้งหมด')) return;
      await api('admin.brandingSave', { reset: true }); DQ.toast('คืนค่าเริ่มต้นแล้ว'); await after();
    });
    draw();
  }

  /* ---------- บัญชีเจ้าหน้าที่ ---------- */
  async function users() {
    const load = async () => {
      const list = await api('admin.users');
      box.innerHTML = `<div class="card"><button class="btn" id="add">➕ เพิ่มบัญชี</button></div><div class="card">${table(['ชื่อผู้ใช้', 'ชื่อ-นามสกุล', 'สิทธิ์', 'สถานะ', 'เข้าใช้ล่าสุด', 'จัดการ'], list.map((u, i) => `<tr>
        <td>${esc(u.username)}</td><td>${esc(u.name)}</td><td>${u.role === 'ADMIN' ? 'Admin' : 'Staff'}</td><td>${u.status === 'ACTIVE' ? 'ใช้งาน' : 'ปิด'}</td><td>${DQ.dateTime(u.lastLogin)}</td>
        <td><div class="row"><button class="btn sm ghost" data-e="${i}">แก้ไข</button>${u.id !== me.user.id ? `<button class="btn sm danger" data-x="${i}">ลบ</button>` : ''}</div></td></tr>`))}</div>`;
      const edit = u => DQ.dialog(`<h3>${u ? 'แก้ไข' : 'เพิ่ม'}บัญชี</h3>
        <label class="f">ชื่อผู้ใช้</label><input id="un" value="${esc(u ? u.username : '')}" autocomplete="off">
        <label class="f">ชื่อ-นามสกุล</label><input id="nm" value="${esc(u ? u.name : '')}">
        <label class="f">สิทธิ์</label><select id="rl"><option value="STAFF">Staff</option><option value="ADMIN"${u && u.role === 'ADMIN' ? ' selected' : ''}>Admin</option></select>
        <label class="f">สถานะ</label><select id="ss"><option value="ACTIVE">ใช้งาน</option><option value="INACTIVE"${u && u.status !== 'ACTIVE' ? ' selected' : ''}>ปิด</option></select>
        <label class="f">${u ? 'รหัสผ่านใหม่ (เว้นว่าง = ไม่เปลี่ยน)' : 'รหัสผ่าน (อย่างน้อย 10 ตัว)'}</label><input id="pw" type="password" autocomplete="new-password">
        <div class="row" style="margin-top:16px"><button class="btn" id="ok">บันทึก</button><button class="btn ghost" data-close>ปิด</button></div>`, dl => {
        $('#ok', dl).onclick = run(async () => {
          await api('admin.userSave', { id: u && u.id, username: $('#un', dl).value, name: $('#nm', dl).value, role: $('#rl', dl).value, status: $('#ss', dl).value, password: $('#pw', dl).value });
          dl.close(); DQ.toast('บันทึกแล้ว'); await load();
        });
      });
      $('#add').onclick = () => edit(null);
      $$('[data-e]', box).forEach(b => b.onclick = () => edit(list[b.dataset.e]));
      $$('[data-x]', box).forEach(b => b.onclick = run(async () => {
        const u = list[b.dataset.x];
        if (!await DQ.confirm(`ลบบัญชี ${u.username}`, 'ลบบัญชี')) return;
        await api('admin.userDelete', { id: u.id }); await load();
      }));
    };
    await load();
  }

  /* ---------- ตั้งค่า / Audit ---------- */
  async function settings() {
    const list = await api('admin.settings');
    const field = s => ['true', 'false'].includes(s.value) ? `<select data-k="${s.key}"><option value="true"${s.value === 'true' ? ' selected' : ''}>เปิด</option><option value="false"${s.value === 'false' ? ' selected' : ''}>ปิด</option></select>`
      : s.key === 'PRIVACY_NOTICE' ? `<textarea data-k="${s.key}" rows="6">${esc(s.value)}</textarea>` : `<input data-k="${s.key}" value="${esc(s.value)}">`;
    box.innerHTML = `<div class="card">${list.map(s => `<label class="f">${esc(s.description)} <span class="muted">(${s.key})</span></label>${field(s)}`).join('')}
      <button class="btn block" id="save">บันทึกการตั้งค่า</button></div>
      <div class="card"><b>สำรองข้อมูล</b><p class="muted">สร้างสำเนา Google Sheets ทั้งไฟล์ไว้ในโฟลเดอร์ "DENTAL QUEUE - Backups" ใน Drive ของบัญชีที่ Deploy</p><button class="btn ghost" id="backup">สำรองข้อมูลตอนนี้</button></div>`;
    $('#save').onclick = run(async () => {
      await api('admin.settingsSave', { values: Object.fromEntries($$('[data-k]', box).map(e => [e.dataset.k, e.value])) });
      me = await api('staff.me'); DQ.toast('บันทึกการตั้งค่าแล้ว');
    });
    $('#backup').onclick = run(async () => { const r = await api('admin.backup'); DQ.toast('สำรองข้อมูลแล้ว'); console.log(r.name); });
  }
  async function audit() {
    const rows = await api('admin.audit');
    box.innerHTML = `<div class="card">${table(['วันเวลา', 'ผู้ใช้', 'การกระทำ', 'โมดูล', 'รายการ', 'รายละเอียด'], rows.map(r => `<tr>
      <td>${DQ.dateTime(r.at)}</td><td>${esc(r.user)}</td><td>${esc(r.action)}</td><td>${esc(r.module)}</td><td>${esc(r.module === 'REPORTS' ? '' : r.record.length > 24 ? r.record.slice(0, 12) + '…' : r.record.replace(/^\d{4}-\d{2}-\d{2}$/, DQ.date))}</td><td>${esc(r.details.replace(/\d{4}-\d{2}-\d{2}/g, DQ.date))}</td></tr>`), 'ยังไม่มีประวัติ')}</div>`;
  }

  /* ---------- เริ่ม ---------- */
  (async () => {
    DQ.envBar();
    try { brand = (await api('public.config')).branding; DQ.applyBranding(brand); }
    catch (e) { DQ.toast(e.message, true); }
    try { DQ.token = sessionStorage.getItem('dq-staff') || ''; } catch (e) {}
    if (DQ.token) { try { await enter(); return; } catch (e) {} }
    showLogin();
  })();
})();
