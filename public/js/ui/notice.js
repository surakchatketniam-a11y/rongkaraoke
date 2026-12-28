const $ = (id) => document.getElementById(id);

/** แสดงข้อความเต็มหน้าแทนแอป action คือ { label, run } ถ้ามีปุ่มให้กด */
export function showNotice(title, text, action) {
  $('notice-title').textContent = title;
  $('notice-text').textContent = text;
  $('notice-action').hidden = !action;
  if (action) {
    $('notice-action').textContent = action.label;
    $('notice-action').onclick = action.run;
  }
  $('app').hidden = true;
  $('notice').hidden = false;
}

export function showApp() {
  $('notice').hidden = true;
  $('app').hidden = false;
}

export function showStartError(error) {
  console.error(error);
  showNotice('เปิดห้องไม่ได้', 'ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง', { label: 'ลองอีกครั้ง', run: () => location.reload() });
}

let statusTimer = 0;
let lasting = '';
export function showStatus(text) {
  clearTimeout(statusTimer);
  $('status').textContent = text;
  statusTimer = setTimeout(() => { $('status').textContent = lasting; }, 5000);
}

/** ข้อความที่ค้างไว้จนกว่าจะเปลี่ยน ส่งค่าว่างเพื่อเอาออก */
export function setLastingStatus(text) {
  clearTimeout(statusTimer);
  lasting = text;
  $('status').textContent = text;
}
