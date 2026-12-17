/* ฟังก์ชันใช้ร่วมกันทุกหน้า: API, วันที่ พ.ศ., โลโก้/ธีม, Loading/Toast */
(function () {
  'use strict';
  const TZ = 'Asia/Bangkok';
  const fmt = o => new Intl.DateTimeFormat('th-TH-u-ca-buddhist', Object.assign({ timeZone: TZ }, o));
  const F = {
    short: fmt({ day: '2-digit', month: '2-digit', year: 'numeric' }),
    long: fmt({ day: 'numeric', month: 'long', year: 'numeric' }),
    month: fmt({ month: 'long', year: 'numeric' }),
    monthShort: fmt({ month: 'short', year: '2-digit' }),
    dayMonth: fmt({ day: 'numeric', month: 'short' })
  };
  // รับค่า yyyy-MM-dd (ค.ศ. ภายในระบบ) เท่านั้น แล้วให้ Intl แปลงเป็น พ.ศ. ครั้งเดียว
  const d = iso => new Date(iso.slice(0, 10) + 'T12:00:00+07:00');
  const clean = s => s.replace(/\s*(พ\.ศ\.|BE)\s*/g, ' ').trim();
  const show = (f, iso) => iso ? clean(f.format(d(iso))) : '-';

  const DQ = window.DQ = {
    date: iso => show(F.short, iso),
    dateLong: iso => show(F.long, iso),
    month: iso => show(F.month, iso.length === 7 ? iso + '-01' : iso),
    monthShort: ym => show(F.monthShort, ym + '-01'),
    dayMonth: iso => show(F.dayMonth, iso),
    dateTime: s => s ? DQ.date(s) + ' ' + s.slice(11, 16) + ' น.' : '-',
    time: t => t ? t + ' น.' : '-',
    today: () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()),
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    $: (s, r) => (r || document).querySelector(s),
    $$: (s, r) => Array.from((r || document).querySelectorAll(s)),
    token: '',

    async api(action, args, opt) {
      opt = opt || {};
      if (!DQ_CONFIG.WEB_APP_URL) throw new Error('ยังไม่ได้ตั้งค่า WEB_APP_URL ในไฟล์ js/config.js');
      if (!opt.quiet) DQ.loading(true);
      try {
        let res;
        try {
          // text/plain เพื่อไม่ให้เกิด CORS preflight (Apps Script ไม่รองรับ OPTIONS)
          res = await fetch(DQ_CONFIG.WEB_APP_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, args: args || {}, token: DQ.token }) });
        } catch (e) { throw new Error('เชื่อมต่อไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่'); }
        let j;
        try { j = await res.json(); } catch (e) { throw new Error('เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง (ตรวจการ Deploy Web App)'); }
        if (!j.ok) { const e = new Error(j.error); e.code = j.code; if (j.code === 'AUTH' && DQ.onAuthError) DQ.onAuthError(e); throw e; }
        return j.data;
      } finally { if (!opt.quiet) DQ.loading(false); }
    },
    _n: 0,
    loading(on) {
      DQ._n = Math.max(0, DQ._n + (on ? 1 : -1));
      let el = DQ.$('#loading');
      if (!el) { el = document.createElement('div'); el.id = 'loading'; el.innerHTML = '<div class="spin"></div>'; document.body.appendChild(el); }
      el.hidden = DQ._n === 0;
    },
    toast(msg, err) {
      let el = DQ.$('#toast');
      if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
      el.textContent = msg; el.className = err ? 'err' : ''; el.hidden = false;
      clearTimeout(DQ._t); DQ._t = setTimeout(() => { el.hidden = true; }, 3800);
    },
    /** ครอบ event handler: จับ error แล้วแจ้งผู้ใช้ */
    run(fn) { return async function (...a) { try { await fn.apply(this, a); } catch (e) { console.error(e); DQ.toast(e.message || String(e), true); } }; },
    empty: (msg, ico) => `<div class="empty"><div class="ico">${ico || '🗂️'}</div>${DQ.esc(msg)}</div>`,
    dialog(html, onMount) {
      const dl = document.createElement('dialog');
      dl.innerHTML = html;
      document.body.appendChild(dl);
      dl.addEventListener('close', () => dl.remove());
      DQ.$$('[data-close]', dl).forEach(b => b.onclick = () => dl.close());
      if (onMount) onMount(dl);
      dl.showModal();
      return dl;
    },
    confirm(msg, okText) {
      return new Promise(res => {
        const dl = DQ.dialog(`<h3>ยืนยันการทำรายการ</h3><p>${DQ.esc(msg)}</p><div class="row"><button class="btn" data-ok>${DQ.esc(okText || 'ยืนยัน')}</button><button class="btn ghost" data-close>ย้อนกลับ</button></div>`);
        let ok = false;
        DQ.$('[data-ok]', dl).onclick = () => { ok = true; dl.close(); };
        dl.addEventListener('close', () => res(ok));
      });
    },

    PRESETS: {
      tooth: '<path d="M7 3C4.5 3 3 5 3 7.5c0 2 .8 3.500 1.500 5.500.6 2 .8 8 2.500 8 1.800 0 1.500-6 5-6s3.200 6 5 6c1.700 0 1.900-6 2.500-8 .7-2 1.500-3.500 1.500-5.500C21 5 19.500 3 17 3c-2 0-3 1-5 1S9 3 7 3z"/>',
      smile: '<circle cx="12" cy="12" r="9"/><path d="M7.500 14c1.200 2 2.700 3 4.500 3s3.300-1 4.500-3M9 9h.01M15 9h.01"/>',
      cross: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
      shield: '<path d="M12 2l8 3v6c0 5.500-3.500 9-8 11-4.500-2-8-5.500-8-11V5z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>'
    },
    logoHTML(ref) {
      if (ref && ref.startsWith('data:image/')) return `<img src="${DQ.esc(ref)}" alt="โลโก้">`;
      const k = String(ref || '').replace('preset:', '');
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${DQ.PRESETS[k] || DQ.PRESETS.tooth}</svg>`;
    },
    applyBranding(b) {
      const s = document.documentElement.style;
      s.setProperty('--primary', b.primary); s.setProperty('--dark', b.secondary); s.setProperty('--bg', b.background);
      // ผสมสีเป็น hex เอง (ไม่ใช้ color-mix เพราะตัวสร้าง PDF อ่านไม่ได้)
      const mix = k => '#' + [1, 3, 5].map(i => Math.round(parseInt(b.primary.substr(i, 2), 16) * k + 255 * (1 - k)).toString(16).padStart(2, '0')).join('');
      s.setProperty('--light', mix(.78)); s.setProperty('--lav', mix(.1));
      DQ.$$('[data-brand=logo]').forEach(e => e.innerHTML = DQ.logoHTML(b.logo));
      DQ.$$('[data-brand=name]').forEach(e => e.textContent = b.systemName);
      DQ.$$('[data-brand=facility]').forEach(e => e.textContent = b.facilityName);
      DQ.$$('[data-brand=welcome]').forEach(e => e.textContent = b.welcome);
      DQ.$$('[data-brand=homeimg]').forEach(e => { e.hidden = !b.homeImage; if (b.homeImage) e.src = b.homeImage; });
      document.title = b.systemName;
    },
    envBar() {
      if (DQ_CONFIG.ENV !== 'PROD') document.body.insertAdjacentHTML('afterbegin', '<div class="envbar">ระบบทดลอง (TEST) — ห้ามกรอกข้อมูลผู้ป่วยจริง</div>');
    }
  };
})();
