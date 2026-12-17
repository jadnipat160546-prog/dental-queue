/**
 * ค่าเชื่อมต่อฝั่งหน้าเว็บ — ทั้งสองค่าเป็นค่าเปิดเผยได้ (ไม่ใช่ความลับ)
 * ห้ามใส่ Channel Secret หรือ Channel Access Token ในไฟล์นี้เด็ดขาด
 */
window.DQ_CONFIG = {
  ENV: 'TEST',      // 'TEST' จะขึ้นแถบเตือนว่าเป็นระบบทดลอง, ระบบจริงเปลี่ยนเป็น 'PROD'
  WEB_APP_URL: '',  // URL ของ Apps Script Web App ลงท้ายด้วย /exec
  LIFF_ID: ''       // LIFF ID จาก LINE Developers
};
